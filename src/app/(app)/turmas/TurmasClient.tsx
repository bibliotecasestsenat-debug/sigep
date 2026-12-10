'use client'

import { useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Usuario } from '@/types/database'
import Modal from '@/components/ui/Modal'
import { ui } from '@/components/ui/estilos'
import { BotaoIcone, IcBuscar, IcEditar, IcExcluir, IcFechar, IcMais, IconeCurso } from '@/components/ui/Icones'
import { TURNO_LABEL, chaveDias, emAndamento, fmtData, padroesDeDias, rotuloDias } from '@/lib/turmas'

type Curso = { id: string; nome: string }
type Professor = { id: string; nome: string; perfil: string }
type Sala = { id: string; nome: string }
type Turma = {
  id: string
  codigo_sigop: string
  nome: string
  turno: string
  dias_semana: string[]
  data_inicio: string
  data_termino: string
  local?: string
  sala_id?: string | null
  sala?: Sala | null
  vagas?: number
  curso: Curso | null
  professor: Professor | null
}

interface Props {
  turmasIniciais: Turma[]
  cursos: Curso[]
  professores: Professor[]
  salas: Sala[]
  contagem: Record<string, { ativos: number; total: number }>
  usuario: Usuario
}

const DIAS: { key: string; label: string }[] = [
  { key: 'segunda', label: 'Seg' },
  { key: 'terca', label: 'Ter' },
  { key: 'quarta', label: 'Qua' },
  { key: 'quinta', label: 'Qui' },
  { key: 'sexta', label: 'Sex' },
  { key: 'sabado', label: 'Sáb' },
]

const PERFIL_LABEL: Record<string, string> = {
  prof_efetivo: 'Efetivo', prof_cnpj: 'CNPJ'
}

