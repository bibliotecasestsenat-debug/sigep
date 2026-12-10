'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { ui } from '@/components/ui/estilos'
import { IcCadeado } from '@/components/ui/Icones'
import { emailValido, erroAuth, limparCodigo, problemaSenha } from '@/lib/conta'

export default function PrimeiroAcessoClient({ nome, perfil }: { nome: string; perfil: string }) {
  const router = useRouter()
  const supabase = createClient()
  const [passo, setPasso] = useState<1 | 2>(1)
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [salvando, setSalvando] = useState(false)
  const novoEmail = email.trim().toLowerCase()

  // Passo 1: confere a senha e manda o código para o e-mail novo
  async function pedirCodigo(e?: React.FormEvent) {
    e?.preventDefault()
    setErro(''); setAviso('')
    if (!emailValido(novoEmail) || novoEmail.endsWith('.invalid')) { setErro('Informe um e-mail válido.'); return }
    const p = problemaSenha(senha)
    if (p) { setErro(p); return }
    if (senha !== confirma) { setErro('As duas senhas não são iguais.'); return }
    setSalvando(true)
    const { error } = await supabase.auth.updateUser({ email: novoEmail })
    setSalvando(false)
    if (error) { setErro(erroAuth(error.message)); return }
    setPasso(2); setCodigo('')
    setAviso(`Enviamos um código para ${novoEmail}. Ele vale por 1 hora. Veja também a caixa de spam.`)
  }

  // Passo 2: confirma o código, grava a senha e libera o acesso
  async function confirmar(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    setSalvando(true)
    const v = await supabase.auth.verifyOtp({ email: novoEmail, token: codigo, type: 'email_change' })
    if (v.error) { setSalvando(false); setErro(erroAuth(v.error.message)); return }
    const r = await fetch('/api/conta/primeiro-acesso', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ senha }),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) { setErro(j.error ?? 'Não foi possível salvar.'); setSalvando(false); return }
    // Entra de novo já com o e-mail e a senha novos
    await supabase.auth.signInWithPassword({ email: novoEmail, password: senha })
    router.push(perfil === 'empresa' ? '/empresa' : '/dashboard')
    router.refresh()
  }

  async function sair() {
    await supabase.auth.signOut()
    router.push('/login'); router.refresh()
  }

  return (
    <main style={st.fundo}>
      <div className="cartao-login" style={st.card}>
        <img src="/logo-sest-senat-vertical.png" alt="SEST SENAT · CNT / SEST SENAT / ITL · Sistema Transporte" style={{ width: '200px', height: 'auto', marginBottom: '24px' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#002969', marginBottom: '6px' }}>
          <IcCadeado tamanho={20} />
          <h1 style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>Primeiro acesso</h1>
          <span style={{ marginLeft: 'auto', fontSize: '12px', color: '#64748b' }}>Passo {passo} de 2</span>
        </div>

        {passo === 1 ? (
          <>
            <p style={{ fontSize: '14px', color: '#475569', lineHeight: 1.6, marginBottom: '22px' }}>
              Olá, {nome}. Cadastre o e-mail que vai usar para entrar no SIGEP e crie uma senha nova.
              Vamos mandar um código para esse e-mail, para confirmar que ele é seu.
            </p>
            <form onSubmit={pedirCodigo} style={{ display: 'grid', gap: '14px' }}>
              <div>
                <label style={ui.rotulo} htmlFor="pa-email">{perfil === 'empresa' ? 'E-mail da empresa' : 'Seu e-mail'}</label>
                <input id="pa-email" type="email" autoComplete="email" required style={ui.campo} value={email} onChange={e => setEmail(e.target.value)} placeholder="rh@empresa.com.br" />
              </div>
              <div>
                <label style={ui.rotulo} htmlFor="pa-senha">Nova senha</label>
                <input id="pa-senha" type="password" autoComplete="new-password" required minLength={8} style={ui.campo} value={senha} onChange={e => setSenha(e.target.value)} />
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>Pelo menos 8 caracteres, com letras e números.</div>
              </div>
              <div>
                <label style={ui.rotulo} htmlFor="pa-conf">Repita a nova senha</label>
                <input id="pa-conf" type="password" autoComplete="new-password" required style={ui.campo} value={confirma} onChange={e => setConfirma(e.target.value)} />
              </div>
              {erro && <div style={ui.erro} role="alert">{erro}</div>}
              <button type="submit" style={{ ...ui.btnPrimario, justifyContent: 'center', padding: '11px', opacity: salvando ? 0.6 : 1 }} disabled={salvando}>
                {salvando ? 'Enviando código…' : 'Enviar código para o e-mail'}
              </button>
              <button type="button" style={{ ...ui.btnTexto, justifyContent: 'center' }} onClick={sair}>Sair</button>
            </form>
          </>
        ) : (
          <form onSubmit={confirmar} style={{ display: 'grid', gap: '14px', marginTop: '14px' }}>
            {aviso && <div style={ui.ok} role="status">{aviso}</div>}
            <div>
              <label style={ui.rotulo} htmlFor="pa-codigo">Código de confirmação</label>
              <input id="pa-codigo" inputMode="numeric" autoComplete="one-time-code" required minLength={6} autoFocus
                style={{ ...ui.campo, fontSize: '22px', letterSpacing: '0.35em', textAlign: 'center' }}
                value={codigo} onChange={e => setCodigo(limparCodigo(e.target.value))} placeholder="00000000" />
            </div>
            {erro && <div style={ui.erro} role="alert">{erro}</div>}
            <button type="submit" style={{ ...ui.btnPrimario, justifyContent: 'center', padding: '11px', opacity: salvando ? 0.6 : 1 }} disabled={salvando}>
              {salvando ? 'Confirmando…' : 'Confirmar e entrar'}
            </button>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <button type="button" style={ui.btnTexto} onClick={() => { setPasso(1); setErro(''); setAviso('') }}>Trocar e-mail</button>
              <button type="button" style={ui.btnTexto} disabled={salvando} onClick={() => pedirCodigo()}>Reenviar código</button>
            </div>
          </form>
        )}
      </div>
    </main>
  )
}

const st: Record<string, React.CSSProperties> = {
  fundo: { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f0f4f8', padding: '24px' },
  card: { width: '100%', maxWidth: '440px', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '32px' },
}
