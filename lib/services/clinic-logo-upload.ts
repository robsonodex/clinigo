import { randomUUID } from 'crypto'
import { revalidatePath } from 'next/cache'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'

export interface ClinicLogoUploadResult {
    success: boolean
    url?: string
    error?: string
    status: number
}

export const MAX_CLINIC_LOGO_BYTES = 5 * 1024 * 1024 // 5MB
const ALLOWED_IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'])

export async function processClinicLogoUpload(formData: FormData): Promise<ClinicLogoUploadResult> {
    const fileEntry = formData.get('file')
    const rawClinicId = formData.get('clinicId')
    const clinicId = typeof rawClinicId === 'string' ? rawClinicId.trim() : ''

    if (!fileEntry || typeof fileEntry === 'string' || !clinicId) {
        return {
            success: false,
            error: 'Arquivo ou identificador da clínica não informado.',
            status: 400,
        }
    }

    const file = fileEntry as File

    if (file.size > MAX_CLINIC_LOGO_BYTES) {
        return {
            success: false,
            error: 'O tamanho da imagem não pode exceder 5 MB.',
            status: 400,
        }
    }

    if (!file.type || !file.type.startsWith('image/')) {
        return {
            success: false,
            error: 'Apenas arquivos de imagem são permitidos (PNG, JPG, WebP ou SVG).',
            status: 400,
        }
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
        return {
            success: false,
            error: 'Sessão expirada. Faça login novamente para enviar o logotipo.',
            status: 401,
        }
    }

    const serviceClient = createServiceRoleClient()
    const { data: userProfile } = await (serviceClient
        .from('users') as any)
        .select('role, clinic_id')
        .eq('id', user.id)
        .single()

    const userRole = userProfile?.role as string | undefined
    const userClinicId = userProfile?.clinic_id as string | undefined
    const isSuperAdmin = userRole === 'SUPER_ADMIN'
    const isOwnClinicAdmin = userRole === 'CLINIC_ADMIN' && userClinicId === clinicId

    if (!isSuperAdmin && !isOwnClinicAdmin) {
        return {
            success: false,
            error: 'Apenas administradores da clínica podem alterar o logotipo.',
            status: 403,
        }
    }

    const rawExt = ((file.name || 'logo.png').split('.').pop() || 'png')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
    const fileExt = ALLOWED_IMAGE_EXTENSIONS.has(rawExt) ? rawExt : 'png'
    const fileName = `${clinicId}/${randomUUID()}.${fileExt}`

    const fileBuffer = Buffer.from(await file.arrayBuffer())

    const { error: uploadError } = await serviceClient
        .storage
        .from('clinic-assets')
        .upload(fileName, fileBuffer, {
            upsert: true,
            contentType: file.type,
        })

    if (uploadError) {
        console.error('[CLINIC_LOGO_UPLOAD] Storage error:', uploadError.message)
        return {
            success: false,
            error: 'Não foi possível salvar a imagem no armazenamento. Tente novamente.',
            status: 500,
        }
    }

    const { data: { publicUrl } } = serviceClient
        .storage
        .from('clinic-assets')
        .getPublicUrl(fileName)

    const { error: updateError } = await (serviceClient
        .from('clinics') as any)
        .update({ logo_url: publicUrl })
        .eq('id', clinicId)

    if (updateError) {
        console.error('[CLINIC_LOGO_UPLOAD] Database update error:', updateError.message)
        return {
            success: false,
            error: 'Não foi possível atualizar o logotipo da clínica. Tente novamente.',
            status: 500,
        }
    }

    try {
        revalidatePath('/dashboard/configuracoes')
        revalidatePath(`/clinica/${clinicId}`)
    } catch {
        // Ignora erro de revalidatePath quando executado fora de contexto de requisição RSC (ex.: testes)
    }

    return {
        success: true,
        url: publicUrl,
        status: 200,
    }
}
