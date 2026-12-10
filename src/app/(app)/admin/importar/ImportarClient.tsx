'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

// Pacote gerado a partir da planilha "FREQUÊNCIA APRENDIZES SEST SENAT SERRA.xlsx"
type TurmaPacote = {
  codigo_sigop: string; nome: string; curso: string; sala: string | null
  turno: 'manha' | 'tarde' | 'noite'; dias_semana: string[]; data_inicio: string; data_termino: string
}
type AlunoPacote = {
  chave: string; nome: string; matricula: string; matricula_provisoria: boolean; cpf: string | null
  sigop: string; empresa: string | null; cnpj_contratante: string | null
  data_inicio_contrato: string | null; data_termino_contrato: string | null; status: string
}
type Pacote = {
  versao: number; origem: string; gerado_em: string
  cursos: string[]; turmas: TurmaPacote[]; alunos: AlunoPacote[]
  frequencias: [number, string, string, string][]   // [indice_aluno, sigop, data, codigo]
  justificativas: [number, string, string, string][] // [indice_aluno, sigop, mes, texto]
}

const CODIGO_STATUS: Record<string, string> = { P: 'presente', F: 'falta', J: 'justificada', E: 'empresa', G: 'greve' }
const LOTE = 1000

function normalizar(s: string) {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
}

