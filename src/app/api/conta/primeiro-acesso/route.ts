import { NextResponse } from 'next/server'
import { clienteServico, usuarioDaSessao, emailValido, problemaSenha, DOMINIO_PROVISORIO } from '@/lib/supabase/admin'

// Primeiro acesso: o usuário troca a senha provisória e o e-mail provisório.
export async function POST(request: Request) {
  const usuario = await usuarioDaSessao()
  if (!usuario) return NextResponse.json({ error: 'Faça login novamente.' }, { status: 401 })
  if (!usuario.troca_obrigatoria) return NextResponse.json({ error: 'Este acesso já foi configurado.' }, { status: 400 })

  const { email, senha } = (await request.json()) as { email?: string; senha?: string }
  const novoEmail = (email ?? '').trim().toLowerCase()
  if (!emailValido(novoEmail) || novoEmail.endsWith('@' + DOMINIO_PROVISORIO)) {
    return NextResponse.json({ error: 'Informe um e-mail válido da empresa.' }, { status: 400 })
  }
  const p = problemaSenha(senha ?? '')
  if (p) return NextResponse.json({ error: p }, { status: 400 })

  const admin = clienteServico()
  const { error } = await admin.auth.admin.updateUserById(usuario.id, { email: novoEmail, password: senha, email_confirm: true })
  if (error) {
    const msg = /already|registered|exists/i.test(error.message) ? 'Este e-mail já está em uso por outro acesso.' : error.message
    return NextResponse.json({ error: msg }, { status: 400 })
  }
  await admin.from('usuarios').update({ email: novoEmail, troca_obrigatoria: false }).eq('id', usuario.id)

  return NextResponse.json({ success: true })
}
