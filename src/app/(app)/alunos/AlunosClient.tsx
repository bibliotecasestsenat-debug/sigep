'use client'

import { useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Usuario } from '@/types/database'
import Modal from '@/components/ui/Modal'
import { ui, STATUS_ALUNO } from '@/components/ui/estilos'
import { BotaoIcone, IcBuscar, IcDownload, IcEditar, IcExcluir, IcFechar, IcMais } from '@/components/ui/Icones'
import { TURNO_LABEL, emAndamento, fmtData, rotuloDias } from '@/lib/turmas'

type Turma = { id: string; codigo_sigop: string; nome: string; turno: string; dias_semana?: string[]; data_inicio: string; data_termino: string; curso_id?: string; curso?: { nome: string } | null }
type Aluno = {
  id: string; matricula: string; nome: string; cpf?: string | null
  turma_id: string; turma?: Turma | null
  empresa?: string | null; cnpj_contratante?: string | null
  data_inicio_contrato?: string | null; data_termino_contrato?: string | null
  status: string
}

interface Props {
  turmas: Turma[]
  cursos: { id: string; nome: string }[]
  total: number
  ativos: number
  usuario: Usuario
}

const LIMITE = 300
const SELECT_ALUNO = `*, turma:turmas(id, codigo_sigop, nome, turno, dias_semana, curso:cursos(nome))`

const STATUS_LABEL: Record<string, string> = Object.fromEntries(Object.entries(STATUS_ALUNO).map(([k, v]) => [k, v.rotulo]))
const DIAS: Record<string, string> = { segunda: 'Seg', terca: 'Ter', quarta: 'Qua', quinta: 'Qui', sexta: 'Sex', sabado: 'Sáb' }
const TURNO = TURNO_LABEL

const fmt = fmtData
function fmtCPF(c?: string | null) {
  if (!c) return '—'
  const n = c.replace(/\D/g, '')
  return n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}
function fmtCNPJ(c?: string | null) {
  if (!c) return '—'
  const n = c.replace(/\D/g, '')
  return n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
}

const EMPTY_FORM = {
  turma_id: '', nome: '', matricula: '', cpf: '', empresa: '', cnpj_contratante: '',
  data_inicio_contrato: '', data_termino_contrato: '', status: 'ativo',
}

