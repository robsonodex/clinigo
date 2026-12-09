'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { processClinicLogoUpload } from '@/lib/services/clinic-logo-upload'

interface UploadResult {
    success: boolean
    url?: string
    error?: string
}

const MAX_LOGO_SIZE_BYTES = 5 * 1024 * 1024

export async function uploadClinicLogo(formData: FormData): Promise<UploadResult> {
    const file = formData.get('file') as File | null
    if (file && file.size > MAX_LOGO_SIZE_BYTES) {
        return { success: false, error: 'O tamanho da imagem não pode exceder 5 MB.' }
    }

    const result = await processClinicLogoUpload(formData)
    return {
        success: result.success,
        url: result.url,
        error: result.error,
    }
}

export async function updateClinicColor(clinicId: string, color: string) {
    const supabase = await createClient()

    const { error } = await (supabase
        .from('clinics') as any)
        .update({ primary_color: color })
        .eq('id', clinicId)

    if (error) {
        throw new Error('Failed to update color')
    }

    revalidatePath('/dashboard/configuracoes')
}
