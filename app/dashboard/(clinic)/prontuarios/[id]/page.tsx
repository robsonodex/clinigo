'use client'

import React, { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/hooks/use-auth'
import { useToast } from '@/components/ui/use-toast'
import { 
    Loader2, 
    ArrowLeft, 
    Save, 
    Printer, 
    FileText,
    Brain,
    ActivitySquare,
    Stethoscope,
    Trash2,
    History,
    AlertCircle,
    Paperclip,
    PenLine
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Slider } from '@/components/ui/slider'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetDescription } from '@/components/ui/sheet'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { SignDocumentModal } from '@/components/pep/SignDocumentModal'
import { SignatureBadge } from '@/components/pep/SignatureBadge'
import { useAuth as useAuthContext } from '@/lib/hooks/use-auth'
import {
    WorldSensoryEvolutionForm,
    WorldSensoryData,
    initialWorldSensoryData
} from '@/components/medical-records/WorldSensoryEvolutionForm'
import { extractClinicalModulesFromTheme } from '@/lib/utils/clinic-clinical-modules'
import { EvolutionAiStructurer } from '@/components/ai/EvolutionAiStructurer'

// html2pdf import handle
const generatePDF = async (element: HTMLElement, filename: string) => {
    const html2pdf = (await import('html2pdf.js')).default;
    const opt = {
        margin:       10,
        filename:     filename,
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2, useCORS: true },
        jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };
    html2pdf().set(opt).from(element).save();
}

const PROFESSIONS = [
    { id: 'MEDICO', label: 'Médico', icon: Stethoscope },
    { id: 'PSICOLOGO', label: 'Psicologia', icon: Brain },
    { id: 'TERAPEUTA', label: 'Terapia / Funcional', icon: ActivitySquare },
]

