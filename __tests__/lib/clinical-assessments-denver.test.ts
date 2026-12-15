import fs from 'fs'
import path from 'path'
import {
    DENVER_ESDM_PROTOCOL,
    NATIVE_ASSESSMENT_PROTOCOLS,
    getNativeAssessmentProtocol,
} from '@/lib/assessments/catalog'
import {
    addDaysToIsoDate,
    computeAssessmentSummaries,
    computeDomainComparison,
    computeReassessmentStatus,
    extractGoalCandidates,
    parseCustomProtocolCsv,
} from '@/lib/assessments/scoring'
import { getSpecialtyTemplate } from '@/lib/session-plans/registry'
import {
    ALL_CLINICAL_SESSION_SPECIALTIES,
    normalizeClinicClinicalModules,
} from '@/lib/utils/clinic-clinical-modules'

describe('Motor de Avaliacoes Clinicas (Modelo Denver ESDM, Fono, Psico, Psicopedagogia)', () => {
    it('entrega Modelo Denver ESDM completo com 4 niveis, 10 dominios e 80 itens com codigos unicos', () => {
        expect(DENVER_ESDM_PROTOCOL.levels).toHaveLength(4)
        expect(DENVER_ESDM_PROTOCOL.domains).toHaveLength(10)
        expect(DENVER_ESDM_PROTOCOL.items).toHaveLength(80)
        expect(DENVER_ESDM_PROTOCOL.defaultReassessmentDays).toBe(90)

        const domainIds = new Set(DENVER_ESDM_PROTOCOL.domains.map((d) => d.id))
        const codes = new Set<string>()
        for (const item of DENVER_ESDM_PROTOCOL.items) {
            expect(domainIds.has(item.domainId)).toBe(true)
            expect(codes.has(item.code)).toBe(false)
            codes.add(item.code)
        }

        expect(NATIVE_ASSESSMENT_PROTOCOLS).toHaveLength(7)
        expect(getNativeAssessmentProtocol('aba-comunicacao-operantes')).toBeDefined()
        expect(getNativeAssessmentProtocol('autonomia-avds-prontidao')).toBeDefined()
        expect(getNativeAssessmentProtocol('desenvolvimento-infantil-0-6')).toBeDefined()
        expect(getNativeAssessmentProtocol('fono_linguagem')).toBeDefined()
        expect(getNativeAssessmentProtocol('psico_desenvolvimento')).toBeDefined()
        expect(getNativeAssessmentProtocol('psicopedagogia_clinica')).toBeDefined()
    })

    it('calcula percentuais por dominio e nivel excluindo N/A do denominador e gera delta Antes x Depois', () => {
        const baselineScores = {
            'D1-CR01': { value: 'not_acquired' as const },
            'D1-CR02': { value: 'emerging' as const },
            'D1-CE01': { value: 'acquired' as const },
            'D1-CE02': { value: 'na' as const },
        }

        const base = computeAssessmentSummaries(DENVER_ESDM_PROTOCOL, baselineScores, [1])
        const crBase = base.domainSummary.find((d) => d.domainId === 'com_receptiva')!
        const ceBase = base.domainSummary.find((d) => d.domainId === 'com_expressiva')!

        expect(crBase.evaluatedItems).toBe(2)
        expect(crBase.acquiredPct).toBe(0)
        expect(crBase.emergingPct).toBe(50)
        expect(crBase.progressIndexPct).toBe(25)

        // D1-CE02 e N/A -> denominador = 1 (apenas D1-CE01 adquirido => 100%)
        expect(ceBase.evaluatedItems).toBe(1)
        expect(ceBase.naCount).toBe(1)
        expect(ceBase.acquiredPct).toBe(100)

        const reassessScores = {
            'D1-CR01': { value: 'acquired' as const },
            'D1-CR02': { value: 'acquired' as const },
            'D1-CE01': { value: 'acquired' as const },
            'D1-CE02': { value: 'emerging' as const },
        }

        const current = computeAssessmentSummaries(DENVER_ESDM_PROTOCOL, reassessScores, [1])
        const comparison = computeDomainComparison(base.domainSummary, current.domainSummary)
        const crComp = comparison.find((c) => c.domainId === 'com_receptiva')!

        expect(crComp.baselineAcquiredPct).toBe(0)
        expect(crComp.currentAcquiredPct).toBe(100)
        expect(crComp.deltaAcquiredPct).toBe(100)
    })

    it('calcula status de reavaliacao (em dia, vence em breve e atrasada) e dias desde ultima', () => {
        const ref = new Date('2026-12-08T12:00:00Z')

        const emDia = computeReassessmentStatus('2026-11-01', '2027-01-30', ref)
        expect(emDia.status).toBe('em_dia')
        expect(emDia.daysSinceLast).toBe(37)
        expect(emDia.daysUntilNext).toBe(53)

        const vence = computeReassessmentStatus('2026-09-15', '2026-12-18', ref)
        expect(vence.status).toBe('vence_em_breve')
        expect(vence.daysUntilNext).toBe(10)

        const atrasada = computeReassessmentStatus('2026-06-01', '2026-12-01', ref)
        expect(atrasada.status).toBe('atrasada')
        expect(atrasada.daysUntilNext).toBe(-7)
        expect(atrasada.daysSinceLast).toBe(190)

        expect(addDaysToIsoDate('2026-12-08', 90)).toBe('2027-03-08')
    })

    it('ordena candidatos a meta priorizando Em Emergencia (+/-) antes de Nao Adquirido (-)', () => {
        const candidates = extractGoalCandidates(
            DENVER_ESDM_PROTOCOL,
            {
                'D1-CR01': { value: 'not_acquired' },
                'D1-CR02': { value: 'acquired' },
                'D2-CE01': { value: 'emerging' },
                'D1-IM01': { value: 'na' },
            },
            [1, 2]
        )

        expect(candidates).toHaveLength(2)
        expect(candidates[0].code).toBe('D2-CE01')
        expect(candidates[0].scoreValue).toBe('emerging')
        expect(candidates[1].code).toBe('D1-CR01')
        expect(candidates[1].scoreValue).toBe('not_acquired')
    })

    it('importa protocolo customizado em CSV (; ou ,) com deteccao de cabecalho e niveis', () => {
        const csv = [
            'nivel;dominio;codigo;descricao;criterio',
            '1;Comunicação;C01;Aponta para item desejado;4 de 5',
            '2;Brincar;B01;Faz de conta com boneco;3 ações',
            '2;Brincar;;Compartilha turno com colega;',
        ].join('\n')

        const parsed = parseCustomProtocolCsv(csv)
        expect(parsed.errors).toHaveLength(0)
        expect(parsed.levels.map((l) => l.level)).toEqual([1, 2])
        expect(parsed.domains).toHaveLength(2)
        expect(parsed.items).toHaveLength(3)
        expect(parsed.items[0].code).toBe('C01')
        expect(parsed.items[2].code).toMatch(/^N2-BRI/)

        const emptyRes = parseCustomProtocolCsv('')
        expect(emptyRes.items).toHaveLength(0)
        expect(emptyRes.errors.length).toBeGreaterThan(0)
    })

    it('integra Psicopedagogia como 7a especialidade nativa nos Planos de Sessao', () => {
        const tpl = getSpecialtyTemplate('psicopedagogia')
        expect(tpl).toBeDefined()
        expect(tpl?.categories).toHaveLength(5)
        const totalObj = tpl!.categories.reduce((acc, c) => acc + c.objectives.length, 0)
        expect(totalObj).toBe(20)

        expect(ALL_CLINICAL_SESSION_SPECIALTIES).toContain('psicopedagogia')
        const normalized = normalizeClinicClinicalModules(null, null)
        expect(normalized.sessionPlanSpecialties).toContain('psicopedagogia')
    })

    it('garante isolamento RLS no SQL e guarda RBAC em todas as rotas de avaliacao e na Ficha 360', () => {
        const migSql = fs.readFileSync(
            path.join(process.cwd(), 'supabase/migrations/20261208143500_clinical_assessments_denver_esdm.sql'),
            'utf8'
        )
        expect(migSql).toContain('ENABLE ROW LEVEL SECURITY')
        expect(migSql).toContain('cap_clinic_isolation')
        expect(migSql).toContain('pca_clinic_isolation')

        const routePaths = [
            'app/api/clinical-assessments/protocols/route.ts',
            'app/api/clinical-assessments/protocols/[id]/route.ts',
            'app/api/patients/[id]/assessments/route.ts',
            'app/api/patients/[id]/assessments/[assessmentId]/route.ts',
            'app/api/patients/[id]/assessments/[assessmentId]/promote-goals/route.ts',
        ]
        for (const rel of routePaths) {
            const src = fs.readFileSync(path.join(process.cwd(), rel), 'utf8')
            expect(src).toContain('requireClinicalAssessmentAuth')
        }

        const patientPage = fs.readFileSync(
            path.join(process.cwd(), 'app/dashboard/(clinic)/pacientes/[id]/page.tsx'),
            'utf8'
        )
        expect(patientPage).toContain("activeTab === 'assessments'")
        expect(patientPage).toContain('<PatientAssessmentsTab')
    })
})
