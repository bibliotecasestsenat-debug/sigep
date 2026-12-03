import type { CSSProperties } from 'react'

// Estilos comuns das telas internas (inline, padrão do projeto).
// Neutros + azul SEST SENAT (#002969) como cor de ação.
export const AZUL = '#002969'

export const ui: Record<string, CSSProperties> = {
  // Conteúdo centralizado com largura máxima; o fundo da página ocupa a tela toda
  pagina: { padding: '32px 32px 48px', width: '100%', maxWidth: '1320px', margin: '0 auto' },
  cabecalho: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '16px', flexWrap: 'wrap', marginBottom: '20px' },
  titulo: { fontSize: '22px', fontWeight: 700, color: '#0f172a', letterSpacing: '-0.2px' },
  subtitulo: { fontSize: '13px', color: '#64748b', marginTop: '4px' },
  card: { background: '#fff', border: '1px solid #e2e8f0', borderRadius: '10px' },
  cardCorpo: { padding: '20px' },
  rotulo: { display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '6px' },
  campo: { width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '14px', color: '#0f172a', background: '#fff', outline: 'none' },
  btnPrimario: { display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '9px 16px', background: AZUL, color: '#fff', border: '1px solid ' + AZUL, borderRadius: '6px', fontSize: '14px', fontWeight: 600 },
  btnSecundario: { display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '9px 16px', background: '#fff', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '14px', fontWeight: 600 },
  btnTexto: { display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 4px', background: 'transparent', color: AZUL, border: 'none', fontSize: '13px', fontWeight: 600 },
  th: { padding: '10px 14px', textAlign: 'left', fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', whiteSpace: 'nowrap' },
  td: { padding: '11px 14px', fontSize: '13px', color: '#334155', borderBottom: '1px solid #f1f5f9', verticalAlign: 'middle' },
  codigo: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '12px', color: AZUL, background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px' },
  etiqueta: { display: 'inline-block', fontSize: '11px', fontWeight: 600, color: '#334155', background: '#f1f5f9', border: '1px solid #e2e8f0', padding: '2px 7px', borderRadius: '4px', whiteSpace: 'nowrap' },
  vazio: { padding: '48px 24px', textAlign: 'center', color: '#64748b', fontSize: '14px' },
  erro: { padding: '10px 12px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', color: '#b91c1c', fontSize: '13px' },
  aviso: { display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '12px 14px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '8px', color: '#78350f', fontSize: '13px' },
  ok: { padding: '10px 12px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '6px', color: '#15803d', fontSize: '13px' },
  grupoFiltros: { display: 'flex', flexWrap: 'wrap', gap: '6px' },
}

/** Cores de status (rótulo sempre junto: nunca só a cor). */
export const STATUS_ALUNO: Record<string, { rotulo: string; cor: string; fundo: string }> = {
  ativo:       { rotulo: 'Ativo',       cor: '#15803d', fundo: '#f0fdf4' },
  concluido:   { rotulo: 'Concluído',   cor: '#1d4ed8', fundo: '#eff6ff' },
  desistente:  { rotulo: 'Desistente',  cor: '#b45309', fundo: '#fffbeb' },
  transferido: { rotulo: 'Transferido', cor: '#475569', fundo: '#f1f5f9' },
  cancelado:   { rotulo: 'Cancelado',   cor: '#b91c1c', fundo: '#fef2f2' },
  inativo:     { rotulo: 'Inativo',     cor: '#475569', fundo: '#f1f5f9' },
}
