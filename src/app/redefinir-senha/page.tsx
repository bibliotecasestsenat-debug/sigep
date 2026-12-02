'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

export default function RedefinirSenhaPage() {
  const [novaSenha, setNovaSenha] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  const handleRedefinir = async (e: React.FormEvent) => {
    e.preventDefault()
    setErro('')

    if (novaSenha.length < 6) {
      setErro('A senha deve ter pelo menos 6 caracteres.')
      return
    }

    if (novaSenha !== confirmar) {
      setErro('As senhas não coincidem.')
      return
    }

    setLoading(true)

    const { error } = await supabase.auth.updateUser({ password: novaSenha })

    setLoading(false)

    if (error) {
      setErro('Não foi possível redefinir a senha. O link pode ter expirado.')
      return
    }

    setSucesso(true)
    setTimeout(() => router.push('/login'), 3000)
  }

  return (
    <div style={s.page}>
      <div style={s.card}>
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

        {sucesso ? (
          <div style={{ textAlign: 'center', padding: '20px 0' }}>
            <div style={{ fontSize: '40px', marginBottom: '16px' }}>✓</div>
            <div style={{ fontSize: '18px', fontWeight: '700', color: '#15803d', marginBottom: '8px' }}>Senha redefinida com sucesso!</div>
            <div style={{ fontSize: '13px', color: '#64748b' }}>Redirecionando para o login…</div>
          </div>
        ) : (
          <>
            <div style={s.sectionTitle}>Redefinir senha</div>
            <div style={s.sectionSub}>Escolha uma nova senha para sua conta</div>

            <form onSubmit={handleRedefinir} style={s.form}>
              <div style={s.field}>
                <label style={s.label}>NOVA SENHA</label>
                <input
                  type="password"
                  value={novaSenha}
                  onChange={e => setNovaSenha(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  required
                  style={s.input}
                />
              </div>

              <div style={s.field}>
                <label style={s.label}>CONFIRMAR SENHA</label>
                <input
                  type="password"
                  value={confirmar}
                  onChange={e => setConfirmar(e.target.value)}
                  placeholder="Repita a nova senha"
                  required
                  style={s.input}
                />
              </div>

              {erro && <div style={s.erro}>⚠ {erro}</div>}

              <button
                type="submit"
                disabled={loading}
                style={{ ...s.btn, opacity: loading ? 0.75 : 1, cursor: loading ? 'not-allowed' : 'pointer' }}
              >
                {loading ? 'Salvando…' : '→ Salvar nova senha'}
              </button>
            </form>
          </>
        )}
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
  logoArea: { display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' },
  logoMark: { flexShrink: 0 },
  logoText: { fontSize: '26px', fontWeight: '800', color: '#002969', letterSpacing: '-0.5px', lineHeight: 1 },
  logoSub: { fontSize: '11px', color: '#64748b', marginTop: '3px', lineHeight: 1.3 },
  divider: { height: '1px', background: '#e8ecf0', marginBottom: '24px' },
  sectionTitle: { fontSize: '20px', fontWeight: '700', color: '#0f172a', marginBottom: '4px' },
  sectionSub: { fontSize: '13px', color: '#64748b', marginBottom: '28px' },
  form: { display: 'flex', flexDirection: 'column', gap: '18px' },
  field: { display: 'flex', flexDirection: 'column', gap: '6px' },
  label: { fontSize: '11px', fontWeight: '700', color: '#475569', letterSpacing: '0.08em' },
  input: {
    padding: '13px 16px', border: '1.5px solid #dde3ea', borderRadius: '10px',
    fontSize: '14px', color: '#1e293b', background: '#f4f7fb', outline: 'none',
    width: '100%', boxSizing: 'border-box',
  },
  erro: {
    padding: '12px 14px', background: '#fff1f2', border: '1px solid #fecdd3',
    borderRadius: '8px', color: '#be123c', fontSize: '13px', fontWeight: '500',
  },
  btn: {
    padding: '15px', background: '#002969', color: '#fff', border: 'none',
    borderRadius: '10px', fontSize: '15px', fontWeight: '700', marginTop: '4px',
  },
}
