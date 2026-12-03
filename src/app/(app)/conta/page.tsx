import { getSessao } from '@/lib/sessao'
import { redirect } from 'next/navigation'
import ContaClient from './ContaClient'

export default async function ContaPage() {
  const { supabase, usuario } = await getSessao()
  if (!usuario) redirect('/login')
  const { data: { user } } = await supabase.auth.getUser()
  return <ContaClient nome={usuario.nome} perfil={usuario.perfil} email={user?.email ?? usuario.email ?? ''} />
}
