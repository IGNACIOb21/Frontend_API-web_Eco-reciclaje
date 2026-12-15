import { useState, type FormEvent } from 'react'
import { useDetalleCanje, useGestionCanje } from '../api/beneficios'
import { Modal } from './Modal'

export function GestionCanje({ id, alCerrar, alGuardar }: {
  id: number; alCerrar: () => void; alGuardar: (mensaje: string) => void
}) {
  const detalle = useDetalleCanje(id)
  const gestion = useGestionCanje()
  const [accion, setAccion] = useState<'validar' | 'cancelar'>('validar')
  const [codigo, setCodigo] = useState('')
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')
  const canje = detalle.data
  const pendiente = canje?.estado_canje === 'pendiente' || canje?.estado_canje === 'aprobado'
  const cerrar = () => { if (!gestion.isPending) alCerrar() }

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!pendiente || gestion.isPending) return
    setError('')
    if (accion === 'cancelar' && !motivo.trim()) { setError('Indica un motivo de cancelación.'); return }
    if (accion === 'validar' && !codigo.trim()) { setError('Escribe el código de retiro.'); return }
    try {
      const resultado = await gestion.mutateAsync(accion === 'validar'
        ? { id, tipo: 'validar', codigo: codigo.trim().toUpperCase() }
        : { id, tipo: 'cancelar', motivo: motivo.trim() })
      alGuardar(accion === 'validar' ? 'Canje entregado.'
        : `Canje cancelado.${resultado.puntos_devueltos === undefined ? '' : ` Puntos devueltos: ${resultado.puntos_devueltos}.`}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar el canje.')
      void detalle.refetch()
    }
  }

  return <Modal abierto alCerrar={cerrar} tituloId="canje-titulo">
    <form className="modal beneficio-formulario" onSubmit={(e) => void enviar(e)}>
      <h2 id="canje-titulo">Canje #{id}</h2>
      {detalle.isPending && <p role="status">Cargando detalle…</p>}
      {detalle.isError && <p className="texto-error" role="alert">{detalle.error.message}
        {' '}<button type="button" className="accion" onClick={() => void detalle.refetch()}>Reintentar</button></p>}
      {canje && <>
        <p><strong>{canje.nombre_beneficio}</strong><br />Usuario #{canje.usuario_id} · Estado: {canje.estado_canje ?? 'Sin estado'}</p>
        {canje.motivo_cancelacion && <p>Motivo: {canje.motivo_cancelacion}</p>}
        {canje.fecha_validacion && <p>Entregado: {new Date(canje.fecha_validacion).toLocaleString('es-CL')}</p>}
        {canje.validado_por !== null && <p>Administrador responsable: #{canje.validado_por}</p>}
        {pendiente ? <fieldset disabled={gestion.isPending || detalle.isFetching}>
          <legend>Procesar canje</legend>
          <label htmlFor="canje-accion">Acción</label>
          <select id="canje-accion" value={accion} onChange={(e) => { setAccion(e.target.value as typeof accion); setError('') }}>
            <option value="validar">Validar código y entregar</option>
            <option value="cancelar">Cancelar y devolver puntos</option>
          </select>
          {accion === 'validar' ? <>
            <label htmlFor="canje-codigo">Código de retiro presentado por el usuario</label>
            <input id="canje-codigo" autoFocus required maxLength={12} autoComplete="off" value={codigo}
              onChange={(e) => setCodigo(e.target.value)} />
          </> : <>
            <label htmlFor="canje-motivo">Motivo de cancelación</label>
            <textarea id="canje-motivo" required maxLength={1000} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            <p className="pista">La API devolverá lo que se cobró originalmente, una sola vez. El precio actual puede ser distinto.</p>
          </>}
        </fieldset> : <p>Este canje está finalizado y no admite nuevas acciones.</p>}
      </>}
      {error && <p className="texto-error" role="alert">{error}</p>}
      <div className="acciones">
        <button className="boton boton-secundario" type="button" disabled={gestion.isPending} onClick={cerrar}>Cerrar</button>
        {pendiente && <button className="boton" type="submit" disabled={gestion.isPending || detalle.isFetching || detalle.isError}>
          {gestion.isPending ? 'Procesando…' : accion === 'validar' ? 'Confirmar entrega' : 'Confirmar cancelación'}
        </button>}
      </div>
    </form>
  </Modal>
}
