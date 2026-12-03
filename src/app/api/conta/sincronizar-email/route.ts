import { NextResponse } from 'next/server'
import { clienteServico, usuarioDaSessao } from '@/lib/supabase/admin'

// Depois de confirmar o e-mail novo por código, copia o e-mail do login para o cadastro.
export async function POST() {
  const usuario = await usuarioDaSessao()
  if (!usuario) return NextResponse.json({ error: 'Faça login novamente.' }, { status: 401 })
  const admin = clienteServico()
  const { data, error } = await admin.auth.admin.getUserById(usuario.id)
  if (error || !data?.user?.email) return NextResponse.json({ error: 'Faça login novamente.' }, { status: 401 })
  await admin.from('usuarios').update({ email: data.user.email.toLowerCase() } as never).eq('id', usuario.id)
  return NextResponse.json({ email: data.user.email.toLowerCase(), pendente: data.user.new_email ?? null })
}
