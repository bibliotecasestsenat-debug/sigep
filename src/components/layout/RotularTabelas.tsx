'use client'

import { useEffect } from 'react'

/**
 * No celular, as tabelas com a classe "tabela-cartoes" viram cartões (CSS em globals.css).
 * Este componente copia o texto de cada cabeçalho (th) para as células da coluna
 * (data-rotulo), para o cartão mostrar "Turma: JM64", "Situação: Ativo" etc.
 * - th com data-cartao="titulo": a célula vira o título do cartão (sem rótulo)
 * - th sem texto visível (só leitor de tela, ex.: "Ações"): célula de botões
 */
function rotular(tabela: HTMLTableElement) {
  const ths = Array.from(tabela.querySelectorAll('thead th'))
  if (!ths.length) return
  const info = ths.map(th => {
    const visivel = Array.from(th.childNodes).some(n =>
      (n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) ||
      (n.nodeType === Node.ELEMENT_NODE && !(n as Element).classList.contains('sr-only') && (n as Element).textContent?.trim()))
    return { texto: th.textContent?.trim() ?? '', titulo: th.getAttribute('data-cartao') === 'titulo', acoes: !visivel }
  })
  tabela.querySelectorAll('tbody tr').forEach(tr => {
    let col = 0
    Array.from(tr.children).forEach(cel => {
      const td = cel as HTMLTableCellElement
      const span = td.colSpan || 1
      if (span === 1) {
        const i = info[col]
        if (i) {
          td.classList.toggle('cel-titulo', i.titulo)
          td.classList.toggle('cel-acoes', i.acoes)
          if (!i.titulo && !i.acoes && i.texto) td.setAttribute('data-rotulo', i.texto)
        }
      }
      col += span
    })
  })
}

export default function RotularTabelas() {
  useEffect(() => {
    let agendado = 0
    const tudo = () => {
      agendado = 0
      document.querySelectorAll<HTMLTableElement>('table.tabela-cartoes').forEach(rotular)
    }
    tudo()
    const obs = new MutationObserver(() => { if (!agendado) agendado = window.requestAnimationFrame(tudo) })
    obs.observe(document.body, { childList: true, subtree: true })
    return () => { obs.disconnect(); if (agendado) cancelAnimationFrame(agendado) }
  }, [])
  return null
}
