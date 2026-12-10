'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { ui, AZUL } from '@/components/ui/estilos'
import { IcCadeado, IcEmail } from '@/components/ui/Icones'
import { emailValido, erroAuth, limparCodigo, problemaSenha } from '@/lib/conta'

const PERFIL: Record<string, string> = {
  adm: 'Administrador', coordenacao: 'Coordenação', prof_efetivo: 'Professor', prof_cnpj: 'Professor CNPJ', empresa: 'Empresa parceira',
}

export default function ContaClient({ nome, perfil, email: emailInicial }: { nome: string; perfil: string; email: string }) {
  const router = useRouter()
  const supabase = createClient()
  const [email, setEmail] = useState(emailInicial)

  // ── Trocar e-mail (código enviado ao e-mail novo) ──
  const [novoEmail, setNovoEmail] = useState('')
  const [codEmail, setCodEmail] = useState('')
  const [passoEmail, setPassoEmail] = useState<1 | 2>(1)
  const [msgEmail, setMsgEmail] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
  const [ocEmail, setOcEmail] = useState(false)

  async function pedirCodigoEmail(e?: React.FormEvent) {
    e?.preventDefault()
    const n = novoEmail.trim().toLowerCase()
    if (!emailValido(n)) { setMsgEmail({ tipo: 'erro', texto: 'Informe um e-mail válido.' }); return }
    if (n === email.toLowerCase()) { setMsgEmail({ tipo: 'erro', texto: 'Este já é o seu e-mail.' }); return }
    setOcEmail(true); setMsgEmail(null)
    const { error } = await supabase.auth.updateUser({ email: n })
    setOcEmail(false)
    if (error) { setMsgEmail({ tipo: 'erro', texto: erroAuth(error.message) }); return }
    setPassoEmail(2); setCodEmail('')
    setMsgEmail({ tipo: 'ok', texto: `Enviamos um código para ${n}. Ele vale por 1 hora.` })
  }

  async function confirmarEmail(e: React.FormEvent) {
    e.preventDefault()
    const n = novoEmail.trim().toLowerCase()
    setOcEmail(true); setMsgEmail(null)
    const { error } = await supabase.auth.verifyOtp({ email: n, token: codEmail, type: 'email_change' })
    if (error) { setOcEmail(false); setMsgEmail({ tipo: 'erro', texto: erroAuth(error.message) }); return }
    const r = await fetch('/api/conta/sincronizar-email', { method: 'POST' })
    const j = await r.json().catch(() => ({}))
    setOcEmail(false)
    if (j.pendente) {
      setMsgEmail({ tipo: 'erro', texto: `Falta confirmar também no e-mail antigo (${email}). Abra a mensagem enviada para ele.` })
      return
    }
    setEmail(j.email ?? n)
    setPassoEmail(1); setNovoEmail(''); setCodEmail('')
    setMsgEmail({ tipo: 'ok', texto: 'E-mail alterado. Use o e-mail novo no próximo login.' })
    router.refresh()
  }

  // ── Trocar senha (código enviado ao e-mail atual) ──
  const [senha, setSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [codSenha, setCodSenha] = useState('')
  const [passoSenha, setPassoSenha] = useState<1 | 2>(1)
  const [msgSenha, setMsgSenha] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
  const [ocSenha, setOcSenha] = useState(false)

  async function pedirCodigoSenha(e?: React.FormEvent) {
    e?.preventDefault()
    const p = problemaSenha(senha)
    if (p) { setMsgSenha({ tipo: 'erro', texto: p }); return }
    if (senha !== confirma) { setMsgSenha({ tipo: 'erro', texto: 'As duas senhas não são iguais.' }); return }
    setOcSenha(true); setMsgSenha(null)
    const { error } = await supabase.auth.reauthenticate()
    setOcSenha(false)
    if (error) { setMsgSenha({ tipo: 'erro', texto: erroAuth(error.message) }); return }
    setPassoSenha(2); setCodSenha('')
    setMsgSenha({ tipo: 'ok', texto: `Enviamos um código para ${email}.` })
  }

  async function confirmarSenha(e: React.FormEvent) {
    e.preventDefault()
    setOcSenha(true); setMsgSenha(null)
    const { error } = await supabase.auth.updateUser({ password: senha, nonce: codSenha })
    setOcSenha(false)
    if (error) { setMsgSenha({ tipo: 'erro', texto: erroAuth(error.message) }); return }
    setPassoSenha(1); setSenha(''); setConfirma(''); setCodSenha('')
    setMsgSenha({ tipo: 'ok', texto: 'Senha alterada. Use a senha nova no próximo login.' })
  }

  const campoCodigo: React.CSSProperties = { ...ui.campo, fontSize: '20px', letterSpacing: '0.3em', textAlign: 'center', maxWidth: '240px' }

  return (
    <div className="pagina" style={{ ...ui.pagina, maxWidth: '760px' }}>
      <div style={ui.cabecalho}>
        <div>
          <h1 style={ui.titulo}>Minha conta</h1>
          <p style={ui.subtitulo}>{nome} · {PERFIL[perfil] ?? perfil}</p>
        </div>
      </div>

      <section style={{ ...ui.card, padding: '22px', marginBottom: '16px' }} aria-labelledby="c-email">
        <div style={st.topo}><span style={{ color: AZUL, display: 'flex' }}><IcEmail tamanho={18} /></span><h2 id="c-email" style={st.h2}>E-mail de acesso</h2></div>
        <p style={st.atual}>Atual: <strong>{email}</strong></p>
        {passoEmail === 1 ? (
          <form onSubmit={pedirCodigoEmail} style={st.form}>
            <div>
              <label style={ui.rotulo} htmlFor="c-novo">E-mail novo</label>
              <input id="c-novo" type="email" style={ui.campo} value={novoEmail} onChange={e => setNovoEmail(e.target.value)} required autoComplete="email" />
            </div>
            <div><button type="submit" style={{ ...ui.btnPrimario, opacity: ocEmail ? 0.6 : 1 }} disabled={ocEmail}>{ocEmail ? 'Enviando…' : 'Enviar código para o e-mail novo'}</button></div>
          </form>
        ) : (
          <form onSubmit={confirmarEmail} style={st.form}>
            <div>
              <label style={ui.rotulo} htmlFor="c-cod-email">Código recebido em {novoEmail.trim().toLowerCase()}</label>
              <input id="c-cod-email" inputMode="numeric" autoComplete="one-time-code" style={campoCodigo} value={codEmail} onChange={e => setCodEmail(limparCodigo(e.target.value))} required minLength={6} placeholder="00000000" autoFocus />
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="submit" style={{ ...ui.btnPrimario, opacity: ocEmail ? 0.6 : 1 }} disabled={ocEmail}>{ocEmail ? 'Confirmando…' : 'Confirmar e-mail novo'}</button>
              <button type="button" style={ui.btnTexto} onClick={() => pedirCodigoEmail()} disabled={ocEmail}>Reenviar código</button>
              <button type="button" style={ui.btnTexto} onClick={() => { setPassoEmail(1); setMsgEmail(null) }}>Cancelar</button>
            </div>
          </form>
        )}
        {msgEmail && <div style={{ ...(msgEmail.tipo === 'ok' ? ui.ok : ui.erro), marginTop: '12px' }} role={msgEmail.tipo === 'ok' ? 'status' : 'alert'}>{msgEmail.texto}</div>}
      </section>

      <section style={{ ...ui.card, padding: '22px' }} aria-labelledby="c-senha">
        <div style={st.topo}><span style={{ color: AZUL, display: 'flex' }}><IcCadeado tamanho={18} /></span><h2 id="c-senha" style={st.h2}>Senha</h2></div>
        <p style={st.atual}>Para trocar a senha, enviamos um código para o seu e-mail atual.</p>
        {passoSenha === 1 ? (
          <form onSubmit={pedirCodigoSenha} style={st.form}>
            <div>
              <label style={ui.rotulo} htmlFor="c-s1">Senha nova</label>
              <input id="c-s1" type="password" style={ui.campo} value={senha} onChange={e => setSenha(e.target.value)} required autoComplete="new-password" />
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>Pelo menos 8 caracteres, com letras e números.</div>
            </div>
            <div>
              <label style={ui.rotulo} htmlFor="c-s2">Repita a senha nova</label>
              <input id="c-s2" type="password" style={ui.campo} value={confirma} onChange={e => setConfirma(e.target.value)} required autoComplete="new-password" />
            </div>
            <div><button type="submit" style={{ ...ui.btnPrimario, opacity: ocSenha ? 0.6 : 1 }} disabled={ocSenha}>{ocSenha ? 'Enviando…' : 'Enviar código'}</button></div>
          </form>
        ) : (
          <form onSubmit={confirmarSenha} style={st.form}>
            <div>
              <label style={ui.rotulo} htmlFor="c-cod-senha">Código recebido em {email}</label>
              <input id="c-cod-senha" inputMode="numeric" autoComplete="one-time-code" style={campoCodigo} value={codSenha} onChange={e => setCodSenha(limparCodigo(e.target.value))} required minLength={6} placeholder="00000000" autoFocus />
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="submit" style={{ ...ui.btnPrimario, opacity: ocSenha ? 0.6 : 1 }} disabled={ocSenha}>{ocSenha ? 'Salvando…' : 'Salvar senha nova'}</button>
              <button type="button" style={ui.btnTexto} onClick={() => pedirCodigoSenha()} disabled={ocSenha}>Reenviar código</button>
              <button type="button" style={ui.btnTexto} onClick={() => { setPassoSenha(1); setMsgSenha(null) }}>Cancelar</button>
            </div>
          </form>
        )}
        {msgSenha && <div style={{ ...(msgSenha.tipo === 'ok' ? ui.ok : ui.erro), marginTop: '12px' }} role={msgSenha.tipo === 'ok' ? 'status' : 'alert'}>{msgSenha.texto}</div>}
      </section>
    </div>
  )
}

const st: Record<string, React.CSSProperties> = {
  topo: { display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' },
  h2: { fontSize: '15px', fontWeight: 700, color: '#0f172a' },
  atual: { fontSize: '13px', color: '#475569', margin: '0 0 14px' },
  form: { display: 'grid', gap: '12px', maxWidth: '440px' },
}
