'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { ui } from '@/components/ui/estilos'
import { IcCadeado } from '@/components/ui/Icones'

export default function PrimeiroAcessoClient({ nome, perfil }: { nome: string; perfil: string }) {
  const router = useRouter()
  const supabase = createClient()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    if (senha !== confirma) { setErro('As duas senhas não são iguais.'); return }
    setSalvando(true)
    const r = await fetch('/api/conta/primeiro-acesso', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, senha }),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) { setErro(j.error ?? 'Não foi possível salvar.'); setSalvando(false); return }
    // Entra de novo já com o e-mail e a senha novos
    await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha })
    router.push(perfil === 'empresa' ? '/empresa' : '/dashboard')
    router.refresh()
  }

  async function sair() {
    await supabase.auth.signOut()
    router.push('/login'); router.refresh()
  }

  return (
    <main style={st.fundo}>
      <div style={st.card}>
        <img src="/logo-sest-senat-vertical.png" alt="SEST SENAT · CNT / SEST SENAT / ITL · Sistema Transporte" style={{ width: '200px', height: 'auto', marginBottom: '24px' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#002969', marginBottom: '6px' }}>
          <IcCadeado tamanho={20} />
          <h1 style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>Primeiro acesso</h1>
        </div>
        <p style={{ fontSize: '14px', color: '#475569', lineHeight: 1.6, marginBottom: '22px' }}>
          Olá, {nome}. Antes de continuar, cadastre o e-mail que vai usar para entrar no SIGEP e crie uma senha nova.
          A senha provisória deixa de funcionar.
        </p>
        <form onSubmit={enviar} style={{ display: 'grid', gap: '14px' }}>
          <div>
            <label style={ui.rotulo} htmlFor="pa-email">E-mail da empresa</label>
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
            {salvando ? 'Salvando…' : 'Salvar e entrar'}
          </button>
          <button type="button" style={{ ...ui.btnTexto, justifyContent: 'center' }} onClick={sair}>Sair</button>
        </form>
      </div>
    </main>
  )
}

const st: Record<string, React.CSSProperties> = {
  fundo: { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f0f4f8', padding: '24px' },
  card: { width: '100%', maxWidth: '440px', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '32px' },
}
