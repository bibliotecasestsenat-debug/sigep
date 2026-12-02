import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import ImportarClient from './ImportarClient'

export default async function ImportarPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: usuario } = await supabase.from('usuarios').select('*').eq('id', user.id).single()
  if (!usuario || usuario.perfil !== 'adm') redirect('/dashboard')

  return <ImportarClient usuarioId={user.id} />
}
