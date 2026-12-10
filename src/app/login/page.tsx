'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { erroAuth, limparCodigo, problemaSenha } from '@/lib/conta'

// recuperar: pede o código por e-mail · codigo: digita o código e a senha nova
type Modo = 'login' | 'recuperar' | 'codigo'

export default function LoginPage() {
  const [modo, setModo] = useState<Modo>('login')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [verSenha, setVerSenha] = useState(false)
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')
  const [codigo, setCodigo] = useState('')
  const [novaSenha, setNovaSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [espera, setEspera] = useState(0) // segundos até poder reenviar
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

  // 1) Envia o código de recuperação para o e-mail
  const enviarCodigo = async () => {
    setLoading(true); setErro(''); setSucesso('')
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/redefinir-senha`,
    })
    setLoading(false)
    if (error) { setErro(erroAuth(error.message)); return false }
    setModo('codigo'); setCodigo('')
    setSucesso(`Enviamos um código para ${email.trim().toLowerCase()}. Ele vale por 1 hora.`)
    setEspera(60)
    const t = setInterval(() => setEspera(x => { if (x <= 1) { clearInterval(t); return 0 } return x - 1 }), 1000)
    return true
  }

  const handleRecuperar = async (e: React.FormEvent) => {
    e.preventDefault()
    await enviarCodigo()
  }

  // 2) Confere o código e grava a senha nova
  const handleCodigo = async (e: React.FormEvent) => {
    e.preventDefault()
    setErro('')
    const p = problemaSenha(novaSenha)
    if (p) { setErro(p); return }
    if (novaSenha !== confirma) { setErro('As duas senhas não são iguais.'); return }
    setLoading(true)
    const v = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: codigo, type: 'recovery' })
    if (v.error) { setLoading(false); setErro(erroAuth(v.error.message)); return }
    const u = await supabase.auth.updateUser({ password: novaSenha })
    setLoading(false)
    if (u.error) { setErro(erroAuth(u.error.message)); return }
    router.push('/dashboard')
    router.refresh()
  }

  return (
    <div style={s.page}>
      <div className="cartao-login" style={s.card}>

        {/* Logo */}
        <div style={s.logoArea}>
          <img src="/logo-sest-senat-vertical.png" alt="SEST SENAT · CNT / SEST SENAT / ITL · Sistema Transporte" style={s.logoImg} />
          <div style={s.logoSub}>Sistema de Gestão do Programa de Aprendizagem</div>
        </div>

        <div style={s.divider}/>

        {/* Título da seção */}
        <div style={s.sectionTitle}>
          {modo === 'login' ? 'Acesso ao sistema' : modo === 'recuperar' ? 'Recuperar senha' : 'Digite o código'}
        </div>
        {modo === 'recuperar' && (
          <div style={s.sectionSub}>Informe o e-mail cadastrado. Vamos enviar um código de confirmação.</div>
        )}
        {modo === 'codigo' && (
          <div style={s.sectionSub}>Abra o e-mail do SIGEP, copie o código e crie a senha nova.</div>
        )}

        {modo === 'codigo' ? (
          <form onSubmit={handleCodigo} style={s.form}>
            {sucesso && <div style={s.sucesso} role="status">{sucesso}</div>}
            <div style={s.field}>
              <label style={s.label} htmlFor="r-codigo">CÓDIGO DE CONFIRMAÇÃO</label>
              <input id="r-codigo" value={codigo} onChange={e => setCodigo(limparCodigo(e.target.value))} inputMode="numeric" autoComplete="one-time-code"
                placeholder="00000000" required minLength={6} style={{ ...s.input, fontSize: '22px', letterSpacing: '0.35em', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }} autoFocus />
            </div>
            <div style={s.field}>
              <label style={s.label} htmlFor="r-senha">NOVA SENHA</label>
              <input id="r-senha" type={verSenha ? 'text' : 'password'} value={novaSenha} onChange={e => setNovaSenha(e.target.value)} placeholder="8+ caracteres, com letras e números" required style={s.input} autoComplete="new-password" />
            </div>
            <div style={s.field}>
              <label style={s.label} htmlFor="r-conf">REPITA A NOVA SENHA</label>
              <input id="r-conf" type={verSenha ? 'text' : 'password'} value={confirma} onChange={e => setConfirma(e.target.value)} required style={s.input} autoComplete="new-password" />
            </div>
            {erro && <div style={s.erro} role="alert">{erro}</div>}
            <button type="submit" disabled={loading} style={{ ...s.btn, opacity: loading ? 0.75 : 1, cursor: loading ? 'not-allowed' : 'pointer' }}>
              {loading ? 'Confirmando…' : 'Confirmar e entrar'}
            </button>
            <button type="button" style={{ ...s.link, alignSelf: 'center' }} disabled={espera > 0 || loading} onClick={enviarCodigo}>
              {espera > 0 ? `Reenviar código em ${espera}s` : 'Não chegou? Reenviar código'}
            </button>
          </form>
        ) : (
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

          {erro && <div style={s.erro} role="alert">{erro}</div>}
          {sucesso && <div style={s.sucesso} role="status">{sucesso}</div>}

          <button
            type="submit"
            disabled={loading}
            style={{ ...s.btn, opacity: loading ? 0.75 : 1, cursor: loading ? 'not-allowed' : 'pointer' }}
          >
            {loading
              ? (modo === 'login' ? 'Entrando…' : 'Enviando…')
              : (modo === 'login' ? 'Entrar no sistema' : 'Enviar código')}
          </button>
        </form>
        )}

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
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
    marginBottom: '24px',
  },
  logoImg: {
    width: '240px',
    maxWidth: '100%',
    height: 'auto',
    marginBottom: '20px',
  },
  logoDivider: {
    width: '1px',
    height: '36px',
    background: '#dde3ea',
    flexShrink: 0,
  },
  logoText: {
    fontSize: '24px',
    fontWeight: '800',
    color: '#002969',
    letterSpacing: '-0.5px',
    lineHeight: 1,
  },
  logoSub: {
    fontSize: '13px',
    color: '#64748b',
    marginTop: '6px',
    lineHeight: 1.4,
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
