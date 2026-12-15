import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { useQrPunto, useRotarQrPunto } from '../api/consultas'
import { ErrorApi } from '../services/api'

/** F4-05: el contenido del QR es secreto; solo se consulta al abrir y no se persiste. */
export function QrPunto({ id, nombre, alCerrar }: { id: number; nombre: string; alCerrar: () => void }) {
  const qr = useQrPunto(id)
  const rotar = useRotarQrPunto()
  const [imagen, setImagen] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let vigente = true
    if (!qr.data) return
    QRCode.toDataURL(qr.data.contenido, { width: 320, margin: 3, errorCorrectionLevel: 'M' })
      .then((url) => { if (vigente) setImagen(url) })
      .catch(() => { if (vigente) setError('No se pudo dibujar el código QR.') })
    return () => { vigente = false }
  }, [qr.data])

  async function renovar() {
    if (!window.confirm('¿Rotar el QR? El código anterior dejará de funcionar de inmediato.')) return
    setImagen('')
    setError('')
    try {
      await rotar.mutateAsync(id)
    } catch (err) {
      setError(err instanceof ErrorApi ? err.message : 'No se pudo rotar el QR.')
      await qr.refetch()
    }
  }

  return <div className="catalogo-overlay" role="presentation">
    <section className="catalogo-dialogo" role="dialog" aria-modal="true" aria-labelledby="qr-titulo"
      onKeyDown={(e) => { if (e.key === 'Escape') alCerrar() }}>
      <div className="modal">
        <h2 id="qr-titulo">QR · {nombre}</h2>
        <p>Solo para imprimir y colocar en el contenedor. No compartas este código en páginas públicas.</p>
        {qr.isPending && <p>Cargando QR…</p>}
        {qr.isError && <p className="texto-error" role="alert">{qr.error.message}</p>}
        {error && <p className="texto-error" role="alert">{error}</p>}
        {imagen && qr.data && <div className="qr-vista">
          <img src={imagen} alt={`Código QR para el punto ${nombre}`} />
          <p>Código: <strong>{qr.data.codigo}</strong></p>
          <a className="boton" href={imagen} download={`rebin-punto-${id}.png`}>Descargar PNG</a>
        </div>}
        <div className="acciones">
          <button type="button" className="boton boton-secundario" onClick={alCerrar}>Cerrar</button>
          <button type="button" className="boton" disabled={!qr.data || rotar.isPending} onClick={() => void renovar()}>
            {rotar.isPending ? 'Rotando…' : 'Regenerar QR'}
          </button>
        </div>
      </div>
    </section>
  </div>
}
