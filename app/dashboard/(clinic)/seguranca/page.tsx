import { redirect } from 'next/navigation'

export default function SecuritySettingsRedirectPage() {
    redirect('/dashboard/perfil?tab=security')
}
