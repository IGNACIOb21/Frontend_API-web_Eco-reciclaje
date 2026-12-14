// F4-08: revisión de depósitos (reciclajes) dudosos. Lista filtrable, foto grande, señales de sospecha,
// aprobar / rechazar con motivo, acciones por lote, atajos de teclado e historial del usuario.
// Los puntos del usuario se ajustan solos en la API (rechazar descuenta una sola vez).
import { useEffect, useMemo, useRef, useState } from 'react'
import { useDepositos, useDetalleDeposito, usePuntos, useRevisarDepositos } from '../api/consultas'
import type { Deposito, EstadoDeposito, FiltrosDepositos, ListaDepositos, Senal } from '../api/tipos'
import { fechaHora, mensajeDe, numero } from '../services/mensajes'

const POR_PAGINA = 20

const NOMBRE_ESTADO: Record<EstadoDeposito, string> = {
  en_revision: 'En revisión',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
}
const CLASE_ESTADO: Record<EstadoDeposito, string> = {
  en_revision: 'estado-lleno',
  aprobado: 'estado-operativo',
  rechazado: 'estado-fuera_servicio',
}
const NOMBRE_SENAL: Record<Senal, string> = {
  distancia: 'Lejos del punto',
  frecuencia: 'Muchos depósitos seguidos',
  foto_duplicada: 'Foto repetida',
  cantidad_atipica: 'Cantidad atípica',
}
const MOTIVOS_RAPIDOS = ['Foto repetida o de otro depósito', 'No estaba en el punto', 'La foto no muestra el material', 'Cantidad no corresponde']

type Mensaje = { texto: string; tipo: 'exito' | 'error' } | null
const porRevisar = (d: Deposito) => d.estado_validacion === 'en_revision'

/** Detalle de cada señal en palabras, con el umbral que la dispara. */
function explicarSenal(s: Senal, d: Deposito, u: ListaDepositos['umbrales'] | undefined) {
  if (s === 'distancia') return `A ${numero.format(d.distancia_m ?? 0)} m del punto (máximo ${u?.distancia_maxima_m ?? 200} m).`
  if (s === 'frecuencia') return `${d.depositos_24h} depósitos en 24 horas (máximo ${u?.frecuencia_maxima_24h ?? 10}).`
  if (s === 'foto_duplicada') return `La misma foto aparece en ${d.fotos_repetidas} ${d.fotos_repetidas === 1 ? 'otro depósito' : 'otros depósitos'}.`
  return `${d.cantidad_articulos} artículos; lo normal en ${d.nombre_categoria} es ${numero.format(d.mediana_categoria ?? 0)} (más de ${u?.factor_cantidad_atipica ?? 3} veces).`
}

