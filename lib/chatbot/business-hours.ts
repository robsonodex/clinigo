/**
 * Controle de Horário Comercial e Feriados Nacionais (Brasil — America/Sao_Paulo)
 *
 * Centraliza a disponibilidade da equipe humana do CliniGo para o Bot Clin
 * (WhatsApp e site) e para o cron de follow-up automático.
 *
 * Horário oficial alinhado com /contato:
 * - Segunda a Sexta: 08h às 18h (BRT)
 * - Sábado: 09h às 12h (BRT)
 * - Domingo e feriados nacionais (fixos e móveis): fechado
 * - Vésperas (24/12 e 31/12): expediente reduzido até 12h (exceto se domingo)
 */

export type UnavailableReason =
    | 'holiday'
    | 'holiday_eve'
    | 'sunday'
    | 'saturday_closed'
    | 'night'
    | 'early_morning'

export interface HumanSupportAvailability {
    isOpen: boolean
    reason?: UnavailableReason
    holidayName?: string
    scheduleLabel: string
    nextAvailableLabel: string
    contextSentence: string
    alertTag: string
}

interface BrtDateParts {
    year: number
    month: number // 1..12
    day: number // 1..31
    weekday: number // 0=Dom, 1=Seg, ..., 6=Sab
    hour: number // 0..23
    minute: number // 0..59
}

export const HUMAN_SCHEDULE_LABEL = 'Segunda a Sexta das 08h às 18h e Sábado das 09h às 12h'

const WEEKDAY_NAMES = [
    'domingo',
    'segunda-feira',
    'terça-feira',
    'quarta-feira',
    'quinta-feira',
    'sexta-feira',
    'sábado',
] as const

const FIXED_NATIONAL_HOLIDAYS: Record<string, string> = {
    '01-01': 'Confraternização Universal',
    '04-21': 'Tiradentes',
    '05-01': 'Dia do Trabalho',
    '09-07': 'Independência do Brasil',
    '10-12': 'Nossa Senhora Aparecida',
    '11-02': 'Finados',
    '11-15': 'Proclamação da República',
    '11-20': 'Consciência Negra',
    '12-25': 'Natal',
}

const HALF_DAY_EVES: Record<string, string> = {
    '12-24': 'Véspera de Natal',
    '12-31': 'Véspera de Ano-Novo',
}

function pad2(n: number): string {
    return String(n).padStart(2, '0')
}

function formatMonthDayKey(month: number, day: number): string {
    return `${pad2(month)}-${pad2(day)}`
}

/**
 * Calcula o Domingo de Páscoa pelo algoritmo anônimo gregoriano (Meeus/Jones/Butcher).
 */
export function getEasterSundayUtc(year: number): Date {
    const a = year % 19
    const b = Math.floor(year / 100)
    const c = year % 100
    const d = Math.floor(b / 4)
    const e = b % 4
    const f = Math.floor((b + 8) / 25)
    const g = Math.floor((b - f + 1) / 3)
    const h = (19 * a + b - d - g + 15) % 30
    const i = Math.floor(c / 4)
    const k = c % 4
    const l = (32 + 2 * e + 2 * i - h - k) % 7
    const m = Math.floor((a + 11 * h + 22 * l) / 451)
    const month = Math.floor((h + l - 7 * m + 114) / 31)
    const day = ((h + l - 7 * m + 114) % 31) + 1
    return new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
}

function addUtcDays(baseUtc: Date, days: number): { year: number; month: number; day: number } {
    const dt = new Date(baseUtc.getTime() + days * 24 * 60 * 60 * 1000)
    return {
        year: dt.getUTCFullYear(),
        month: dt.getUTCMonth() + 1,
        day: dt.getUTCDate(),
    }
}

