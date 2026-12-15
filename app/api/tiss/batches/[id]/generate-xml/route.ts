import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { requireTissAction, enforceTissAdministrativeGuard } from '@/lib/auth/tiss-role-guard';
// app/api/tiss/batches/[id]/generate-xml/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createTissGenerator, type TissGuideData, type TissBatchData, type TissProcedure, type TissBeneficiary, type TissProvider } from '@/lib/services/tiss/tiss-xml-generator-v2';
import { getTISSXSDValidator } from '@/lib/services/tiss/tiss-xsd-validator';
import { calculateTissHash, type TissHashAlgorithm } from '@/lib/services/tiss/tiss-hash-calculator';
import { sumCurrency } from '@/lib/tiss/money';

/**
 * POST /api/tiss/batches/[id]/generate-xml
 * Gera XML TISS consolidado de um lote usando o TissXMLGeneratorV2.
 * Valida via XSD offline, salva no Storage e atualiza a máquina de estados do batch.
 */
export const POST = withAxiom(async (request: AxiomRequest, { params }: { params: Promise<{ id: string }> }) => {
    const guard = await requireTissAction(request, 'lote.gerar_xml');
    if (!guard.authorized) {
        return guard.response;
    }
    try {
        const { id: batch_id } = await params;
        const supabase = await createClient();

        // 1. Auth
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json(
                { success: false, error: 'Não autenticado' },
                { status: 401 }
            );
        }

        const { data: profile } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single();

        if (!profile?.clinic_id) {
            return NextResponse.json(
                { success: false, error: 'Clínica não encontrada' },
                { status: 403 }
            );
        }

        // 2. RBAC: CLINIC_ADMIN, SUPER_ADMIN ou FINANCIAL (Seção 5 - Matriz Menor Privilégio)
        if (!['CLINIC_ADMIN', 'SUPER_ADMIN', 'FINANCIAL'].includes(profile.role)) {
            return NextResponse.json(
                { success: false, error: 'Sem permissão para gerar XML de lotes: restrito a financeiro e administradores' },
                { status: 403 }
            );
        }

        // 3. Buscar lote
        const { data: batch } = await supabase
            .from('tiss_batches')
            .select('*')
            .eq('id', batch_id)
            .eq('clinic_id', profile.clinic_id)
            .single();

        if (!batch) {
            return NextResponse.json(
                { success: false, error: 'Lote não encontrado' },
                { status: 404 }
            );
        }

        if (batch.status === 'SENT' || batch.status === 'SUBMITTED') {
            return NextResponse.json(
                { success: false, error: 'Lote já foi enviado. Não é possível regenerar o XML.' },
                { status: 400 }
            );
        }

        // 4. Buscar guias do lote com procedimentos normalizados
        const { data: guides } = await supabase
            .from('tiss_guides')
            .select(`
                *,
                patient:patients(id, full_name, cpf, date_of_birth),
                procedures:tiss_guide_procedures(*)
            `)
            .eq('batch_id', batch_id)
            .order('created_at', { ascending: true });

        if (!guides || guides.length === 0) {
            return NextResponse.json(
                { success: false, error: 'Lote não possui guias' },
                { status: 400 }
            );
        }

        // 5. Buscar dados da clínica e operadora
        const { data: clinic } = await supabase
            .from('clinics')
            .select('corporate_name, cnpj, cnes_code, addons')
            .eq('id', profile.clinic_id)
            .single();

        const { data: operadora } = await supabase
            .from('health_insurances')
            .select('id, name, code, tiss_version, provider_code_in_operator')
            .eq('id', batch.insurance_company_id)
            .single();

        // 6. Mapear para a interface do TissXMLGeneratorV2
        const provider: TissProvider = {
            cnesCode: clinic?.cnes_code || '0000000',
            name: clinic?.corporate_name || 'CLÍNICA',
            taxId: clinic?.cnpj || '00000000000000',
            type: 'PJ' as const,
            operatorCode: (operadora as any)?.provider_code_in_operator || undefined,
        };

        const guidesData: TissGuideData[] = guides.map((guide: any) => {
            let procedures: TissProcedure[] = [];

            if (guide.procedures && guide.procedures.length > 0) {
                procedures = guide.procedures.map((proc: any) => ({
                    code: proc.procedure_code || '00000000',
                    description: proc.procedure_name || 'Procedimento',
                    quantity: Number(proc.quantity) || 1,
                    unitValue: Number(proc.unit_value) || 0,
                    executionDate: proc.execution_date || guide.execution_date,
                    professionalId: guide.professional_crm || '',
                }));
            } else if (guide.procedure_code) {
                procedures = [{
                    code: guide.procedure_code,
                    description: guide.procedure_name || 'Procedimento',
                    quantity: Number(guide.procedure_quantity) || 1,
                    unitValue: Number(guide.unit_value) || 0,
                    executionDate: guide.execution_date,
                    professionalId: guide.professional_crm || '',
                }];
            }

            const beneficiary: TissBeneficiary = {
                cardNumber: guide.patient_card_number || '',
                fullName: guide.patient?.full_name || guide.patient_name || 'Paciente',
                cpf: guide.patient?.cpf || guide.patient_cpf,
                birthDate: guide.patient?.date_of_birth,
            };

            return {
                guideNumber: guide.guide_number,
                type: guide.guide_type === 'CONSULTATION' || guide.guide_type === 'CONSULTA' ? 'CONSULTA' as const : 'SP/SADT' as const,
                issueDate: guide.execution_date || new Date().toISOString(),
                beneficiary,
                provider,
                procedures,
                totalValue: Number(guide.total_value) || 0,
                observations: guide.notes,
                authorizationCode: guide.authorization_code || undefined,
                cid10Code: guide.cid10_code || undefined,
            };
        });

        const batchData: TissBatchData = {
            batchNumber: batch.batch_number,
            insuranceAnsCode: operadora?.ans_code || operadora?.code || '000000',
            insuranceName: operadora?.name || 'OPERADORA',
            provider,
            guides: guidesData,
            createdAt: new Date(),
        };

        // 7. Gerar XML via TissXMLGeneratorV2 respeitando versão da operadora e algoritmo ANS MD5 oficial
        const hashAlgo: TissHashAlgorithm = ((clinic as any)?.addons?.tiss_hash_algorithm || (clinic as any)?.tiss_hash_algorithm || 'ANS_MD5_CANONICAL') as TissHashAlgorithm;
        const targetVersion = (operadora?.tiss_version === '4.02.00' ? '4.02.00' : '4.01.00') as '4.01.00' | '4.02.00';
        const xmlGenerator = createTissGenerator(targetVersion, hashAlgo);
        let xmlContent: string;
        try {
            xmlContent = await xmlGenerator.generateBatchXML(batchData);
        } catch (ex) {
            request.log.error('tiss/batches/[id]/generate-xml', { error: ex instanceof Error ? ex.message : String(ex) })
            console.error('[TISS] Falha na geração do XML do lote:', ex);
            return NextResponse.json(
                { success: false, error: 'Falha interna ao gerar XML do lote' },
                { status: 500 }
            );
        }

        const calculatedHash = calculateTissHash(
            hashAlgo === 'LEGACY_SHA256_JSON' ? batchData : xmlContent,
            hashAlgo
        );

        // 8. Validação XSD offline
        const validator = getTISSXSDValidator();
        const validationResult = await validator.validateXML(xmlContent);

        // 9. Salvar XML no Supabase Storage
        const fileName = `${batch.batch_number}.xml`;
        const filePath = `tiss-batches/${profile.clinic_id}/${fileName}`;

        const { error: uploadError } = await supabase.storage
            .from('documents')
            .upload(filePath, xmlContent, {
                contentType: 'application/xml',
                upsert: true,
            });

        if (uploadError) {
            console.error('[TISS] Erro ao fazer upload do XML:', uploadError);
            return NextResponse.json(
                { success: false, error: 'Erro ao salvar XML no Storage' },
                { status: 500 }
            );
        }

        // Cria URL assinada de curta duração (60 segundos) via bucket privado (Zero link público)
        let xmlUrl = filePath;
        const storageBucket = supabase.storage.from('documents');
        if (typeof storageBucket?.createSignedUrl === 'function') {
            const { data: signedData } = await storageBucket.createSignedUrl(filePath, 60);
            xmlUrl = signedData?.signedUrl || filePath;
        } else if (typeof storageBucket?.getPublicUrl === 'function') {
            const { data: urlData } = storageBucket.getPublicUrl(filePath);
            xmlUrl = urlData?.publicUrl || filePath;
        }

        // 10. Atualizar máquina de estados do batch com rastreabilidade de hash (tolerante a migration pendente)
        const finalStatus = validationResult.valid ? 'VALID' : 'INVALID';
        const nowIso = new Date().toISOString();

        const updatePayloadFull = {
            xml_content: xmlContent,
            xml_file_url: xmlUrl,
            xml_file_size: Buffer.from(xmlContent).length,
            xml_generated_at: nowIso,
            hash_algorithm: hashAlgo,
            hash_value: calculatedHash,
            status: finalStatus,
            total_guides: guides.length,
            total_value: sumCurrency(guidesData.map((g) => g.totalValue)),
        };

        const updatePayloadLegacy = {
            xml_content: xmlContent,
            xml_file_url: xmlUrl,
            xml_file_size: Buffer.from(xmlContent).length,
            status: finalStatus,
            total_guides: guides.length,
            total_value: sumCurrency(guidesData.map((g) => g.totalValue)),
        };

        const { error: updateError } = await supabase
            .from('tiss_batches')
            .update(updatePayloadFull)
            .eq('id', batch_id);

        if (updateError) {
            const errStr = JSON.stringify(updateError).toLowerCase();
            const isMissingColumn =
                updateError.code === '42703' ||
                updateError.code === 'PGRST204' ||
                errStr.includes('hash_algorithm') ||
                errStr.includes('hash_value') ||
                errStr.includes('xml_generated_at') ||
                errStr.includes('column') ||
                errStr.includes('does not exist');

            if (isMissingColumn) {
                console.warn('[TISS WARNING] Colunas de hash ainda não migradas no banco. Aplicando fallback de persistência legado:', updateError);
                await supabase
                    .from('tiss_batches')
                    .update(updatePayloadLegacy)
                    .eq('id', batch_id);
            } else {
                console.error('[TISS ERROR] Erro ao atualizar lote após geração de XML:', updateError);
            }
        }

        // 11. Limpar e registrar erros de validação se houver
        await supabase.from('tiss_validation_errors').delete().eq('batch_id', batch_id);

        if (!validationResult.valid && validationResult.errors.length > 0) {
            const errorInserts = validationResult.errors.map(err => ({
                batch_id: batch_id,
                error_message: err.message,
                field_name: err.field || 'XSD',
                severity: 'ERROR',
                resolved: false,
                tiss_version: xmlGenerator.getVersion(),
            }));
            await supabase.from('tiss_validation_errors').insert(errorInserts);
        }

        // 11.1 Versionamento do XML do Lote (L4 do Prompt B)
        try {
            const { count } = await supabase
                .from('tiss_batch_xml_versions')
                .select('*', { count: 'exact', head: true })
                .eq('batch_id', batch_id);

            const nextVersion = (count || 0) + 1;
            await supabase.from('tiss_batch_xml_versions').insert({
                batch_id,
                version_number: nextVersion,
                xml_content: xmlContent,
                hash_value: calculatedHash,
                hash_algorithm: hashAlgo,
                created_by: user.id,
                xml_file_url: xmlUrl,
                file_size: Buffer.from(xmlContent).length,
                validation_status: finalStatus,
                errors_count: validationResult.errors?.length || 0,
            });
        } catch (versionErr) {
            request.log.error('tiss/batches/[id]/generate-xml', { error: versionErr instanceof Error ? versionErr.message : String(versionErr) })
            console.warn('[TISS WARNING] Não foi possível gravar histórico em tiss_batch_xml_versions:', versionErr);
        }

        // 12. Audit log
        await supabase.from('audit_logs').insert({
            user_id: user.id,
            action: 'TISS_BATCH_XML_GENERATION',
            entity_type: 'tiss_batch',
            entity_id: batch_id,
            metadata: {
                valid: validationResult.valid,
                guide_count: guides.length,
                errors_count: validationResult.errors?.length || 0,
                hash_algorithm: hashAlgo,
                hash_value: calculatedHash,
            }
        });

        return NextResponse.json({
            success: true,
            data: {
                xml_url: xmlUrl,
                file_size: Buffer.from(xmlContent).length,
                guide_count: guides.length,
                status: finalStatus,
                validation: validationResult,
                hash_algorithm: hashAlgo,
                hash_value: calculatedHash,
                generated_at: nowIso,
            },
            message: validationResult.valid
                ? 'XML gerado e validado com sucesso'
                : `XML gerado com ${validationResult.errors.length} erro(s) de validação`,
        });

    } catch (error: any) {
        request.log.error('tiss/batches/[id]/generate-xml', { error: error instanceof Error ? error.message : String(error) })
        console.error('[TISS] Erro ao gerar XML do lote:', error);
        return NextResponse.json(
            { success: false, error: 'Erro interno do servidor' },
            { status: 500 }
        );
    }
})