export default function ImportarClient({ usuarioId }: { usuarioId: string }) {
  // Cliente sem tipagem: as colunas novas (status, matricula_provisoria, justificativas_mensais)
  // ainda não estão em src/types/database.ts.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createClient() as any
  const [pacote, setPacote] = useState<Pacote | null>(null)
  const [erro, setErro] = useState('')
  const [rodando, setRodando] = useState(false)
  const [etapa, setEtapa] = useState('')
  const [progresso, setProgresso] = useState(0)
  const [log, setLog] = useState<string[]>([])
  const [concluido, setConcluido] = useState(false)

  const anotar = (m: string) => setLog(l => [...l, m])

  async function lerArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    setErro(''); setPacote(null); setLog([]); setConcluido(false)
    const arq = e.target.files?.[0]
    if (!arq) return
    try {
      const p = JSON.parse(await arq.text()) as Pacote
      if (p.versao !== 1 || !Array.isArray(p.turmas) || !Array.isArray(p.alunos) || !Array.isArray(p.frequencias)) {
        throw new Error('Arquivo não é um pacote de importação do SIGEP.')
      }
      setPacote(p)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível ler o arquivo.')
    }
  }

  async function emLotes<T>(nome: string, itens: T[], fn: (lote: T[]) => Promise<void>) {
    setEtapa(nome); setProgresso(0)
    for (let i = 0; i < itens.length; i += LOTE) {
      await fn(itens.slice(i, i + LOTE))
      setProgresso(Math.min(100, Math.round(((i + LOTE) / itens.length) * 100)))
    }
  }

  async function importar() {
    if (!pacote) return
    setRodando(true); setErro(''); setLog([]); setConcluido(false)
    try {
      // 1) Cursos
      setEtapa('Cursos')
      const { data: cursosExist, error: e1 } = await db.from('cursos').select('id, nome')
      if (e1) throw e1
      const cursoId: Record<string, string> = {}
      ;(cursosExist ?? []).forEach((c: { id: string; nome: string }) => { cursoId[normalizar(c.nome)] = c.id })
      const novosCursos = pacote.cursos.filter(n => !cursoId[normalizar(n)])
      if (novosCursos.length) {
        const { data, error } = await db.from('cursos').insert(novosCursos.map(nome => ({ nome }))).select('id, nome')
        if (error) throw error
        data.forEach((c: { id: string; nome: string }) => { cursoId[normalizar(c.nome)] = c.id })
      }
      anotar(`Cursos: ${pacote.cursos.length} (${novosCursos.length} novos)`)

      // 2) Salas (cadastro próprio; a planilha só usa salas já cadastradas)
      const { data: salasExist, error: e2 } = await db.from('salas').select('id, nome')
      if (e2) throw e2
      const salaId: Record<string, string> = {}
      ;(salasExist ?? []).forEach((s: { id: string; nome: string }) => { salaId[normalizar(s.nome)] = s.id })
      const novasSalas = Array.from(new Set(pacote.turmas.map(t => t.sala).filter((n): n is string => !!n && !salaId[normalizar(n)])))
      if (novasSalas.length) {
        const { data, error } = await db.from('salas').insert(novasSalas.map(nome => ({ nome }))).select('id, nome')
        if (error) throw error
        data.forEach((s: { id: string; nome: string }) => { salaId[normalizar(s.nome)] = s.id })
      }
      anotar(`Salas: ${novasSalas.length} novas`)

      // 3) Turmas (chave: código SIGOP)
      const turmaId: Record<string, string> = {}
      await emLotes('Turmas', pacote.turmas, async lote => {
        const { data, error } = await db.from('turmas').upsert(lote.map(t => ({
          codigo_sigop: t.codigo_sigop, nome: t.nome, curso_id: cursoId[normalizar(t.curso)],
          turno: t.turno, dias_semana: t.dias_semana, data_inicio: t.data_inicio,
          data_termino: t.data_termino, local: t.sala,
          sala_id: t.sala ? salaId[normalizar(t.sala)] : null,
        })), { onConflict: 'codigo_sigop' }).select('id, codigo_sigop')
        if (error) throw error
        data.forEach((t: { id: string; codigo_sigop: string }) => { turmaId[t.codigo_sigop] = t.id })
      })
      anotar(`Turmas: ${pacote.turmas.length}`)

      // 4) Alunos (aluno já cadastrado com o mesmo nome é atualizado, não duplicado)
      setEtapa('Alunos (lendo cadastro atual)')
      const existentes: Record<string, string> = {}
      for (let de = 0; ; de += 1000) {
        const { data, error } = await db.from('alunos').select('id, nome').range(de, de + 999)
        if (error) throw error
        data.forEach((a: { id: string; nome: string }) => { existentes[normalizar(a.nome)] = a.id })
        if (data.length < 1000) break
      }
      let atualizados = 0
      const alunoId: string[] = pacote.alunos.map(a => {
        const id = existentes[a.chave] ?? existentes[normalizar(a.nome)]
        if (id) { atualizados++; return id }
        return crypto.randomUUID()
      })
      await emLotes('Alunos', pacote.alunos.map((a, i) => ({ a, i })), async lote => {
        const { error } = await db.from('alunos').upsert(lote.map(({ a, i }) => ({
          id: alunoId[i], nome: a.nome, matricula: a.matricula, matricula_provisoria: a.matricula_provisoria,
          cpf: a.cpf, turma_id: turmaId[a.sigop], empresa: a.empresa, cnpj_contratante: a.cnpj_contratante,
          data_inicio_contrato: a.data_inicio_contrato, data_termino_contrato: a.data_termino_contrato,
          status: a.status,
        })), { onConflict: 'id' })
        if (error) throw error
      })
      anotar(`Alunos: ${pacote.alunos.length} (${atualizados} já existiam e foram atualizados)`)

      // 5) Chamadas
      await emLotes('Chamadas', pacote.frequencias, async lote => {
        const { error } = await db.from('frequencias').upsert(lote.map(([ia, sigop, data, cod]) => ({
          aluno_id: alunoId[ia], turma_id: turmaId[sigop], data, status: CODIGO_STATUS[cod],
          registrado_por: usuarioId,
        })), { onConflict: 'aluno_id,data' })
        if (error) throw error
      })
      anotar(`Chamadas: ${pacote.frequencias.length} registros`)

      // 6) Justificativas mensais
      await emLotes('Justificativas', pacote.justificativas, async lote => {
        const { error } = await db.from('justificativas_mensais').upsert(lote.map(([ia, sigop, mes, texto]) => ({
          aluno_id: alunoId[ia], turma_id: turmaId[sigop] ?? null, mes, texto,
        })), { onConflict: 'aluno_id,mes,texto', ignoreDuplicates: true })
        if (error) throw error
      })
      anotar(`Justificativas: ${pacote.justificativas.length}`)

      setEtapa('Concluído'); setProgresso(100); setConcluido(true)
    } catch (err) {
      const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: string }).message) : String(err)
      setErro(`Erro na etapa "${etapa || 'início'}": ${msg}. A importação pode ser repetida com segurança: o que já entrou é atualizado, não duplicado.`)
    }
    setRodando(false)
  }

  const contagem = pacote && {
    turmas: pacote.turmas.length,
    alunos: pacote.alunos.length,
    ativos: pacote.alunos.filter(a => a.status === 'ativo').length,
    chamadas: pacote.frequencias.length,
    justificativas: pacote.justificativas.length,
    periodo: pacote.frequencias.length
      ? `${pacote.frequencias[0][2].split('-').reverse().join('/')} a ${pacote.frequencias[pacote.frequencias.length - 1][2].split('-').reverse().join('/')}`
      : '—',
  }

  return (
    <div className="pagina" style={styles.page}>
      <div style={styles.header}>
        <div>
          <Link href="/admin" style={styles.voltar}>← Administração</Link>
          <h1 style={styles.heading}>Importar planilha de frequência</h1>
          <p style={styles.sub}>Carrega turmas, alunos, chamadas e justificativas a partir do pacote gerado da planilha da unidade.</p>
        </div>
      </div>

      <div style={styles.card}>
        <label style={styles.label} htmlFor="pacote">Pacote de importação (.json)</label>
        <input id="pacote" name="pacote" type="file" accept=".json,application/json" onChange={lerArquivo} disabled={rodando} style={styles.file} />

        {contagem && (
          <div style={styles.resumo}>
            <div style={styles.origem}>{pacote!.origem} · gerado em {new Date(pacote!.gerado_em).toLocaleString('pt-BR')}</div>
            <div style={styles.numeros}>
              {[
                ['Turmas', contagem.turmas], ['Alunos', contagem.alunos], ['Ativos', contagem.ativos],
                ['Chamadas', contagem.chamadas.toLocaleString('pt-BR')], ['Justificativas', contagem.justificativas],
              ].map(([k, v]) => (
                <div key={k as string} style={styles.numero}><strong style={styles.numeroValor}>{v}</strong><span style={styles.numeroLabel}>{k}</span></div>
              ))}
            </div>
            <div style={styles.periodo}>Período das chamadas: {contagem.periodo}</div>
            <button style={{ ...styles.btnPrimary, opacity: rodando ? 0.6 : 1 }} onClick={importar} disabled={rodando}>
              {rodando ? 'Importando…' : concluido ? 'Importar de novo' : 'Importar para o SIGEP'}
            </button>
          </div>
        )}

        {(rodando || concluido) && (
          <div style={{ marginTop: '20px' }}>
            <div style={styles.etapa}>{etapa} {progresso}%</div>
            <div style={styles.barra}><div style={{ ...styles.barraCheia, width: `${progresso}%` }} /></div>
          </div>
        )}

        {log.length > 0 && (
          <ul style={styles.log}>{log.map((l, i) => <li key={i}>{l}</li>)}</ul>
        )}
        {concluido && <div style={styles.ok} role="status">Importação concluída.</div>}
        {erro && <div style={styles.erro} role="alert">{erro}</div>}
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  page: { padding: '32px', maxWidth: '944px', margin: '0 auto', width: '100%' },
  header: { marginBottom: '24px' },
  voltar: { fontSize: '13px', color: '#002969', textDecoration: 'none' },
  heading: { fontSize: '22px', fontWeight: 700, color: '#002969', margin: '8px 0 4px' },
  sub: { fontSize: '14px', color: '#64748b', margin: 0 },
  card: { background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '24px' },
  label: { display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '8px' },
  file: { fontSize: '14px' },
  resumo: { marginTop: '20px', paddingTop: '20px', borderTop: '1px solid #e2e8f0' },
  origem: { fontSize: '12px', color: '#64748b', marginBottom: '14px' },
  numeros: { display: 'flex', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' },
  numero: { display: 'flex', flexDirection: 'column', minWidth: '110px', padding: '12px 14px', background: '#f4f6f9', borderRadius: '8px' },
  numeroValor: { fontSize: '20px', color: '#002969' },
  numeroLabel: { fontSize: '12px', color: '#64748b' },
  periodo: { fontSize: '13px', color: '#334155', marginBottom: '18px' },
  btnPrimary: { background: '#002969', color: '#fff', border: 'none', borderRadius: '8px', padding: '10px 20px', fontSize: '14px', fontWeight: 600, cursor: 'pointer' },
  etapa: { fontSize: '13px', color: '#334155', marginBottom: '6px' },
  barra: { height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' },
  barraCheia: { height: '100%', background: '#2E72E0', transition: 'width .2s' },
  log: { margin: '16px 0 0', padding: 0, listStyle: 'none', fontSize: '13px', color: '#16a34a', lineHeight: 1.8 },
  ok: { marginTop: '14px', padding: '12px 14px', background: '#f0fdf4', borderRadius: '8px', fontSize: '14px', color: '#16a34a', fontWeight: 600 },
  erro: { marginTop: '14px', padding: '12px 14px', background: '#fef2f2', borderRadius: '8px', fontSize: '13px', color: '#b91c1c' },
}
