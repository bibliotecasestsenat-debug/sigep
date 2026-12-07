import Link from 'next/link'
import { ui } from '@/components/ui/estilos'
import { IcCheck, IcSaude } from '@/components/ui/Icones'

export type PendenciaSaude = { aluno_id: string; turma_id: string; turma: string; codigo_sigop: string; fisioterapia: boolean; odontologia: boolean; nutricao: boolean; psicologia: boolean }

/** Alunos ativos sem os 4 termos de saúde, agrupados por turma. */
export default function TermosSaudeCard({ itens }: { itens: PendenciaSaude[] }) {
  const porTurma = new Map<string, { turma: string; sigop: string; nenhum: number; parcial: number }>()
  let nenhum = 0
  itens.forEach(p => {
    const q = [p.fisioterapia, p.odontologia, p.nutricao, p.psicologia].filter(Boolean).length
    const g = porTurma.get(p.turma_id) ?? { turma: p.turma, sigop: p.codigo_sigop, nenhum: 0, parcial: 0 }
    if (q === 0) { g.nenhum++; nenhum++ } else g.parcial++
    porTurma.set(p.turma_id, g)
  })
  const turmas = [...porTurma.entries()].sort((a, b) => (b[1].nenhum + b[1].parcial) - (a[1].nenhum + a[1].parcial))

  return (
    <section style={{ ...ui.card, marginBottom: '16px', overflow: 'hidden' }} aria-labelledby="ts-titulo">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', padding: '16px 20px', borderBottom: itens.length ? '1px solid #f1f5f9' : 'none' }}>
        <div>
          <h2 id="ts-titulo" style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <IcSaude tamanho={18} /> Termos de saúde
          </h2>
          <p style={{ fontSize: '12.5px', color: '#64748b', marginTop: '3px' }}>
            {itens.length === 0 ? 'Todos os alunos ativos têm os 4 termos (Fisioterapia, Odontologia, Nutrição e Psicologia).'
              : `${itens.length} aluno${itens.length !== 1 ? 's' : ''} ativo${itens.length !== 1 ? 's' : ''} sem todos os termos · ${nenhum} sem nenhum`}
          </p>
        </div>
        {itens.length === 0 ? <span style={{ color: '#15803d', display: 'flex' }}><IcCheck tamanho={22} /></span>
          : <Link href="/saude" style={{ ...ui.btnSecundario, padding: '6px 12px', fontSize: '13px', textDecoration: 'none' }}>Abrir lista</Link>}
      </div>
      {turmas.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', padding: '12px 20px 16px' }}>
          {turmas.map(([id, g]) => (
            <Link key={id} href={`/saude?turma=${id}`} style={{ ...ui.etiqueta, textDecoration: 'none', padding: '5px 9px', fontSize: '12px' }}
              title={`${g.nenhum} sem nenhum termo, ${g.parcial} com parte dos termos`}>
              {g.turma} · <b style={{ color: '#b91c1c' }}>{g.nenhum + g.parcial}</b>
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}
