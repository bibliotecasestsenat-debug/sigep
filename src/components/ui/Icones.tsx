// Ícones de linha, uma cor só (currentColor), traço fino.
// Um conjunto único para o sistema inteiro: nada de emoji nem ícone colorido.
import type { CSSProperties, ReactNode } from 'react'

type P = { tamanho?: number; style?: CSSProperties; titulo?: string }

function Base({ tamanho = 18, style, titulo, children }: P & { children: ReactNode }) {
  return (
    <svg
      width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"
      style={{ flexShrink: 0, ...style }} aria-hidden={titulo ? undefined : true} role={titulo ? 'img' : undefined}
    >
      {titulo && <title>{titulo}</title>}
      {children}
    </svg>
  )
}

export const IcEditar = (p: P) => <Base {...p}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" /></Base>
export const IcExcluir = (p: P) => <Base {...p}><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6" /></Base>
export const IcMais = (p: P) => <Base {...p}><path d="M12 5v14M5 12h14" /></Base>
export const IcBuscar = (p: P) => <Base {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></Base>
export const IcFiltro = (p: P) => <Base {...p}><path d="M4 5h16l-6 7v6l-4 2v-8z" /></Base>
export const IcFechar = (p: P) => <Base {...p}><path d="M6 6l12 12M18 6L6 18" /></Base>
export const IcCheck = (p: P) => <Base {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></Base>
export const IcAlerta = (p: P) => <Base {...p}><path d="M12 3l9.5 17h-19z" /><path d="M12 10v4M12 17.5v.01" /></Base>
export const IcInfo = (p: P) => <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.01" /></Base>
export const IcCalendario = (p: P) => <Base {...p}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></Base>
export const IcRelogio = (p: P) => <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Base>
export const IcDownload = (p: P) => <Base {...p}><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></Base>
export const IcSalvar = (p: P) => <Base {...p}><path d="M5 4h11l3 3v13H5z" /><path d="M8 4v5h7V4M8 20v-6h8v6" /></Base>
export const IcSetaDireita = (p: P) => <Base {...p}><path d="M5 12h14M13 6l6 6-6 6" /></Base>
export const IcSetaEsquerda = (p: P) => <Base {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></Base>
export const IcUsuario = (p: P) => <Base {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0116 0" /></Base>
export const IcUsuarios = (p: P) => <Base {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0113 0" /><path d="M16 4.5a3.5 3.5 0 010 7M18 14a6.5 6.5 0 013.5 6" /></Base>
export const IcTurmas = (p: P) => <Base {...p}><rect x="3" y="4" width="18" height="12" rx="1.5" /><path d="M8 20h8M12 16v4" /></Base>
export const IcChamada = (p: P) => <Base {...p}><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1" /><path d="M9 11l1.5 1.5L13 10M9 16h6" /></Base>
export const IcDocumento = (p: P) => <Base {...p}><path d="M14 3H6v18h12V7z" /><path d="M14 3v4h4M9 12h6M9 16h6" /></Base>
export const IcLivro = (p: P) => <Base {...p}><path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z" /><path d="M4 19V5" /></Base>
export const IcEngrenagem = (p: P) => <Base {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" /></Base>
export const IcInicio = (p: P) => <Base {...p}><path d="M3 10.5L12 3l9 7.5" /><path d="M5 9v12h14V9" /><path d="M10 21v-6h4v6" /></Base>
export const IcPredio = (p: P) => <Base {...p}><rect x="4" y="3" width="16" height="18" rx="1" /><path d="M8 7h2M14 7h2M8 11h2M14 11h2M8 15h2M14 15h2M10 21v-3h4v3" /></Base>
export const IcSair = (p: P) => <Base {...p}><path d="M15 4h4v16h-4" /><path d="M10 8l-4 4 4 4M6 12h11" /></Base>
export const IcSala = (p: P) => <Base {...p}><path d="M4 21V4h11v17" /><path d="M15 6h5v15M2 21h20" /><path d="M11.5 12.5v.01" /></Base>
export const IcCadeado = (p: P) => <Base {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></Base>
export const IcEmail = (p: P) => <Base {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.5 6l8.5 7 8.5-7" /></Base>
export const IcChave = (p: P) => <Base {...p}><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M17 6l3 3M15 8l2 2" /></Base>

// Símbolos das áreas de curso (todos no mesmo traço)
export const IcPasta = (p: P) => <Base {...p}><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2M3 13h18" /></Base>
export const IcCaminhao = (p: P) => <Base {...p}><path d="M2 6h12v10H2zM14 10h4l3 3v3h-7" /><circle cx="6" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></Base>
export const IcPlanejamento = (p: P) => <Base {...p}><path d="M4 4v16h16" /><path d="M8 8h6M10 12h7M8 16h4" /></Base>
export const IcImprimir = (p: P) => <Base {...p}><path d="M7 9V3h10v6" /><rect x="3" y="9" width="18" height="8" rx="1.5" /><path d="M7 14h10v7H7z" /></Base>
export const IcCamera = (p: P) => <Base {...p}><path d="M3 8h4l2-3h6l2 3h4v12H3z" /><circle cx="12" cy="13.5" r="3.5" /></Base>
export const IcAnexo = (p: P) => <Base {...p}><path d="M20 11.5l-8.2 8.2a5 5 0 01-7-7L13 4.4a3.4 3.4 0 014.8 4.8l-8.2 8.2a1.7 1.7 0 01-2.4-2.4l7.5-7.5" /></Base>
export const IcOlho = (p: P) => <Base {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></Base>
export const IcDesfazer = (p: P) => <Base {...p}><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 010 12h-3" /></Base>
export const IcPlanilha = (p: P) => <Base {...p}><rect x="4" y="3" width="16" height="18" rx="1.5" /><path d="M4 9h16M4 15h16M10 3v18" /></Base>
export const IcMenu = (p: P) => <Base {...p}><path d="M4 6h16M4 12h16M4 18h16" /></Base>
export const IcSaude = (p: P) => <Base {...p}><path d="M12 20.5s-8-4.6-8-10.4A4.3 4.3 0 0112 7.6a4.3 4.3 0 018 2.5c0 5.8-8 10.4-8 10.4z" /><path d="M12 10.5v5M9.5 13h5" /></Base>
export const IcChaveInglesa =(p: P) => <Base {...p}><path d="M14.7 6.3a4 4 0 00-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 005.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z" /></Base>

/** Símbolo do curso pela área (Administração, Logística, PCP, Mecânica). */
export function IconeCurso({ nome, ...p }: P & { nome: string }) {
  const n = nome.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  if (n.includes('mecanica') || n.includes('diesel')) return <IcChaveInglesa {...p} />
  if (n.includes('pcp') || n.includes('planejamento') || n.includes('producao')) return <IcPlanejamento {...p} />
  if (n.includes('logistica') || n.includes('transporte')) return <IcCaminhao {...p} />
  if (n.includes('administra')) return <IcPasta {...p} />
  return <IcLivro {...p} />
}

/** Botão só com ícone (editar, excluir…), neutro; o rótulo vai em aria-label e title. */
export function BotaoIcone({ rotulo, onClick, perigo, children, disabled }: {
  rotulo: string; onClick?: () => void; perigo?: boolean; children: ReactNode; disabled?: boolean
}) {
  return (
    <button type="button" className={`btn-icone${perigo ? ' perigo' : ''}`} aria-label={rotulo} title={rotulo} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}
