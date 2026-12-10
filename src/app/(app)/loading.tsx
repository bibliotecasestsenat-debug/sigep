// Aparece na hora em que se clica numa aba, enquanto os dados chegam.
export default function Carregando() {
  return (
    <div className="pagina" style={{ padding: '32px', maxWidth: '1320px', margin: '0 auto' }} aria-busy="true" aria-live="polite">
      <span className="sr-only">Carregando…</span>
      <div className="skeleton" style={{ width: '220px', height: '26px', marginBottom: '10px' }} />
      <div className="skeleton" style={{ width: '320px', height: '14px', marginBottom: '28px' }} />
      <div className="skeleton" style={{ width: '100%', height: '88px', marginBottom: '16px', borderRadius: '12px' }} />
      <div className="skeleton" style={{ width: '100%', height: '320px', borderRadius: '12px' }} />
    </div>
  )
}
