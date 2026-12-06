/**
 * Helpers puros para extração local de UF da clínica e sanitização de campos de log (100% LGPD).
 * Não faz chamadas externas nem registra dados sensíveis de pacientes.
 */

const STATE_NAME_TO_UF: Array<[RegExp, string]> = [
    [/\bs[aã]o\s+paulo\b/i, 'SP'],
    [/\brio\s+de\s+janeiro\b/i, 'RJ'],
    [/\bminas\s+gerais\b/i, 'MG'],
    [/\besp[ií]rito\s+santo\b/i, 'ES'],
    [/\bparan[aá]\b/i, 'PR'],
    [/\bsanta\s+catarina\b/i, 'SC'],
    [/\brio\s+grande\s+do\s+sul\b/i, 'RS'],
    [/\bbahia\b/i, 'BA'],
    [/\bpernambuco\b/i, 'PE'],
    [/\bcear[aá]\b/i, 'CE'],
    [/\bgoi[aá]s\b/i, 'GO'],
    [/\bdistrito\s+federal\b|\bbras[ií]lia\b/i, 'DF'],
    [/\bmato\s+grosso\s+do\s+sul\b/i, 'MS'],
    [/\bmato\s+grosso\b/i, 'MT'],
    [/\bpar[aá]\b/i, 'PA'],
    [/\bamazonas\b/i, 'AM'],
    [/\bmaranh[aã]o\b/i, 'MA'],
    [/\bpara[ií]ba\b/i, 'PB'],
    [/\brio\s+grande\s+do\s+norte\b/i, 'RN'],
    [/\balagoas\b/i, 'AL'],
    [/\bsergipe\b/i, 'SE'],
    [/\bpiau[ií]\b/i, 'PI'],
    [/\btocantins\b/i, 'TO'],
    [/\brond[oô]nia\b/i, 'RO'],
    [/\bacre\b/i, 'AC'],
    [/\bamap[aá]\b/i, 'AP'],
    [/\broraima\b/i, 'RR'],
]

const VALID_UF_PATTERN = /(?:^|[\s,\-/])(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)(?:$|[\s,\-/.\n\r])/

export function sanitizeAuditField(value: unknown, fallback = 'desconhecido'): string {
    const cleaned = String(value ?? '').replace(/[\r\n"]+/g, ' ').trim()
    return cleaned || fallback
}

export function extractClinicUf(address: unknown): string {
    if (!address) return ''

    let text = ''
    if (typeof address === 'string') {
        text = address
    } else if (typeof address === 'object') {
        const obj = address as Record<string, unknown>
        const direct = obj.state || obj.uf || obj.estado
        if (typeof direct === 'string' && direct.trim()) {
            const upper = direct.trim().toUpperCase()
            if (/^[A-Z]{2}$/.test(upper)) return upper
            text = direct
        } else {
            text = Object.values(obj)
                .filter((v): v is string => typeof v === 'string')
                .join(' ')
        }
    }

    if (!text) return ''

    const ufMatch = text.match(VALID_UF_PATTERN)
    if (ufMatch?.[1]) {
        return ufMatch[1].toUpperCase()
    }

    for (const [pattern, uf] of STATE_NAME_TO_UF) {
        if (pattern.test(text)) {
            return uf
        }
    }

    return ''
}

export function formatClinicAuditLabel(name: unknown, address?: unknown, fallback = 'Sem Clinica'): string {
    const safeName = sanitizeAuditField(name, fallback)
    const uf = extractClinicUf(address)
    return uf ? `${safeName} (${uf})` : safeName
}
