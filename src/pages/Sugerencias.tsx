import { useMemo, useState, type FormEvent } from 'react'
import { ROL_PANEL } from '../services/auth'
import { CircleMarker, MapContainer, TileLayer } from 'react-leaflet'
import { useDetalleSugerencia, useRevisarSugerencia, useSugerencias,
  type EstadoSugerencia, type Sugerencia } from '../api/sugerencias'
import { useAuth } from '../auth/AuthContext'
import { FormularioPunto } from '../components/FormularioPunto'
import { Modal } from '../components/Modal'
import 'leaflet/dist/leaflet.css'

const ESTADOS: EstadoSugerencia[] = ['pendiente', 'aprobada', 'rechazada']
const fecha = (v: string | null) => v ? new Date(v).toLocaleString('es-CL') : '—'
function Mapa({ sugerencia }: { sugerencia: Sugerencia }) {
  const posicion: [number, number] = [sugerencia.coordenada_latitud, sugerencia.coordenada_longitud]
  return <div className="selector-mapa"><MapContainer center={posicion} zoom={14}
    scrollWheelZoom={false} className="selector-mapa-lienzo">
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
    <CircleMarker center={posicion} radius={9} pathOptions={{ color: '#235b39', fillOpacity: 0.8 }} />
  </MapContainer></div>
}

export function Sugerencias() {
  const { sesion } = useAuth()
  if (!sesion) return null
  if (!sesion.roles.includes(ROL_PANEL)) return <><h1>Sugerencias de puntos</h1>
    <p className="nota">Solo administración de plataforma puede revisar sugerencias.</p></>
  return <Bandeja key={sesion.usuarioId} />
}

function Bandeja() {
  const [pagina, setPagina] = useState(1)
  const [estado, setEstado] = useState<EstadoSugerencia>('pendiente')
  const [id, setId] = useState<number | null>(null)
  const [mensaje, setMensaje] = useState('')
  const consulta = useSugerencias(pagina, estado)
  const total = consulta.data?.paginacion.total ?? 0
  const paginas = Math.max(1, Math.ceil(total / 10))
  return <>
    <div className="eyebrow">F4-07 · Sugerencias de puntos</div>
    <h1>Sugerencias de puntos</h1>
    <p className="subtitulo">Revisa propuestas, ubícalas en el mapa y crea puntos al aprobarlas.</p>
    {mensaje && <p role="status" className="mensaje mensaje-exito">{mensaje}</p>}
    <section className="contenido-caja beneficios-directorio">
      <div className="contenido-cabecera"><h2>Bandeja</h2>
        <button type="button" className="boton-enlace" onClick={() => void consulta.refetch()}>Actualizar</button></div>
      <div className="filtros"><select aria-label="Estado de sugerencia" value={estado}
        onChange={(e) => { setEstado(e.target.value as EstadoSugerencia); setPagina(1) }}>
        {ESTADOS.map((v) => <option key={v} value={v}>{v}</option>)}
      </select></div>
      {consulta.isPending ? <p role="status">Cargando sugerencias…</p> :
        consulta.isError ? <p role="alert" className="alerta alerta-error">{consulta.error.message}</p> :
          <div className="tabla-envoltura"><table className="tabla">
            <thead><tr><th>Punto propuesto</th><th>Ubicación</th><th>Usuario</th><th>Estado</th><th>Acción</th></tr></thead>
            <tbody>{consulta.data.datos.map((s) => <tr key={s.sugerencia_punto_id}>
              <td><strong>{s.nombre_punto}</strong><div className="secundario">#{s.sugerencia_punto_id} · {fecha(s.fecha_sugerencia)}</div></td>
              <td>{s.direccion_completa ?? 'Sin dirección'} · {s.comuna ?? 'Sin comuna'}</td>
              <td>{s.usuario_id ? `#${s.usuario_id}` : 'Sin cuenta'}</td>
              <td>{s.estado}{s.punto_reciclaje_id && ` · Punto #${s.punto_reciclaje_id}`}</td>
              <td><button className="accion" type="button" onClick={() => setId(s.sugerencia_punto_id)}>Ver detalle</button></td>
            </tr>)}
              {!consulta.data.datos.length && <tr><td colSpan={5} className="celda-vacia">No hay sugerencias.</td></tr>}</tbody>
          </table></div>}
      <div className="paginacion"><span>{total} registros · página {pagina} de {paginas}</span>
        <button type="button" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</button>
        <button type="button" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Siguiente</button>
      </div>
    </section>
    {id !== null && <Detalle key={id} id={id} alCerrar={() => setId(null)}
      alInformar={(texto) => { setId(null); setPagina(1); setMensaje(texto) }} />}
  </>
}

