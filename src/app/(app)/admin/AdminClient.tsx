'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import type { Usuario, Perfil } from '@/types/database'
import Modal from '@/components/ui/Modal'
import { ui } from '@/components/ui/estilos'
import { BotaoIcone, IcBuscar, IcChave, IcDownload, IcMais, IcPredio, IcDocumento } from '@/components/ui/Icones'

interface Props { usuariosIniciais: Usuario[] }

const PERFIL_LABEL: Record<string, string> = {
  adm: 'Administrador', coordenacao: 'Coordenação',
  prof_efetivo: 'Professor efetivo', prof_cnpj: 'Professor CNPJ',
  empresa: 'Empresa parceira',
}
const DOMINIO_PROVISORIO = 'empresa.sigep.invalid'

function fmtCNPJ(c?: string | null) {
  const n = (c ?? '').replace(/\D/g, '')
  return n.length === 14 ? n.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : (c || '—')
}

type Form = { id?: string; nome: string; email: string; senha: string; perfil: Perfil; cnpj: string; troca_obrigatoria: boolean }
const VAZIO: Form = { nome: '', email: '', senha: '', perfil: 'prof_cnpj', cnpj: '', troca_obrigatoria: false }

export default function AdminClient({ usuariosIniciais }: Props) {
  const supabase = createClient()
  const [usuarios, setUsuarios] = useState(usuariosIniciais)
  const [grupo, setGrupo] = useState<'equipe' | 'empresas'>('equipe')
  const [busca, setBusca] = useState('')
  const [form, setForm] = useState<Form | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [msg, setMsg] = useState('')

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase()
    const qd = q.replace(/\D/g, '')
    return usuarios.filter(u =>
      (grupo === 'empresas' ? u.perfil === 'empresa' : u.perfil !== 'empresa') &&
      (!q || u.nome.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || (qd.length >= 3 && (u.cnpj ?? '').includes(qd))),
    )
  }, [usuarios, grupo, busca])
  const nEmpresas = usuarios.filter(u => u.perfil === 'empresa').length
  const pendentes = usuarios.filter(u => u.perfil === 'empresa' && u.troca_obrigatoria).length

  async function recarregar() {
    const { data } = await supabase.from('usuarios').select('*').order('nome')
    setUsuarios((data ?? []) as Usuario[])
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!form) return
    setErro('')
    if (form.perfil === 'empresa' && form.cnpj.replace(/\D/g, '').length !== 14) { setErro('Informe o CNPJ com 14 dígitos.'); return }
    setSalvando(true)
    const novo = !form.id
    const res = await fetch(novo ? '/api/admin/criar-usuario' : '/api/admin/atualizar-usuario', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(novo
        ? { nome: form.nome, email: form.email, senha: form.senha, perfil: form.perfil, cnpj: form.perfil === 'empresa' ? form.cnpj : undefined, troca_obrigatoria: form.troca_obrigatoria }
        : { id: form.id, nome: form.nome, email: form.email, senha: form.senha || undefined, perfil: form.perfil, cnpj: form.perfil === 'empresa' ? form.cnpj : null, troca_obrigatoria: form.troca_obrigatoria }),
    })
    const j = await res.json().catch(() => ({}))
    setSalvando(false)
    if (!res.ok) { setErro(j.error ?? 'Não foi possível salvar.'); return }
    setMsg(novo ? `Acesso de ${form.nome} criado.` : `Acesso de ${form.nome} atualizado.`)
    setForm(null)
    await recarregar()
  }

  function editar(u: Usuario) {
    setErro('')
    setForm({ id: u.id, nome: u.nome, email: u.email, senha: '', perfil: u.perfil, cnpj: fmtCNPJ(u.cnpj) === '—' ? '' : fmtCNPJ(u.cnpj), troca_obrigatoria: !!u.troca_obrigatoria })
  }

  return (
    <div className="pagina" style={ui.pagina}>
      <div style={ui.cabecalho}>
        <div>
          <h1 style={ui.titulo}>Administração</h1>
          <p style={ui.subtitulo}>Acessos ao SIGEP · {usuarios.length - nEmpresas} da equipe · {nEmpresas} empresas{pendentes ? ` (${pendentes} ainda sem o primeiro acesso)` : ''}</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <Link href="/admin/anulacoes" style={{ ...ui.btnSecundario, textDecoration: 'none' }}><IcDocumento tamanho={16} /> Documentos anulados</Link>
          <Link href="/admin/importar" style={{ ...ui.btnSecundario, textDecoration: 'none' }}><IcDownload tamanho={16} /> Importar planilha</Link>
          <button style={ui.btnPrimario} onClick={() => { setErro(''); setForm({ ...VAZIO, perfil: grupo === 'empresas' ? 'empresa' : 'prof_cnpj', troca_obrigatoria: grupo === 'empresas' }) }}>
            <IcMais tamanho={16} /> {grupo === 'empresas' ? 'Nova empresa' : 'Novo usuário'}
          </button>
        </div>
      </div>

      {msg && <div style={{ ...ui.ok, marginBottom: '12px' }} role="status">{msg}</div>}

      <div style={{ ...ui.card, overflow: 'hidden' }}>
        <div style={st.barra}>
          <div style={ui.grupoFiltros} role="group" aria-label="Tipo de acesso">
            <button className="chip" aria-pressed={grupo === 'equipe'} onClick={() => setGrupo('equipe')}>Equipe</button>
            <button className="chip" aria-pressed={grupo === 'empresas'} onClick={() => setGrupo('empresas')}>Empresas</button>
          </div>
          <div style={{ position: 'relative', width: '280px', maxWidth: '100%' }}>
            <span style={st.iconeCampo}><IcBuscar tamanho={16} /></span>
            <input aria-label="Buscar acesso" style={{ ...ui.campo, paddingLeft: '34px' }} value={busca} onChange={e => setBusca(e.target.value)} placeholder={grupo === 'empresas' ? 'Nome, e-mail ou CNPJ' : 'Nome ou e-mail'} />
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="tabela-cartoes" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={ui.th} data-cartao="titulo">{grupo === 'empresas' ? 'Empresa' : 'Usuário'}</th>
                <th style={ui.th}>E-mail de acesso</th>
                {grupo === 'empresas' ? <th style={ui.th}>CNPJ</th> : <th style={ui.th}>Perfil</th>}
                <th style={ui.th}>Situação</th>
                <th style={ui.th}><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {lista.length === 0 ? (
                <tr><td colSpan={5} style={ui.vazio}>Nenhum acesso encontrado.</td></tr>
              ) : lista.map(u => {
                const provisorio = u.email.endsWith('@' + DOMINIO_PROVISORIO)
                return (
                  <tr key={u.id} className="linha-tabela">
                    <td style={{ ...ui.td, fontWeight: 600, color: '#0f172a' }}>{u.nome}</td>
                    <td style={ui.td}>{provisorio ? <span style={{ color: '#94a3b8' }}>provisório (a empresa cadastra no 1º acesso)</span> : u.email}</td>
                    {grupo === 'empresas'
                      ? <td style={{ ...ui.td, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fmtCNPJ(u.cnpj)}</td>
                      : <td style={ui.td}><span style={ui.etiqueta}>{PERFIL_LABEL[u.perfil] ?? u.perfil}</span></td>}
                    <td style={ui.td}>
                      {u.troca_obrigatoria
                        ? <span style={{ ...ui.etiqueta, color: '#b45309', background: '#fffbeb', borderColor: '#fde68a' }}>Aguardando 1º acesso</span>
                        : <span style={{ ...ui.etiqueta, color: '#15803d', background: '#f0fdf4', borderColor: '#bbf7d0' }}>Ativo</span>}
                    </td>
                    <td style={{ ...ui.td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {u.perfil === 'empresa' && u.cnpj && (
                        <Link href={`/empresa?cnpj=${u.cnpj}`} className="btn-icone" aria-label={`Ver o portal de ${u.nome}`} title="Ver o portal da empresa"><IcPredio tamanho={16} /></Link>
                      )}
                      <BotaoIcone rotulo={`Editar acesso de ${u.nome}`} onClick={() => editar(u)}><IcChave tamanho={16} /></BotaoIcone>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal aberto={!!form} onFechar={() => setForm(null)} titulo={form?.id ? 'Editar acesso' : form?.perfil === 'empresa' ? 'Nova empresa' : 'Novo usuário'} largura="480px">
        {form && (
          <form onSubmit={salvar} style={{ display: 'grid', gap: '14px' }}>
            <div>
              <label style={ui.rotulo} htmlFor="u-nome">{form.perfil === 'empresa' ? 'Nome da empresa' : 'Nome completo'}</label>
              <input id="u-nome" style={ui.campo} value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} required />
            </div>
            <div>
              <label style={ui.rotulo} htmlFor="u-perfil">Perfil</label>
              <select id="u-perfil" style={ui.campo} value={form.perfil} onChange={e => setForm({ ...form, perfil: e.target.value as Perfil })}>
                {Object.entries(PERFIL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            {form.perfil === 'empresa' && (
              <div>
                <label style={ui.rotulo} htmlFor="u-cnpj">CNPJ</label>
                <input id="u-cnpj" style={ui.campo} value={form.cnpj} onChange={e => setForm({ ...form, cnpj: e.target.value })} placeholder="00.000.000/0000-00" required />
                <div style={st.ajuda}>A empresa vê só os aprendizes com este CNPJ.</div>
              </div>
            )}
            <div>
              <label style={ui.rotulo} htmlFor="u-email">E-mail de acesso</label>
              <input id="u-email" type="email" style={ui.campo} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required />
            </div>
            <div>
              <label style={ui.rotulo} htmlFor="u-senha">{form.id ? 'Nova senha' : 'Senha provisória'}</label>
              <input id="u-senha" type="text" autoComplete="off" style={ui.campo} value={form.senha} onChange={e => setForm({ ...form, senha: e.target.value })}
                required={!form.id} minLength={8} placeholder={form.id ? 'Deixe em branco para manter a atual' : 'Pelo menos 8 caracteres, com letras e números'} />
            </div>
            <label style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '13px', color: '#334155' }}>
              <input type="checkbox" checked={form.troca_obrigatoria} onChange={e => setForm({ ...form, troca_obrigatoria: e.target.checked })} style={{ marginTop: '3px' }} />
              <span>Exigir troca de senha e de e-mail no próximo acesso</span>
            </label>
            {erro && <div style={ui.erro} role="alert">{erro}</div>}
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button type="button" style={ui.btnSecundario} onClick={() => setForm(null)}>Cancelar</button>
              <button type="submit" style={{ ...ui.btnPrimario, opacity: salvando ? 0.6 : 1 }} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}

const st: Record<string, React.CSSProperties> = {
  barra: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', padding: '12px 14px', borderBottom: '1px solid #e2e8f0' },
  iconeCampo: { position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', display: 'flex' },
  ajuda: { fontSize: '12px', color: '#64748b', marginTop: '4px' },
}
