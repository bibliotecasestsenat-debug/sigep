'use client'

import { useState, useMemo } from 'react'
import type { Usuario } from '@/types/database'

type Turma = {
  id: string
  codigo_sigop: string
  nome: string
  turno: string
  dias_semana: string[]
  data_inicio: string
  data_termino: string
  curso: { nome: string } | null
}

type Aluno = {
  id: string
  nome: string
  matricula: string
  status: string
  empresa: string | null
  cnpj_contratante: string | null
  data_inicio_contrato: string | null
  data_termino_contrato: string | null
  turma: Turma | null
}

type Frequencia = {
  id: string
  aluno_id: string
  turma_id: string
  data: string
  presente: boolean
  status?: string
  justificativa: string | null
}

const STATUS_FREQ: Record<string, { rotulo: string; cor: string; fundo: string }> = {
  presente:    { rotulo: 'Presente',          cor: '#15803d', fundo: '#f0fdf4' },
  falta:       { rotulo: 'Falta',             cor: '#b91c1c', fundo: '#fef2f2' },
  justificada: { rotulo: 'Falta justificada', cor: '#b45309', fundo: '#fffbeb' },
  empresa:     { rotulo: 'Na empresa',        cor: '#1d4ed8', fundo: '#eff6ff' },
  greve:       { rotulo: 'Greve',             cor: '#475569', fundo: '#f1f5f9' },
  suspenso:    { rotulo: 'Suspenso',          cor: '#6d28d9', fundo: '#f5f3ff' },
}

type Advertencia = {
  id: string
  aluno_id: string
  descricao: string
  data: string
}

type Suspensao = {
  id: string
  aluno_id: string
  motivo: string
  data_inicio: string
  data_termino: string
}

interface Props {
  usuario: Usuario & { cnpj?: string | null }
  alunos: Aluno[]
  frequencias: Frequencia[]
  advertencias: Advertencia[]
  suspensoes: Suspensao[]
}

const BRAND = '#002969'

function formatarCNPJ(cnpj: string): string {
  const n = cnpj.replace(/\D/g, '')
  if (n.length !== 14) return cnpj
  return `${n.slice(0,2)}.${n.slice(2,5)}.${n.slice(5,8)}/${n.slice(8,12)}-${n.slice(12)}`
}

function formatarData(data: string): string {
  if (!data) return ''
  const [y, m, d] = data.split('-')
  return `${d}/${m}/${y}`
}

function calcularEstatisticas(alunoId: string, freqs: Frequencia[]) {
  // Greve não conta como aula dada
  const alunoFreqs = freqs.filter(f => f.aluno_id === alunoId && f.status !== 'greve')
  const total = alunoFreqs.length
  const presentes = alunoFreqs.filter(f => f.presente).length
  const faltas = total - presentes
  const pct = total > 0 ? Math.round((presentes / total) * 100) : null
  return { total, presentes, faltas, pct }
}

function corPorcentagem(pct: number | null): string {
  if (pct === null) return '#94a3b8'
  if (pct >= 75) return '#16a34a'
  if (pct >= 60) return '#d97706'
  return '#dc2626'
}

