import { NextResponse } from 'next/server'
import { clienteServico, usuarioDaSessao, problemaSenha, DOMINIO_PROVISORIO } from '@/lib/supabase/admin'

// Primeiro acesso: o e-mail novo já foi confirmado por código (verifyOtp na tela).
// Aqui o servidor confere isso, grava a senha nova e libera o acesso.
export async function POST(request: Request) {
  const usuario = await usuarioDaSessao()
  if (!usuario) return NextResponse.json({ error: 'Faça login novamente.' }, { status: 401 })
  if (!usuario.troca_obrigatoria) return NextResponse.json({ error: 'Este acesso já foi configurado.' }, { status: 400 })

  const { senha } = (await request.json()) as { senha?: string }
  const p = problemaSenha(senha ?? '')
  if (p) return NextResponse.json({ error: p }, { status: 400 })

  const admin = clienteServico()
  const { data: auth, error: e1 } = await admin.auth.admin.getUserById(usuario.id)
  if (e1 || !auth?.user) return NextResponse.json({ error: 'Faça login novamente.' }, { status: 401 })
  const email = (auth.user.email ?? '').toLowerCase()
  if (!email || email.endsWith('@' + DOMINIO_PROVISORIO) || auth.user.new_email) {
    return NextResponse.json({ error: 'Confirme o e-mail novo com o código antes de continuar.' }, { status: 400 })
  }

  const { error } = await admin.auth.admin.updateUserById(usuario.id, { password: senha })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  await admin.from('usuarios').update({ email, troca_obrigatoria: false } as never).eq('id', usuario.id)

  return NextResponse.json({ success: true })
}
