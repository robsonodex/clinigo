import {
    getBrazilianNationalHolidayName,
    getEasterSundayUtc,
    getHumanSupportAvailability,
} from '@/lib/chatbot/business-hours'
import { createInitialState, processStep } from '@/lib/chatbot/clin-engine'
import {
    isWithinBrtBusinessHours,
    syncQualifiedLeadToSalesHq,
} from '@/lib/chatbot/clin-growth'
import {
    buildFluxo5NomeMessage,
    buildFluxo5OutroConfirmacaoMessage,
    buildMenuMessages,
    buildOutOfHoursSpecialistMessage,
} from '@/lib/chatbot/clin-messages'

describe('Bot Clin — Horário Comercial BRT, Feriados Nacionais e Tom Institucional', () => {
    it('calcula Páscoa e feriados móveis corretamente em 2026 e 2027', () => {
        const easter2026 = getEasterSundayUtc(2026)
        expect(easter2026.getUTCFullYear()).toBe(2026)
        expect(easter2026.getUTCMonth() + 1).toBe(4)
        expect(easter2026.getUTCDate()).toBe(5)

        expect(getBrazilianNationalHolidayName(2026, 2, 16)).toBe('Carnaval')
        expect(getBrazilianNationalHolidayName(2026, 2, 17)).toBe('Carnaval')
        expect(getBrazilianNationalHolidayName(2026, 4, 3)).toBe('Sexta-Feira Santa')
        expect(getBrazilianNationalHolidayName(2026, 6, 4)).toBe('Corpus Christi')

        const easter2027 = getEasterSundayUtc(2027)
        expect(easter2027.getUTCFullYear()).toBe(2027)
        expect(easter2027.getUTCMonth() + 1).toBe(3)
        expect(easter2027.getUTCDate()).toBe(28)

        expect(getBrazilianNationalHolidayName(2027, 2, 8)).toBe('Carnaval')
        expect(getBrazilianNationalHolidayName(2027, 2, 9)).toBe('Carnaval')
        expect(getBrazilianNationalHolidayName(2027, 3, 26)).toBe('Sexta-Feira Santa')
        expect(getBrazilianNationalHolidayName(2027, 5, 27)).toBe('Corpus Christi')
    })

    it('reconhece todos os feriados nacionais fixos brasileiros', () => {
        expect(getBrazilianNationalHolidayName(2026, 1, 1)).toBe('Confraternização Universal')
        expect(getBrazilianNationalHolidayName(2026, 4, 21)).toBe('Tiradentes')
        expect(getBrazilianNationalHolidayName(2026, 5, 1)).toBe('Dia do Trabalho')
        expect(getBrazilianNationalHolidayName(2026, 9, 7)).toBe('Independência do Brasil')
        expect(getBrazilianNationalHolidayName(2026, 10, 12)).toBe('Nossa Senhora Aparecida')
        expect(getBrazilianNationalHolidayName(2026, 11, 2)).toBe('Finados')
        expect(getBrazilianNationalHolidayName(2026, 11, 15)).toBe('Proclamação da República')
        expect(getBrazilianNationalHolidayName(2026, 11, 20)).toBe('Consciência Negra')
        expect(getBrazilianNationalHolidayName(2026, 12, 25)).toBe('Natal')
        expect(getBrazilianNationalHolidayName(2026, 11, 26)).toBeNull()
    })

    it('calcula disponibilidade e próximo retorno para madrugada, horário comercial, noite, fim de semana, feriado e vésperas', () => {
        // Terça 22/12/2026 às 10:00 BRT -> ABERTO
        const openWeekday = getHumanSupportAvailability(new Date('2026-12-22T10:00:00-03:00'))
        expect(openWeekday.isOpen).toBe(true)
        expect(openWeekday.alertTag).toBe('')

        // Terça 22/12/2026 às 03:00 BRT -> Madrugada (abre hoje às 08h)
        const earlyMorning = getHumanSupportAvailability(new Date('2026-12-22T03:00:00-03:00'))
        expect(earlyMorning.isOpen).toBe(false)
        expect(earlyMorning.reason).toBe('early_morning')
        expect(earlyMorning.nextAvailableLabel).toBe('hoje a partir das 08h')
        expect(earlyMorning.alertTag).toBe('[FORA DO EXPEDIENTE — Madrugada]')

        // Terça 22/12/2026 às 20:30 BRT -> Noite (abre amanhã quarta às 08h)
        const night = getHumanSupportAvailability(new Date('2026-12-22T20:30:00-03:00'))
        expect(night.isOpen).toBe(false)
        expect(night.reason).toBe('night')
        expect(night.nextAvailableLabel).toBe('amanhã (quarta-feira) a partir das 08h')
        expect(night.alertTag).toBe('[FORA DO EXPEDIENTE — Noite]')

        // Quinta 24/12/2026 (Véspera de Natal) às 10:00 BRT -> ABERTO (meio expediente até 12h)
        const eveOpen = getHumanSupportAvailability(new Date('2026-12-24T10:00:00-03:00'))
        expect(eveOpen.isOpen).toBe(true)

        // Quinta 24/12/2026 às 13:00 BRT -> FECHADO (pula Natal 25/12 e aponta para sábado 26/12 às 09h)
        const eveClosed = getHumanSupportAvailability(new Date('2026-12-24T13:00:00-03:00'))
        expect(eveClosed.isOpen).toBe(false)
        expect(eveClosed.reason).toBe('holiday_eve')
        expect(eveClosed.nextAvailableLabel).toBe('no sábado (26/12) a partir das 09h')
        expect(eveClosed.alertTag).toBe('[FORA DO EXPEDIENTE — Véspera de Natal]')

        // Sexta 25/12/2026 (Natal) às 15:00 BRT -> FECHADO por feriado nacional
        const christmas = getHumanSupportAvailability(new Date('2026-12-25T15:00:00-03:00'))
        expect(christmas.isOpen).toBe(false)
        expect(christmas.reason).toBe('holiday')
        expect(christmas.holidayName).toBe('Natal')
        expect(christmas.nextAvailableLabel).toBe('amanhã (sábado) a partir das 09h')
        expect(christmas.alertTag).toBe('[FORA DO EXPEDIENTE — Feriado: Natal]')

        // Sábado 26/12/2026 às 10:00 BRT -> ABERTO
        expect(getHumanSupportAvailability(new Date('2026-12-26T10:00:00-03:00')).isOpen).toBe(true)

        // Sábado 26/12/2026 às 13:00 BRT -> FECHADO (pula domingo e aponta para segunda 28/12 às 08h)
        const satClosed = getHumanSupportAvailability(new Date('2026-12-26T13:00:00-03:00'))
        expect(satClosed.isOpen).toBe(false)
        expect(satClosed.reason).toBe('saturday_closed')
        expect(satClosed.nextAvailableLabel).toBe('na segunda-feira (28/12) a partir das 08h')

        // Domingo 27/12/2026 às 11:00 BRT -> FECHADO
        const sunday = getHumanSupportAvailability(new Date('2026-12-27T11:00:00-03:00'))
        expect(sunday.isOpen).toBe(false)
        expect(sunday.reason).toBe('sunday')
        expect(sunday.nextAvailableLabel).toBe('amanhã (segunda-feira) a partir das 08h')

        // Quinta 31/12/2026 (Véspera de Ano-Novo) às 13:00 BRT -> pula 01/01 e aponta para sábado 02/01 às 09h
        const nyeClosed = getHumanSupportAvailability(new Date('2026-12-31T13:00:00-03:00'))
        expect(nyeClosed.isOpen).toBe(false)
        expect(nyeClosed.reason).toBe('holiday_eve')
        expect(nyeClosed.nextAvailableLabel).toBe('no sábado (02/01) a partir das 09h')
    })

    it('nunca promete especialista imediato no Natal ou de madrugada e mantém o bot interativo', () => {
        const christmasDate = new Date('2026-12-25T17:00:00-03:00')

        // Saudação no Natal mostra opção 5 ajustada
        const menuRes = processStep(createInitialState(), 'Oi', christmasDate)
        expect(menuRes.messages.join('\n')).toContain('Solicitar retorno de um especialista')
        expect(menuRes.messages.join('\n')).not.toContain('Falar com um especialista agora')

        // Escolher opção 5 já avisa sobre retorno no próximo expediente
        const askName = processStep(menuRes.newState, '5', christmasDate)
        expect(askName.newState.step).toBe('fluxo_5_aguarda_nome')
        expect(askName.messages.join('\n')).not.toContain('especialista do CliniGo agora')
        expect(askName.messages.join('\n')).toContain('amanhã (sábado) a partir das 09h')

        // Completar qualificação do Fluxo 5 fora do expediente
        const sClinic = processStep(askName.newState, 'Dra. Camila Teste', christmasDate)
        const sNum = processStep(sClinic.newState, 'Clínica Exemplo ABA', christmasDate)
        const sDor = processStep(sNum.newState, '8', christmasDate)
        const sPhone = processStep(sDor.newState, 'b', christmasDate)
        const finalHandoff = processStep(sPhone.newState, '21 99999-1234', christmasDate)

        expect(finalHandoff.transfer).toBe(false)
        expect(finalHandoff.specialistRequested).toBe(true)
        expect(finalHandoff.outOfHours).toBe(true)
        expect(finalHandoff.outOfHoursTag).toBe('[FORA DO EXPEDIENTE — Feriado: Natal]')
        expect(finalHandoff.newState.step).toBe('fora_expediente_menu')
        expect(finalHandoff.messages.join('\n')).toContain('Natal')
        expect(finalHandoff.messages.join('\n')).toContain('Dra. Camila Teste')
        expect(finalHandoff.messages.join('\n')).not.toContain('em instantes')
        expect(finalHandoff.messages.join('\n')).not.toContain('TRANSFERINDO PARA ESPECIALISTA')

        // Usuário continua conseguindo interagir imediatamente no menu pós-expediente (ex.: criar teste grátis)
        const trialNext = processStep(finalHandoff.newState, '1', christmasDate)
        expect(trialNext.newState.step).toBe('enviar_trial')
        expect(trialNext.sendFollowUp).toBe(true)
        expect(trialNext.messages.join('\n')).toContain('https://clinigo.app/trial')
    })

    it('trata madrugada (03h), suporte pós-trial, cliente existente e financeiro fora do expediente sem silenciar o bot', () => {
        const threeAm = new Date('2026-12-22T03:00:00-03:00')

        const clientRes = processStep(createInitialState(), 'Já sou cliente e preciso de ajuda', threeAm)
        expect(clientRes.transfer).toBe(false)
        expect(clientRes.specialistRequested).toBe(true)
        expect(clientRes.outOfHours).toBe(true)
        expect(clientRes.newState.step).toBe('fora_expediente_menu')
        expect(clientRes.messages.join('\n')).toContain('hoje a partir das 08h')

        const postTrial = processStep({ step: 'enviar_trial', leadData: {} }, '1', threeAm)
        expect(postTrial.transfer).toBe(false)
        expect(postTrial.specialistRequested).toBe(true)
        expect(postTrial.outOfHours).toBe(true)
        expect(postTrial.newState.step).toBe('fora_expediente_menu')

        const finRes = processStep({ step: 'fluxo_6_gestor', leadData: {} }, '1', threeAm)
        expect(finRes.transfer).toBe(false)
        expect(finRes.specialistRequested).toBe(true)
        expect(finRes.outOfHours).toBe(true)
        expect(finRes.transferTag).toBe('financeiro_desbloqueio')
        expect(finRes.newState.step).toBe('fora_expediente_menu')
    })

    it('mantém transferência imediata dentro do horário comercial e preserva pausa de 24h em conta encerrada', () => {
        const openDate = new Date('2026-12-22T10:30:00-03:00')
        const stateWithPhone = {
            step: 'fluxo_5_aguarda_dor',
            leadData: {
                nome: 'Dr. Marcos Teste',
                clinica: 'Clínica Modelo',
                numProfissionais: 6,
                planoIndicado: 'Professional (R$ 449/mês — até 30 licenças)',
                telefone: '5521999991234',
            },
        }
        const openHandoff = processStep(stateWithPhone, 'a', openDate)
        expect(openHandoff.transfer).toBe(true)
        expect(openHandoff.outOfHours).toBe(false)
        expect(openHandoff.newState.step).toBe('transferred')
        expect(openHandoff.messages.join('\n')).toContain('TRANSFERINDO PARA ESPECIALISTA')

        // Conta encerrada no Natal mantém pausa de 24h + aviso de feriado
        const christmasDate = new Date('2026-12-25T16:00:00-03:00')
        const closedStep = processStep(
            { step: 'fluxo_encerrada_responsavel', leadData: { clinica: 'Clínica Exemplo' } },
            'Ana Paula — Diretora',
            christmasDate
        )
        expect(closedStep.transfer).toBe(true)
        expect(closedStep.pauseHours).toBe(24)
        expect(closedStep.outOfHours).toBe(true)
        expect(closedStep.transferTag).toBe('nova_contratacao_encerrada')
        expect(closedStep.messages.join('\n')).toContain('Natal')
    })

    it('bloqueia follow-ups comerciais no domingo, no feriado e na madrugada via isWithinBrtBusinessHours', () => {
        expect(isWithinBrtBusinessHours(new Date('2026-12-25T10:00:00-03:00'))).toBe(false) // Natal
        expect(isWithinBrtBusinessHours(new Date('2026-02-17T10:00:00-03:00'))).toBe(false) // Carnaval
        expect(isWithinBrtBusinessHours(new Date('2026-12-27T10:00:00-03:00'))).toBe(false) // Domingo
        expect(isWithinBrtBusinessHours(new Date('2026-12-22T03:00:00-03:00'))).toBe(false) // Madrugada
        expect(isWithinBrtBusinessHours(new Date('2026-12-26T10:00:00-03:00'))).toBe(true) // Sábado manhã
        expect(isWithinBrtBusinessHours(new Date('2026-12-26T13:00:00-03:00'))).toBe(false) // Sábado tarde
        expect(isWithinBrtBusinessHours(new Date('2026-12-22T10:00:00-03:00'))).toBe(true) // Terça manhã
    })

    it('gera resposta institucional neutra (sem chamar de "sua clínica"), sem emojis/&, e não insere contato jurídico no CRM comercial', async () => {
        const openAvailability = getHumanSupportAvailability(new Date('2026-12-22T10:00:00-03:00'))
        const holidayAvailability = getHumanSupportAvailability(new Date('2026-12-25T15:00:00-03:00'))

        const adminOpen = buildOutOfHoursSpecialistMessage({ availability: openAvailability, context: 'admin' }).join('\n')
        const adminHoliday = buildOutOfHoursSpecialistMessage({ availability: holidayAvailability, context: 'admin' }).join('\n')

        for (const text of [adminOpen, adminHoliday]) {
            expect(text.toLowerCase()).not.toContain('sua clínica')
            expect(text).toContain('contato@clinigo.app')
            expect(text).not.toContain('&')
            expect(/[\p{Extended_Pictographic}]/u.test(text)).toBe(false)
        }
        expect(adminHoliday).toContain('Natal')

        // Garante também zero emojis e zero & em todos os builders dinâmicos
        const dynamicOutputs = [
            ...buildMenuMessages(holidayAvailability),
            ...buildFluxo5NomeMessage(holidayAvailability),
            ...buildFluxo5OutroConfirmacaoMessage(holidayAvailability),
            ...buildOutOfHoursSpecialistMessage({ availability: holidayAvailability, context: 'vendas' }),
            ...buildOutOfHoursSpecialistMessage({ availability: holidayAvailability, context: 'financeiro' }),
        ].join('\n')

        expect(dynamicOutputs).not.toContain('&')
        expect(/[\p{Extended_Pictographic}]/u.test(dynamicOutputs)).toBe(false)

        // Contato administrativo/institucional nunca entra em sales_prospects
        const fakeSupabase = {
            from: jest.fn(() => {
                throw new Error('Não deveria consultar sales_prospects para contato institucional')
            }),
        }
        const synced = await syncQualifiedLeadToSalesHq(fakeSupabase, {
            sessionId: 'wa-5521999990000',
            lead: { nome: 'Contato Institucional' },
            phone: '5521999990000',
            transferTag: 'administrativo_institucional',
            transferred: true,
        })
        expect(synced).toBe(false)
        expect(fakeSupabase.from).not.toHaveBeenCalled()
    })
})
