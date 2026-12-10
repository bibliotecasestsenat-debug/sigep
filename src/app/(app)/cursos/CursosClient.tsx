'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Usuario } from '@/types/database'
import Modal from '@/components/ui/Modal'
import { ui, AZUL } from '@/components/ui/estilos'
import { BotaoIcone, IcEditar, IcExcluir, IcMais, IconeCurso } from '@/components/ui/Icones'

type Curso = { id: string; nome: string; descricao?: string | null; carga_horaria?: number | null; created_at: string }
type Resumo = Record<string, { turmas: number; andamento: number; ativos: number }>
interface Props { cursosIniciais: Curso[]; resumo: Resumo; usuario: Usuario }

export default function CursosClient({ cursosIniciais, resumo, usuario }: Props) {
  const [cursos, setCursos] = useState(cursosIniciais)
  const [modalAberto, setModalAberto] = useState(false)
  const [editando, setEditando] = useState<Curso | null>(null)
  const [form, setForm] = useState({ nome: '', descricao: '', carga_horaria: '' })
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')
  const supabase = createClient()
  const podeGerenciar = ['adm', 'coordenacao'].includes(usuario.perfil)

  function abrirNovo() { setEditando(null); setForm({ nome: '', descricao: '', carga_horaria: '' }); setErro(''); setModalAberto(true) }
  function abrirEditar(c: Curso) {
    setEditando(c); setForm({ nome: c.nome, descricao: c.descricao ?? '', carga_horaria: c.carga_horaria?.toString() ?? '' }); setErro(''); setModalAberto(true)
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!form.nome.trim()) { setErro('Informe o nome do curso.'); return }
    setLoading(true); setErro('')
    const payload = { nome: form.nome.trim(), descricao: form.descricao || null, carga_horaria: form.carga_horaria ? parseInt(form.carga_horaria) : null }
    if (editando) {
      const { error } = await supabase.from('cursos').update(payload).eq('id', editando.id)
      if (error) { setErro(error.message); setLoading(false); return }
    } else {
      const { error } = await supabase.from('cursos').insert(payload)
      if (error) { setErro(error.message); setLoading(false); return }
    }
    const { data } = await supabase.from('cursos').select('*').order('nome')
    setCursos(data ?? [])
    setModalAberto(false); setLoading(false)
  }

  async function excluir(id: string) {
    if (!confirm('Excluir este curso?')) return
    const { error } = await supabase.from('cursos').delete().eq('id', id)
    if (error) { alert(error.message); return }
    setCursos(c => c.filter(x => x.id !== id))
  }

  return (
    <div className="pagina" style={ui.pagina}>
      <div style={ui.cabecalho}>
        <div>
          <h1 style={ui.titulo}>Cursos</h1>
          <p style={ui.subtitulo}>{cursos.length} curso{cursos.length !== 1 ? 's' : ''} cadastrado{cursos.length !== 1 ? 's' : ''}</p>
        </div>
        {podeGerenciar && <button style={ui.btnPrimario} onClick={abrirNovo}><IcMais tamanho={16} /> Novo curso</button>}
      </div>

      {cursos.length === 0 ? (
        <div style={{ ...ui.card, ...ui.vazio }}>Nenhum curso cadastrado.</div>
      ) : (
        <div style={styles.grid}>
          {cursos.map(c => {
            const r = resumo[c.id] ?? { turmas: 0, andamento: 0, ativos: 0 }
            return (
              <article key={c.id} style={styles.card}>
                <div style={styles.cardTop}>
                  <span style={styles.simbolo}><IconeCurso nome={c.nome} tamanho={22} /></span>
                  {podeGerenciar && (
                    <div style={{ display: 'flex', gap: '2px' }}>
                      <BotaoIcone rotulo={`Editar ${c.nome}`} onClick={() => abrirEditar(c)}><IcEditar tamanho={16} /></BotaoIcone>
                      <BotaoIcone rotulo={`Excluir ${c.nome}`} perigo onClick={() => excluir(c.id)}><IcExcluir tamanho={16} /></BotaoIcone>
                    </div>
                  )}
                </div>
                <h2 style={styles.cardTitle}>{c.nome}</h2>
                {c.descricao && <p style={styles.cardDesc}>{c.descricao}</p>}
                <dl style={styles.numeros}>
                  <div><dt style={styles.dt}>Turmas em andamento</dt><dd style={styles.dd}>{r.andamento}</dd></div>
                  <div><dt style={styles.dt}>Alunos ativos</dt><dd style={styles.dd}>{r.ativos}</dd></div>
                  <div><dt style={styles.dt}>Total de turmas</dt><dd style={styles.dd}>{r.turmas}</dd></div>
                  {c.carga_horaria ? <div><dt style={styles.dt}>Carga horária</dt><dd style={styles.dd}>{c.carga_horaria}h</dd></div> : null}
                </dl>
              </article>
            )
          })}
        </div>
      )}

      <Modal aberto={modalAberto} onFechar={() => setModalAberto(false)} titulo={editando ? 'Editar Curso' : 'Novo Curso'} largura="480px">
        <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={styles.field}>
            <label style={ui.rotulo}>Nome do Curso *</label>
            <input style={ui.campo} value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} placeholder="Ex: Direção Defensiva" required />
          </div>
          <div style={styles.field}>
            <label style={ui.rotulo}>Descrição</label>
            <textarea style={{ ...ui.campo, minHeight: '80px', resize: 'vertical' }} value={form.descricao} onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))} placeholder="Descrição do curso…" />
          </div>
          <div style={styles.field}>
            <label style={ui.rotulo}>Carga Horária (horas)</label>
            <input style={ui.campo} type="number" min="1" value={form.carga_horaria} onChange={e => setForm(f => ({ ...f, carga_horaria: e.target.value }))} placeholder="Ex: 8" />
          </div>
          {erro && <div style={ui.erro}>{erro}</div>}
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <button type="button" style={ui.btnSecundario} onClick={() => setModalAberto(false)}>Cancelar</button>
            <button type="submit" style={ui.btnPrimario} disabled={loading}>{loading ? 'Salvando…' : editando ? 'Atualizar' : 'Cadastrar'}</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' },
  card: { background: '#fff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '18px 18px 16px', display: 'flex', flexDirection: 'column' },
  cardTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' },
  simbolo: { width: '44px', height: '44px', borderRadius: '8px', background: '#eef3fa', color: AZUL, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: '15px', fontWeight: 700, color: '#0f172a', lineHeight: 1.35 },
  cardDesc: { fontSize: '13px', color: '#64748b', marginTop: '6px', lineHeight: 1.5 },
  numeros: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px', marginTop: '16px', paddingTop: '14px', borderTop: '1px solid #f1f5f9' },
  dt: { fontSize: '11px', color: '#64748b' },
  dd: { fontSize: '18px', fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums' },
  field: { display: 'flex', flexDirection: 'column' },
}