export default function AlunosClient({ turmas, cursos, total, ativos, usuario }: Props) {
  const [alunos, setAlunos] = useState<Aluno[]>([])
  const [buscou, setBuscou] = useState(false)
  const [buscando, setBuscando] = useState(false)
  const [maisQueLimite, setMaisQueLimite] = useState(false)
  // filtros
  const [fTurma, setFTurma] = useState('')
  const [fCurso, setFCurso] = useState('')
  const [fTurno, setFTurno] = useState('')
  const [fEmpresa, setFEmpresa] = useState('')
  const [fSoAndamento, setFSoAndamento] = useState(true)
  const [modalAberto, setModalAberto] = useState(false)
  const [editando, setEditando] = useState<Aluno | null>(null)
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState('ativo')
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')
  const [form, setForm] = useState({ ...EMPTY_FORM })
  const supabase = createClient()

  const podeGerenciar = ['adm', 'coordenacao'].includes(usuario.perfil)

  function abrirNovo() {
    setEditando(null); setForm({ ...EMPTY_FORM }); setErro(''); setModalAberto(true)
  }
  function abrirEditar(a: Aluno) {
    setEditando(a)
    setForm({
      turma_id: a.turma_id, nome: a.nome, matricula: a.matricula, cpf: a.cpf ?? '',
      empresa: a.empresa ?? '', cnpj_contratante: a.cnpj_contratante ?? '',
      data_inicio_contrato: a.data_inicio_contrato ?? '', data_termino_contrato: a.data_termino_contrato ?? '',
      status: a.status,
    })
    setErro(''); setModalAberto(true)
  }

  const turmasDaLista = useMemo(() => turmas.filter(t => !fSoAndamento || emAndamento(t)), [turmas, fSoAndamento])
  const algumFiltro = !!(busca.trim().length >= 2 || fTurma || fCurso || fTurno || fEmpresa.trim().length >= 2 || filtroStatus)

  async function buscar() {
    if (!algumFiltro) return
    setBuscando(true); setErro('')
    let q = supabase.from('alunos').select(SELECT_ALUNO).order('nome').limit(LIMITE + 1)
    if (filtroStatus) q = q.eq('status', filtroStatus)
    if (fTurma) q = q.eq('turma_id', fTurma)
    else if (fCurso || fTurno) {
      const ids = turmas.filter(t => (!fCurso || t.curso_id === fCurso) && (!fTurno || t.turno === fTurno)).map(t => t.id)
      q = q.in('turma_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])
    }
    if (fEmpresa.trim()) q = q.ilike('empresa', `%${fEmpresa.trim()}%`)
    const termo = busca.trim().replace(/[%,()]/g, ' ')
    if (termo) q = q.or(`nome.ilike.%${termo}%,matricula.ilike.%${termo}%,cpf.ilike.%${termo}%`)
    const { data, error } = await q
    setBuscando(false); setBuscou(true)
    if (error) { setErro(error.message); return }
    const lista = (data ?? []) as Aluno[]
    setMaisQueLimite(lista.length > LIMITE)
    setAlunos(lista.slice(0, LIMITE))
  }

  function limpar() {
    setBusca(''); setFTurma(''); setFCurso(''); setFTurno(''); setFEmpresa(''); setFiltroStatus('ativo'); setAlunos([]); setBuscou(false)
  }

  async function recarregar() { await buscar() }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!form.matricula || !form.nome || !form.turma_id) { setErro('Preencha os campos obrigatórios.'); return }
    setLoading(true); setErro('')
    const payload = {
      turma_id: form.turma_id, nome: form.nome, matricula: form.matricula,
      cpf: form.cpf || null, empresa: form.empresa || null,
      cnpj_contratante: form.cnpj_contratante || null,
      data_inicio_contrato: form.data_inicio_contrato || null,
      data_termino_contrato: form.data_termino_contrato || null,
      status: form.status,
    }
    if (editando) {
      const { error } = await supabase.from('alunos').update(payload).eq('id', editando.id)
      if (error) { setErro(error.message); setLoading(false); return }
    } else {
      const { error } = await supabase.from('alunos').insert(payload)
      if (error) { setErro(error.message); setLoading(false); return }
    }
    await recarregar(); setModalAberto(false); setLoading(false)
  }

  async function excluir(id: string) {
    if (!confirm('Excluir este aluno?')) return
    const { error } = await supabase.from('alunos').delete().eq('id', id)
    if (error) { alert(error.message); return }
    setAlunos(a => a.filter(x => x.id !== id))
  }

  function exportarCSV() {
    const linhas = [
      ['Turma SIGOP','Turma','Curso','Turno','Dias da Semana','Início Contrato','Término Contrato','Status','Empresa','CNPJ Contratante','Nome','Matrícula','CPF'],
      ...alunosFiltrados.map(a => [
        a.turma?.codigo_sigop ?? '',
        a.turma?.nome ?? '',
        (a.turma?.curso as { nome: string } | null | undefined)?.nome ?? '',
        TURNO[a.turma?.turno ?? ''] ?? '',
        (a.turma?.dias_semana ?? []).map((d: string) => DIAS[d] ?? d).join(';'),
        a.data_inicio_contrato ?? '',
        a.data_termino_contrato ?? '',
        STATUS_LABEL[a.status] ?? a.status,
        a.empresa ?? '',
        a.cnpj_contratante ?? '',
        a.nome,
        a.matricula,
        a.cpf ?? '',
      ])
    ]
    const csv = linhas.map(l => l.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n')
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = 'alunos_sigep.csv'; a.click()
    URL.revokeObjectURL(url)
  }

  const alunosFiltrados = alunos

  return (
    <div className="pagina" style={ui.pagina}>
      <div style={ui.cabecalho}>
        <div>
          <h1 style={ui.titulo}>Alunos</h1>
          <p style={ui.subtitulo}>{total.toLocaleString('pt-BR')} alunos cadastrados · {ativos.toLocaleString('pt-BR')} ativos</p>
        </div>
        {podeGerenciar && <button style={ui.btnPrimario} onClick={abrirNovo}><IcMais tamanho={16} /> Novo aluno</button>}
      </div>

      <form style={{ ...ui.card, ...ui.cardCorpo, marginBottom: '16px' }} aria-label="Buscar alunos" onSubmit={e => { e.preventDefault(); buscar() }}>
        <div style={st.grade}>
          <div style={{ gridColumn: 'span 2' }}>
            <label style={ui.rotulo} htmlFor="a-busca">Nome, matrícula ou CPF</label>
            <div style={{ position: 'relative' }}>
              <span style={st.iconeCampo}><IcBuscar tamanho={16} /></span>
              <input id="a-busca" style={{ ...ui.campo, paddingLeft: '34px' }} value={busca} onChange={e => setBusca(e.target.value)} placeholder="Digite pelo menos 2 letras" />
            </div>
          </div>
          <div>
            <label style={ui.rotulo} htmlFor="a-status">Situação</label>
            <select id="a-status" style={ui.campo} value={filtroStatus} onChange={e => setFiltroStatus(e.target.value)}>
              <option value="">Todas</option>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label style={ui.rotulo} htmlFor="a-empresa">Empresa</label>
            <input id="a-empresa" style={ui.campo} value={fEmpresa} onChange={e => setFEmpresa(e.target.value)} placeholder="Ex.: Braspress" />
          </div>
          <div>
            <label style={ui.rotulo} htmlFor="a-curso">Curso</label>
            <select id="a-curso" style={ui.campo} value={fCurso} onChange={e => { setFCurso(e.target.value); setFTurma('') }}>
              <option value="">Todos</option>
              {cursos.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
          <div>
            <label style={ui.rotulo} htmlFor="a-turno">Turno</label>
            <select id="a-turno" style={ui.campo} value={fTurno} onChange={e => { setFTurno(e.target.value); setFTurma('') }}>
              <option value="">Todos</option>
              {Object.entries(TURNO_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div style={{ gridColumn: 'span 2' }}>
            <label style={ui.rotulo} htmlFor="a-turma">Turma</label>
            <select id="a-turma" style={ui.campo} value={fTurma} onChange={e => setFTurma(e.target.value)}>
              <option value="">Todas {fSoAndamento ? 'em andamento' : ''}</option>
              {turmasDaLista.filter(t => (!fCurso || t.curso_id === fCurso) && (!fTurno || t.turno === fTurno)).map(t => (
                <option key={t.id} value={t.id}>{t.codigo_sigop} · {t.nome} · {rotuloDias(t.dias_semana)}</option>
              ))}
            </select>
            <label style={st.check}><input type="checkbox" checked={fSoAndamento} onChange={e => setFSoAndamento(e.target.checked)} /> Mostrar só turmas em andamento na lista</label>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', marginTop: '16px', alignItems: 'center' }}>
          <button type="submit" style={{ ...ui.btnPrimario, opacity: algumFiltro ? 1 : 0.5 }} disabled={!algumFiltro || buscando}>
            <IcBuscar tamanho={16} /> {buscando ? 'Buscando…' : 'Buscar alunos'}
          </button>
          {buscou && <button type="button" style={ui.btnTexto} onClick={limpar}><IcFechar tamanho={14} /> Limpar</button>}
        </div>
      </form>

      {erro && !modalAberto && <div style={{ ...ui.erro, marginBottom: '12px' }} role="alert">{erro}</div>}

      {!buscou ? (
        <div style={{ ...ui.card, ...ui.vazio }}>Use os filtros acima e clique em <strong>Buscar alunos</strong>.</div>
      ) : (
        <div style={{ ...ui.card, overflow: 'hidden' }}>
          <div style={st.barra}>
            <span>
              <strong>{alunos.length}</strong> aluno{alunos.length !== 1 ? 's' : ''} encontrado{alunos.length !== 1 ? 's' : ''}
              {maisQueLimite && <span style={{ color: '#b45309' }}> · mostrando os primeiros {LIMITE}; refine os filtros</span>}
            </span>
            {alunos.length > 0 && <button style={ui.btnTexto} onClick={exportarCSV}><IcDownload tamanho={15} /> Baixar CSV</button>}
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="tabela-cartoes" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={ui.th}>Matrícula</th>
                  <th style={ui.th} data-cartao="titulo">Nome</th>
                  <th style={ui.th}>Turma</th>
                  <th style={ui.th}>Turno e dias</th>
                  <th style={ui.th}>Empresa</th>
                  <th style={ui.th}>Contrato</th>
                  <th style={ui.th}>Situação</th>
                  {podeGerenciar && <th style={ui.th}><span className="sr-only">Ações</span></th>}
                </tr>
              </thead>
              <tbody>
                {alunos.length === 0 ? (
                  <tr><td colSpan={8} style={ui.vazio}>Nenhum aluno com esses filtros.</td></tr>
                ) : alunos.map(a => {
                  const stt = STATUS_ALUNO[a.status] ?? { rotulo: a.status, cor: '#475569', fundo: '#f1f5f9' }
                  return (
                    <tr key={a.id} className="linha-tabela">
                      <td style={ui.td}><code style={ui.codigo}>{a.matricula}</code></td>
                      <td style={{ ...ui.td, fontWeight: 600, color: '#0f172a' }}>{a.nome}{a.cpf && <div style={st.menor}>CPF {fmtCPF(a.cpf)}</div>}</td>
                      <td style={ui.td}>{a.turma?.nome ?? '—'}<div style={st.menor}>SIGOP {a.turma?.codigo_sigop}</div></td>
                      <td style={ui.td}>{TURNO[a.turma?.turno ?? ''] ?? '—'}<div style={st.menor}>{rotuloDias(a.turma?.dias_semana)}</div></td>
                      <td style={ui.td}>{a.empresa ?? '—'}{a.cnpj_contratante && <div style={st.menor}>{fmtCNPJ(a.cnpj_contratante)}</div>}</td>
                      <td style={{ ...ui.td, whiteSpace: 'nowrap' }}>{fmt(a.data_inicio_contrato)}<div style={st.menor}>até {fmt(a.data_termino_contrato)}</div></td>
                      <td style={ui.td}><span style={{ ...ui.etiqueta, color: stt.cor, background: stt.fundo, borderColor: 'transparent' }}>{stt.rotulo}</span></td>
                      {podeGerenciar && (
                        <td style={{ ...ui.td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <BotaoIcone rotulo={`Editar ${a.nome}`} onClick={() => abrirEditar(a)}><IcEditar tamanho={16} /></BotaoIcone>
                          <BotaoIcone rotulo={`Excluir ${a.nome}`} perigo onClick={() => excluir(a.id)}><IcExcluir tamanho={16} /></BotaoIcone>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal aberto={modalAberto} onFechar={() => setModalAberto(false)} titulo={editando ? 'Editar Aluno' : 'Novo Aluno'} largura="600px">
        <form onSubmit={salvar} style={styles.form}>
          {/* Ordem dos campos conforme especificação */}
          <div style={styles.field}>
            <label style={ui.rotulo}>Turma SIGOP *</label>
            <select style={ui.campo} value={form.turma_id} onChange={e => setForm(f => ({ ...f, turma_id: e.target.value }))} required>
              <option value="">Selecione uma turma</option>
              {turmas.map(t => <option key={t.id} value={t.id}>{t.codigo_sigop} — {t.nome}</option>)}
            </select>
          </div>
          <div className="grade-2" style={styles.row2}>
            <div style={styles.field}>
              <label style={ui.rotulo}>Início do Contrato</label>
              <input style={ui.campo} type="date" value={form.data_inicio_contrato} onChange={e => setForm(f => ({ ...f, data_inicio_contrato: e.target.value }))} />
            </div>
            <div style={styles.field}>
              <label style={ui.rotulo}>Término do Contrato</label>
              <input style={ui.campo} type="date" value={form.data_termino_contrato} onChange={e => setForm(f => ({ ...f, data_termino_contrato: e.target.value }))} />
            </div>
          </div>
          <div className="grade-2" style={styles.row2}>
            <div style={styles.field}>
              <label style={ui.rotulo}>Status *</label>
              <select style={ui.campo} value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div style={styles.field}>
              <label style={ui.rotulo}>Empresa</label>
              <input style={ui.campo} value={form.empresa} onChange={e => setForm(f => ({ ...f, empresa: e.target.value }))} placeholder="Nome da empresa" />
            </div>
          </div>
          <div style={styles.field}>
            <label style={ui.rotulo}>CNPJ Contratante</label>
            <input style={ui.campo} value={form.cnpj_contratante} onChange={e => setForm(f => ({ ...f, cnpj_contratante: e.target.value }))} placeholder="00.000.000/0000-00" />
          </div>
          <div style={styles.field}>
            <label style={ui.rotulo}>Nome do Aluno *</label>
            <input style={ui.campo} value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} placeholder="Nome completo" required />
          </div>
          <div className="grade-2" style={styles.row2}>
            <div style={styles.field}>
              <label style={ui.rotulo}>Matrícula *</label>
              <input style={ui.campo} value={form.matricula} onChange={e => setForm(f => ({ ...f, matricula: e.target.value }))} placeholder="Ex: 2025001" required />
            </div>
            <div style={styles.field}>
              <label style={ui.rotulo}>CPF</label>
              <input style={ui.campo} value={form.cpf} onChange={e => setForm(f => ({ ...f, cpf: e.target.value }))} placeholder="000.000.000-00" />
            </div>
          </div>

          {erro && <div style={ui.erro}>{erro}</div>}
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '8px' }}>
            <button type="button" style={ui.btnSecundario} onClick={() => setModalAberto(false)}>Cancelar</button>
            <button type="submit" style={ui.btnPrimario} disabled={loading}>{loading ? 'Salvando…' : editando ? 'Atualizar' : 'Cadastrar'}</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  form: { display: 'flex', flexDirection: 'column', gap: '14px' },
  row2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' },
  field: { display: 'flex', flexDirection: 'column' },
}

const st: Record<string, React.CSSProperties> = {
  grade: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' },
  iconeCampo: { position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', display: 'flex' },
  check: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#64748b', marginTop: '6px' },
  barra: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderBottom: '1px solid #e2e8f0', fontSize: '13px', color: '#334155' },
  menor: { fontSize: '12px', color: '#64748b', marginTop: '2px', fontWeight: 400 },
}
