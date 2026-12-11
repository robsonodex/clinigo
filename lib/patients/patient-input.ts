/**
 * Normalização de campos opcionais do cadastro de paciente e tradução de erros PostgreSQL.
 */

export function normalizePatientCpf(value?: string | null): string | null {
    if (!value) return null
    const digits = value.replace(/\D/g, '')
    return digits.length > 0 ? digits : null
}

export function normalizePatientEmail(value?: string | null): string | null {
    if (!value) return null
    const trimmed = value.trim().toLowerCase()
    return trimmed.length > 0 ? trimmed : null
}

export function normalizePatientPhone(value?: string | null): string | null {
    if (!value) return null
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
}

export interface PatientDbErrorLike {
    code?: string | null
    message?: string | null
}

export function formatPatientDbError(error?: PatientDbErrorLike | null): string {
    const code = error?.code || ''
    const message = (error?.message || '').toLowerCase()

    if (code === '23505') {
        if (message.includes('cpf') || message.includes('patients_clinic_id_cpf_key')) {
            return 'Já existe um paciente cadastrado com este CPF nesta clínica.'
        }
        return 'Já existe um paciente cadastrado com os mesmos dados nesta clínica.'
    }

    if (code === '23502') {
        if (message.includes('"full_name"')) {
            return 'Informe o nome completo do paciente.'
        }
        if (message.includes('"phone"')) {
            return 'Informe o telefone do paciente.'
        }
        if (message.includes('"cpf"')) {
            return 'Não foi possível salvar o paciente sem CPF. Tente novamente em instantes.'
        }
        if (message.includes('"email"')) {
            return 'Não foi possível salvar o paciente sem e-mail. Tente novamente em instantes.'
        }
        return 'Preencha os campos obrigatórios do cadastro do paciente.'
    }

    if (code === '23514') {
        if (message.includes('valid_patient_email')) {
            return 'Informe um endereço de e-mail válido ou deixe o campo em branco.'
        }
        return 'Algum dado informado no cadastro está em formato inválido.'
    }

    return 'Não foi possível salvar o cadastro do paciente. Verifique os dados e tente novamente.'
}