export function getBrazilianNationalHolidayName(year: number, month: number, day: number): string | null {
    const mmdd = formatMonthDayKey(month, day)
    if (FIXED_NATIONAL_HOLIDAYS[mmdd]) {
        return FIXED_NATIONAL_HOLIDAYS[mmdd]
    }

    const easter = getEasterSundayUtc(year)
    const movable: Array<{ offset: number; name: string }> = [
        { offset: -48, name: 'Carnaval' },
        { offset: -47, name: 'Carnaval' },
        { offset: -2, name: 'Sexta-Feira Santa' },
        { offset: 60, name: 'Corpus Christi' },
    ]

    for (const item of movable) {
        const d = addUtcDays(easter, item.offset)
        if (d.year === year && d.month === month && d.day === day) {
            return item.name
        }
    }

    return null
}

export function getBrtDateParts(referenceDate: Date = new Date()): BrtDateParts {
    const fmt = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    })

    const parts = fmt.formatToParts(referenceDate)
    const get = (type: string) => parts.find((p) => p.type === type)?.value || ''

    const weekdayMap: Record<string, number> = {
        Sun: 0,
        Mon: 1,
        Tue: 2,
        Wed: 3,
        Thu: 4,
        Fri: 5,
        Sat: 6,
    }

    const rawHour = Number(get('hour'))
    return {
        year: Number(get('year')),
        month: Number(get('month')),
        day: Number(get('day')),
        weekday: weekdayMap[get('weekday')] ?? 0,
        hour: rawHour === 24 ? 0 : rawHour,
        minute: Number(get('minute')),
    }
}

function getDayWorkingWindow(year: number, month: number, day: number, weekday: number): {
    openMinutes: number
    closeMinutes: number
    holidayName: string | null
    eveName: string | null
} {
    const holidayName = getBrazilianNationalHolidayName(year, month, day)
    if (holidayName || weekday === 0) {
        return { openMinutes: 0, closeMinutes: 0, holidayName, eveName: null }
    }

    const mmdd = formatMonthDayKey(month, day)
    const eveName = HALF_DAY_EVES[mmdd] || null

    if (weekday === 6) {
        return { openMinutes: 9 * 60, closeMinutes: 12 * 60, holidayName: null, eveName }
    }

    if (eveName) {
        return { openMinutes: 8 * 60, closeMinutes: 12 * 60, holidayName: null, eveName }
    }

    return { openMinutes: 8 * 60, closeMinutes: 18 * 60, holidayName: null, eveName: null }
}

function formatHourLabel(totalMinutes: number): string {
    const h = Math.floor(totalMinutes / 60)
    const m = totalMinutes % 60
    return m === 0 ? `${pad2(h)}h` : `${pad2(h)}h${pad2(m)}`
}

function findNextAvailableLabel(parts: BrtDateParts, todayWindow: { openMinutes: number; closeMinutes: number }): string {
    const nowMinutes = parts.hour * 60 + parts.minute

    // Ainda abre hoje
    if (todayWindow.closeMinutes > todayWindow.openMinutes && nowMinutes < todayWindow.openMinutes) {
        return `hoje a partir das ${formatHourLabel(todayWindow.openMinutes)}`
    }

    // Buscar próximo dia com expediente (até 14 dias à frente)
    const baseUtc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0))
    for (let offset = 1; offset <= 14; offset++) {
        const next = addUtcDays(baseUtc, offset)
        const nextWeekday = (parts.weekday + offset) % 7
        const win = getDayWorkingWindow(next.year, next.month, next.day, nextWeekday)
        if (win.closeMinutes > win.openMinutes) {
            const hourStr = formatHourLabel(win.openMinutes)
            const weekdayName = WEEKDAY_NAMES[nextWeekday]
            const dateStr = `${pad2(next.day)}/${pad2(next.month)}`
            if (offset === 1) {
                return `amanhã (${weekdayName}) a partir das ${hourStr}`
            }
            const article = nextWeekday === 6 || nextWeekday === 0 ? 'no' : 'na'
            return `${article} ${weekdayName} (${dateStr}) a partir das ${hourStr}`
        }
    }

    return 'no próximo dia útil a partir das 08h'
}

