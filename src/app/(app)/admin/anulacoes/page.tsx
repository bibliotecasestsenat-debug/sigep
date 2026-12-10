import { exigirSessao } from '@/lib/sessao'
import AnulacoesClient, { type Anulado } from './AnulacoesClient'

export const metadata = { title: 'Documentos anulados · SIGEP' }

// Relatório da ADM: advertências e suspensões anuladas (não aparecem no histórico do aluno)
export default async function AnulacoesPage() {
  const { supabase } = await exigirSessao(['adm'])
  const [adv, susp, usu] = await Promise.all([
    supabase.from('advertencias')
      .select('id, data, descricao, motivos, observacoes, origem, emitido_por, created_at, anulada_em, anulada_por, motivo_anulacao, aluno:alunos(nome, matricula, empresa), turma:turmas(nome, codigo_sigop)')
      .not('anulada_em', 'is', null).order('anulada_em', { ascending: false }).limit(2000),
    supabase.from('suspensoes')
      .select('id, data_emissao, data_inicio, data_termino, dias, motivo, motivos, observacoes, origem, emitido_por, created_at, anulada_em, anulada_por, motivo_anulacao, aluno:alunos(nome, matricula, empresa), turma:turmas(nome, codigo_sigop)')
      .not('anulada_em', 'is', null).order('anulada_em', { ascending: false }).limit(2000),
    supabase.from('usuarios').select('id, nome'),
  ])
  const nome = new Map((usu.data ?? []).map(u => [u.id as string, u.nome as string]))
  type Rel = { nome: string; matricula?: string | null; empresa?: string | null; codigo_sigop?: string } | null
  const um = (x: unknown) => (Array.isArray(x) ? x[0] : x) as Rel

  const itens: Anulado[] = [
    ...(adv.data ?? []).map(d => ({
      id: d.id, tipo: 'advertencia' as const, data: d.data, dias: [] as string[],
      texto: d.descricao, observacoes: d.observacoes, motivos: d.motivos, origem: d.origem,
      aluno: um(d.aluno)?.nome ?? '—', matricula: um(d.aluno)?.matricula ?? '', empresa: um(d.aluno)?.empresa ?? '',
      turma: um(d.turma)?.nome ?? '', sigop: um(d.turma)?.codigo_sigop ?? '',
      emitidoPor: d.emitido_por ? nome.get(d.emitido_por) ?? '' : '', emitidoEm: d.created_at,
      anuladaEm: d.anulada_em!, anuladaPor: d.anulada_por ? nome.get(d.anulada_por) ?? '' : '', motivoAnulacao: d.motivo_anulacao ?? '',
    })),
    ...(susp.data ?? []).map(d => ({
      id: d.id, tipo: 'suspensao' as const, data: d.data_emissao ?? d.data_inicio, dias: (d.dias ?? []) as string[],
      texto: d.motivo, observacoes: d.observacoes, motivos: d.motivos, origem: d.origem,
      aluno: um(d.aluno)?.nome ?? '—', matricula: um(d.aluno)?.matricula ?? '', empresa: um(d.aluno)?.empresa ?? '',
      turma: um(d.turma)?.nome ?? '', sigop: um(d.turma)?.codigo_sigop ?? '',
      emitidoPor: d.emitido_por ? nome.get(d.emitido_por) ?? '' : '', emitidoEm: d.created_at,
      anuladaEm: d.anulada_em!, anuladaPor: d.anulada_por ? nome.get(d.anulada_por) ?? '' : '', motivoAnulacao: d.motivo_anulacao ?? '',
    })),
  ].sort((a, b) => b.anuladaEm.localeCompare(a.anuladaEm))

  return <AnulacoesClient itens={itens} />
}
