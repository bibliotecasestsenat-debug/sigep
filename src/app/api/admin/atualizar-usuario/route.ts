import { NextResponse } from 'next/server'
import type { Perfil } from '@/types/database'
import { clienteServico, usuarioDaSessao, emailValido, problemaSenha } from '@/lib/supabase/admin'

// ADM altera nome, e-mail, senha, perfil, CNPJ e a exigência de troca no próximo acesso.
export async function POST(request: Request) {
  const quem = await usuarioDaSessao()
  if (!quem) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  if (quem.perfil !== 'adm') return NextResponse.json({ error: 'Apenas administradores podem alterar usuários.' }, { status: 403 })

  const b = (await request.json()) as {
    id: string; nome?: string; email?: string; senha?: string; perfil?: Perfil; cnpj?: string | null; troca_obrigatoria?: boolean
  }
  if (!b.id) return NextResponse.json({ error: 'Usuário não informado.' }, { status: 400 })

  const email = b.email?.trim().toLowerCase()
  if (email !== undefined && !emailValido(email)) return NextResponse.json({ error: 'E-mail inválido.' }, { status: 400 })
  if (b.senha) {
    const p = problemaSenha(b.senha)
    if (p) return NextResponse.json({ error: p }, { status: 400 })
  }
  if (b.perfil === 'empresa' && b.cnpj !== undefined && (b.cnpj ?? '').replace(/\D/g, '').length !== 14) {
    return NextResponse.json({ error: 'CNPJ precisa ter 14 dígitos.' }, { status: 400 })
  }

  const admin = clienteServico()
  if (email || b.senha) {
    const { error } = await admin.auth.admin.updateUserById(b.id, {
      ...(email ? { email, email_confirm: true } : {}),
      ...(b.senha ? { password: b.senha } : {}),
    })
    if (error) {
      const msg = /already|registered|exists/i.test(error.message) ? 'Este e-mail já está em uso por outro acesso.' : error.message
      return NextResponse.json({ error: msg }, { status: 400 })
    }
  }

  const campos: Record<string, unknown> = {}
  if (b.nome !== undefined) campos.nome = b.nome.trim()
  if (email) campos.email = email
  if (b.perfil) campos.perfil = b.perfil
  if (b.cnpj !== undefined) campos.cnpj = b.cnpj ? b.cnpj.replace(/\D/g, '') : null
  if (b.troca_obrigatoria !== undefined) campos.troca_obrigatoria = b.troca_obrigatoria
  if (Object.keys(campos).length) {
    const { error } = await admin.from('usuarios').update(campos as never).eq('id', b.id)
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  }

  return NextResponse.json({ success: true })
}
