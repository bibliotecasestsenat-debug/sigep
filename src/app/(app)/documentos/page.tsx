import { exigirSessao, EQUIPE } from '@/lib/sessao'
import { CONFIG_PADRAO, type ConfigTermos } from '@/lib/termos'
import DocumentosClient from './DocumentosClient'

export default async function DocumentosPage({ searchParams }: { searchParams: Promise<{ aluno?: string; tipo?: string }> }) {
  const { supabase, usuario } = await exigirSessao(EQUIPE)
  const sp = await searchParams

  const [turmasRes, salasRes, cfgRes, advRes, suspRes, ativosRes] = await Promise.all([
    supabase.from('turmas')
      .select('id, codigo_sigop, nome, turno, dias_semana, data_inicio, data_termino, sala_id, sala:salas(id, nome), curso:cursos(id, nome)')
      .order('nome'),
    supabase.from('salas').select('id, nome').order('nome'),
    supabase.from('configuracoes').select('chave, valor'),
    // Termos emitidos que ainda não têm o arquivo assinado
    supabase.from('advertencias')
      .select('id, aluno_id, turma_id, data, descricao, motivos, observacoes, created_at, aluno:alunos(id, nome, matricula), turma:turmas(codigo_sigop, nome, curso:cursos(nome))')
      .is('arquivo_path', null).is('anulada_em', null).eq('origem', 'sigep').order('created_at', { ascending: false }).limit(200),
    supabase.from('suspensoes')
      .select('id, aluno_id, turma_id, data_emissao, data_inicio, data_termino, dias, motivo, motivos, observacoes, created_at, aluno:alunos(id, nome, matricula), turma:turmas(codigo_sigop, nome, curso:cursos(nome))')
      .is('arquivo_path', null).is('anulada_em', null).eq('origem', 'sigep').order('created_at', { ascending: false }).limit(200),
    (async () => {
      const todos: { turma_id: string }[] = []
      for (let de = 0; de < 20000; de += 1000) {
        const { data } = await supabase.from('alunos').select('turma_id').eq('status', 'ativo').order('id').range(de, de + 999)
        todos.push(...((data ?? []) as { turma_id: string }[]))
        if (!data || data.length < 1000) break
      }
      return todos
    })(),
  ])

  const ativosPorTurma: Record<string, number> = {}
  ativosRes.forEach(a => { ativosPorTurma[a.turma_id] = (ativosPorTurma[a.turma_id] ?? 0) + 1 })

  const config: ConfigTermos = { ...CONFIG_PADRAO }
  ;(cfgRes.data ?? []).forEach((c: { chave: string; valor: string }) => {
    if (c.chave in config) (config as Record<string, string>)[c.chave] = c.valor
  })

  const aguardando = [
    ...(advRes.data ?? []).map(d => ({ ...d, tipo: 'advertencia' as const, data_doc: d.data })),
    ...(suspRes.data ?? []).map(d => ({ ...d, tipo: 'suspensao' as const, data_doc: d.data_emissao })),
  ].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))

  return (
    <DocumentosClient
      turmas={(turmasRes.data ?? []) as never}
      salas={salasRes.data ?? []}
      ativosPorTurma={ativosPorTurma}
      config={config}
      aguardando={aguardando as never}
      inicial={{ aluno: sp.aluno ?? null, tipo: sp.tipo === 'suspensao' ? 'suspensao' : sp.tipo === 'advertencia' ? 'advertencia' : null }}
      usuario={usuario}
    />
  )
}
