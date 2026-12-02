'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

type Modo = 'login' | 'recuperar'

export default function LoginPage() {
  const [modo, setModo] = useState<Modo>('login')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [verSenha, setVerSenha] = useState(false)
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')
  const router = useRouter()
  const supabase = createClient()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setErro('')

    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })

    if (error) {
      setErro('E-mail ou senha incorretos. Verifique e tente novamente.')
      setLoading(false)
      return
    }

    router.push('/dashboard')
    router.refresh()
  }

  const handleRecuperar = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setErro('')
    setSucesso('')

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    })

    setLoading(false)

    if (error) {
      setErro('Não foi possível enviar o e-mail. Verifique o endereço informado.')
      return
    }

    setSucesso('Link de redefinição enviado! Verifique sua caixa de entrada.')
  }

  return (
    <div style={s.page}>
      <div style={s.card}>

        {/* Logo */}
        <div style={s.logoArea}>
          <div style={s.logoMark}>
            <svg viewBox="0 0 44 44" width="44" height="44" fill="none">
              <rect width="44" height="44" rx="10" fill="#002969"/>
              <text x="6" y="17" fontFamily="Arial" fontWeight="800" fontSize="10" fill="#fff" letterSpacing="1">SEST</text>
              <line x1="6" y1="22" x2="38" y2="22" stroke="rgba(255,255,255,0.25)" strokeWidth="1"/>
              <text x="6" y="34" fontFamily="Arial" fontWeight="800" fontSize="10" fill="#fff" letterSpacing="1">SENAT</text>
            </svg>
          </div>
          <div>
            <div style={s.logoText}>SIGEP</div>
            <div style={s.logoSub}>Sistema de Gestão do Programa de Aprendizagem</div>
          </div>
        </div>

        <div style={s.divider}/>

        {/* Título da seção */}
        <div style={s.sectionTitle}>
          {modo === 'login' ? 'Acesso ao sistema' : 'Recuperar senha'}
        </div>
        <div style={s.sectionSub}>
          {modo === 'login'
            ? 'Unidade Operacional Serra — DN122'
            : 'Informe seu e-mail institucional para receber o link de redefinição'}
        </div>

        {/* Formulário */}
        <form onSubmit={modo === 'login' ? handleLogin : handleRecuperar} style={s.form}>
          <div style={s.field}>
            <label style={s.label}>E-MAIL</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="usuario@sestsenat.org.br"
              required
              style={s.input}
              autoComplete="email"
            />
          </div>

          {modo === 'login' && (
            <div style={s.field}>
              <div style={s.labelRow}>
                <label style={s.label}>SENHA</label>
                <button
                  type="button"
                  style={s.verBtn}
                  onClick={() => setVerSenha(v => !v)}
                >
                  {verSenha ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
              <input
                type={verSenha ? 'text' : 'password'}
                value={senha}
                onChange={e => setSenha(e.target.value)}
                placeholder="••••••••"
                required
                style={s.input}
                autoComplete="current-password"
              />
            </div>
          )}

          {erro && <div style={s.erro}>⚠ {erro}</div>}
          {sucesso && <div style={s.sucesso}>✓ {sucesso}</div>}

          <button
            type="submit"
            disabled={loading}
            style={{ ...s.btn, opacity: loading ? 0.75 : 1, cursor: loading ? 'not-allowed' : 'pointer' }}
          >
            {loading
              ? (modo === 'login' ? 'Entrando…' : 'Enviando…')
              : (modo === 'login' ? '→ Entrar no Sistema' : '→ Enviar link de recuperação')}
          </button>
        </form>

        {/* Alternar modo */}
        <div style={s.toggle}>
          {modo === 'login' ? (
            <>
              Esqueceu sua senha?{' '}
              <button style={s.link} onClick={() => { setModo('recuperar'); setErro(''); setSucesso('') }}>
                Recuperar acesso
              </button>
            </>
          ) : (
            <button style={s.link} onClick={() => { setModo('login'); setErro(''); setSucesso('') }}>
              ← Voltar ao login
            </button>
          )}
        </div>

        {/* Rodapé */}
        <div style={s.footer}>
          <span style={s.footerText}>CNT / SEST SENAT / ITL</span>
          <span style={s.footerSep}>·</span>
          <span style={s.footerText}>Sistema Transporte</span>
        </div>
      </div>
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(145deg, #001f52 0%, #0040a0 55%, #001a44 100%)',
    padding: '24px 16px',
    fontFamily: "'Inter', 'Segoe UI', Arial, sans-serif",
  },
  card: {
    background: '#fff',
    borderRadius: '20px',
    padding: '44px 40px 36px',
    width: '100%',
    maxWidth: '460px',
    boxShadow: '0 32px 80px rgba(0,0,0,0.35)',
  },
  logoArea: {
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
    marginBottom: '24px',
  },
  logoMark: {
    flexShrink: 0,
  },
  logoText: {
    fontSize: '26px',
    fontWeight: '800',
    color: '#002969',
    letterSpacing: '-0.5px',
    lineHeight: 1,
  },
  logoSub: {
    fontSize: '11px',
    color: '#64748b',
    marginTop: '3px',
    lineHeight: 1.3,
  },
  divider: {
    height: '1px',
    background: '#e8ecf0',
    marginBottom: '24px',
  },
  sectionTitle: {
    fontSize: '20px',
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: '4px',
  },
  sectionSub: {
    fontSize: '13px',
    color: '#64748b',
    marginBottom: '28px',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '18px',
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  labelRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    fontSize: '11px',
    fontWeight: '700',
    color: '#475569',
    letterSpacing: '0.08em',
  },
  verBtn: {
    background: 'none',
    border: 'none',
    fontSize: '11px',
    color: '#002969',
    cursor: 'pointer',
    fontWeight: '600',
    padding: 0,
  },
  input: {
    padding: '13px 16px',
    border: '1.5px solid #dde3ea',
    borderRadius: '10px',
    fontSize: '14px',
    color: '#1e293b',
    background: '#f4f7fb',
    outline: 'none',
    transition: 'border-color 0.2s',
    width: '100%',
    boxSizing: 'border-box',
  },
  erro: {
    padding: '12px 14px',
    background: '#fff1f2',
    border: '1px solid #fecdd3',
    borderRadius: '8px',
    color: '#be123c',
    fontSize: '13px',
    fontWeight: '500',
  },
  sucesso: {
    padding: '12px 14px',
    background: '#f0fdf4',
    border: '1px solid #bbf7d0',
    borderRadius: '8px',
    color: '#15803d',
    fontSize: '13px',
    fontWeight: '500',
  },
  btn: {
    padding: '15px',
    background: '#002969',
    color: '#fff',
    border: 'none',
    borderRadius: '10px',
    fontSize: '15px',
    fontWeight: '700',
    letterSpacing: '0.3px',
    marginTop: '4px',
    transition: 'background 0.2s',
  },
  toggle: {
    marginTop: '20px',
    textAlign: 'center',
    fontSize: '13px',
    color: '#64748b',
  },
  link: {
    background: 'none',
    border: 'none',
    color: '#002969',
    fontWeight: '700',
    fontSize: '13px',
    cursor: 'pointer',
    textDecoration: 'underline',
    padding: 0,
  },
  footer: {
    marginTop: '28px',
    paddingTop: '20px',
    borderTop: '1px solid #e8ecf0',
    textAlign: 'center',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    gap: '8px',
  },
  footerText: {
    fontSize: '11px',
    color: '#94a3b8',
    fontWeight: '600',
    letterSpacing: '0.05em',
  },
  footerSep: {
    color: '#cbd5e1',
    fontSize: '12px',
  },
}