/**
 * GET /api/tiss/batches/[id]/generate-xml
 * Download do XML já gerado
 */
export const GET = withAxiom(async (request: AxiomRequest, { params }: { params: Promise<{ id: string }> }) => {
    const guard = await requireTissAction(request, 'lote.baixar_xml');
    if (!guard.authorized) {
        return guard.response;
    }
    try {
        const { id: batch_id } = await params;
        const supabase = await createClient();

        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json(
                { success: false, error: 'Não autenticado' },
                { status: 401 }
            );
        }

        const { data: profile } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single();

        if (!['CLINIC_ADMIN', 'SUPER_ADMIN', 'FINANCIAL'].includes((profile as any)?.role)) {
            return NextResponse.json({ success: false, error: 'Sem permissao para baixar XML de lote' }, { status: 403 });
        }

        if (!profile?.clinic_id) {
            return NextResponse.json(
                { success: false, error: 'Clínica não encontrada' },
                { status: 403 }
            );
        }

        const { data: batch } = await supabase
            .from('tiss_batches')
            .select('batch_number, xml_file_url, xml_content, hash_algorithm, hash_value')
            .eq('id', batch_id)
            .eq('clinic_id', profile.clinic_id)
            .single();

        if (!batch) {
            return NextResponse.json(
                { success: false, error: 'Lote não encontrado' },
                { status: 404 }
            );
        }

        if (!batch.xml_file_url && !batch.xml_content) {
            return NextResponse.json(
                { success: false, error: 'XML ainda não foi gerado para este lote' },
                { status: 400 }
            );
        }

        // Auditoria obrigatória do download de XML TISS
        await supabase.from('audit_logs').insert({
            user_id: user.id,
            action: 'TISS_XML_DOWNLOAD',
            entity_type: 'tiss_batch',
            entity_id: batch_id,
            metadata: {
                batch_number: batch.batch_number,
                downloaded_at: new Date().toISOString(),
                hash_value: batch.hash_value || null,
            }
        });

        // Se solicitou formato URL ou JSON com signed URL
        const filePath = `tiss-batches/${profile.clinic_id}/${batch.batch_number}.xml`;
        const { data: signedData } = await supabase.storage
            .from('documents')
            .createSignedUrl(filePath, 60);

        if (request.nextUrl.searchParams.get('format') === 'url') {
            return NextResponse.json({
                success: true,
                download_url: signedData?.signedUrl || null,
                expires_in: 60,
            });
        }

        // Se tiver xml_content direto, retorna inline com headers de hash e disposition attachment
        if (batch.xml_content) {
            return new NextResponse(batch.xml_content, {
                status: 200,
                headers: {
                    'Content-Type': 'application/xml',
                    'Content-Disposition': `attachment; filename="${batch.batch_number}.xml"`,
                    'x-tiss-hash-algorithm': batch.hash_algorithm || 'LEGACY_SHA256_JSON',
                    'x-tiss-hash-value': batch.hash_value || '',
                },
            });
        }

        // Fallback: redireciona para link assinado de curta duração (60s), nunca link público
        if (signedData?.signedUrl) {
            return NextResponse.redirect(signedData.signedUrl);
        }

        return NextResponse.json(
            { success: false, error: 'Arquivo XML não localizado no storage privado' },
            { status: 404 }
        );

    } catch (error: any) {
        request.log.error('tiss/batches/[id]/generate-xml', { error: error instanceof Error ? error.message : String(error) })
        console.error('[TISS] Erro ao buscar XML:', error);
        return NextResponse.json(
            { success: false, error: 'Erro interno do servidor' },
            { status: 500 }
        );
    }
})