export function Depositos() {
  const [filtros, setFiltros] = useState<FiltrosDepositos>({ pagina: 1, por_pagina: POR_PAGINA, estado: 'por_revisar' })
  const [elegido, setSeleccionado] = useState<number | null>(null)
  const [marcados, setMarcados] = useState<number[]>([])
  const [motivo, setMotivo] = useState('')
  const [mensaje, setMensaje] = useState<Mensaje>(null)
  const depositos = useDepositos(filtros)
  const revisar = useRevisarDepositos()
  const puntos = usePuntos({ pagina: 1, por_pagina: 100, orden: 'nombre' })
  const campoMotivo = useRef<HTMLInputElement>(null)

  const lista = useMemo(() => depositos.data?.datos ?? [], [depositos.data])
  const total = depositos.data?.paginacion.total ?? 0
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA))
  // El depósito abierto: el elegido si sigue en la página; si no, el primero de la cola.
  const seleccionado = lista.some((x) => x.reciclaje_id === elegido) ? elegido : (lista[0]?.reciclaje_id ?? null)
  const indice = lista.findIndex((x) => x.reciclaje_id === seleccionado)
  const detalle = useDetalleDeposito(seleccionado)
  const d = detalle.data

  const cambiar = (c: Partial<FiltrosDepositos>) => {
    setMarcados([])
    setFiltros((f) => ({ ...f, pagina: 1, ...c }))
  }
  const mover = (paso: number) => {
    if (!lista.length) return
    const i = Math.min(lista.length - 1, Math.max(0, (indice === -1 ? 0 : indice) + paso))
    setSeleccionado(lista[i]!.reciclaje_id)
  }
  const alternarMarca = (id: number) => setMarcados((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))

  async function ejecutar(ids: number[], accion: 'aprobar' | 'rechazar') {
    if (revisar.isPending || !ids.length) return
    const m = motivo.trim()
    if (accion === 'rechazar' && m.length < 3) {
      setMensaje({ texto: 'Escribe el motivo del rechazo (al menos 3 letras).', tipo: 'error' })
      campoMotivo.current?.focus()
      return
    }
    if (ids.length > 1 && !window.confirm(`¿${accion === 'aprobar' ? 'Aprobar' : 'Rechazar'} ${ids.length} depósitos?`)) return
    setMensaje(null)
    // Después de revisar, se pasa al siguiente de la cola.
    const siguiente = lista.slice(indice + 1).find((x) => !ids.includes(x.reciclaje_id))
    try {
      const r = await revisar.mutateAsync({ ids, accion, motivo: accion === 'rechazar' ? m : undefined })
      const hecho = accion === 'aprobar' ? 'aprobado' : 'rechazado'
      setMensaje({
        texto: r.con_error
          ? `${r.procesados} ${hecho}(s); ${r.con_error} no se pudieron (ya revisados o inexistentes).`
          : ids.length === 1
            ? `Depósito #${ids[0]} ${hecho}.${accion === 'rechazar' ? ' Sus puntos se descontaron.' : ''}`
            : `${r.procesados} depósitos ${hecho}s.`,
        tipo: r.con_error ? 'error' : 'exito',
      })
      setMarcados([])
      setMotivo('')
      if (siguiente) setSeleccionado(siguiente.reciclaje_id)
    } catch (e) {
      setMensaje({ texto: mensajeDe(e), tipo: 'error' })
    }
  }

  // Atajos: J/K o flechas = siguiente/anterior, A = aprobar, R = rechazar (pide motivo), X = marcar.
  const atajos = useRef<(e: KeyboardEvent) => void>(() => undefined)
  const manejarAtajo = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement
    if (e.ctrlKey || e.metaKey || e.altKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || document.querySelector('dialog[open]')) return
    const k = e.key.toLowerCase()
    if (k === 'j' || e.key === 'ArrowDown') { e.preventDefault(); mover(1) }
    else if (k === 'k' || e.key === 'ArrowUp') { e.preventDefault(); mover(-1) }
    else if (k === 'x' && seleccionado !== null) alternarMarca(seleccionado)
    else if (k === 'a' && d && porRevisar(d)) void ejecutar([d.reciclaje_id], 'aprobar')
    else if (k === 'r' && d && porRevisar(d)) {
      e.preventDefault()
      if (motivo.trim().length >= 3) void ejecutar([d.reciclaje_id], 'rechazar')
      else campoMotivo.current?.focus()
    }
  }
  useEffect(() => {
    atajos.current = manejarAtajo
  })
  useEffect(() => {
    const f = (e: KeyboardEvent) => atajos.current(e)
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])

  const marcablesEnPagina = lista.filter(porRevisar).map((x) => x.reciclaje_id)
  const todosMarcados = marcablesEnPagina.length > 0 && marcablesEnPagina.every((id) => marcados.includes(id))

  return (
    <>
      <div className="fila-titulo">
        <div>
          <h1>Revisión de depósitos</h1>
          <p className="subtitulo">Aprueba o rechaza los depósitos dudosos. Al rechazar, los puntos del usuario se descuentan solos.</p>
        </div>
      </div>

      <p className="secundario atajos">
        Atajos: <kbd>J</kbd>/<kbd>K</kbd> siguiente/anterior · <kbd>A</kbd> aprobar · <kbd>R</kbd> rechazar (con el motivo escrito) · <kbd>X</kbd> marcar para el lote
      </p>

      {mensaje && <div className={`mensaje ${mensaje.tipo === 'exito' ? 'mensaje-exito' : 'mensaje-error'}`} role="status">{mensaje.texto}</div>}

      <div className="filtros" style={{ marginTop: 18 }}>
        <select aria-label="Estado" value={filtros.estado} onChange={(e) => cambiar({ estado: e.target.value as FiltrosDepositos['estado'] })}>
          <option value="por_revisar">En revisión</option>
          <option value="aprobado">Aprobados</option>
          <option value="rechazado">Rechazados</option>
          <option value="todos">Todos</option>
        </select>
        <select aria-label="Punto" value={filtros.punto_reciclaje_id ?? ''} onChange={(e) => cambiar({ punto_reciclaje_id: e.target.value ? Number(e.target.value) : undefined })}>
          <option value="">Todos los puntos</option>
          {puntos.data?.datos.map((p) => <option key={p.punto_reciclaje_id} value={p.punto_reciclaje_id}>{p.nombre}</option>)}
        </select>
        <input aria-label="Desde" type="date" value={filtros.desde ?? ''} onChange={(e) => cambiar({ desde: e.target.value || undefined })} style={{ flex: '0 1 170px' }} />
        <input aria-label="Hasta" type="date" value={filtros.hasta ?? ''} onChange={(e) => cambiar({ hasta: e.target.value || undefined })} style={{ flex: '0 1 170px' }} />
        <label className="check" style={{ padding: '0 6px' }}>
          <input type="checkbox" checked={filtros.con_senales === 'true'} onChange={(e) => cambiar({ con_senales: e.target.checked ? 'true' : undefined })} />
          Solo con señales
        </label>
        {filtros.usuario_id && (
          <button type="button" className="boton boton-secundario" onClick={() => cambiar({ usuario_id: undefined })}>
            Usuario #{filtros.usuario_id} ✕
          </button>
        )}
      </div>

      {marcados.length > 0 && (
        <div className="barra-lote" role="region" aria-label="Acciones por lote">
          <strong>{marcados.length} marcados</strong>
          <button type="button" className="boton" disabled={revisar.isPending} onClick={() => void ejecutar(marcados, 'aprobar')}>Aprobar marcados</button>
          <button type="button" className="boton boton-peligro" disabled={revisar.isPending} onClick={() => void ejecutar(marcados, 'rechazar')}>Rechazar marcados</button>
          <span className="secundario">El rechazo usa el motivo escrito en el detalle.</span>
          <button type="button" className="boton-enlace" onClick={() => setMarcados([])}>Quitar marcas</button>
        </div>
      )}

      <div className="revision">
        <section className="contenido-caja" aria-labelledby="titulo-cola">
          <div className="contenido-cabecera">
            <div>
              <h2 id="titulo-cola">Cola</h2>
              <p>{total} {total === 1 ? 'depósito' : 'depósitos'}</p>
            </div>
            <button className="boton-enlace" type="button" onClick={() => void depositos.refetch()} disabled={depositos.isFetching}>
              {depositos.isFetching ? 'Actualizando…' : 'Actualizar'}
            </button>
          </div>
          {depositos.isError ? (
            <div className="alerta alerta-error" role="alert">{depositos.error.message}</div>
          ) : (
            <div className={`tabla-envoltura ${depositos.isFetching ? 'actualizando' : ''}`}>
              <table className="tabla tabla-cola">
                <thead>
                  <tr>
                    <th><input type="checkbox" aria-label="Marcar todos los de esta página" checked={todosMarcados} disabled={!marcablesEnPagina.length}
                      onChange={() => setMarcados(todosMarcados ? marcados.filter((x) => !marcablesEnPagina.includes(x)) : [...new Set([...marcados, ...marcablesEnPagina])])} /></th>
                    <th>Depósito</th><th>Señales</th><th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {depositos.isPending && <tr><td colSpan={4} className="celda-vacia">Cargando…</td></tr>}
                  {depositos.data && !lista.length && <tr><td colSpan={4} className="celda-vacia">No hay depósitos con estos filtros. 🎉</td></tr>}
                  {lista.map((x) => (
                    <tr key={x.reciclaje_id} className={x.reciclaje_id === seleccionado ? 'fila-activa' : undefined}
                      onClick={() => setSeleccionado(x.reciclaje_id)} aria-selected={x.reciclaje_id === seleccionado}>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" aria-label={`Marcar depósito ${x.reciclaje_id}`} disabled={!porRevisar(x)}
                          checked={marcados.includes(x.reciclaje_id)} onChange={() => alternarMarca(x.reciclaje_id)} />
                      </td>
                      <td>
                        <strong>#{x.reciclaje_id} · {x.nombre_usuario}</strong>
                        <div className="secundario">{x.cantidad_articulos} × {x.nombre_categoria} · {x.nombre_punto ?? 'Sin punto'}</div>
                        <div className="secundario">{fechaHora.format(new Date(x.fecha_reciclaje))}</div>
                      </td>
                      <td>
                        {x.senales.length === 0 ? <span className="secundario">—</span> : x.senales.map((s) => (
                          <span key={s} className="insignia senal">⚠ {NOMBRE_SENAL[s]}</span>
                        ))}
                      </td>
                      <td><span className={`insignia ${CLASE_ESTADO[x.estado_validacion]}`}>{NOMBRE_ESTADO[x.estado_validacion]}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="paginacion">
            <span>Página {filtros.pagina} de {paginas}</span>
            <button disabled={filtros.pagina === 1} onClick={() => setFiltros((f) => ({ ...f, pagina: (f.pagina ?? 1) - 1 }))}>Anterior</button>
            <button disabled={(filtros.pagina ?? 1) >= paginas} onClick={() => setFiltros((f) => ({ ...f, pagina: (f.pagina ?? 1) + 1 }))}>Siguiente</button>
          </div>
        </section>

        <section className="contenido-caja detalle-deposito" aria-labelledby="titulo-detalle" aria-live="polite">
          {seleccionado === null && <p className="celda-vacia">Elige un depósito de la cola.</p>}
          {seleccionado !== null && detalle.isPending && <p className="celda-vacia">Cargando…</p>}
          {detalle.isError && <div className="alerta alerta-error" role="alert">{detalle.error.message}</div>}
          {d && (
            <>
              <div className="contenido-cabecera">
                <div>
                  <h2 id="titulo-detalle">Depósito #{d.reciclaje_id}</h2>
                  <p>{fechaHora.format(new Date(d.fecha_reciclaje))} · <span className={`insignia ${CLASE_ESTADO[d.estado_validacion]}`}>{NOMBRE_ESTADO[d.estado_validacion]}</span></p>
                </div>
              </div>

              <div className="foto-deposito">
                {d.foto_url_firmada
                  ? <a href={d.foto_url_firmada} target="_blank" rel="noreferrer noopener"><img src={d.foto_url_firmada} alt={`Foto del depósito ${d.reciclaje_id}`} referrerPolicy="no-referrer" /></a>
                  : <div className="sin-foto">{d.tiene_foto ? 'No se pudo cargar la foto (falta configurar la firma de URLs en la API).' : 'Este depósito no tiene foto.'}</div>}
              </div>

              <dl className="datos-deposito">
                <dt>Usuario</dt><dd>{d.nombre_usuario} (#{d.usuario_id})</dd>
                <dt>Punto</dt><dd>{d.nombre_punto ?? '—'}</dd>
                <dt>Material</dt><dd>{d.cantidad_articulos} × {d.nombre_categoria}{d.peso_kg !== null ? ` (${numero.format(d.peso_kg)} kg)` : ''}</dd>
                <dt>Puntos</dt><dd>{numero.format(d.puntos_obtenidos)}</dd>
                <dt>Distancia al punto</dt><dd>{d.distancia_m === null ? 'Sin ubicación' : `${numero.format(d.distancia_m)} m`}</dd>
                {d.revisado_en && <><dt>Revisado</dt><dd>{d.revisado_por_nombre ?? `#${d.revisado_por}`} · {fechaHora.format(new Date(d.revisado_en))}</dd></>}
                {d.motivo_rechazo && <><dt>Motivo</dt><dd>{d.motivo_rechazo}</dd></>}
              </dl>

              <div style={{ padding: '0 24px' }}>
                <h3 className="subtitulo-caja">Señales de sospecha</h3>
                {d.senales.length === 0
                  ? <p className="secundario">Ninguna.</p>
                  : <ul className="lista-senales">{d.senales.map((s) => <li key={s}><strong>⚠ {NOMBRE_SENAL[s]}:</strong> {explicarSenal(s, d, depositos.data?.umbrales)}</li>)}</ul>}
              </div>

              {porRevisar(d) && (
                <div className="caja-revisar">
                  <label htmlFor="motivo">Motivo del rechazo</label>
                  <input id="motivo" ref={campoMotivo} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500}
                    placeholder="Ej.: la foto es de otro depósito"
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void ejecutar([d.reciclaje_id], 'rechazar') } if (e.key === 'Escape') (e.target as HTMLInputElement).blur() }} />
                  <div className="motivos-rapidos">
                    {MOTIVOS_RAPIDOS.map((m) => <button key={m} type="button" className="chip" onClick={() => setMotivo(m)}>{m}</button>)}
                  </div>
                  <div className="acciones" style={{ justifyContent: 'flex-start', marginTop: 14 }}>
                    <button type="button" className="boton" disabled={revisar.isPending} onClick={() => void ejecutar([d.reciclaje_id], 'aprobar')}>Aprobar (A)</button>
                    <button type="button" className="boton boton-peligro" disabled={revisar.isPending} onClick={() => void ejecutar([d.reciclaje_id], 'rechazar')}>Rechazar (R)</button>
                  </div>
                </div>
              )}

              {d.historial_usuario && (
                <div style={{ padding: '6px 24px 22px' }}>
                  <h3 className="subtitulo-caja">Historial de {d.nombre_usuario}</h3>
                  <p className="secundario">
                    {d.historial_usuario.resumen.total} depósitos · {d.historial_usuario.resumen.rechazados} rechazados ·{' '}
                    {d.historial_usuario.resumen.por_revisar} por revisar · {d.historial_usuario.resumen.ultimas_24h} en las últimas 24 h ·
                    saldo {numero.format(d.historial_usuario.resumen.saldo_puntos)} puntos
                  </p>
                  <ul className="historial">
                    {d.historial_usuario.datos.map((h) => (
                      <li key={h.reciclaje_id} className={h.reciclaje_id === d.reciclaje_id ? 'actual' : undefined}>
                        <span>{fechaHora.format(new Date(h.fecha_reciclaje))}</span>
                        <span>{h.cantidad_articulos} × {h.nombre_categoria}</span>
                        <span className={`insignia ${CLASE_ESTADO[h.estado_validacion]}`}>{NOMBRE_ESTADO[h.estado_validacion]}</span>
                        {h.senales.length > 0 && <span className="secundario">⚠ {h.senales.length}</span>}
                      </li>
                    ))}
                  </ul>
                  <button type="button" className="accion" onClick={() => cambiar({ usuario_id: d.usuario_id, estado: 'todos' })}>
                    Ver todos sus depósitos en la cola
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      <p className="pie">Rebin · Panel de administración</p>
    </>
  )
}
