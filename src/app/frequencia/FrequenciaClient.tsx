'use client'

import { useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Usuario, StatusFrequencia } from '@/types/database'

type Turma = { id: string; codigo_sigop: string; nome: string; turno: string; dias_semana?: string[]; curso?: { nome: string } | null }
type Aluno = { id: string; nome: string; matricula: string; status: string; turma_id: string }
type RegistroFreq = { aluno_id: string; status: StatusFrequencia; justificativa?: string }
type FreqBanco = { aluno_id: string; status: StatusFrequencia; justificativa?: string | null }

// Mesmos códigos da planilha da unidade
const STATUS_OPCOES: { valor: StatusFrequencia; sigla: string; label: string; cor: string; fundo: string }[] = [
  { valor: 'presente',    sigla: 'P',  label: 'Presente',    cor: '#fff', fundo: '#16a34a' },
  { valor: 'falta',       sigla: 'F',  label: 'Falta',       cor: '#fff', fundo: '#dc2626' },
  { valor: 'justificada', sigla: 'J',  label: 'Justificada', cor: '#fff', fundo: '#d97706' },
  { valor: 'empresa',     sigla: 'E',  label: 'Empresa',     cor: '#fff', fundo: '#2E72E0' },
  { valor: 'greve',       sigla: 'GR', label: 'Greve',       cor: '#fff', fundo: '#64748b' },
  { valor: 'suspenso',    sigla: 'S',  label: 'Suspenso',    cor: '#fff', fundo: '#7c3aed' },
]
const CONTA_PRESENCA: StatusFrequencia[] = ['presente', 'empresa']
const PEDE_MOTIVO: StatusFrequencia[] = ['falta', 'justificada', 'suspenso']

function montarRegistros(alunos: Aluno[], freqs: FreqBanco[] | null): Record<string, RegistroFreq> {
  const map: Record<string, RegistroFreq> = {}
  alunos.forEach(a => { map[a.id] = { aluno_id: a.id, status: 'falta' } })
  ;(freqs ?? []).forEach(f => { map[f.aluno_id] = { aluno_id: f.aluno_id, status: f.status, justificativa: f.justificativa ?? undefined } })
  return map
}

interface Props { turmas: Turma[]; usuario: Usuario }

const DIAS_LABEL: Record<string, string> = { segunda: 'Segunda', terca: 'Terça', quarta: 'Quarta', quinta: 'Quinta', sexta: 'Sexta', sabado: 'Sábado' }
const TURNO_LABEL: Record<string, string> = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' }

// Mapeamento dia → Day of Week (JS: 0=Dom)
const DIA_TO_DOW: Record<string, number> = { segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 }

/** Verifica se a data selecionada é um dia de aula da turma */
function isDiaDeAula(dateStr: string, diasSemana: string[]): boolean {
  if (!diasSemana || diasSemana.length === 0) return true // sem restrição cadastrada
  const [y, m, d] = dateStr.split('-').map(Number)
  const dow = new Date(y, m - 1, d).getDay()
  return diasSemana.map(d => DIA_TO_DOW[d]).includes(dow)
}

