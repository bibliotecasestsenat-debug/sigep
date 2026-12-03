import { redirect } from 'next/navigation'
import { getSessao } from '@/lib/sessao'
import PrimeiroAcessoClient from './PrimeiroAcessoClient'

export default async function PrimeiroAcessoPage() {
  const { usuario } = await getSessao()
  if (!usuario) redirect('/login')
  if (!usuario.troca_obrigatoria) redirect(usuario.perfil === 'empresa' ? '/empresa' : '/dashboard')
  return <PrimeiroAcessoClient nome={usuario.nome} perfil={usuario.perfil} />
}