export default function TurmasClient({ turmasIniciais, cursos, professores, salas, contagem, usuario }: Props) {
  const [turmas, setTurmas] = useState(turmasIniciais)
  const [modalAberto, setModalAberto] = useState(false)
  const [editando, setEditando] = useState<Turma | null>(null)
  // Filtros: nada é listado até a pessoa escolher pelo menos um
  const [busca, setBusca] = useState('')
  const [fProfessor, setFProfessor] = useState('')
  const [fTurno, setFTurno] = useState('')
  const [fDias, setFDias] = useState('')
  const [fCurso, setFCurso] = useState('')
  const [fSala, setFSala] = useState('')
  const [fSituacao, setFSituacao] = useState<'andamento' | 'encerradas' | 'todas'>('andamento')
  const [verTodas, setVerTodas] = useState(false)
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')
  const supabase = createClient()

  const podeGerenciar = ['adm', 'coordenacao'].includes(usuario.perfil)

  const [form, setForm] = useState({
    codigo_sigop: '',
    nome: '',
    curso_id: '',
    professor_id: '',
    turno: 'manha',
    dias_semana: [] as string[],
    data_inicio: '',
    data_termino: '',
    sala_id: '',
    vagas: '',
  })

  function abrirNovo() {
    setEditando(null)
    setForm({ codigo_sigop: '', nome: '', curso_id: '', professor_id: '', turno: 'manha', dias_semana: [], data_inicio: '', data_termino: '', sala_id: '', vagas: '' })
    setErro('')
    setModalAberto(true)
  }

  function abrirEditar(t: Turma) {
    setEditando(t)
    setForm({
      codigo_sigop: t.codigo_sigop,
      nome: t.nome,
      curso_id: t.curso?.id ?? '',
      professor_id: t.professor?.id ?? '',
      turno: t.turno,
      dias_semana: t.dias_semana ?? [],
      data_inicio: t.data_inicio,
      data_termino: t.data_termino,
      sala_id: t.sala_id ?? '',
      vagas: t.vagas?.toString() ?? '',
    })
    setErro('')
    setModalAberto(true)
  }

  function toggleDia(dia: string) {
    setForm(f => ({
      ...f,
      dias_semana: f.dias_semana.includes(dia)
        ? f.dias_semana.filter(d => d !== dia)
        : [...f.dias_semana, dia]
    }))
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!form.codigo_sigop || !form.nome || !form.curso_id) {
      setErro('Preencha todos os campos obrigatórios.')
      return
    }
    setLoading(true)
    setErro('')

    const payload = {
      codigo_sigop: form.codigo_sigop.toUpperCase(),
      nome: form.nome,
      curso_id: form.curso_id,
      professor_id: form.professor_id || null,
      turno: form.turno,
      dias_semana: form.dias_semana,
      data_inicio: form.data_inicio,
      data_termino: form.data_termino,
      sala_id: form.sala_id || null,
      local: salas.find(s => s.id === form.sala_id)?.nome ?? null,
      vagas: form.vagas ? parseInt(form.vagas) : null,
    }

    if (editando) {
      const { error } = await supabase.from('turmas').update(payload).eq('id', editando.id)
      if (error) { setErro(error.message); setLoading(false); return }
    } else {
      const { error } = await supabase.from('turmas').insert(payload)
      if (error) { setErro(error.message); setLoading(false); return }
    }

    // Recarregar
    const { data } = await supabase.from('turmas').select(`*, curso:cursos(id, nome), professor:usuarios(id, nome, perfil), sala:salas(id, nome)`).order('created_at', { ascending: false })
    setTurmas(data as Turma[] ?? [])
    setModalAberto(false)
    setLoading(false)
  }

  async function excluir(id: string) {
    if (!confirm('Excluir esta turma? Esta ação não pode ser desfeita.')) return
    const { error } = await supabase.from('turmas').delete().eq('id', id)
    if (error) { alert(error.message); return }
    setTurmas(t => t.filter(x => x.id !== id))
  }

  const padroes = useMemo(() => padroesDeDias(turmas), [turmas])
  // Em andamento = dentro do período e com pelo menos um aluno ativo.
  // A turma encerra junto com os alunos: sai da lista "em andamento", mas fica em "Encerradas".
  const ativas = useMemo(() => new Set(Object.keys(contagem).filter(k => contagem[k].ativos > 0)), [contagem])
  const andamento = (t: Turma) => emAndamento(t) && ativas.has(t.id)
  const nAndamento = useMemo(() => turmas.filter(andamento).length, [turmas, ativas])
  const algumFiltro = !!(busca.trim() || fProfessor || fTurno || fDias || fCurso || fSala) || verTodas

  const turmasFiltradas = useMemo(() => {
    if (!algumFiltro) return []
    const q = busca.trim().toLowerCase()
    return turmas.filter(t =>
      (!q || t.codigo_sigop.toLowerCase().includes(q) || t.nome.toLowerCase().includes(q)) &&
      (!fProfessor || (fProfessor === 'sem' ? !t.professor : t.professor?.id === fProfessor)) &&
      (!fTurno || t.turno === fTurno) &&
      (!fDias || chaveDias(t.dias_semana) === fDias) &&
      (!fCurso || t.curso?.id === fCurso) &&
      (!fSala || (fSala === 'sem' ? !t.sala_id : t.sala_id === fSala)) &&
      (fSituacao === 'todas' || (fSituacao === 'andamento' ? andamento(t) : !andamento(t)))
    )
  }, [algumFiltro, busca, fProfessor, fTurno, fDias, fCurso, fSala, fSituacao, turmas, ativas])

  function limpar() {
    setBusca(''); setFProfessor(''); setFTurno(''); setFDias(''); setFCurso(''); setFSala(''); setFSituacao('andamento'); setVerTodas(false)
  }

  return (
    <div className="pagina" style={ui.pagina}>
      <div style={ui.cabecalho}>
        <div>
          <h1 style={ui.titulo}>Turmas</h1>
          <p style={ui.subtitulo}>{turmas.length} turmas cadastradas · {nAndamento} em andamento</p>
        </div>
        {podeGerenciar && (
          <button style={ui.btnPrimario} onClick={abrirNovo}><IcMais tamanho={16} /> Nova turma</button>
        )}
      </div>

      {/* Filtros */}
      <section style={{ ...ui.card, ...ui.cardCorpo, marginBottom: '16px' }} aria-label="Filtrar turmas">
        <div style={s.gradeFiltros}>
          <div style={{ gridColumn: 'span 2' }}>
            <label style={ui.rotulo} htmlFor="t-busca">Código SIGOP ou turma</label>
            <div style={{ position: 'relative' }}>
              <span style={s.iconeCampo}><IcBuscar tamanho={16} /></span>
              <input id="t-busca" style={{ ...ui.campo, paddingLeft: '34px' }} value={busca} onChange={e => setBusca(e.target.value)} placeholder="Ex.: 696481 ou JV70" />
            </div>
          </div>
          <div>
            <label style={ui.rotulo} htmlFor="t-curso">Curso</label>
            <select id="t-curso" style={ui.campo} value={fCurso} onChange={e => setFCurso(e.target.value)}>
              <option value="">Todos os cursos</option>
              {cursos.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
          <div>
            <label style={ui.rotulo} htmlFor="t-prof">Professor</label>
            <select id="t-prof" style={ui.campo} value={fProfessor} onChange={e => setFProfessor(e.target.value)}>
              <option value="">Todos</option>
              <option value="sem">Sem professor</option>
              {professores.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </div>
          <div>
            <label style={ui.rotulo} htmlFor="t-sala">Sala</label>
            <select id="t-sala" style={ui.campo} value={fSala} onChange={e => setFSala(e.target.value)}>
              <option value="">Todas</option>
              {salas.map(x => <option key={x.id} value={x.id}>{x.nome === 'CRJ' ? 'CRJ (Centro de Referência da Juventude)' : x.nome}</option>)}
              <option value="sem">Sem sala</option>
            </select>
          </div>
        </div>

        <div style={s.linhaChips}>
          <div>
            <span style={ui.rotulo}>Turno</span>
            <div style={ui.grupoFiltros} role="group" aria-label="Turno">
              {Object.entries(TURNO_LABEL).map(([k, v]) => (
                <button key={k} type="button" className="chip" aria-pressed={fTurno === k} onClick={() => setFTurno(fTurno === k ? '' : k)}>{v}</button>
              ))}
            </div>
          </div>
          <div>
            <span style={ui.rotulo}>Dias de aula</span>
            <div style={ui.grupoFiltros} role="group" aria-label="Dias de aula">
              {padroes.map(p => (
                <button key={p.chave} type="button" className="chip" aria-pressed={fDias === p.chave} onClick={() => setFDias(fDias === p.chave ? '' : p.chave)}>{p.rotulo}</button>
              ))}
            </div>
          </div>
          <div>
            <span style={ui.rotulo}>Situação</span>
            <div style={ui.grupoFiltros} role="group" aria-label="Situação">
              {([['andamento', 'Em andamento'], ['encerradas', 'Encerradas'], ['todas', 'Todas']] as const).map(([k, v]) => (
                <button key={k} type="button" className="chip" aria-pressed={fSituacao === k} onClick={() => setFSituacao(k)}>{v}</button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Resultado */}
      {!algumFiltro ? (
        <div style={{ ...ui.card, ...ui.vazio }}>
          <p style={{ marginBottom: '14px' }}>Escolha um filtro acima para ver as turmas.</p>
          <button style={ui.btnSecundario} onClick={() => setVerTodas(true)}>Ver todas as turmas {fSituacao === 'andamento' ? 'em andamento' : fSituacao === 'encerradas' ? 'encerradas' : ''}</button>
        </div>
      ) : (
        <div style={{ ...ui.card, overflow: 'hidden' }}>
          <div style={s.barraResultado}>
            <span><strong>{turmasFiltradas.length}</strong> turma{turmasFiltradas.length !== 1 ? 's' : ''} encontrada{turmasFiltradas.length !== 1 ? 's' : ''}</span>
            <button style={ui.btnTexto} onClick={limpar}><IcFechar tamanho={14} /> Limpar filtros</button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="tabela-cartoes" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={ui.th}>SIGOP</th>
                  <th style={ui.th} data-cartao="titulo">Turma</th>
                  <th style={ui.th}>Curso</th>
                  <th style={ui.th}>Professor</th>
                  <th style={ui.th}>Turno e dias</th>
                  <th style={ui.th}>Sala</th>
                  <th style={ui.th}>Período</th>
                  <th style={{ ...ui.th, textAlign: 'right' }}>Alunos</th>
                  {podeGerenciar && <th style={{ ...ui.th, textAlign: 'right' }}><span className="sr-only">Ações</span></th>}
                </tr>
              </thead>
              <tbody>
                {turmasFiltradas.length === 0 ? (
                  <tr><td colSpan={9} style={ui.vazio}>Nenhuma turma com esses filtros.</td></tr>
                ) : turmasFiltradas.map(t => (
                  <tr key={t.id} className="linha-tabela">
                    <td style={ui.td}><code style={ui.codigo}>{t.codigo_sigop}</code></td>
                    <td style={{ ...ui.td, fontWeight: 600, color: '#0f172a' }}>{t.nome}</td>
                    <td style={ui.td}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: '#334155' }}>
                        <span style={{ color: '#002969' }}><IconeCurso nome={t.curso?.nome ?? ''} tamanho={16} /></span>
                        {t.curso?.nome ?? '—'}
                      </span>
                    </td>
                    <td style={ui.td}>{t.professor ? <>{t.professor.nome} <span style={{ ...ui.etiqueta, marginLeft: '4px' }}>{PERFIL_LABEL[t.professor.perfil] ?? ''}</span></> : <span style={{ color: '#94a3b8' }}>Sem professor</span>}</td>
                    <td style={ui.td}>{TURNO_LABEL[t.turno] ?? t.turno} · {rotuloDias(t.dias_semana)}</td>
                    <td style={ui.td}>{t.sala?.nome ?? <span style={{ color: '#94a3b8' }}>—</span>}</td>
                    <td style={{ ...ui.td, whiteSpace: 'nowrap' }}>{fmtData(t.data_inicio)} a {fmtData(t.data_termino)}</td>
                    <td style={{ ...ui.td, textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                      <strong style={{ color: (contagem[t.id]?.ativos ?? 0) ? '#0f172a' : '#94a3b8' }}>{contagem[t.id]?.ativos ?? 0} ativos</strong>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>de {contagem[t.id]?.total ?? 0}</div>
                    </td>
                    {podeGerenciar && (
                      <td style={{ ...ui.td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <BotaoIcone rotulo={`Editar turma ${t.nome}`} onClick={() => abrirEditar(t)}><IcEditar tamanho={16} /></BotaoIcone>
                        <BotaoIcone rotulo={`Excluir turma ${t.nome}`} perigo onClick={() => excluir(t.id)}><IcExcluir tamanho={16} /></BotaoIcone>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal de cadastro */}
      <Modal
        aberto={modalAberto}
        onFechar={() => setModalAberto(false)}
        titulo={editando ? 'Editar Turma' : 'Nova Turma'}
      >
        <form onSubmit={salvar} style={styles.form}>
          <div className="grade-2" style={styles.row2}>
            <div style={styles.field}>
              <label style={ui.rotulo}>Código SIGOP *</label>
              <input style={ui.campo} value={form.codigo_sigop} onChange={e => setForm(f => ({ ...f, codigo_sigop: e.target.value }))} placeholder="Ex: DN122-001" required />
            </div>
            <div style={styles.field}>
              <label style={ui.rotulo}>Nome da Turma *</label>
              <input style={ui.campo} value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} placeholder="Ex: Turma A - Manhã" required />
            </div>
          </div>

          <div className="grade-2" style={styles.row2}>
            <div style={styles.field}>
              <label style={ui.rotulo}>Curso *</label>
              <select style={ui.campo} value={form.curso_id} onChange={e => setForm(f => ({ ...f, curso_id: e.target.value }))} required>
                <option value="">Selecione um curso</option>
                {cursos.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </div>
            <div style={styles.field}>
              <label style={ui.rotulo}>Professor</label>
              <select style={ui.campo} value={form.professor_id} onChange={e => setForm(f => ({ ...f, professor_id: e.target.value }))}>
                <option value="">Sem professor</option>
                {professores.map(p => <option key={p.id} value={p.id}>{p.nome} ({PERFIL_LABEL[p.perfil] ?? p.perfil})</option>)}
              </select>
            </div>
          </div>

          <div className="grade-2" style={styles.row2}>
            <div style={styles.field}>
              <label style={ui.rotulo}>Turno *</label>
              <select style={ui.campo} value={form.turno} onChange={e => setForm(f => ({ ...f, turno: e.target.value }))}>
                <option value="manha">Manhã</option>
                <option value="tarde">Tarde</option>
                <option value="noite">Noite</option>
              </select>
            </div>
            <div style={styles.field}>
              <label style={ui.rotulo}>Vagas</label>
              <input style={ui.campo} type="number" min="1" value={form.vagas} onChange={e => setForm(f => ({ ...f, vagas: e.target.value }))} placeholder="Ex: 30" />
            </div>
          </div>

          <div style={styles.field}>
            <label style={ui.rotulo}>Dias da Semana</label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {DIAS.map(d => (
                <label key={d.key} style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '13px' }}>
                  <input
                    type="checkbox"
                    checked={form.dias_semana.includes(d.key)}
                    onChange={() => toggleDia(d.key)}
                  />
                  {d.label}
                </label>
              ))}
            </div>
          </div>

          <div className="grade-2" style={styles.row2}>
            <div style={styles.field}>
              <label style={ui.rotulo}>Início *</label>
              <input style={ui.campo} type="date" value={form.data_inicio} onChange={e => setForm(f => ({ ...f, data_inicio: e.target.value }))} required />
            </div>
            <div style={styles.field}>
              <label style={ui.rotulo}>Término *</label>
              <input style={ui.campo} type="date" value={form.data_termino} onChange={e => setForm(f => ({ ...f, data_termino: e.target.value }))} required />
            </div>
          </div>

          <div style={styles.field}>
            <label style={ui.rotulo} htmlFor="turma-sala">Sala</label>
            <select id="turma-sala" style={ui.campo} value={form.sala_id} onChange={e => setForm(f => ({ ...f, sala_id: e.target.value }))}>
              <option value="">Não definida</option>
              {salas.map(s => <option key={s.id} value={s.id}>{s.nome === 'CRJ' ? 'CRJ (Centro de Referência da Juventude)' : s.nome}</option>)}
            </select>
          </div>

          {erro && <div style={ui.erro}>{erro}</div>}

          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '8px' }}>
            <button type="button" style={ui.btnSecundario} onClick={() => setModalAberto(false)}>Cancelar</button>
            <button type="submit" style={ui.btnPrimario} disabled={loading}>
              {loading ? 'Salvando…' : editando ? 'Atualizar' : 'Cadastrar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  form: { display: 'flex', flexDirection: 'column', gap: '16px' },
  row2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' },
  field: { display: 'flex', flexDirection: 'column' },
}

const s: Record<string, React.CSSProperties> = {
  gradeFiltros: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' },
  linhaChips: { display: 'flex', flexWrap: 'wrap', gap: '20px 32px', marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #f1f5f9' },
  iconeCampo: { position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', display: 'flex' },
  barraResultado: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderBottom: '1px solid #e2e8f0', fontSize: '13px', color: '#334155' },
}