export default function FrequenciaClient({ turmas, usuario }: Props) {
  const [codigoDigitado, setCodigoDigitado] = useState('')
  const [filtroDia, setFiltroDia] = useState('')
  const [filtroTurno, setFiltroTurno] = useState('')
  const [filtroCurso, setFiltroCurso] = useState('')
  const [turmasSelecionadas, setTurmasSelecionadas] = useState<Turma[]>([])
  const [alunos, setAlunos] = useState<Aluno[]>([])
  // Data local (toISOString usaria UTC e viraria o dia depois das 21h)
  const [data, setData] = useState(() => {
    const h = new Date()
    return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`
  })
  const consultaAtual = useRef(0)
  const [registros, setRegistros] = useState<Record<string, RegistroFreq>>({})
  const [loading, setLoading] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState('')
  const supabase = createClient()

  const cursos = Array.from(new Set(turmas.map(t => (t.curso as { nome: string } | null)?.nome).filter(Boolean))) as string[]

  async function buscarPorCodigo() {
    if (!codigoDigitado.trim()) return
    setLoading(true); setMsg('')
    const { data: turma } = await supabase.from('turmas').select('id, codigo_sigop, nome, turno, dias_semana, curso:cursos(nome)').eq('codigo_sigop', codigoDigitado.trim().toUpperCase()).maybeSingle()
    if (!turma) { setMsg('Turma não encontrada.'); setLoading(false); return }
    await carregarAlunos([turma as Turma])
    setLoading(false)
  }

  async function buscarPorFiltro() {
    setLoading(true); setMsg('')
    let query = supabase.from('turmas').select('id, codigo_sigop, nome, turno, dias_semana, curso:cursos(nome)')
    if (filtroTurno) query = query.eq('turno', filtroTurno)
    // Filtro dia: usando contains em array
    if (filtroDia) query = query.contains('dias_semana', [filtroDia])
    const { data: ts } = await query.order('codigo_sigop')
    let resultado = (ts ?? []) as Turma[]
    if (filtroCurso) resultado = resultado.filter(t => (t.curso as { nome: string } | null)?.nome === filtroCurso)
    if (!resultado.length) { setMsg('Nenhuma turma encontrada com esse filtro.'); setLoading(false); return }
    await carregarAlunos(resultado)
    setLoading(false)
  }

  async function carregarAlunos(ts: Turma[]) {
    setTurmasSelecionadas(ts)
    const ids = ts.map(t => t.id)
    const { data: als } = await supabase.from('alunos').select('id, nome, matricula, status, turma_id').in('turma_id', ids).eq('status', 'ativo').order('nome')
    const lista = als ?? []
    setAlunos(lista as Aluno[])
    // Carregar registros existentes
    await carregarRegistros(ids, lista as Aluno[], data)
  }

  /** Busca a chamada salva; ignora respostas que chegam depois de uma consulta mais nova */
  async function carregarRegistros(turmaIds: string[], lista: Aluno[], dia: string) {
    const minha = ++consultaAtual.current
    const { data: freqs } = await supabase.from('frequencias').select('aluno_id, status, justificativa').in('turma_id', turmaIds).eq('data', dia)
    if (minha !== consultaAtual.current) return
    setRegistros(montarRegistros(lista, freqs as FreqBanco[] | null))
  }

  function marcarStatus(alunoId: string, status: StatusFrequencia) {
    setRegistros(r => ({ ...r, [alunoId]: { ...r[alunoId], aluno_id: alunoId, status } }))
  }
  function marcarTodos(status: StatusFrequencia) {
    setRegistros(r => { const novo = { ...r }; alunos.forEach(a => { novo[a.id] = { ...novo[a.id], aluno_id: a.id, status } }); return novo })
  }

  async function salvar() {
    if (!alunos.length) return
    setSalvando(true); setMsg('')
    const payload = alunos.map(a => {
      const status = registros[a.id]?.status ?? 'falta'
      return {
      aluno_id: a.id,
      turma_id: a.turma_id,
      data,
      status,
      presente: CONTA_PRESENCA.includes(status),
      justificativa: PEDE_MOTIVO.includes(status) ? (registros[a.id]?.justificativa || null) : null,
      registrado_por: usuario.id,
    }})
    const { error } = await supabase.from('frequencias').upsert(payload, { onConflict: 'aluno_id,data' })
    if (error) { setMsg('Erro ao salvar: ' + error.message); setSalvando(false); return }
    setMsg(`✅ Frequência de ${new Date(data + 'T00:00:00').toLocaleDateString('pt-BR')} salva com sucesso!`)
    setSalvando(false)
  }

  const presentes = alunos.filter(a => CONTA_PRESENCA.includes(registros[a.id]?.status ?? 'falta')).length

  return (
    <div style={styles.page}>
      <div style={styles.header}>
        <div>
          <h1 style={styles.heading}>Chamada / Frequência</h1>
          <p style={styles.sub}>Registre a presença dos alunos</p>
        </div>
      </div>

      {/* Painel de busca */}
      <div style={styles.painelBusca}>
        {/* Por código SIGOP */}
        <div style={styles.buscaBox}>
          <label style={styles.buscaTitle}>Buscar por código SIGOP</label>
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            <input
              style={styles.input}
              placeholder="Ex: DN122-001"
              value={codigoDigitado}
              onChange={e => setCodigoDigitado(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && buscarPorCodigo()}
            />
            <button style={styles.btnPrimary} onClick={buscarPorCodigo} disabled={loading}>Buscar</button>
          </div>
        </div>

        <div style={styles.ou}>ou</div>

        {/* Por filtro */}
        <div style={styles.buscaBox}>
          <label style={styles.buscaTitle}>Filtrar por dia / turno / curso</label>
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
            <select style={styles.select} value={filtroDia} onChange={e => setFiltroDia(e.target.value)}>
              <option value="">Qualquer dia</option>
              {Object.entries(DIAS_LABEL).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select style={styles.select} value={filtroTurno} onChange={e => setFiltroTurno(e.target.value)}>
              <option value="">Qualquer turno</option>
              {Object.entries(TURNO_LABEL).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select style={styles.select} value={filtroCurso} onChange={e => setFiltroCurso(e.target.value)}>
              <option value="">Qualquer curso</option>
              {cursos.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <button style={styles.btnPrimary} onClick={buscarPorFiltro} disabled={loading}>Filtrar</button>
          </div>
        </div>
      </div>

      {/* Data da chamada */}
      {alunos.length > 0 && (
        <div style={styles.section}>
          <div style={styles.chamadaHeader}>
            <div>
              <h2 style={styles.sectionTitle}>
                {turmasSelecionadas.length === 1
                  ? turmasSelecionadas[0].codigo_sigop + ' — ' + turmasSelecionadas[0].nome
                  : `${turmasSelecionadas.length} turmas selecionadas`}
              </h2>
              {/* Dias e turno da turma */}
              {turmasSelecionadas.length === 1 && (turmasSelecionadas[0].dias_semana?.length || turmasSelecionadas[0].turno) && (
                <div style={{ display: 'flex', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
                  {turmasSelecionadas[0].dias_semana?.length ? (
                    <span style={styles.badge}>
                      Dias: {turmasSelecionadas[0].dias_semana.map(d => DIAS_LABEL[d] || d).join(' · ')}
                    </span>
                  ) : null}
                  {turmasSelecionadas[0].turno ? (
                    <span style={styles.badge}>
                      Turno: {TURNO_LABEL[turmasSelecionadas[0].turno] || turmasSelecionadas[0].turno}
                    </span>
                  ) : null}
                </div>
              )}
              <p style={{ fontSize: '13px', color: '#64748b', marginTop: '4px' }}>
                {alunos.length} aluno{alunos.length !== 1 ? 's' : ''} · {presentes} presente{presentes !== 1 ? 's' : ''}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', flexDirection: 'column' as const }}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <label style={{ fontSize: '13px', fontWeight: 600, color: '#374151' }}>Data da chamada:</label>
                <input
                  type="date"
                  style={{
                    ...styles.input,
                    borderColor: turmasSelecionadas.length === 1 && turmasSelecionadas[0].dias_semana?.length && !isDiaDeAula(data, turmasSelecionadas[0].dias_semana) ? '#f59e0b' : '#e2e8f0'
                  }}
                  value={data}
                  onChange={async e => {
                    const novo = e.target.value
                    setData(novo)
                    if (turmasSelecionadas.length && /^\d{4}-\d{2}-\d{2}$/.test(novo) && novo >= '2000-01-01') {
                      await carregarRegistros(turmasSelecionadas.map(t => t.id), alunos, novo)
                    }
                  }}
                />
              </div>
              {/* Aviso se data não é dia de aula */}
              {turmasSelecionadas.length === 1 && turmasSelecionadas[0].dias_semana?.length &&
                !isDiaDeAula(data, turmasSelecionadas[0].dias_semana) && (
                <div style={styles.warnBadge}>
                  ⚠ Este dia não consta no calendário desta turma ({turmasSelecionadas[0].dias_semana.map(d => DIAS_LABEL[d]).join(', ')})
                </div>
              )}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button style={styles.btnOutline} onClick={() => marcarTodos('presente')}>✓ Todos presentes</button>
                <button style={styles.btnOutline} onClick={() => marcarTodos('falta')}>✗ Todos com falta</button>
                <button style={styles.btnOutline} onClick={() => marcarTodos('greve')}>Greve (todos)</button>
              </div>
            </div>
          </div>

          <p style={{ fontSize: '12px', color: '#64748b', margin: '16px 0 0' }}>
            P = Presente · F = Falta · J = Falta justificada · E = Na empresa · GR = Greve · S = Suspenso
          </p>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '8px' }}>
            <thead>
              <tr style={styles.thead}>
                <th style={styles.th}>Matrícula</th>
                <th style={styles.th}>Nome</th>
                <th style={{ ...styles.th, textAlign: 'center' as const }}>Registro</th>
                <th style={styles.th}>Motivo / justificativa</th>
              </tr>
            </thead>
            <tbody>
              {alunos.map((a, i) => {
                const reg = registros[a.id]
                const status = reg?.status ?? 'falta'
                return (
                  <tr key={a.id} style={{ background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                    <td style={styles.td}><code style={styles.code}>{a.matricula}</code></td>
                    <td style={{ ...styles.td, fontWeight: 500 }}>{a.nome}</td>
                    <td style={{ ...styles.td, textAlign: 'center' as const }}>
                      <div role="radiogroup" aria-label={`Registro de ${a.nome}`} style={{ display: 'inline-flex', gap: '4px', flexWrap: 'wrap' as const, justifyContent: 'center' }}>
                        {STATUS_OPCOES.map(op => {
                          const ativo = status === op.valor
                          return (
                            <button
                              key={op.valor}
                              type="button"
                              role="radio"
                              aria-checked={ativo}
                              title={op.label}
                              onClick={() => marcarStatus(a.id, op.valor)}
                              style={{
                                ...styles.btnPresenca,
                                minWidth: '38px', padding: '6px 8px',
                                background: ativo ? op.fundo : '#f1f5f9',
                                color: ativo ? op.cor : '#64748b',
                                borderColor: ativo ? op.fundo : '#e2e8f0',
                              }}
                            >
                              {op.sigla}
                            </button>
                          )
                        })}
                      </div>
                    </td>
                    <td style={styles.td}>
                      {PEDE_MOTIVO.includes(status) && (
                        <input
                          style={{ ...styles.input, fontSize: '12px', padding: '6px 10px' }}
                          placeholder={status === 'falta' ? 'Motivo da falta (opcional)' : 'Atestado, declaração ou motivo'}
                          value={reg?.justificativa ?? ''}
                          onChange={e => setRegistros(r => ({ ...r, [a.id]: { ...r[a.id], justificativa: e.target.value } }))}
                        />
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          {msg && (
            <div style={{ marginTop: '12px', padding: '12px 16px', background: msg.startsWith('✅') ? '#f0fdf4' : '#fef2f2', border: `1px solid ${msg.startsWith('✅') ? '#bbf7d0' : '#fecaca'}`, borderRadius: '8px', fontSize: '13px', color: msg.startsWith('✅') ? '#16a34a' : '#dc2626' }}>
              {msg}
            </div>
          )}

          <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
            <button style={{ ...styles.btnPrimary, fontSize: '14px', padding: '12px 28px' }} onClick={salvar} disabled={salvando}>
              {salvando ? 'Salvando…' : '💾 Salvar chamada'}
            </button>
          </div>
        </div>
      )}

      {msg && !alunos.length && (
        <div style={{ padding: '16px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', color: '#dc2626', fontSize: '14px', marginTop: '16px' }}>
          {msg}
        </div>
      )}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  page: { padding: '32px' },
  header: { marginBottom: '24px' },
  heading: { fontSize: '22px', fontWeight: '700', color: '#1e293b' },
  sub: { fontSize: '13px', color: '#94a3b8', marginTop: '2px' },
  painelBusca: { background: '#fff', borderRadius: '12px', padding: '24px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', display: 'flex', alignItems: 'flex-start', gap: '24px', flexWrap: 'wrap', marginBottom: '24px' },
  buscaBox: { flex: 1, minWidth: '260px' },
  buscaTitle: { fontSize: '13px', fontWeight: '600', color: '#374151' },
  ou: { alignSelf: 'center', fontSize: '13px', color: '#94a3b8', fontWeight: '600', padding: '0 4px' },
  section: { background: '#fff', borderRadius: '12px', padding: '24px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' },
  chamadaHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' },
  sectionTitle: { fontSize: '16px', fontWeight: '600', color: '#1e293b' },
  input: { padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: '7px', fontSize: '13px', color: '#1e293b', outline: 'none', background: '#f8fafc' },
  select: { padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: '7px', fontSize: '13px', outline: 'none', background: '#f8fafc' },
  btnPrimary: { padding: '10px 18px', background: '#002969', color: '#fff', border: 'none', borderRadius: '8px', fontSize: '13px', fontWeight: '600', cursor: 'pointer' },
  btnOutline: { padding: '8px 12px', background: '#fff', color: '#374151', border: '1.5px solid #e2e8f0', borderRadius: '7px', fontSize: '12px', fontWeight: '600', cursor: 'pointer' },
  thead: { background: '#f8fafc' },
  th: { padding: '11px 14px', textAlign: 'left' as const, fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' as const, letterSpacing: '0.6px', borderBottom: '1px solid #e2e8f0' },
  td: { padding: '10px 14px', fontSize: '13px', color: '#374151', borderBottom: '1px solid #f1f5f9' },
  code: { fontFamily: 'monospace', background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px', fontSize: '12px', color: '#002969' },
  btnPresenca: { padding: '6px 14px', border: '1.5px solid', borderRadius: '20px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.15s' },
  badge: { display: 'inline-block', background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', borderRadius: '20px', padding: '2px 10px', fontSize: '11.5px', fontWeight: '600' },
  warnBadge: { background: '#fffbeb', color: '#92400e', border: '1px solid #fde68a', borderRadius: '7px', padding: '7px 12px', fontSize: '12px', fontWeight: '500' },
}