export default function ProntuarioPage({ params }: { params: Promise<{ id: string }> }) {
    const { id: appointmentId } = React.use(params)
    const { toast } = useToast()
    const router = useRouter()
    const { supabase, user, profile } = useAuth()

    const printableRef = useRef<HTMLDivElement>(null)

    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [isUnlockingManual, setIsUnlockingManual] = useState(false)
    const [isGeneratingPDF, setIsGeneratingPDF] = useState(false)
    const [isLocked, setIsLocked] = useState(false)
    const [showSignModal, setShowSignModal] = useState(false)
    const [signatureData, setSignatureData] = useState<any>(null)
    const [pendingSign, setPendingSign] = useState(false)

    // Context Data
    const [appointment, setAppointment] = useState<any>(null)
    const [patient, setPatient] = useState<any>(null)
    const [clinic, setClinic] = useState<any>(null)
    const [doctor, setDoctor] = useState<any>(null)
    
    // Historico Rápido
    const [lastRecord, setLastRecord] = useState<any>(null)

    const [recordId, setRecordId] = useState<string | null>(null)
    const [professionType, setProfessionType] = useState('MEDICO')
    const [hasPsicomotricidade, setHasPsicomotricidade] = useState(false)
    const [hasWorldSensoryEvolution, setHasWorldSensoryEvolution] = useState(false)
    const [worldSensoryData, setWorldSensoryData] = useState<WorldSensoryData>(initialWorldSensoryData)
    const [sessionStatus, setSessionStatus] = useState<string>('Presente')
    const [sessionStatusNotes, setSessionStatusNotes] = useState<string>('')
    const [digitalSignatureUrl, setDigitalSignatureUrl] = useState<string | null>(null)
    const [digitalSignatureMeta, setDigitalSignatureMeta] = useState<any>(null)

    const isWorldSensoryClinic = Boolean(
        appointment?.clinic_id === '4c13e586-5390-4393-a180-2c9dd7ed81c7' ||
        appointment?.clinic_id === '0c9ccb05-8530-4f8d-8d64-dd3eb6614e30' ||
        clinic?.slug === 'worldsensory' ||
        /world\s*sensory/i.test(clinic?.name || '')
    )

    // Open sign modal after save completes and recordId is set
    React.useEffect(() => {
        if (pendingSign && recordId && !isSaving) {
            setPendingSign(false)
            setShowSignModal(true)
        }
    }, [pendingSign, recordId, isSaving])

    const [formData, setFormData] = useState({
        // == GERAL / MÉDICO ==
        chief_complaint: '',
        history_present_illness: '',
        physical_exam: '',
        diagnosis_text: '', // CID-10
        treatment_plan: '', // Receituário Digital/Conduta
        
        // Sinais vitais / Seguranca
        weight: '',
        height: '',
        blood_pressure: '',
        heart_rate: '',
        temperature: '',
        oxygen_saturation: '',
        allergies: '',
        family_history: '',
        
        // == PSICOLOGIA ==
        demanda: '',
        avaliacao_comportamental: '',
        testes_aplicados: '',
        evolucao_psicologica: '',
        fatores_risco: '',
        foco_terapeutico: '',
        contrato_frequencia: '',
        // Estado mental checks
        estado_mental_humor: '',
        estado_mental_orientacao: '',
        estado_mental_memoria: '',
        estado_mental_sensopercepcao: '',

        // == TERAPIA / TO / FISIO ==
        evolucao_funcional: '',
        atividades_realizadas: '',
        barreiras: '',
        plano_casa: '',
        objetivos_sessao: '', // SMART
        nivel_independencia: '',
        participacao_acompanhante: ''
    })

    const [escalaDor, setEscalaDor] = useState<number[]>([0])
    const [hasFaceBiometrics, setHasFaceBiometrics] = useState<boolean>(false)

    useEffect(() => {
        if (appointmentId) {
            loadInitialData()
        }
    }, [appointmentId])

    const loadInitialData = async () => {
        setIsLoading(true)
        try {
            // 1. Fetch Appointment Context
            const { data: appt, error: apptError } = await supabase
                .from('appointments')
                .select(`id, status, appointment_date, appointment_time, checked_in_at, checkin_confirmed_at, checkin_method, manual_checkin_unlocked_at, clinic_id, doctor_id, patient_id, session_status, session_status_notes, digital_signature_url, digital_signature_date, digital_signature_hash, digital_signature_signer, digital_signature_at, digital_signature_by, doctor_checkin_method, verification_level`)
                .eq('id', appointmentId)
                .single()

            if (apptError || !appt) throw new Error('Agendamento não encontrado')
            setAppointment(appt)

            if (appt.session_status) {
                setSessionStatus(appt.session_status)
            }
            if (appt.session_status_notes) {
                setSessionStatusNotes(appt.session_status_notes)
            }
            if (appt.digital_signature_url) {
                setDigitalSignatureUrl(appt.digital_signature_url)
                setIsLocked(true)
                setSignatureData({
                    signerName: appt.digital_signature_signer || 'Profissional',
                    signedAt: appt.digital_signature_date || appt.digital_signature_at,
                    hash: appt.digital_signature_hash,
                    signatureImageUrl: appt.digital_signature_url,
                })
            }

            // 2. Fetch Patient, Clinic, Doctor e Biometria Facial Cadastrada
            const [patientRes, clinicRes, doctorRes, faceBioRes] = await Promise.all([
                appt.patient_id ? supabase.from('patients').select('*').eq('id', appt.patient_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
                appt.clinic_id ? supabase.from('clinics').select('id, name, slug, logo_url, theme, professional_label, council_label').eq('id', appt.clinic_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
                appt.doctor_id ? supabase.from('doctors').select('id, user:users(full_name), specialty, crm, crm_state, council_name').eq('id', appt.doctor_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
                appt.patient_id && appt.clinic_id ? supabase.from('patient_face_biometrics').select('id').eq('patient_id', appt.patient_id).eq('clinic_id', appt.clinic_id).limit(1).maybeSingle() : Promise.resolve({ data: null, error: null })
            ])

            if (patientRes.data) setPatient(patientRes.data)
            if (clinicRes.data) setClinic(clinicRes.data)
            if (doctorRes.data) setDoctor(doctorRes.data)

            const patientHasFaceBio = Boolean(faceBioRes?.data)
            setHasFaceBiometrics(patientHasFaceBio)

            const clinicModules = extractClinicalModulesFromTheme(clinicRes.data?.theme, appt.clinic_id)

            // Verifica se módulo Psicomotricidade está ativo na clínica (configuração ou clinica_modulos)
            if (clinicModules.sessionPlansEnabled && clinicModules.sessionPlanSpecialties.includes('psicomotricidade')) {
                setHasPsicomotricidade(true)
            } else {
                try {
                    const { data: modData } = await supabase
                        .from('clinica_modulos')
                        .select('ativo')
                        .eq('clinica_id', appt.clinic_id)
                        .eq('modulo_id', 'psicomotricidade_sensory')
                        .maybeSingle()
                    if (modData?.ativo) {
                        setHasPsicomotricidade(true)
                    }
                } catch (e) {
                    console.error('Error checking psicomotricidade module:', e)
                }
            }

            // Verifica se o modelo Evolução Terapêutica Estruturada (7 Seções) é o padrão da clínica
            let wsActive = clinicModules.structuredEvolutionDefault

            if (!clinicRes.data?.theme?.clinical_modules) {
                try {
                    const { data: wsModData } = await supabase
                        .from('clinica_modulos')
                        .select('ativo')
                        .eq('clinica_id', appt.clinic_id)
                        .eq('modulo_id', 'evolucao_world_sensory')
                        .maybeSingle()
                    if (wsModData?.ativo !== undefined) {
                        wsActive = wsModData.ativo
                    }
                } catch (e) {
                    console.error('Error checking structured evolution module:', e)
                }
            }

            if (wsActive) {
                setHasWorldSensoryEvolution(true)
                setProfessionType('TERAPEUTA')
            }

            // Verifica bloqueio de 48h (fichas estruturadas ativas permitem evolução de sessões pendentes antes da assinatura)
            if (!wsActive) {
                let referenceTime = new Date().getTime()
                if (appt.checked_in_at) {
                    referenceTime = new Date(appt.checked_in_at).getTime()
                } else if (appt.appointment_date) {
                    referenceTime = new Date(`${appt.appointment_date}T${appt.appointment_time || '00:00:00'}`).getTime()
                }
                const hoursDiff = (new Date().getTime() - referenceTime) / (1000 * 60 * 60)
                if (hoursDiff > 48) {
                    setIsLocked(true)
                }
            }

            // Detecta se perfil ou clínica é de Terapia
            const clinicInfo = clinicRes.data
            const doctorInfo = doctorRes.data
            const isTherapist = clinicInfo?.professional_label === 'Terapeuta' ||
                /terap|ocupacional|fono|psicomotr|fisiot/i.test(doctorInfo?.specialty || '')

            // 3. Fetch Last Record (Historico)
            const { data: previousRecord } = await supabase
                .from('medical_records')
                .select('*')
                .eq('patient_id', appt.patient_id)
                .neq('appointment_id', appt.id) // excluding current
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle()
                
            if (previousRecord) setLastRecord(previousRecord)

            // 4. Fetch This Medical Record (if any)
            const { data: record } = await supabase
                .from('medical_records')
                .select('*')
                .eq('appointment_id', appt.id)
                .maybeSingle()

            if (record) {
                setRecordId(record.id)
                
                let customData: any = {}
                try {
                    if (record.follow_up_instructions) {
                        customData = JSON.parse(record.follow_up_instructions)
                    }
                } catch(e) {}
                
                if (customData.professionType) {
                    setProfessionType(customData.professionType)
                } else if (isTherapist) {
                    setProfessionType('TERAPEUTA')
                }

                if (customData.escala_dor !== undefined) {
                    setEscalaDor([Number(customData.escala_dor)])
                }

                if (customData.worldSensoryData) {
                    setWorldSensoryData(customData.worldSensoryData)
                } else if (record.chief_complaint || record.history_present_illness) {
                    setWorldSensoryData({
                        ...initialWorldSensoryData,
                        objetivo_sessao: record.chief_complaint || '',
                        procedimentos_realizados: record.history_present_illness || '',
                        conduta: record.treatment_plan || ''
                    })
                }

                setFormData({
                    chief_complaint: record.chief_complaint || '',
                    history_present_illness: record.history_present_illness || '',
                    physical_exam: record.physical_exam || record.physical_examination || '',
                    treatment_plan: record.treatment_plan || record.prescription || '',
                    
                    diagnosis_text: customData.diagnosis_text || '',
                    weight: customData.weight || '',
                    height: customData.height || '',
                    blood_pressure: customData.blood_pressure || '',
                    heart_rate: customData.heart_rate || '',
                    temperature: customData.temperature || '',
                    oxygen_saturation: customData.oxygen_saturation || '',
                    allergies: customData.allergies || '',
                    family_history: customData.family_history || '',
                    
                    demanda: customData.demanda || '',
                    avaliacao_comportamental: customData.avaliacao_comportamental || '',
                    testes_aplicados: customData.testes_aplicados || '',
                    evolucao_psicologica: customData.evolucao_psicologica || '',
                    fatores_risco: customData.fatores_risco || '',
                    foco_terapeutico: customData.foco_terapeutico || '',
                    contrato_frequencia: customData.contrato_frequencia || '',
                    estado_mental_humor: customData.estado_mental_humor || '',
                    estado_mental_orientacao: customData.estado_mental_orientacao || '',
                    estado_mental_memoria: customData.estado_mental_memoria || '',
                    estado_mental_sensopercepcao: customData.estado_mental_sensopercepcao || '',

                    evolucao_funcional: customData.evolucao_funcional || '',
                    atividades_realizadas: customData.atividades_realizadas || '',
                    barreiras: customData.barreiras || '',
                    plano_casa: customData.plano_casa || '',
                    objetivos_sessao: customData.objetivos_sessao || '',
                    nivel_independencia: customData.nivel_independencia || '',
                    participacao_acompanhante: customData.participacao_acompanhante || ''
                })

                // Load signature data if signed
                if (record.signed_at) {
                    setIsLocked(true)
                    // Fetch signature details
                    try {
                        const sigRes = await fetch(`/api/pep/sign/verify?record_id=${record.id}`)
                        const sigData = await sigRes.json()
                        if (sigData.signer_name) {
                            setSignatureData({
                                signerName: sigData.signer_name,
                                crm: sigData.crm,
                                crmState: sigData.crm_state,
                                signedAt: sigData.signed_at,
                                signedPdfUrl: '', // Will be resolved from storage
                            })
                        }
                    } catch (e) {
                        // Even if fetch fails, we know it's signed from signed_at
                        setSignatureData({
                            signerName: 'Médico',
                            crm: '',
                            crmState: '',
                            signedAt: record.signed_at,
                        })
                    }
                }
            }

        } catch (error: any) {
            console.error('Error fetching data:', error)
            toast({
                title: 'Erro ao carregar',
                description: error.message || 'Não foi possível carregar os dados.',
                variant: 'destructive'
            })
        } finally {
            setIsLoading(false)
        }
    }

    const handleChange = (field: keyof typeof formData, value: string) => {
        if (isLocked) {
             toast({ title: 'Bloqueado', description: 'O prazo de 48h para evolução expirou.', variant: 'destructive'})
             return
        }
        setFormData(prev => ({ ...prev, [field]: value }))
    }

    const isAdminOrCoordinator = Boolean(
        profile?.role === 'CLINIC_ADMIN' ||
        profile?.role === 'SUPER_ADMIN' ||
        profile?.is_coordinator === true
    )

    const handleToggleManualUnlock = async () => {
        if (!appointment?.id) return
        setIsUnlockingManual(true)
        try {
            const isCurrentlyUnlocked = Boolean(appointment.manual_checkin_unlocked_at)
            const method = isCurrentlyUnlocked ? 'DELETE' : 'POST'
            const res = await fetch(`/api/appointments/${appointment.id}/unlock-manual`, { method })
            const json = await res.json()
            if (res.ok && json.success) {
                const updatedUnlockedAt = isCurrentlyUnlocked ? null : (json.data?.manual_checkin_unlocked_at || new Date().toISOString())
                setAppointment((prev: any) => ({
                    ...prev,
                    manual_checkin_unlocked_at: updatedUnlockedAt
                }))
                toast({
                    title: isCurrentlyUnlocked ? 'Bloqueio Reativado' : 'Atendimento Autorizado',
                    description: isCurrentlyUnlocked 
                        ? 'A exigência de biometria facial foi restabelecida para este atendimento.' 
                        : 'Atendimento autorizado para evolução sem biometria (Home Care / Exceção).',
                })
            } else {
                toast({
                    title: 'Ação não permitida',
                    description: json.error || 'Apenas a administração ou coordenação pode autorizar este atendimento.',
                    variant: 'destructive'
                })
            }
        } catch (err: any) {
            toast({
                title: 'Erro de Comunicação',
                description: err.message || 'Falha ao conectar ao servidor.',
                variant: 'destructive'
            })
        } finally {
            setIsUnlockingManual(false)
        }
    }

    const handleSave = async (): Promise<boolean> => {
        if (isLocked) {
            toast({ title: 'Bloqueado', description: 'O prazo de 48h para evolução expirou. Não é mais possível alterar este registro.', variant: 'destructive' })
            return false
        }
        if (!appointment || !patient) return false

        // Validação de Biometria Facial: profissional só evolui atendimento presencial/reposição com biometria confirmada ou desbloqueio autorizado pela gestão (Home Care)
        const isBiometricsValidated = Boolean(
            appointment?.verification_level === 'FACIAL_DOCTOR' ||
            appointment?.verification_level === 'DOUBLE_VERIFIED' ||
            appointment?.checkin_method === 'facial' ||
            appointment?.doctor_checkin_method === 'FACIAL_DOCTOR' ||
            appointment?.checkin_confirmed_at ||
            appointment?.checked_in_at ||
            appointment?.manual_checkin_unlocked_at ||
            hasFaceBiometrics
        )
        const isPresenceSession = sessionStatus === 'Presente' || sessionStatus === 'Reposição'
        if (isPresenceSession && !isBiometricsValidated) {
            toast({
                title: 'Bloqueio Biométrico',
                description: 'A evolução clínica só pode ser salva após a confirmação da biometria facial do paciente na recepção/totem (ou desbloqueio autorizado pela administração para atendimentos Home Care).',
                variant: 'destructive'
            })
            return false
        }

        setIsSaving(true)
        try {
            const customDataPayload = JSON.stringify({
                professionType,
                hasWorldSensoryEvolution,
                worldSensoryData: hasWorldSensoryEvolution ? worldSensoryData : undefined,
                templateVersion: hasWorldSensoryEvolution ? 'world_sensory_v1' : undefined,
                escala_dor: escalaDor[0],
                // Médico
                diagnosis_text: formData.diagnosis_text,
                weight: formData.weight,
                height: formData.height,
                blood_pressure: formData.blood_pressure,
                heart_rate: formData.heart_rate,
                temperature: formData.temperature,
                oxygen_saturation: formData.oxygen_saturation,
                allergies: formData.allergies,
                family_history: formData.family_history,
                // Psi
                demanda: formData.demanda,
                avaliacao_comportamental: formData.avaliacao_comportamental,
                testes_aplicados: formData.testes_aplicados,
                evolucao_psicologica: formData.evolucao_psicologica,
                fatores_risco: formData.fatores_risco,
                foco_terapeutico: formData.foco_terapeutico,
                contrato_frequencia: formData.contrato_frequencia,
                estado_mental_humor: formData.estado_mental_humor,
                estado_mental_orientacao: formData.estado_mental_orientacao,
                estado_mental_memoria: formData.estado_mental_memoria,
                estado_mental_sensopercepcao: formData.estado_mental_sensopercepcao,
                // Fisio/TO
                evolucao_funcional: formData.evolucao_funcional,
                atividades_realizadas: formData.atividades_realizadas,
                barreiras: formData.barreiras,
                plano_casa: formData.plano_casa,
                objetivos_sessao: formData.objetivos_sessao,
                nivel_independencia: formData.nivel_independencia,
                participacao_acompanhante: formData.participacao_acompanhante,
            })

            const targetPatientId = patient?.id || appointment.patient_id
            if (!targetPatientId) {
                throw new Error('Paciente não identificado para vincular ao prontuário.')
            }

            const payload = {
                clinic_id: appointment.clinic_id,
                appointment_id: appointment.id,
                patient_id: targetPatientId,
                doctor_id: appointment.doctor_id,
                chief_complaint: hasWorldSensoryEvolution ? (worldSensoryData.objetivo_sessao || '') : formData.chief_complaint,
                history_present_illness: hasWorldSensoryEvolution ? (worldSensoryData.procedimentos_realizados || '') : formData.history_present_illness,
                physical_exam: hasWorldSensoryEvolution
                    ? `RESPOSTA:\nDesempenho: ${worldSensoryData.desempenho_observado}\nNivel Ajuda: ${worldSensoryData.nivel_ajuda_necessario}\n\nINTERPRETACAO:\nIndicadores: ${worldSensoryData.interpretacao_dados_indicam}\nComparacao: ${worldSensoryData.interpretacao_comparacao_anteriores}`
                    : formData.physical_exam,
                treatment_plan: hasWorldSensoryEvolution
                    ? `CONDUTA:\n${worldSensoryData.conduta}\n\nINTERCORRENCIAS:\n${worldSensoryData.intercorrencias}\n\nORIENTACOES:\n${worldSensoryData.orientacoes_contato_familia}`
                    : formData.treatment_plan,
                follow_up_instructions: customDataPayload,
                updated_at: new Date().toISOString()
            }

            let savedRecord
            if (recordId) {
                const { data, error } = await supabase.from('medical_records').update(payload).eq('id', recordId).select().single()
                if (error) throw error
                savedRecord = data
            } else {
                const { data, error } = await supabase.from('medical_records').insert(payload).select().single()
                if (error) throw error
                savedRecord = data
                setRecordId(savedRecord.id)
            }

            // Atualiza status do atendimento na tabela appointments
            // Regra CliniGo: 'Presente' e 'Reposição' são faturáveis
            const isFaturavel = sessionStatus === 'Presente' || sessionStatus === 'Reposição';
            const appointmentUpdatePayload: any = {
                session_status: sessionStatus,
                session_status_notes: sessionStatusNotes,
                no_show: !isFaturavel && (sessionStatus === 'Falta injustificada' || sessionStatus === 'Falta justificada'),
                updated_at: new Date().toISOString()
            }
            if (appointment.status === 'CONFIRMED' || appointment.status === 'PENDING') {
                appointmentUpdatePayload.status = 'IN_PROGRESS'
            }

            await supabase.from('appointments').update(appointmentUpdatePayload).eq('id', appointment.id);

            toast({ title: 'Sucesso', description: 'Prontuário estruturado com sucesso!' })
            return true
        } catch (error: any) {
            console.error('Error saving record:', error)
            toast({ title: 'Erro ao salvar', description: error.message, variant: 'destructive'})
            return false
        } finally {
            setIsSaving(false)
        }
    }

    const handleSaveDigitalSignature = async (dataUrl: string, meta: { signerName: string; councilNumber: string; signedAt: string; hash: string }) => {
        try {
            setIsSaving(true)
            const savedOk = await handleSave()
            if (!savedOk) {
                return
            }

            const { error } = await supabase.from('appointments').update({
                digital_signature_url: dataUrl,
                digital_signature_date: meta.signedAt,
                digital_signature_at: meta.signedAt,
                digital_signature_hash: meta.hash,
                digital_signature_signer: meta.signerName,
                digital_signature_by: user?.id || appointment?.doctor?.user_id || null,
                status: 'COMPLETED',
                completed_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            }).eq('id', appointment.id)

            if (error) throw error

            setDigitalSignatureUrl(dataUrl)
            setDigitalSignatureMeta(meta)
            setIsLocked(true)
            setSignatureData({
                signerName: meta.signerName,
                councilNumber: meta.councilNumber,
                signedAt: meta.signedAt,
                signatureImageUrl: dataUrl,
                hash: meta.hash
            })
            toast({ title: 'Assinatura Registrada', description: 'Evolução assinada digitalmente com integridade garantida.' })
        } catch (e: any) {
            toast({ title: 'Erro ao assinar', description: e.message || 'Falha ao salvar assinatura digital', variant: 'destructive' })
            throw e
        } finally {
            setIsSaving(false)
        }
    }

    const handleGeneratePDF = async () => {
        if (!printableRef.current) return
        setIsGeneratingPDF(true)
        try {
            await handleSave()
            const filename = `Prontuario_${patient?.full_name?.replace(/\s+/g, '_') || 'Paciente'}_${format(new Date(), 'ddMMyyyy')}.pdf`
            await generatePDF(printableRef.current, filename)
            toast({ title: 'PDF Gerado', description: 'O download foi iniciado na sua máquina.' })
        } catch (error: any) {
            toast({ title: 'Erro ao gerar PDF', description: 'Falha ao processar o arquivo.', variant: 'destructive' })
        } finally {
            setIsGeneratingPDF(false)
        }
    }

    const calculateIMC = () => {
        if (!formData.weight || !formData.height) return '--'
        const w = parseFloat(formData.weight.replace(',', '.'))
        const h = parseFloat(formData.height.replace(',', '.'))
        if (w > 0 && h > 0) return (w / (h * h)).toFixed(1)
        return '--'
    }

    // Snippets / Atalhos
    const insertAnamneseTemplate = () => {
        handleChange('history_present_illness', 'O paciente relata que [descrever sintomas] iniciou há [tempo], de forma [aguda/insidiosa]. Avaliou fatores de melhora/piora como [xxx]. Nega irradiação.\n\nSintomas associados: Nega febre, nega náuseas.')
        handleChange('physical_exam', 'Paciente Lúcido, Orientado no Tempo e Espaço (LOTE). Eupneico, acianótico, anictérico.\nACV: RCR, em 2T, BNT, sem sopros.\nAR: MV+, bilateralmente, sem RA.\nABD: Plano, flácido, indolor à palpação, RHA+. \nEXT: Sem edemas.')
    }

    const insertTerapiaTemplate = () => {
        const template = `* Data e horário do atendimento: \n* Objetivo terapêutico: \n* Estratégias/intervenções utilizadas: \n* Desempenho do paciente: \n* Intercorrências: \n* Orientações aos responsáveis: `
        if (professionType === 'PSICOLOGO') {
            handleChange('evolucao_psicologica', template)
        } else if (professionType === 'TERAPEUTA') {
            handleChange('atividades_realizadas', template)
        } else {
             handleChange('history_present_illness', template)
        }
    }
    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-full min-h-[400px]">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
        )
    }

    return (
        <div className="space-y-5 max-w-[1400px] mx-auto px-1 sm:px-4 py-2 pb-12">

            {/* Cabeçalho Editorial — Mesma altura (36px), mesmos cantos (8px), título em 1 linha */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 border-b border-border">
                <div className="flex items-center gap-2.5 min-w-0">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => router.back()}
                        className="h-9 min-h-[44px] sm:min-h-[36px] px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground border-border bg-card shadow-none shrink-0"
                    >
                        <ArrowLeft className="w-3.5 h-3.5 mr-1" />
                        Voltar
                    </Button>
                    <div className="min-w-0">
                        <h1 className="text-lg sm:text-xl font-semibold text-foreground tracking-tight whitespace-nowrap leading-tight">
                            Prontuário Clínico
                        </h1>
                        {patient?.full_name && (
                            <p className="text-xs text-muted-foreground truncate mt-0.5">
                                {patient.full_name}
                                {doctor?.specialty ? ` · ${doctor.specialty}` : ''}
                            </p>
                        )}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {/* Botão de Histórico */}
                    {lastRecord && (
                        <Sheet>
                            <SheetTrigger asChild>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-9 min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium border-border bg-card text-foreground hover:bg-muted shadow-none whitespace-nowrap"
                                >
                                    <History className="w-3.5 h-3.5 mr-1.5 text-muted-foreground shrink-0" />
                                    Histórico Rápido
                                </Button>
                            </SheetTrigger>
                            <SheetContent className="sm:max-w-[450px] overflow-y-auto w-full">
                                <SheetHeader>
                                    <SheetTitle>Última Consulta</SheetTitle>
                                    <SheetDescription>
                                        Criado em {format(new Date(lastRecord.created_at), 'dd/MM/yyyy HH:mm')}
                                    </SheetDescription>
                                </SheetHeader>
                                <div className="mt-6 space-y-4 text-sm text-foreground/85">
                                    {lastRecord.chief_complaint && (
                                        <div><StrongLabel>Queixa:</StrongLabel> {lastRecord.chief_complaint}</div>
                                    )}
                                    {lastRecord.history_present_illness && (
                                        <div><StrongLabel>Evolução (HDA):</StrongLabel> {lastRecord.history_present_illness}</div>
                                    )}
                                    {lastRecord.treatment_plan && (
                                        <div><StrongLabel>Conduta:</StrongLabel> {lastRecord.treatment_plan}</div>
                                    )}
                                    <Button variant="outline" className="w-full mt-4 h-9 text-xs font-medium" onClick={() => router.push(`/dashboard/prontuarios/${lastRecord.appointment_id || lastRecord.id}`)}>
                                        Visualizar Prontuário Completo
                                    </Button>
                                </div>
                            </SheetContent>
                        </Sheet>
                    )}

                    {hasPsicomotricidade && patient?.id && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-9 min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium border-border bg-card text-foreground hover:bg-accent hover:text-accent-foreground hover:border-primary/30 shadow-none whitespace-nowrap"
                            onClick={() => router.push(`/dashboard/pacientes/${patient.id}/psicomotricidade`)}
                        >
                            <ActivitySquare className="w-3.5 h-3.5 mr-1.5 text-primary shrink-0" />
                            Psicomotricidade
                        </Button>
                    )}

                    {/* Seletor de Modelo de Prontuário — mesma altura 36px e canto 8px */}
                    <Select
                        value={hasWorldSensoryEvolution ? 'WORLD_SENSORY' : professionType}
                        onValueChange={(val) => {
                            if (val === 'WORLD_SENSORY') {
                                setHasWorldSensoryEvolution(true)
                                setProfessionType('TERAPEUTA')
                            } else {
                                setHasWorldSensoryEvolution(false)
                                setProfessionType(val)
                            }
                        }}
                    >
                        <SelectTrigger
                            id="prof-selector"
                            aria-label="Modelo de prontuário"
                            className="h-9 min-h-[44px] sm:min-h-[36px] w-full sm:w-[270px] rounded-md border border-input bg-card px-3 text-xs font-medium text-foreground shadow-none"
                        >
                            <SelectValue placeholder="Modelo de evolução" />
                        </SelectTrigger>
                        <SelectContent align="end">
                            <SelectItem value="WORLD_SENSORY" className="text-xs">
                                <div className="flex items-center gap-2">
                                    <ActivitySquare className="w-3.5 h-3.5 text-primary shrink-0" />
                                    <span className="font-medium text-foreground">
                                        Evolução Estruturada (7 Seções)
                                    </span>
                                </div>
                            </SelectItem>
                            <SelectItem value="MEDICO" className="text-xs">
                                <div className="flex items-center gap-2">
                                    <Stethoscope className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                    <span>Médico / Geral</span>
                                </div>
                            </SelectItem>
                            <SelectItem value="PSICOLOGO" className="text-xs">
                                <div className="flex items-center gap-2">
                                    <Brain className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                    <span>Psicologia</span>
                                </div>
                            </SelectItem>
                            <SelectItem value="TERAPEUTA" className="text-xs">
                                <div className="flex items-center gap-2">
                                    <ActivitySquare className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                    <span>Terapia Tradicional</span>
                                </div>
                            </SelectItem>
                        </SelectContent>
                    </Select>

                    {!hasWorldSensoryEvolution && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleGeneratePDF}
                            disabled={isGeneratingPDF}
                            className="h-9 min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium shadow-none whitespace-nowrap"
                        >
                            {isGeneratingPDF ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Printer className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />}
                            Imprimir
                        </Button>
                    )}
                </div>
            </div>

            {hasWorldSensoryEvolution ? (
                <div className="space-y-4">
                    {!isLocked && (
                        <div className="print:hidden">
                            <EvolutionAiStructurer
                                patientId={patient?.id}
                                patientName={patient?.full_name}
                                specialty={doctor?.specialty || 'Terapia Multidisciplinar'}
                                defaultFormat="TERAPEUTICA"
                                disabled={isLocked}
                                currentRawText={[
                                    worldSensoryData.objetivo_sessao,
                                    worldSensoryData.procedimentos_realizados,
                                    worldSensoryData.desempenho_observado,
                                ]
                                    .filter(Boolean)
                                    .join('\n')}
                                onApplyText={(text, conduct) => {
                                    setWorldSensoryData((prev) => ({
                                        ...prev,
                                        desempenho_observado: text,
                                        conduta: conduct && !prev.conduta ? conduct : prev.conduta,
                                    }))
                                }}
                            />
                        </div>
                    )}
                    <WorldSensoryEvolutionForm
                    data={worldSensoryData}
                    onChange={(field, value) => {
                        if (isLocked) {
                            toast({ title: 'Bloqueado', description: 'O prontuário assinado não pode ser alterado.', variant: 'destructive' })
                            return
                        }
                        setWorldSensoryData(prev => ({ ...prev, [field]: value }))
                    }}
                    onSave={handleSave}
                    onSign={() => {
                        if (!recordId) {
                            setPendingSign(true)
                            handleSave()
                        } else {
                            setShowSignModal(true)
                        }
                    }}
                    isSaving={isSaving}
                    isLocked={isLocked}
                    isSigned={!!signatureData || !!digitalSignatureUrl}
                    sessionStatus={sessionStatus}
                    onSessionStatusChange={setSessionStatus}
                    sessionStatusNotes={sessionStatusNotes}
                    onSessionStatusNotesChange={setSessionStatusNotes}
                    signatureImageUrl={digitalSignatureUrl}
                    onSaveDigitalSignature={handleSaveDigitalSignature}
                    signatureData={signatureData ? {
                        signerName: signatureData.signerName,
                        specialty: doctor?.specialty,
                        councilNumber: signatureData.crm ? `${doctor?.council_name || clinic?.council_label || 'Conselho'} - ${signatureData.crm}${signatureData.crmState ? `/${signatureData.crmState}` : ''}` : undefined,
                        signedAt: signatureData.signedAt,
                        signatureImageUrl: signatureData.signatureImageUrl || digitalSignatureUrl || undefined,
                        hash: signatureData.hash || digitalSignatureMeta?.hash || undefined
                    } : null}
                    doctor={{
                        name: doctor?.user?.full_name,
                        specialty: doctor?.specialty,
                        crm: doctor?.crm,
                        crm_state: doctor?.crm_state,
                        council_name: doctor?.council_name || clinic?.council_label
                    }}
                    patient={patient}
                    appointment={appointment}
                    clinicName={clinic?.name || 'Clínica'}
                    hasFaceBiometrics={hasFaceBiometrics}
                    canUnlockManual={isAdminOrCoordinator}
                    onToggleManualUnlock={handleToggleManualUnlock}
                    isUnlockingManual={isUnlockingManual}
                />
                </div>
            ) : (
                <>
                    {/* Este é o ref que será impresso/exportado para PDF */}
                    <div ref={printableRef} className="bg-white border rounded-lg shadow-sm overflow-hidden text-slate-800 printable-area relative">
                
                {/* Header (Visão Clinica) */}
                
                {isLocked && (
                    <div className="bg-red-50 p-4 border-b-2 border-red-200 text-red-800 flex items-center justify-center gap-2 print:hidden">
                        <AlertCircle className="w-5 h-5" />
                        <span className="font-semibold text-sm">Prontuário bloqueado para edição (Prazo de 48h expirado). Disponível apenas para visualização ou impressão.</span>
                    </div>
                )}
                
                <div className="p-8 border-b flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 print:border-b-2 print:border-black">
                    <div className="flex items-center gap-4">
                        {clinic?.logo_url ? (
                            <img src={clinic.logo_url} alt="Logo" className="w-auto h-16 object-contain" crossOrigin="anonymous" />
                        ) : (
                            <div className="w-16 h-16 bg-slate-200 flex items-center justify-center font-bold text-slate-400">LOGO</div>
                        )}
                        <div>
                            <h2 className="font-bold text-xl text-slate-900">{clinic?.name || 'Sistema Integrado'}</h2>
                            <p className="text-sm text-slate-500">
                                {professionType === 'TERAPEUTA' 
                                    ? (clinic?.professional_label || 'Terapeuta') 
                                    : (professionType === 'PSICOLOGO' 
                                        ? 'Psicologia' 
                                        : (clinic?.professional_label || 'Médico'))} - Evolução Clínica {doctor?.specialty ? `· ${doctor.specialty}` : ''}
                            </p>
                        </div>
                    </div>
                    
                    <div className="text-sm text-right space-y-1">
                        <p><span className="text-slate-500 mr-2">Paciente:</span> <span className="font-bold">{patient?.full_name}</span></p>
                        <p><span className="text-slate-500 mr-2">Identificação:</span> <span>{patient?.cpf}</span></p>
                        <p><span className="text-slate-500 mr-2">Data do Atendimento:</span> <span>{appointment?.appointment_date ? format(new Date(`${String(appointment.appointment_date).slice(0, 10)}T12:00:00`), 'dd/MM/yyyy') : format(new Date(), 'dd/MM/yyyy')}</span></p>
                    </div>
                </div>

                {/* FORMULÁRIO */}
                <div className="p-8">
                    
                    {/* Alertas de Alergia Global */}
                    {(professionType === 'MEDICO' || professionType === 'TERAPEUTA') && (
                        <div className="mb-6 space-y-2 p-4 bg-red-50 border border-red-200 rounded-md">
                            <Label className="text-red-700 font-bold flex items-center gap-2">
                                <AlertCircle className="w-4 h-4" /> Alergias Conhecidas (Medicamentos / Ocupacional)
                            </Label>
                            <Input 
                                className="border-red-300 focus-visible:ring-red-400 bg-white" 
                                placeholder="Descreva as alergias. Ex: Dipirona, Latex (Deixe em branco se nega alergias)" 
                                value={formData.allergies} 
                                onChange={e => handleChange('allergies', e.target.value)} 
                            />
                        </div>
                    )}

                    {/* Assistente CliniGo IA — Estruturador de Evolução + Check Anti-Glosa */}
                    {!isLocked && (
                        <div className="mb-6 print:hidden">
                            <EvolutionAiStructurer
                                patientId={patient?.id}
                                patientName={patient?.full_name}
                                specialty={doctor?.specialty || professionType}
                                defaultFormat={
                                    professionType === 'MEDICO'
                                        ? 'SOAP'
                                        : professionType === 'PSICOLOGO'
                                          ? 'PSICOLOGICA'
                                          : 'TERAPEUTICA'
                                }
                                disabled={isLocked}
                                currentRawText={
                                    professionType === 'MEDICO'
                                        ? [formData.chief_complaint, formData.history_present_illness]
                                              .filter(Boolean)
                                              .join('\n')
                                        : professionType === 'PSICOLOGO'
                                          ? [formData.foco_terapeutico, formData.evolucao_psicologica]
                                                .filter(Boolean)
                                                .join('\n')
                                          : [
                                                formData.objetivos_sessao,
                                                formData.atividades_realizadas,
                                                formData.evolucao_funcional,
                                            ]
                                                .filter(Boolean)
                                                .join('\n')
                                }
                                onApplyText={(text, conduct) => {
                                    if (professionType === 'MEDICO') {
                                        handleChange('history_present_illness', text)
                                        if (conduct && !formData.treatment_plan) {
                                            handleChange('treatment_plan', conduct)
                                        }
                                    } else if (professionType === 'PSICOLOGO') {
                                        handleChange('evolucao_psicologica', text)
                                    } else {
                                        handleChange('evolucao_funcional', text)
                                        if (conduct && !formData.plano_casa) {
                                            handleChange('plano_casa', conduct)
                                        }
                                    }
                                }}
                            />
                        </div>
                    )}

                    <div className="space-y-8">
                        
                        {/* ======================================================= */}
                        {/* MÉDICO */}
                        {/* ======================================================= */}
                        {professionType === 'MEDICO' && (
                            <>
                                {/* Sinais Vitais (Somente visual/médico) */}
                                <div className="space-y-3">
                                    <h3 className="font-bold text-sm uppercase text-slate-500 tracking-wide border-b pb-1">Sinais Vitais e Antropometria</h3>
                                    <div className="grid grid-cols-2 md:grid-cols-6 gap-4 p-4 bg-slate-50 border rounded-md hide-print-border">
                                        <div>
                                            <Label className="text-xs">Peso (kg)</Label>
                                            <Input placeholder="70" value={formData.weight} onChange={e => handleChange('weight', e.target.value)} />
                                        </div>
                                        <div>
                                            <Label className="text-xs">Altura (m)</Label>
                                            <Input placeholder="1.75" value={formData.height} onChange={e => handleChange('height', e.target.value)} />
                                        </div>
                                        <div className="flex flex-col justify-center">
                                            <Label className="text-xs text-slate-500">IMC Calculado</Label>
                                            <div className="font-bold text-lg text-primary">{calculateIMC()}</div>
                                        </div>
                                        <div>
                                            <Label className="text-xs">PA (mmHg)</Label>
                                            <Input placeholder="120/80" value={formData.blood_pressure} onChange={e => handleChange('blood_pressure', e.target.value)} />
                                        </div>
                                        <div>
                                            <Label className="text-xs">FC (bpm)</Label>
                                            <Input placeholder="80" value={formData.heart_rate} onChange={e => handleChange('heart_rate', e.target.value)} />
                                        </div>
                                        <div>
                                            <Label className="text-xs">O2 / Temp.</Label>
                                            <Input placeholder="98% / 36.5°" value={formData.temperature} onChange={e => handleChange('temperature', e.target.value)} />
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <div className="flex justify-between items-end">
                                        <h3 className="font-bold text-sm uppercase text-slate-500 tracking-wide border-b pb-1 flex-1">Anamnese e Evolução</h3>
                                        {/* Botão Atalho */}
                                        <Button variant="ghost" size="sm" onClick={insertAnamneseTemplate} className="print:hidden text-xs text-primary">Inserir Modelo Padrão</Button>
                                    </div>

                                    <div className="grid md:grid-cols-2 gap-6">
                                        <div className="space-y-2">
                                            <Label>Queixa Principal</Label>
                                            <Textarea className="min-h-[80px] print-friendly-textarea" value={formData.chief_complaint} onChange={(e) => handleChange('chief_complaint', e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Antecedentes Pessoais (Comorbidades/Cirurgias)</Label>
                                            <Textarea className="min-h-[80px] print-friendly-textarea" value={formData.family_history} onChange={(e) => handleChange('family_history', e.target.value)} />
                                        </div>
                                    </div>
                                    
                                    <div className="space-y-2">
                                        <Label>História da Doença Atual (HDA) / Evolução</Label>
                                        <Textarea className="min-h-[120px] print-friendly-textarea" value={formData.history_present_illness} onChange={(e) => handleChange('history_present_illness', e.target.value)} />
                                    </div>
                                    
                                    <div className="space-y-2">
                                        <Label>Exame Físico</Label>
                                        <Textarea className="min-h-[100px] print-friendly-textarea" value={formData.physical_exam} onChange={(e) => handleChange('physical_exam', e.target.value)} />
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <h3 className="font-bold text-sm uppercase text-slate-500 tracking-wide border-b pb-1 mt-6">Conclusão e Diagnóstico</h3>
                                    <div className="grid md:grid-cols-3 gap-6">
                                        <div className="md:col-span-1 space-y-2">
                                            <Label>CID-10 / Hipótese Diagnóstica</Label>
                                            <Input className="print-friendly-textarea" placeholder="Busca ou Código CID" value={formData.diagnosis_text} onChange={(e) => handleChange('diagnosis_text', e.target.value)} />
                                        </div>
                                        <div className="md:col-span-2 space-y-2">
                                            <Label className="flex items-center gap-2">Receita Médica / Prescrição Digital <FileText className="w-3 h-3 text-primary"/></Label>
                                            <Textarea className="min-h-[120px] print-friendly-textarea text-sm bg-card" placeholder="Insira a prescrição de medicamentos separadamente aqui..." value={formData.treatment_plan} onChange={(e) => handleChange('treatment_plan', e.target.value)} />
                                        </div>
                                    </div>
                                </div>
                            </>
                        )}


                        {/* ======================================================= */}
                        {/* PSICOLOGIA */}
                        {/* ======================================================= */}
                        {professionType === 'PSICOLOGO' && (
                            <>
                                <h3 className="font-bold text-sm uppercase text-slate-500 tracking-wide border-b pb-1">Segurança e Contrato</h3>
                                <div className="grid md:grid-cols-2 gap-6 p-4 bg-red-50 border rounded-md hide-print-border">
                                    <div className="space-y-2">
                                        <Label className="text-red-800 font-bold">Fatores de Risco (Extermínio / Violência)</Label>
                                        <Input className="bg-white" placeholder="Sinalizações críticas" value={formData.fatores_risco} onChange={(e) => handleChange('fatores_risco', e.target.value)} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-slate-800 font-bold">Registro de Frequência / Atrasos</Label>
                                        <Select value={formData.contrato_frequencia} onValueChange={(v) => handleChange('contrato_frequencia', v)}>
                                            <SelectTrigger className="bg-white"><SelectValue placeholder="Regular / Presente" /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="Presente - Regular">Presente - Regular</SelectItem>
                                                <SelectItem value="Acesso Remoto">Acesso Remoto</SelectItem>
                                                <SelectItem value="Atraso Tolerável">Atraso Tolerável</SelectItem>
                                                <SelectItem value="Sessão Extra">Sessão Extra de Reposição</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>

                                <div className="space-y-3 p-4 bg-slate-50 border rounded-md hide-print-border">
                                    <Label className="font-bold">Exame Rápido do Estado Mental</Label>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
                                        <div>
                                            <Label className="text-xs text-muted-foreground mb-2 block">Humor e Afeto</Label>
                                            <Select value={formData.estado_mental_humor} onValueChange={(v) => handleChange('estado_mental_humor', v)}>
                                                <SelectTrigger className="bg-white"><SelectValue placeholder="Avaliar" /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="Eutímico">Eutímico</SelectItem>
                                                    <SelectItem value="Ansioso">Ansioso</SelectItem>
                                                    <SelectItem value="Deprimido">Deprimido</SelectItem>
                                                    <SelectItem value="Lábil">Lábil/Oscilante</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div>
                                            <Label className="text-xs text-muted-foreground mb-2 block">Orientação (LOTE)</Label>
                                            <Select value={formData.estado_mental_orientacao} onValueChange={(v) => handleChange('estado_mental_orientacao', v)}>
                                                <SelectTrigger className="bg-white"><SelectValue placeholder="Avaliar" /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="Orientado">Orientado (Tempo/Espaço)</SelectItem>
                                                    <SelectItem value="Desorientado Parcial">Des. Parcial</SelectItem>
                                                    <SelectItem value="Desorientado Total">Des. Total</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div>
                                            <Label className="text-xs text-muted-foreground mb-2 block">Atenção e Memória</Label>
                                            <Select value={formData.estado_mental_memoria} onValueChange={(v) => handleChange('estado_mental_memoria', v)}>
                                                <SelectTrigger className="bg-white"><SelectValue placeholder="Avaliar" /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="Preservada">Preservada (Atenção/Curta/Longa)</SelectItem>
                                                    <SelectItem value="Flutuante">Memória Flutuante</SelectItem>
                                                    <SelectItem value="Déficit Moderado">Déficit Moderado</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div>
                                            <Label className="text-xs text-muted-foreground mb-2 block">Sensopercepção</Label>
                                            <Select value={formData.estado_mental_sensopercepcao} onValueChange={(v) => handleChange('estado_mental_sensopercepcao', v)}>
                                                <SelectTrigger className="bg-white"><SelectValue placeholder="Avaliar" /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="Sem alterações">Sem alterações</SelectItem>
                                                    <SelectItem value="Alucinações Visuais">Alucinações Visuais</SelectItem>
                                                    <SelectItem value="Alucinações Auditivas">Alucinações Auditivas</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid md:grid-cols-2 gap-6 mt-4">
                                    <div className="space-y-2">
                                        <Label>Foco Terapêutico (Queixa Trabalhada Hoje)</Label>
                                        <Input className="print-friendly-textarea" value={formData.foco_terapeutico} onChange={(e) => handleChange('foco_terapeutico', e.target.value)} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Demanda Inicial / Motivo Base</Label>
                                        <Input className="print-friendly-textarea text-slate-500" value={formData.demanda} onChange={(e) => handleChange('demanda', e.target.value)} />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <div className="flex justify-between items-end">
                                        <Label>Evolução Psicológica (Registro Subjetivo e Comportamental)</Label>
                                        <Button variant="ghost" size="sm" onClick={insertTerapiaTemplate} className="print:hidden text-xs text-primary h-6 px-2">Inserir Template Padrão</Button>
                                    </div>
                                    <Textarea className="min-h-[150px] print-friendly-textarea" placeholder="Descreva os progressos, elaborações, mecanismos de defesa..." value={formData.evolucao_psicologica} onChange={(e) => handleChange('evolucao_psicologica', e.target.value)} />
                                </div>

                                <div className="space-y-2">
                                    <Label>Testes ou Instrumentos Aplicados (Se houver)</Label>
                                    <Textarea className="min-h-[80px] print-friendly-textarea" value={formData.testes_aplicados} onChange={(e) => handleChange('testes_aplicados', e.target.value)} />
                                </div>
                            </>
                        )}


                        {/* ======================================================= */}
                        {/* TERAPIA OCUPACIONAL / FISIO / FONO */}
                        {/* ======================================================= */}
                        {professionType === 'TERAPEUTA' && (
                            <>
                                <h3 className="font-bold text-sm uppercase text-slate-500 tracking-wide border-b pb-1">Métricas de Foco Funcional e Dor</h3>
                                <div className="grid md:grid-cols-3 gap-6 p-4 bg-slate-50 border rounded-md hide-print-border">
                                    <div className="space-y-2">
                                        <Label className="font-bold">Objetivo SMART da Sessão</Label>
                                        <Input className="bg-white" placeholder="Aumentar amplitude, manter foco verbal..." value={formData.objetivos_sessao} onChange={(e) => handleChange('objetivos_sessao', e.target.value)} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="font-bold">Nível de Independência</Label>
                                        <Select value={formData.nivel_independencia} onValueChange={(v) => handleChange('nivel_independencia', v)}>
                                            <SelectTrigger className="bg-white"><SelectValue placeholder="Selecione Categoria" /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="Supervisão">Supervisão (Verbal)</SelectItem>
                                                <SelectItem value="Ajuda Leve">Ajuda Física Leve</SelectItem>
                                                <SelectItem value="Ajuda Moderada">Ajuda Física Moderada</SelectItem>
                                                <SelectItem value="Totalmente Dependente">Totalmente Dependente</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-4 pt-1">
                                        <Label className="font-bold flex justify-between">Escala de Dor Visual (EVA) <span className="font-mono bg-primary text-white px-2 rounded">{escalaDor[0]}</span></Label>
                                        <Slider
                                            min={0}
                                            max={10}
                                            step={1}
                                            value={escalaDor}
                                            onValueChange={setEscalaDor}
                                            disabled={isLocked}
                                            className={isLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}
                                        />
                                        <div className="flex justify-between text-xs text-muted-foreground font-semibold">
                                            <span>I</span><span>I</span><span>I</span><span>I</span><span>I</span><span>I</span><span>I</span><span>I</span><span>I</span><span>I</span><span>I</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-2 mt-4">
                                    <div className="flex justify-between items-end">
                                        <Label>Atividades Realizadas e Resposta Motora/Sensorial</Label>
                                        <Button variant="ghost" size="sm" onClick={insertTerapiaTemplate} className="print:hidden text-xs text-primary h-6 px-2">Inserir Template Padrão</Button>
                                    </div>
                                    <Textarea className="min-h-[120px] print-friendly-textarea" placeholder="Descreva os exercícios de resistência, cognição, fono ou dinâmicas TO..." value={formData.atividades_realizadas} onChange={(e) => handleChange('atividades_realizadas', e.target.value)} />
                                </div>

                                <div className="grid md:grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <Label>Evolução Funcional (Progresso do SMART)</Label>
                                        <Textarea className="min-h-[100px] print-friendly-textarea" value={formData.evolucao_funcional} onChange={(e) => handleChange('evolucao_funcional', e.target.value)} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Barreiras Observadas (Dor intensa, fadigabilidade)</Label>
                                        <Textarea className="min-h-[100px] print-friendly-textarea" value={formData.barreiras} onChange={(e) => handleChange('barreiras', e.target.value)} />
                                    </div>
                                </div>

                                <div className="grid md:grid-cols-2 gap-6">
                                    <div className="space-y-2 border-l-4 border-amber-400 pl-3">
                                        <Label className="flex items-center gap-2">Participação de Acompanhantes <AlertCircle className="w-3 h-3 text-amber-500"/></Label>
                                        <Textarea className="min-h-[80px] print-friendly-textarea border-amber-200" placeholder="Pais ou filhos participaram?" value={formData.participacao_acompanhante} onChange={(e) => handleChange('participacao_acompanhante', e.target.value)} />
                                    </div>
                                    <div className="space-y-2 border-l-4 border-indigo-400 pl-3">
                                        <Label className="flex items-center gap-2">Orientação para Casa / Exercícios Previstos</Label>
                                        <Textarea className="min-h-[80px] print-friendly-textarea border-indigo-200" value={formData.plano_casa} onChange={(e) => handleChange('plano_casa', e.target.value)} />
                                    </div>
                                </div>
                            </>
                        )}
                        
                    </div>
                </div>

                {/* Subfooter e Assinatura Digital */}
                <div className="p-8 pt-4 pb-16 mt-6 printable-signature">
                    {signatureData ? (
                        <SignatureBadge
                            signerName={signatureData.signerName}
                            crm={signatureData.crm}
                            crmState={signatureData.crmState}
                            signedAt={signatureData.signedAt}
                            recordId={recordId || ''}
                            signedPdfUrl={signatureData.signedPdfUrl}
                        />
                    ) : (
                        <div className="flex flex-col items-center justify-center max-w-sm mx-auto text-center mt-12 bg-white p-4">
                            <div className="w-full border-b border-slate-500 mb-2"></div>
                            <p className="font-bold text-sm text-slate-800">{doctor?.user?.full_name}</p>
                            <p className="text-xs font-medium text-slate-700 mt-1">{doctor?.specialty || (clinic?.professional_label || 'Profissional')}</p>
                            {doctor?.crm && doctor?.crm.toLowerCase() !== 'não tem' && doctor?.crm.toLowerCase() !== 'nao tem' && (
                                <p className="text-xs text-slate-500">{doctor?.council_name ? `${doctor.council_name} – ` : ''}{doctor.crm}{doctor.crm_state ? `/${doctor.crm_state}` : ''}</p>
                            )}
                            <p className="text-[10px] text-slate-400 mt-4 border px-2 py-1 bg-slate-50 inline-block rounded">
                                Documento clínico pendente de assinatura eletrônica
                            </p>
                        </div>
                    )}
                </div>

                {/* PRINT CSS Hacks */}
                <style dangerouslySetInnerHTML={{__html: `
                    @media print {
                        .print-friendly-textarea {
                            border: 0 !important;
                            resize: none !important;
                            background: transparent !important;
                            box-shadow: none !important;
                            height: auto !important;
                            overflow: visible !important;
                            padding: 0 !important;
                            min-height: 20px !important;
                        }
                        .hide-print-border {
                            border: 0 !important;
                            background: transparent !important;
                            padding: 0 !important;
                        }
                        /* Oculta dropdown icons dos selects */
                        .hide-print-border select, .hide-print-border button {
                            border: 0 !important;
                            appearance: none !important;
                            padding-left: 0 !important;
                        }
                    }
                `}} />
            </div>

            {/* Ações / Upload Info */}
            <div className="flex flex-col sm:flex-row justify-between items-center bg-white p-4 border rounded-lg shadow-sm gap-4">
                <div className="flex items-center text-xs text-muted-foreground gap-2">
                    <Paperclip className="w-4 h-4 text-primary" />
                    <span>Exporte em PDF ou assine digitalmente para finalizar a evolução.</span>
                </div>
                <div className="flex gap-3 flex-wrap">
                    <Button variant="outline" onClick={handleGeneratePDF} disabled={isGeneratingPDF}>
                        {isGeneratingPDF ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileText className="w-4 h-4 mr-2" />}
                        Exportar PDF
                    </Button>
                    {!signatureData && (
                        <Button variant="outline" className="text-primary border-primary/30 hover:bg-primary/5" onClick={async () => {
                            if (!recordId) {
                                // Save first, then pendingSign will open modal via useEffect
                                setPendingSign(true)
                                await handleSave()
                            } else {
                                setShowSignModal(true)
                            }
                        }} disabled={isSaving}>
                            <PenLine className="w-4 h-4 mr-2" />
                            Assinar Digitalmente
                        </Button>
                    )}
                    {!isLocked && (
                        <Button onClick={handleSave} disabled={isSaving}>
                            {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                            Terminar Consulta (Salvar)
                        </Button>
                    )}
                </div>
            </div>
        </>
    )}

            {/* Sign Document Modal */}
            {recordId && (
                <SignDocumentModal
                    open={showSignModal}
                    onOpenChange={setShowSignModal}
                    recordId={recordId}
                    professionalLabel={clinic?.professional_label || (professionType === 'TERAPEUTA' ? 'Terapeuta' : 'Médico')}
                    councilLabel={clinic?.council_label || 'Conselho de Classe'}
                    specialty={doctor?.specialty || ''}
                    onSuccess={(data) => {
                        setSignatureData({
                            signerName: data.signer_name,
                            crm: data.crm,
                            crmState: data.crm_state,
                            signedAt: data.signed_at,
                            signedPdfUrl: data.signed_pdf_url,
                        })
                        setIsLocked(true)
                    }}
                />
            )}

            
        </div>
    )
}

function StrongLabel({ children }: { children: React.ReactNode }) {
    return <span className="font-semibold text-slate-900">{children}</span>
}
