import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * API: Health Insurances (Operadoras)
 * GET /api/health-insurances - Listar operadoras
 * POST /api/health-insurances - Criar operadora
 */

import { type NextRequest } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { handleApiError, UnauthorizedError, ForbiddenError, BadRequestError } from '@/lib/utils/errors'
import { successResponse, paginatedResponse, parsePaginationParams, buildPaginatedData } from '@/lib/utils/responses'
import {
    createHealthInsuranceSchema,
    listHealthInsurancesQuerySchema
} from '@/lib/validations/health-insurance'

export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        let userId = request.headers.get('x-user-id')
        let userRole = request.headers.get('x-user-role')
        let userClinicId = request.headers.get('x-clinic-id')

        if (!userId) {
            const authClient = await createClient()
            const { data: { user } } = await authClient.auth.getUser()
            if (user) {
                userId = user.id
                const { data: profile } = await authClient
                    .from('users')
                    .select('role, clinic_id')
                    .eq('id', user.id)
                    .single()
                if (profile) {
                    userRole = (profile as any).role
                    userClinicId = (profile as any).clinic_id
                }
            }
        }

        if (!userId) {
            throw new UnauthorizedError('Não autorizado')
        }

        const allowedReadRoles = ['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST']
        if (!allowedReadRoles.includes(userRole || '')) {
            throw new ForbiddenError('Acesso negado a convênios')
        }

        const { searchParams } = new URL(request.url)
        const query = listHealthInsurancesQuerySchema.parse(Object.fromEntries(searchParams))
        const { page, pageSize, offset } = parsePaginationParams(searchParams)

        // Use service role for admins
        const supabase = (userRole === 'SUPER_ADMIN' || userRole === 'CLINIC_ADMIN')
            ? createServiceRoleClient()
            : await createClient()

        let queryBuilder = supabase
            .from('health_insurances')
            .select('*', { count: 'exact' })
            .is('deleted_at', null)

        // Filter by clinic (sempre aplicar quando clinicId está definido, inclusive durante impersonação de SUPER_ADMIN)
        if (userRole !== 'SUPER_ADMIN') {
            if (!userClinicId) {
                throw new ForbiddenError('Clínica não identificada')
            }
            queryBuilder = queryBuilder.eq('clinic_id', userClinicId)
        } else if (userClinicId) {
            queryBuilder = queryBuilder.eq('clinic_id', userClinicId)
        }

        // Apply filters
        if (query.status) {
            queryBuilder = queryBuilder.eq('status', query.status)
        }

        if (query.search) {
            queryBuilder = queryBuilder.or(`name.ilike.%${query.search}%,code.ilike.%${query.search}%`)
        }

        // Order and paginate
        queryBuilder = queryBuilder
            .order('name', { ascending: true })
            .range(offset, offset + pageSize - 1)

        const { data, count, error } = await queryBuilder

        if (error) throw error

        // Add plans and patients count for each insurance
        const insurancesWithCounts = await Promise.all(
            (data || []).map(async (insurance: any) => {
                const [plansRes, patientsRes] = await Promise.all([
                    supabase
                        .from('health_insurance_plans')
                        .select('*', { count: 'exact', head: true })
                        .eq('health_insurance_id', insurance.id)
                        .eq('status', 'ACTIVE')
                        .is('deleted_at', null),
                    supabase
                        .from('patients')
                        .select('*', { count: 'exact', head: true })
                        .eq('health_insurance_id', insurance.id)
                        .is('deleted_at', null)
                ])

                return {
                    ...insurance,
                    plans_count: plansRes.count || 0,
                    patients_count: patientsRes.count || 0
                }
            })
        )

        return paginatedResponse(
            buildPaginatedData(insurancesWithCounts, count || 0, page, pageSize)
        )
    } catch (error) {
        request.log.error('health-insurances', { error: error instanceof Error ? error.message : String(error) })
        return handleApiError(error)
    }
})

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        let userId = request.headers.get('x-user-id')
        let userRole = request.headers.get('x-user-role')
        let userClinicId = request.headers.get('x-clinic-id')

        if (!userId) {
            const authClient = await createClient()
            const { data: { user } } = await authClient.auth.getUser()
            if (user) {
                userId = user.id
                const { data: profile } = await authClient
                    .from('users')
                    .select('role, clinic_id')
                    .eq('id', user.id)
                    .single()
                if (profile) {
                    userRole = (profile as any).role
                    userClinicId = (profile as any).clinic_id
                }
            }
        }

        if (!userId) {
            throw new UnauthorizedError('Não autorizado')
        }

        const allowedCreateRoles = ['SUPER_ADMIN', 'CLINIC_ADMIN', 'RECEPTIONIST']
        if (!allowedCreateRoles.includes(userRole || '')) {
            throw new ForbiddenError('Apenas administradores e recepcionistas podem cadastrar convênios')
        }

        const body = await request.json()
        const validatedData = createHealthInsuranceSchema.parse(body)

        // Determine clinic_id
        let clinicId = userClinicId
        if (userRole === 'SUPER_ADMIN' && body.clinic_id) {
            clinicId = body.clinic_id
        }

        if (!clinicId) {
            throw new BadRequestError('Clínica não identificada')
        }

        const supabase = createServiceRoleClient()

        // Check for duplicate name in the same clinic
        const { data: existing } = await supabase
            .from('health_insurances')
            .select('id')
            .eq('clinic_id', clinicId)
            .eq('name', validatedData.name)
            .is('deleted_at', null)
            .single()

        if (existing) {
            throw new BadRequestError('Já existe uma operadora com este nome nesta clínica')
        }

        // Create the health insurance
        const { data, error } = await supabase
            .from('health_insurances')
            .insert({
                clinic_id: clinicId,
                name: validatedData.name,
                code: validatedData.code || null,
                phone: validatedData.phone || null,
                email: validatedData.email || null,
                notes: validatedData.notes || null,
                status: 'ACTIVE',
                tiss_version: validatedData.tiss_version || '4.01.00',
            } as any)
            .select()
            .single()

        if (error) throw error

        return successResponse(data, { status: 201 })
    } catch (error) {
        request.log.error('health-insurances', { error: error instanceof Error ? error.message : String(error) })
        return handleApiError(error)
    }
})
