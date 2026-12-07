import { exigirSessao, EQUIPE } from '@/lib/sessao'
import type { ArquivoSaude, TermoSaude } from '@/lib/saude'
import SaudeClient from './SaudeClient'

export const metadata = { title: 'Termos de saúde · SIGEP' }

// Lê tudo em blocos de 1000 (limite por consulta do banco)
async function todos<T>(consulta: (de: number, ate: number) => PromiseLike<{ data: unknown[] | null }>) {
  const lista: T[] = []
  for (let de = 0; de < 50000; de += 1000) {
    const { data } = await consulta(de, de + 999)
    lista.push(...((data ?? []) as T[]))
    if (!data || data.length < 1000) break
  }
  return lista
}

export default async function SaudePage({ searchParams }: { searchParams: Promise<{ turma?: string }> }) {
  const { supabase, usuario } = await exigirSessao(EQUIPE)
  const sp = await searchParams

  const [turmasRes, alunos, termos, arquivos] = await Promise.all([
    supabase.from('turmas').select('id, nome, codigo_sigop, turno').order('nome'),
    todos<{ id: string; nome: string; matricula: string | null; turma_id: string }>((de, ate) =>
      supabase.from('alunos').select('id, nome, matricula, turma_id').eq('status', 'ativo').order('nome').range(de, ate)),
    todos<TermoSaude>((de, ate) =>
      supabase.from('termos_saude').select('aluno_id, fisioterapia, odontologia, nutricao, psicologia, observacao, origem, atualizado_em').order('aluno_id').range(de, ate)),
    todos<ArquivoSaude>((de, ate) =>
      supabase.from('termos_saude_arquivos').select('id, aluno_id, path, enviado_em').order('enviado_em', { ascending: false }).range(de, ate)),
  ])

  // Só turmas que têm aluno ativo
  const comAtivos = new Set(alunos.map(a => a.turma_id))
  const turmas = (turmasRes.data ?? []).filter(t => comAtivos.has(t.id))

  return (
    <SaudeClient
      turmas={turmas as never}
      alunos={alunos}
      termos={termos}
      arquivos={arquivos}
      turmaInicial={sp.turma ?? ''}
      gestao={usuario.perfil === 'adm' || usuario.perfil === 'coordenacao'}
    />
  )
}
