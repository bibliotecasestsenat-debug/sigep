'use client'

import { Fragment, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { ui, AZUL } from '@/components/ui/estilos'
import { IcAnexo, IcBuscar, IcCheck } from '@/components/ui/Icones'
import { AnexarTermo, VerTermoAssinado } from '@/components/termos/AnexarTermo'
import { enviarTermoSaude } from '@/lib/documentos'
import { SERVICOS, TERMO_VAZIO, qtdAutorizados, type ArquivoSaude, type Servico, type TermoSaude } from '@/lib/saude'

type Turma = { id: string; nome: string; codigo_sigop: string; turno: string }
type Aluno = { id: string; nome: string; matricula: string | null; turma_id: string }
type Situacao = 'pendentes' | 'nenhum' | 'completos' | 'sem_anexo' | 'todos'

const SITUACOES: { id: Situacao; rotulo: string }[] = [
  { id: 'pendentes', rotulo: 'Pendentes' },
  { id: 'nenhum',    rotulo: 'Sem nenhum termo' },
  { id: 'completos', rotulo: 'Completos' },
  { id: 'sem_anexo', rotulo: 'Sem termo anexado' },
  { id: 'todos',     rotulo: 'Todos' },
]

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export default function SaudeClient({ turmas, alunos, termos, arquivos, turmaInicial }: {
  turmas: Turma[]; alunos: Aluno[]; termos: TermoSaude[]; arquivos: ArquivoSaude[]; turmaInicial: string; gestao: boolean
}) {
  const [mapa, setMapa] = useState<Record<string, Record<Servico, boolean>>>(() => {
    const m: Record<string, Record<Servico, boolean>> = {}
    termos.forEach(t => { m[t.aluno_id] = { fisioterapia: t.fisioterapia, odontologia: t.odontologia, nutricao: t.nutricao, psicologia: t.psicologia } })
    return m
  })
  const [anexos, setAnexos] = useState<Record<string, ArquivoSaude[]>>(() => {
    const m: Record<string, ArquivoSaude[]> = {}
    arquivos.forEach(a => { (m[a.aluno_id] ??= []).push(a) })
    return m
  })
  const [busca, setBusca] = useState('')
  const [turma, setTurma] = useState(turmas.some(t => t.id === turmaInicial) ? turmaInicial : '')
  const [situacao, setSituacao] = useState<Situacao>('pendentes')
  const [aberto, setAberto] = useState<string | null>(null)
  const [salvando, setSalvando] = useState<Record<string, boolean>>({})
  const [erro, setErro] = useState('')

  const turmaPorId = useMemo(() => Object.fromEntries(turmas.map(t => [t.id, t])), [turmas])

  // Contadores sobre a turma escolhida (ou todas)
  const base = useMemo(() => turma ? alunos.filter(a => a.turma_id === turma) : alunos, [alunos, turma])
  const cont = useMemo(() => {
    let completos = 0, nenhum = 0, parciais = 0, semAnexo = 0
    base.forEach(a => {
      const q = qtdAutorizados(mapa[a.id])
      if (q === 4) completos++; else if (q === 0) nenhum++; else parciais++
      if (q > 0 && !(anexos[a.id]?.length)) semAnexo++
    })
    return { total: base.length, completos, nenhum, parciais, semAnexo }
  }, [base, mapa, anexos])

  const lista = useMemo(() => {
    const q = norm(busca.trim())
    return base.filter(a => {
      const n = qtdAutorizados(mapa[a.id])
      if (situacao === 'pendentes' && n === 4) return false
      if (situacao === 'nenhum' && n > 0) return false
      if (situacao === 'completos' && n < 4) return false
      if (situacao === 'sem_anexo' && (n === 0 || anexos[a.id]?.length)) return false
      if (q && !norm(a.nome).includes(q) && !(a.matricula ?? '').toLowerCase().includes(q)) return false
      return true
    }).sort((x, y) => (turmaPorId[x.turma_id]?.nome ?? '').localeCompare(turmaPorId[y.turma_id]?.nome ?? '') || x.nome.localeCompare(y.nome))
  }, [base, busca, situacao, mapa, anexos, turmaPorId])

  async function salvar(alunoId: string, novo: Record<Servico, boolean>) {
    const anterior = mapa[alunoId]
    setMapa(m => ({ ...m, [alunoId]: novo }))
    setSalvando(s => ({ ...s, [alunoId]: true })); setErro('')
    const { error } = await createClient().from('termos_saude').upsert({ aluno_id: alunoId, ...novo } as never, { onConflict: 'aluno_id' })
    setSalvando(s => ({ ...s, [alunoId]: false }))
    if (error) {
      setMapa(m => { const c = { ...m }; if (anterior) c[alunoId] = anterior; else delete c[alunoId]; return c })
      setErro(`Não foi possível salvar: ${error.message}`)
    }
  }

  function alternar(alunoId: string, k: Servico) {
    const atual = mapa[alunoId] ?? TERMO_VAZIO
    salvar(alunoId, { ...atual, [k]: !atual[k] })
  }

  return (
    <div className="pagina" style={ui.pagina}>
      <div style={ui.cabecalho}>
        <div>
          <h1 style={ui.titulo}>Termos de saúde</h1>
          <p style={ui.subtitulo}>
            Autorização assinada pelo responsável (ou pelo aluno maior de idade) para Fisioterapia, Odontologia, Nutrição e Psicologia.
            Sem o termo, o aluno não pode ser atendido.
          </p>
        </div>
      </div>

      {/* Resumo */}
      <div style={st.resumo}>
        <Numero rotulo="Alunos ativos" valor={cont.total} />
        <Numero rotulo="Com os 4 termos" valor={cont.completos} cor="#15803d" />
        <Numero rotulo="Com parte dos termos" valor={cont.parciais} cor="#b45309" />
        <Numero rotulo="Sem nenhum termo" valor={cont.nenhum} cor="#b91c1c" />
        <Numero rotulo="Sem o termo anexado" valor={cont.semAnexo} cor="#1d4ed8" />
      </div>

      {/* Filtros */}
      <div style={{ ...ui.card, padding: '14px 16px', marginBottom: '14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div style={{ flex: '1 1 240px' }}>
          <label style={ui.rotulo} htmlFor="sa-busca">Aluno</label>
          <div style={{ position: 'relative' }}>
            <span style={{ position: 'absolute', left: 10, top: 10, color: '#94a3b8' }}><IcBuscar tamanho={16} /></span>
            <input id="sa-busca" style={{ ...ui.campo, paddingLeft: '34px' }} placeholder="Nome ou matrícula" value={busca} onChange={e => setBusca(e.target.value)} />
          </div>
        </div>
        <div style={{ flex: '0 1 260px' }}>
          <label style={ui.rotulo} htmlFor="sa-turma">Turma</label>
          <select id="sa-turma" style={ui.campo} value={turma} onChange={e => setTurma(e.target.value)}>
            <option value="">Todas as turmas</option>
            {turmas.map(t => <option key={t.id} value={t.id}>{t.nome} · {t.codigo_sigop}</option>)}
          </select>
        </div>
        <div>
          <span style={ui.rotulo}>Situação</span>
          <div style={ui.grupoFiltros} role="group" aria-label="Situação">
            {SITUACOES.map(s => (
              <button key={s.id} type="button" aria-pressed={situacao === s.id} onClick={() => setSituacao(s.id)}
                style={{ ...st.filtro, ...(situacao === s.id ? st.filtroAtivo : {}) }}>{s.rotulo}</button>
            ))}
          </div>
        </div>
      </div>

      <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 8px' }}>
        Clique na letra para marcar ou desmarcar: {SERVICOS.map((s, i) => <span key={s.chave}><b>{s.sigla}</b> {s.nome}{i < 3 ? ' · ' : ''}</span>)}. Salva na hora.
      </p>
      {erro && <div style={{ ...ui.erro, marginBottom: '10px' }} role="alert">{erro}</div>}

      <div style={{ ...ui.card, overflowX: 'auto' }}>
        {lista.length === 0 ? (
          <div style={ui.vazio}>{situacao === 'pendentes' ? 'Nenhum aluno com termo pendente neste filtro.' : 'Nenhum aluno neste filtro.'}</div>
        ) : (
          <table className="tabela-cartoes" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={ui.th} data-cartao="titulo">Aluno</th>
                <th style={ui.th}>Turma</th>
                <th style={{ ...ui.th, textAlign: 'center' }}>Autorizações</th>
                <th style={ui.th}>Termo assinado</th>
                <th style={ui.th}></th>
              </tr>
            </thead>
            <tbody>
              {lista.map(a => {
                const t = mapa[a.id] ?? TERMO_VAZIO
                const n = qtdAutorizados(t)
                const arqs = anexos[a.id] ?? []
                const tu = turmaPorId[a.turma_id]
                return (
                  <Fragment key={a.id}>
                    <tr>
                      <td style={ui.td}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{a.nome}</div>
                        {a.matricula && <div style={{ fontSize: '12px', color: '#64748b' }}>{a.matricula}</div>}
                      </td>
                      <td style={{ ...ui.td, whiteSpace: 'nowrap' }}>{tu ? <>{tu.nome} <span style={ui.codigo}>{tu.codigo_sigop}</span></> : '—'}</td>
                      <td style={{ ...ui.td, textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div className="letras-saude" style={{ display: 'inline-flex', gap: '6px', opacity: salvando[a.id] ? 0.6 : 1 }}>
                          {SERVICOS.map(s => (
                            <button key={s.chave} type="button" onClick={() => alternar(a.id, s.chave)}
                              aria-pressed={t[s.chave]} aria-label={`${s.nome}: ${t[s.chave] ? 'autorizado' : 'não autorizado'}`}
                              title={`${s.nome}: ${t[s.chave] ? 'autorizado' : 'sem termo'}`}
                              style={{ ...st.letra, ...(t[s.chave] ? st.letraOk : {}) }}>
                              {s.sigla}
                            </button>
                          ))}
                        </div>
                        {n < 4 && (
                          <div><button type="button" style={{ ...ui.btnTexto, fontSize: '12px' }} onClick={() => salvar(a.id, { fisioterapia: true, odontologia: true, nutricao: true, psicologia: true })}>Marcar os 4</button></div>
                        )}
                      </td>
                      <td style={ui.td}>
                        {arqs.length > 0
                          ? <VerTermoAssinado caminho={arqs[0].path} rotulo={arqs.length > 1 ? `Ver (${arqs.length} arquivos)` : 'Ver termo'} />
                          : <span style={{ fontSize: '12px', color: n > 0 ? '#1d4ed8' : '#94a3b8' }}>{n > 0 ? 'Falta anexar' : '—'}</span>}
                      </td>
                      <td style={{ ...ui.td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {n === 4 && arqs.length > 0 && <span style={{ color: '#15803d', display: 'inline-flex', verticalAlign: 'middle', marginRight: '6px' }} title="Completo"><IcCheck tamanho={18} /></span>}
                        <button type="button" style={ui.btnTexto} aria-expanded={aberto === a.id} onClick={() => setAberto(aberto === a.id ? null : a.id)}>
                          <IcAnexo tamanho={15} /> Anexar
                        </button>
                      </td>
                    </tr>
                    {aberto === a.id && (
                      <tr>
                        <td colSpan={5} style={{ ...ui.td, background: '#f8fafc' }}>
                          <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                            <div>
                              <div style={{ fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>Enviar termo assinado de {a.nome.split(' ')[0]}</div>
                              <AnexarTermo compacto alunoId={a.id}
                                enviarArquivo={f => enviarTermoSaude(a.id, f)}
                                onEnviado={caminho => setAnexos(m => ({ ...m, [a.id]: [{ id: caminho, aluno_id: a.id, path: caminho, enviado_em: new Date().toISOString() }, ...(m[a.id] ?? [])] }))} />
                              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '6px' }}>Depois de anexar, marque acima os serviços que o termo autoriza.</div>
                            </div>
                            {arqs.length > 0 && (
                              <div>
                                <div style={{ fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>Arquivos enviados</div>
                                <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                                  {arqs.map(f => (
                                    <li key={f.id} style={{ fontSize: '12px', color: '#475569' }}>
                                      {new Date(f.enviado_em).toLocaleDateString('pt-BR')} · <VerTermoAssinado caminho={f.path} rotulo="Ver" />
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
      <p style={{ fontSize: '12px', color: '#94a3b8', marginTop: '8px' }}>{lista.length} aluno{lista.length !== 1 ? 's' : ''} na lista. Só a equipe (ADM, coordenação e professores) vê esta tela; a empresa não tem acesso.</p>
    </div>
  )
}

function Numero({ rotulo, valor, cor = '#0f172a' }: { rotulo: string; valor: number; cor?: string }) {
  return (
    <div style={{ ...ui.card, padding: '12px 16px', minWidth: '150px', flex: '1 1 150px' }}>
      <div style={{ fontSize: '22px', fontWeight: 700, color: cor }}>{valor}</div>
      <div style={{ fontSize: '12px', color: '#64748b' }}>{rotulo}</div>
    </div>
  )
}

const st: Record<string, React.CSSProperties> = {
  resumo: { display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' },
  filtro: { padding: '7px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', color: '#334155', fontSize: '13px', fontWeight: 600, cursor: 'pointer' },
  filtroAtivo: { background: AZUL, borderColor: AZUL, color: '#fff' },
  letra: { width: '30px', height: '30px', borderRadius: '6px', border: '1px dashed #cbd5e1', background: '#fff', color: '#94a3b8', fontWeight: 700, fontSize: '13px', cursor: 'pointer' },
  letraOk: { border: '1px solid #15803d', background: '#f0fdf4', color: '#15803d' },
}
