/**
 * Authorization Middleware
 * Provides role-based access control for API routes
 * 
 * SECURITY: Verifies user roles from profiles.role column
 * Supported roles: SUPER_ADMIN, CLINIC_ADMIN, DOCTOR, RECEPTIONIST, PATIENT
 */

import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { log } from '@/lib/logger'

export type UserRole = 'SUPER_ADMIN' | 'CLINIC_ADMIN' | 'DOCTOR' | 'RECEPTIONIST' | 'PATIENT' | 'FINANCIAL' | 'READONLY'

export interface AuthResult {
    authorized: boolean
    user?: {
        id: string
        email: string
        role: UserRole
        clinic_id: string | null
    }
    error?: string
}

import { getVerifiedUser } from '@/lib/auth/verify-token'

/**
 * Verify user authentication and authorization
 * @param allowedRoles - Array of roles that are authorized to access the resource
 * @returns AuthResult with authorization status and user data
 */
export async function requireRole(allowedRoles: UserRole[]): Promise<AuthResult> {
    try {
        const supabase = await createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
            return {
                authorized: false,
                error: 'Unauthorized - No valid session'
            }
        }

        // Get user profile with role
        const { data: profile, error: profileError } = await supabase
            .from('users')
            .select('role, clinic_id')
            .eq('id', user.id)
            .single<{ role: string; clinic_id: string | null }>()

        if (profileError || !profile) {
            log.error('Failed to fetch user profile', { userId: user.id, error: profileError })
            return {
                authorized: false,
                error: 'User profile not found'
            }
        }

        let effectiveClinicId = profile.clinic_id
        let effectiveUserId = user.id
        let effectiveUserEmail = user.email || ''
        let effectiveUserRole = profile.role as UserRole

        // Somente SUPER_ADMIN autenticado no banco pode herdar contexto de impersonação/clinic_id via headers confiáveis do middleware
        if (profile.role === 'SUPER_ADMIN') {
            try {
                const { headers } = await import('next/headers')
                const headersList = await headers()
                const headerClinicId = headersList.get('x-clinic-id')
                const isImpersonationActive = headersList.get('x-impersonation-active') === 'true'
                const headerUserId = headersList.get('x-user-id')
                const headerUserRole = headersList.get('x-user-role')
                const headerUserEmail = headersList.get('x-user-email')

                if (isImpersonationActive && headerClinicId) {
                    effectiveClinicId = headerClinicId
                    if (headerUserId) effectiveUserId = headerUserId
                    if (headerUserEmail) effectiveUserEmail = headerUserEmail
                    if (headerUserRole) effectiveUserRole = headerUserRole as UserRole
                } else if (headerClinicId) {
                    effectiveClinicId = headerClinicId
                }
            } catch (e) {
                // Ignorar erro se não estiver no contexto Next.js (ex: cron jobs ou testes soltos)
            }
        }

        // Check if user's role is in the allowed roles
        if (!allowedRoles.includes(effectiveUserRole)) {
            log.audit(effectiveUserId, 'unauthorized_access_attempt', {
                userRole: effectiveUserRole,
                allowedRoles,
                email: effectiveUserEmail
            })
            return {
                authorized: false,
                error: `Access denied - Role '${effectiveUserRole}' not authorized`
            }
        }

        return {
            authorized: true,
            user: {
                id: effectiveUserId,
                email: effectiveUserEmail,
                role: effectiveUserRole,
                clinic_id: effectiveClinicId
            }
        }

    } catch (error) {
        log.error('Authorization middleware error', { error })
        return {
            authorized: false,
            error: 'Internal authentication error'
        }
    }
}

/**
 * Helper function to create a 403 Forbidden response
 * @param message - Optional error message
 */
export function forbiddenResponse(message: string = 'Forbidden'): NextResponse {
    return NextResponse.json(
        { error: message },
        { status: 403 }
    )
}

/**
 * Helper function to create a 401 Unauthorized response
 * @param message - Optional error message
 */
export function unauthorizedResponse(message: string = 'Unauthorized'): NextResponse {
    return NextResponse.json(
        { error: message },
        { status: 401 }
    )
}

/**
 * Wrapper function for API route handlers that require specific roles
 * Usage:
 * 
 * export const POST = withRole(['CLINIC_ADMIN', 'SUPER_ADMIN'], async (request, authResult) => {
 *   const { user } = authResult
 *   // Your handler code here
 * })
 */
export function withRole(
    allowedRoles: UserRole[],
    handler: (request: Request, authResult: AuthResult, ...args: any[]) => Promise<NextResponse>
) {
    return async (request: Request, context?: any): Promise<NextResponse> => {
        const authResult = await requireRole(allowedRoles)

        if (!authResult.authorized) {
            if (authResult.error?.includes('No valid session')) {
                return unauthorizedResponse(authResult.error)
            }
            return forbiddenResponse(authResult.error)
        }

        return handler(request, authResult, context)
    }
}