export function getHumanSupportAvailability(referenceDate: Date = new Date()): HumanSupportAvailability {
    const parts = getBrtDateParts(referenceDate)
    const nowMinutes = parts.hour * 60 + parts.minute
    const win = getDayWorkingWindow(parts.year, parts.month, parts.day, parts.weekday)

    if (win.closeMinutes > win.openMinutes && nowMinutes >= win.openMinutes && nowMinutes < win.closeMinutes) {
        return {
            isOpen: true,
            scheduleLabel: HUMAN_SCHEDULE_LABEL,
            nextAvailableLabel: 'agora',
            contextSentence: '',
            alertTag: '',
        }
    }

    const nextAvailableLabel = findNextAvailableLabel(parts, win)

    if (win.holidayName) {
        return {
            isOpen: false,
            reason: 'holiday',
            holidayName: win.holidayName,
            scheduleLabel: HUMAN_SCHEDULE_LABEL,
            nextAvailableLabel,
            contextSentence: `Hoje é feriado nacional (${win.holidayName}) e nossa equipe de especialistas humanos está em recesso. Retornaremos o atendimento humano ${nextAvailableLabel}.`,
            alertTag: `[FORA DO EXPEDIENTE — Feriado: ${win.holidayName}]`,
        }
    }

    if (parts.weekday === 0) {
        return {
            isOpen: false,
            reason: 'sunday',
            scheduleLabel: HUMAN_SCHEDULE_LABEL,
            nextAvailableLabel,
            contextSentence: `Aos domingos nossa equipe de especialistas humanos está fora do expediente (${HUMAN_SCHEDULE_LABEL}). Retornaremos ${nextAvailableLabel}.`,
            alertTag: '[FORA DO EXPEDIENTE — Domingo]',
        }
    }

    if (win.eveName && nowMinutes >= win.closeMinutes) {
        return {
            isOpen: false,
            reason: 'holiday_eve',
            holidayName: win.eveName,
            scheduleLabel: HUMAN_SCHEDULE_LABEL,
            nextAvailableLabel,
            contextSentence: `Hoje é ${win.eveName} e nosso atendimento humano funcionou em expediente reduzido até as 12h. Retornaremos ${nextAvailableLabel}.`,
            alertTag: `[FORA DO EXPEDIENTE — ${win.eveName}]`,
        }
    }

    if (parts.weekday === 6) {
        const sentence =
            nowMinutes < win.openMinutes
                ? `Nosso atendimento humano aos sábados funciona das 09h às 12h. Retornaremos ${nextAvailableLabel}.`
                : `Nosso atendimento humano aos sábados encerra às 12h (${HUMAN_SCHEDULE_LABEL}). Retornaremos ${nextAvailableLabel}.`
        return {
            isOpen: false,
            reason: 'saturday_closed',
            scheduleLabel: HUMAN_SCHEDULE_LABEL,
            nextAvailableLabel,
            contextSentence: sentence,
            alertTag: '[FORA DO EXPEDIENTE — Sábado]',
        }
    }

    if (nowMinutes < win.openMinutes) {
        return {
            isOpen: false,
            reason: 'early_morning',
            scheduleLabel: HUMAN_SCHEDULE_LABEL,
            nextAvailableLabel,
            contextSentence: `No momento estamos fora do horário de atendimento humano (${HUMAN_SCHEDULE_LABEL}). Retornaremos ${nextAvailableLabel}.`,
            alertTag: '[FORA DO EXPEDIENTE — Madrugada]',
        }
    }

    return {
        isOpen: false,
        reason: 'night',
        scheduleLabel: HUMAN_SCHEDULE_LABEL,
        nextAvailableLabel,
        contextSentence: `Nosso atendimento humano de hoje já encerrou (${HUMAN_SCHEDULE_LABEL}). Retornaremos ${nextAvailableLabel}.`,
        alertTag: '[FORA DO EXPEDIENTE — Noite]',
    }
}