export default function EmpresaClient({ usuario, alunos, frequencias, advertencias, suspensoes }: Props) {
  const [alunoSelecionado, setAlunoSelecionado] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [filtroMes, setFiltroMes] = useState('')
  const [aba, setAba] = useState<'frequencia' | 'advertencias' | 'suspensoes'>('frequencia')

  const cnpjFormatado = usuario.cnpj ? formatarCNPJ(usuario.cnpj) : null

  // Empresa selecionada (do primeiro aluno, já que todos são do mesmo CNPJ)
  const nomeEmpresa = alunos[0]?.empresa || usuario.nome

  // Filtrar alunos pela busca
  const alunosFiltrados = useMemo(() => {
    if (!busca) return alunos
    const q = busca.toLowerCase()
    return alunos.filter(a =>
      a.nome.toLowerCase().includes(q) ||
      a.matricula.toLowerCase().includes(q)
    )
  }, [alunos, busca])

  // Meses disponíveis nas frequências
  const mesesDisponiveis = useMemo(() => {
    const meses = new Set<string>()
    frequencias.forEach(f => {
      const [y, m] = f.data.split('-')
      meses.add(`${y}-${m}`)
    })
    return Array.from(meses).sort().reverse()
  }, [frequencias])

  // Frequências filtradas por mês (se selecionado)
  const frequenciasFiltradas = useMemo(() => {
    if (!filtroMes) return frequencias
    return frequencias.filter(f => f.data.startsWith(filtroMes))
  }, [frequencias, filtroMes])

  // Aluno selecionado
  const aluno = alunoSelecionado ? alunos.find(a => a.id === alunoSelecionado) : null

  // Frequências do aluno selecionado
  const freqAluno = alunoSelecionado
    ? frequenciasFiltradas.filter(f => f.aluno_id === alunoSelecionado).sort((a, b) => b.data.localeCompare(a.data))
    : []

  // Advertências e suspensões do aluno selecionado
  const advAluno = alunoSelecionado ? advertencias.filter(a => a.aluno_id === alunoSelecionado) : []
  const suspAluno = alunoSelecionado ? suspensoes.filter(s => s.aluno_id === alunoSelecionado) : []

  // Resumo geral
  const totalAlunos = alunos.length
  const stats = alunos.map(a => calcularEstatisticas(a.id, frequenciasFiltradas))
  const mediaGeral = stats.filter(s => s.pct !== null).reduce((acc, s) => acc + (s.pct ?? 0), 0) / (stats.filter(s => s.pct !== null).length || 1)
  const alunosCriticos = stats.filter(s => s.pct !== null && s.pct < 75).length

  return (
    <div style={S.page}>
      {/* Header */}
      <div style={S.header}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '4px' }}>
            <div style={S.iconEmpresa}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                <polyline points="9 22 9 12 15 12 15 22"/>
              </svg>
            </div>
            <div>
              <h1 style={S.heading}>{nomeEmpresa}</h1>
              {cnpjFormatado && <p style={S.cnpjTag}>{cnpjFormatado}</p>}
            </div>
          </div>
          <p style={S.sub}>Portal de Frequência — Jovem Aprendiz</p>
        </div>
      </div>

      {/* Cards resumo */}
      <div style={S.cardGrid}>
        <div style={S.card}>
          <div style={S.cardLabel}>Aprendizes Ativos</div>
          <div style={S.cardValue}>{totalAlunos}</div>
        </div>
        <div style={S.card}>
          <div style={S.cardLabel}>Frequência Média</div>
          <div style={{ ...S.cardValue, color: corPorcentagem(Math.round(mediaGeral)) }}>
            {totalAlunos === 0 ? '—' : `${Math.round(mediaGeral)}%`}
          </div>
        </div>
        <div style={{ ...S.card, background: alunosCriticos > 0 ? '#fff7ed' : '#f0fdf4', border: `1px solid ${alunosCriticos > 0 ? '#fed7aa' : '#bbf7d0'}` }}>
          <div style={{ ...S.cardLabel, color: alunosCriticos > 0 ? '#9a3412' : '#166534' }}>Freq. Abaixo de 75%</div>
          <div style={{ ...S.cardValue, color: alunosCriticos > 0 ? '#dc2626' : '#16a34a' }}>
            {alunosCriticos === 0 ? 'Nenhum' : `${alunosCriticos} aluno${alunosCriticos !== 1 ? 's' : ''}`}
          </div>
        </div>
        <div style={S.card}>
          <div style={S.cardLabel}>Total de Faltas</div>
          <div style={S.cardValue}>{stats.reduce((acc, s) => acc + s.faltas, 0)}</div>
        </div>
      </div>

      <div style={S.layout}>
        {/* Lista de alunos */}
        <div style={S.sidebar}>
          <div style={S.sidebarHeader}>
            <h2 style={S.sidebarTitle}>Aprendizes</h2>
            <input
              style={S.searchInput}
              placeholder="Buscar nome ou matrícula…"
              value={busca}
              onChange={e => setBusca(e.target.value)}
            />
          </div>

          {alunosFiltrados.length === 0 ? (
            <div style={S.emptyMsg}>Nenhum aprendiz encontrado.</div>
          ) : (
            <div style={S.alunoList}>
              {alunosFiltrados.map(a => {
                const st = calcularEstatisticas(a.id, frequenciasFiltradas)
                const ativo = alunoSelecionado === a.id
                return (
                  <button
                    key={a.id}
                    style={{ ...S.alunoItem, background: ativo ? '#eff6ff' : '#fff', borderLeft: ativo ? `3px solid ${BRAND}` : '3px solid transparent' }}
                    onClick={() => { setAlunoSelecionado(ativo ? null : a.id); setAba('frequencia') }}
                  >
                    <div style={{ flex: 1, textAlign: 'left' }}>
                      <div style={{ fontWeight: 600, fontSize: '13px', color: '#1e293b' }}>{a.nome}</div>
                      <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '1px' }}>
                        {a.matricula} · {a.turma?.codigo_sigop || '—'}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '15px', fontWeight: 700, color: corPorcentagem(st.pct) }}>
                        {st.pct !== null ? `${st.pct}%` : '—'}
                      </div>
                      <div style={{ fontSize: '10px', color: '#94a3b8' }}>{st.faltas} falta{st.faltas !== 1 ? 's' : ''}</div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Detalhe do aluno */}
        <div style={S.detail}>
          {!aluno ? (
            <div style={S.emptyDetail}>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" strokeWidth="1.5" style={{ marginBottom: '12px' }}>
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                <circle cx="12" cy="7" r="4"/>
              </svg>
              <p>Selecione um aprendiz para ver o histórico de frequência</p>
            </div>
          ) : (
            <div>
              {/* Cabeçalho do aluno */}
              <div style={S.detalheHeader}>
                <div>
                  <h2 style={S.detalheNome}>{aluno.nome}</h2>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                    <span style={S.chip}>{aluno.matricula}</span>
                    {aluno.turma && <span style={S.chip}>{aluno.turma.codigo_sigop} — {aluno.turma.nome}</span>}
                    {aluno.turma?.curso && <span style={S.chip}>{aluno.turma.curso.nome}</span>}
                    {aluno.data_inicio_contrato && (
                      <span style={S.chip}>
                        Contrato: {formatarData(aluno.data_inicio_contrato)}
                        {aluno.data_termino_contrato ? ` → ${formatarData(aluno.data_termino_contrato)}` : ''}
                      </span>
                    )}
                  </div>
                </div>
                {/* Estatísticas do aluno */}
                {(() => {
                  const st = calcularEstatisticas(aluno.id, frequenciasFiltradas)
                  return (
                    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                      <div style={S.statBox}>
                        <div style={{ fontSize: '22px', fontWeight: 700, color: corPorcentagem(st.pct) }}>
                          {st.pct !== null ? `${st.pct}%` : '—'}
                        </div>
                        <div style={{ fontSize: '11px', color: '#94a3b8' }}>Frequência</div>
                      </div>
                      <div style={S.statBox}>
                        <div style={{ fontSize: '22px', fontWeight: 700, color: '#1e293b' }}>{st.presentes}</div>
                        <div style={{ fontSize: '11px', color: '#94a3b8' }}>Presenças</div>
                      </div>
                      <div style={S.statBox}>
                        <div style={{ fontSize: '22px', fontWeight: 700, color: st.faltas > 0 ? '#dc2626' : '#1e293b' }}>{st.faltas}</div>
                        <div style={{ fontSize: '11px', color: '#94a3b8' }}>Faltas</div>
                      </div>
                      <div style={S.statBox}>
                        <div style={{ fontSize: '22px', fontWeight: 700, color: advAluno.length > 0 ? '#d97706' : '#1e293b' }}>{advAluno.length}</div>
                        <div style={{ fontSize: '11px', color: '#94a3b8' }}>Advertências</div>
                      </div>
                    </div>
                  )
                })()}
              </div>

              {/* Filtro de mês */}
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Período:</label>
                <select
                  style={S.select}
                  value={filtroMes}
                  onChange={e => setFiltroMes(e.target.value)}
                >
                  <option value="">Todos os meses</option>
                  {mesesDisponiveis.map(m => {
                    const [y, mon] = m.split('-')
                    const nome = new Date(Number(y), Number(mon) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
                    return <option key={m} value={m}>{nome.charAt(0).toUpperCase() + nome.slice(1)}</option>
                  })}
                </select>
              </div>

              {/* Abas */}
              <div style={S.abas}>
                {(['frequencia', 'advertencias', 'suspensoes'] as const).map(a => (
                  <button
                    key={a}
                    style={{ ...S.aba, ...(aba === a ? S.abaAtiva : {}) }}
                    onClick={() => setAba(a)}
                  >
                    {a === 'frequencia' ? 'Frequência' : a === 'advertencias' ? `Advertências (${advAluno.length})` : `Suspensões (${suspAluno.length})`}
                  </button>
                ))}
              </div>

              {/* Conteúdo da aba */}
              {aba === 'frequencia' && (
                freqAluno.length === 0 ? (
                  <div style={S.emptyMsg}>Nenhum registro de frequência{filtroMes ? ' neste período' : ''}.</div>
                ) : (
                  <table style={S.table}>
                    <thead>
                      <tr style={{ background: '#f8fafc' }}>
                        <th style={S.th}>Data</th>
                        <th style={{ ...S.th, textAlign: 'center' }}>Situação</th>
                        <th style={S.th}>Justificativa</th>
                      </tr>
                    </thead>
                    <tbody>
                      {freqAluno.map((f, i) => (
                        <tr key={f.id} style={{ background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                          <td style={S.td}>{formatarData(f.data)}</td>
                          <td style={{ ...S.td, textAlign: 'center' }}>
                            <span style={{
                              display: 'inline-block',
                              padding: '3px 10px',
                              borderRadius: '20px',
                              fontSize: '11px',
                              fontWeight: 700,
                              background: (STATUS_FREQ[f.status ?? ''] ?? STATUS_FREQ[f.presente ? 'presente' : 'falta']).fundo,
                              color: (STATUS_FREQ[f.status ?? ''] ?? STATUS_FREQ[f.presente ? 'presente' : 'falta']).cor,
                            }}>
                              {(STATUS_FREQ[f.status ?? ''] ?? STATUS_FREQ[f.presente ? 'presente' : 'falta']).rotulo}
                            </span>
                          </td>
                          <td style={{ ...S.td, fontSize: '12px', color: '#64748b', fontStyle: f.justificativa ? 'normal' : 'italic' }}>
                            {f.justificativa || (f.presente || f.status === 'greve' ? '' : 'Sem justificativa')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              )}

              {aba === 'advertencias' && (
                advAluno.length === 0 ? (
                  <div style={S.emptyMsg}>Nenhuma advertência registrada.</div>
                ) : (
                  <table style={S.table}>
                    <thead>
                      <tr style={{ background: '#f8fafc' }}>
                        <th style={S.th}>Data</th>
                        <th style={S.th}>Descrição</th>
                      </tr>
                    </thead>
                    <tbody>
                      {advAluno.map((a, i) => (
                        <tr key={a.id} style={{ background: i % 2 === 0 ? '#fffbeb' : '#fff' }}>
                          <td style={{ ...S.td, whiteSpace: 'nowrap' }}>{formatarData(a.data)}</td>
                          <td style={S.td}>{a.descricao}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              )}

              {aba === 'suspensoes' && (
                suspAluno.length === 0 ? (
                  <div style={S.emptyMsg}>Nenhuma suspensão registrada.</div>
                ) : (
                  <table style={S.table}>
                    <thead>
                      <tr style={{ background: '#f8fafc' }}>
                        <th style={S.th}>Início</th>
                        <th style={S.th}>Término</th>
                        <th style={S.th}>Motivo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {suspAluno.map((s, i) => (
                        <tr key={s.id} style={{ background: i % 2 === 0 ? '#fff7ed' : '#fff' }}>
                          <td style={{ ...S.td, whiteSpace: 'nowrap' }}>{formatarData(s.data_inicio)}</td>
                          <td style={{ ...S.td, whiteSpace: 'nowrap' }}>{formatarData(s.data_termino)}</td>
                          <td style={S.td}>{s.motivo}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const S: Record<string, React.CSSProperties> = {
  page: { padding: '32px', maxWidth: '1320px', margin: '0 auto', width: '100%' },
  header: { marginBottom: '24px' },
  iconEmpresa: {
    width: '40px', height: '40px', borderRadius: '10px', background: BRAND,
    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  heading: { fontSize: '20px', fontWeight: 700, color: '#1e293b' },
  cnpjTag: { fontSize: '12px', color: '#64748b', marginTop: '2px', fontFamily: 'monospace' },
  sub: { fontSize: '13px', color: '#94a3b8', marginTop: '4px' },

  cardGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', marginBottom: '24px' },
  card: { background: '#fff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px 20px' },
  cardLabel: { fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' },
  cardValue: { fontSize: '28px', fontWeight: 700, color: '#1e293b' },

  layout: { display: 'flex', gap: '20px', alignItems: 'flex-start' },
  sidebar: { width: '280px', flexShrink: 0, background: '#fff', borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden' },
  sidebarHeader: { padding: '16px', borderBottom: '1px solid #f1f5f9' },
  sidebarTitle: { fontSize: '14px', fontWeight: 700, color: '#1e293b', marginBottom: '10px' },
  searchInput: { width: '100%', padding: '8px 10px', border: '1.5px solid #e2e8f0', borderRadius: '7px', fontSize: '12px', outline: 'none', boxSizing: 'border-box' as const },
  alunoList: { maxHeight: '600px', overflowY: 'auto' as const },
  alunoItem: { width: '100%', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid #f1f5f9', cursor: 'pointer', border: 'none', borderLeft: '3px solid transparent', background: '#fff' },

  detail: { flex: 1, background: '#fff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '24px', minHeight: '400px' },
  emptyDetail: { display: 'flex', flexDirection: 'column' as const, alignItems: 'center', justifyContent: 'center', height: '300px', color: '#94a3b8', fontSize: '14px', textAlign: 'center' as const },
  emptyMsg: { padding: '32px', textAlign: 'center' as const, color: '#94a3b8', fontSize: '14px' },

  detalheHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', flexWrap: 'wrap' as const, gap: '16px' },
  detalheNome: { fontSize: '18px', fontWeight: 700, color: '#1e293b', marginBottom: '4px' },
  chip: { display: 'inline-block', padding: '3px 10px', background: '#f1f5f9', borderRadius: '20px', fontSize: '11px', color: '#475569', fontWeight: 500 },
  statBox: { background: '#f8fafc', borderRadius: '8px', padding: '10px 16px', textAlign: 'center' as const, minWidth: '70px' },

  select: { padding: '7px 10px', border: '1.5px solid #e2e8f0', borderRadius: '7px', fontSize: '12px', outline: 'none', background: '#f8fafc' },

  abas: { display: 'flex', gap: '0', borderBottom: '2px solid #e2e8f0', marginBottom: '16px' },
  aba: { padding: '8px 16px', fontSize: '13px', fontWeight: 500, color: '#64748b', background: 'none', border: 'none', borderBottom: '2px solid transparent', cursor: 'pointer', marginBottom: '-2px' },
  abaAtiva: { color: BRAND, borderBottom: `2px solid ${BRAND}`, fontWeight: 700 },

  table: { width: '100%', borderCollapse: 'collapse' as const },
  th: { padding: '10px 14px', textAlign: 'left' as const, fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' as const, letterSpacing: '0.6px', borderBottom: '1px solid #e2e8f0' },
  td: { padding: '10px 14px', fontSize: '13px', color: '#374151', borderBottom: '1px solid #f1f5f9' },
}