function Detalle({ id, alCerrar, alInformar }: { id: number; alCerrar: () => void; alInformar: (s: string) => void }) {
  const consulta = useDetalleSugerencia(id)
  const revisar = useRevisarSugerencia()
  const [aprobando, setAprobando] = useState(false)
  const [rechazando, setRechazando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')
  const s = consulta.data
  const precarga = useMemo(() => s ? {
    nombre: s.nombre_punto, direccion: s.direccion_completa ?? '', comuna: s.comuna ?? '',
    latitud: String(s.coordenada_latitud), longitud: String(s.coordenada_longitud),
    materiales: s.categorias,
  } : undefined, [s])
  async function rechazar(e: FormEvent) {
    e.preventDefault()
    if (!motivo.trim() || revisar.isPending) return
    setError('')
    try {
      await revisar.mutateAsync({ tipo: 'rechazar', id, motivo: motivo.trim() })
      alInformar('Sugerencia rechazada y usuario avisado.')
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo rechazar.') }
  }
  return <>
    <Modal abierto={!aprobando} tituloId="sugerencia-titulo"
      alCerrar={() => { if (!revisar.isPending) alCerrar() }}>
      <div className="modal beneficio-formulario">
        <h2 id="sugerencia-titulo">Sugerencia #{id}</h2>
        {consulta.isPending ? <p role="status">Cargando detalle…</p> :
          consulta.isError ? <p role="alert" className="texto-error">{consulta.error.message}</p> : s && <>
            <p><strong>{s.nombre_punto}</strong> · {s.estado}</p>
            <p>{s.direccion_completa ?? 'Sin dirección'}, {s.comuna ?? 'Sin comuna'}<br />
              Coordenadas: {s.coordenada_latitud}, {s.coordenada_longitud}</p>
            <p>Materiales propuestos: {s.categorias.join(', ') || 'Ninguno'}</p>
            {s.comentario && <p>Comentario: {s.comentario}</p>}
            {s.foto_disponible && <p className="nota">Foto privada: pendiente URL firmada F2-07.</p>}
            <Mapa sugerencia={s} />
            {s.estado === 'pendiente' && <>
              <div className="acciones"><button type="button" className="boton"
                onClick={() => setAprobando(true)}>Aprobar y crear punto</button>
                <button type="button" className="boton boton-secundario"
                  onClick={() => setRechazando(true)}>Rechazar</button></div>
              {rechazando && <form onSubmit={(e) => void rechazar(e)}>
                <label htmlFor="motivo-sugerencia">Motivo de rechazo</label>
                <textarea id="motivo-sugerencia" required maxLength={500} value={motivo}
                  onChange={(e) => setMotivo(e.target.value)} />
                <button type="submit" className="boton" disabled={revisar.isPending || !motivo.trim()}>
                  Confirmar rechazo</button>
              </form>}
            </>}
            {s.motivo_rechazo && <p>Motivo: {s.motivo_rechazo}</p>}
            {s.revisado_por && <p>Revisado por #{s.revisado_por} · {fecha(s.revisado_en)}</p>}
          </>}
        {error && <p className="texto-error" role="alert">{error}</p>}
        <button className="boton boton-secundario" type="button" onClick={alCerrar}>Cerrar</button>
      </div>
    </Modal>
    {aprobando && precarga && <FormularioPunto abierto precarga={precarga} alCerrar={() => setAprobando(false)}
      alEnviar={async (punto) => { await revisar.mutateAsync({ tipo: 'aprobar', id, punto }) }}
      alGuardar={alInformar} />}
  </>
}
