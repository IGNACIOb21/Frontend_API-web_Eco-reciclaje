import { useState, type FormEvent } from 'react'
import { ROL_PANEL } from '../services/auth'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ESTADOS_REPORTE, ESTADOS_TICKET, type EstadoReporte, type EstadoTicket, type Paginado } from '../api/tipos'
import { useAlertas, useDetalleAlerta, useGestionModeracion, useGestionReportes, useModeracion, useReportes,
  type EstadoModeracion } from '../api/reportes'
import { useAuth } from '../auth/AuthContext'
import { Modal } from '../components/Modal'
import { pedir } from '../services/api'

const fecha = (iso: string | null) => iso ? new Date(iso).toLocaleString('es-CL') : '—'
const MODERACION: EstadoModeracion[] = ['pendiente', 'mantenido', 'oculto']
interface AdministradorAsignable { usuario_id: number; nombre_usuario: string }

export function Reportes() {
  const { sesion } = useAuth()
  if (!sesion) return null
  if (!sesion.roles.includes(ROL_PANEL)) {
    return <><h1>Reportes y mantención</h1><p className="nota">
      Esta sección requiere permisos de administración. El acceso por entidad y operador espera F2-05.
    </p></>
  }
  return <PanelReportes key={sesion.usuarioId} usuarioId={sesion.usuarioId} />
}

function Paginacion({ pagina, total, alCambiar }: { pagina: number; total: number; alCambiar: (n: number) => void }) {
  const paginas = Math.max(1, Math.ceil(total / 10))
  return <div className="paginacion"><span>{total} registros · página {pagina} de {paginas}</span>
    <button type="button" disabled={pagina <= 1} onClick={() => alCambiar(pagina - 1)}>Anterior</button>
    <button type="button" disabled={pagina >= paginas} onClick={() => alCambiar(pagina + 1)}>Siguiente</button>
  </div>
}

function PanelReportes({ usuarioId }: { usuarioId: number }) {
  const [parametros, setParametros] = useSearchParams()
  const vista = parametros.get('vista') === 'alertas' ? 'alertas' :
    parametros.get('vista') === 'moderacion' ? 'moderacion' : 'reportes'
  const urgenteInicial = parametros.get('urgente') === '1'
  const [mensaje, setMensaje] = useState('')
  return <>
    <div className="eyebrow">F4-10 · Reportes, mantención y moderación</div>
    <h1>Reportes y mantención</h1>
    <p className="subtitulo">Revisa reportes, sigue alertas y modera opiniones de puntos.</p>
    <div className="beneficios-vistas" role="group" aria-label="Vista">
      {(['reportes', 'alertas', 'moderacion'] as const).map((tipo) =>
        <button key={tipo} type="button" aria-pressed={vista === tipo}
          className={`boton ${vista === tipo ? '' : 'boton-secundario'}`}
          onClick={() => { setParametros(tipo === 'reportes' ? {} : { vista: tipo }); setMensaje('') }}>
          {tipo === 'reportes' ? 'Reportes' : tipo === 'alertas' ? 'Alertas de mantención' : 'Moderar comentarios'}
        </button>)}
    </div>
    {mensaje && <p className="mensaje mensaje-exito" role="status">{mensaje}</p>}
    {vista === 'reportes' ? <BandejaReportes alInformar={setMensaje} /> :
      vista === 'alertas' ? <BandejaAlertas key={String(urgenteInicial)} usuarioId={usuarioId}
        urgenteInicial={urgenteInicial} alInformar={setMensaje} /> :
        <BandejaModeracion alInformar={setMensaje} />}
  </>
}

function BandejaReportes({ alInformar }: { alInformar: (s: string) => void }) {
  const [pagina, setPagina] = useState(1)
  const [estado, setEstado] = useState<EstadoReporte | ''>('')
  const [error, setError] = useState('')
  const consulta = useReportes(pagina, estado)
  const gestion = useGestionReportes()
  async function convertir(id: number) {
    setError('')
    try { await gestion.mutateAsync({ tipo: 'crear', id }); alInformar(`Reporte #${id} convertido en alerta.`) }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo crear la alerta.') }
  }
  return <section className="contenido-caja beneficios-directorio">
    <div className="contenido-cabecera"><h2>Reportes de puntos</h2>
      <button type="button" className="boton-enlace" onClick={() => void consulta.refetch()}>Actualizar</button></div>
    <div className="filtros"><select aria-label="Estado del reporte" value={estado}
      onChange={(e) => { setEstado(e.target.value as EstadoReporte | ''); setPagina(1) }}>
      <option value="">Todos los estados</option>
      {ESTADOS_REPORTE.map((v) => <option key={v} value={v}>{v}</option>)}
    </select></div>
    {error && <p className="alerta alerta-error" role="alert">{error}</p>}
    {consulta.isPending ? <p role="status">Cargando reportes…</p> :
      consulta.isError ? <p className="alerta alerta-error" role="alert">{consulta.error.message}</p> :
        <div className="tabla-envoltura"><table className="tabla">
          <thead><tr><th>Reporte</th><th>Punto</th><th>Descripción</th><th>Estado</th><th>Acción</th></tr></thead>
          <tbody>{consulta.data.datos.map((r) => <tr key={r.reporte_punto_id}>
            <td>#{r.reporte_punto_id}<div className="secundario">{fecha(r.fecha_reporte)}</div></td>
            <td>{r.nombre_punto}<div className="secundario">{r.tipo_reporte}</div></td>
            <td>{r.descripcion_reporte ?? 'Sin descripción'}{r.foto_disponible &&
              <div className="secundario">Foto privada · URL firmada pendiente (F2-07)</div>}</td>
            <td>{r.estado_reporte}</td>
            <td>{r.ticket_mantenimiento_id ? `Alerta #${r.ticket_mantenimiento_id}` :
              r.estado_reporte === 'pendiente' ? <button className="accion" type="button"
                disabled={gestion.isPending} onClick={() => void convertir(r.reporte_punto_id)}>Crear alerta</button> : '—'}</td>
          </tr>)}
            {!consulta.data.datos.length && <tr><td colSpan={5} className="celda-vacia">No hay reportes.</td></tr>}</tbody>
        </table></div>}
    <Paginacion pagina={pagina} total={consulta.data?.paginacion.total ?? 0} alCambiar={setPagina} />
  </section>
}

function BandejaAlertas({ usuarioId, urgenteInicial, alInformar }: {
  usuarioId: number; urgenteInicial: boolean; alInformar: (s: string) => void
}) {
  const [pagina, setPagina] = useState(1)
  const [estado, setEstado] = useState<EstadoTicket | ''>('')
  const [urgente, setUrgente] = useState(urgenteInicial)
  const [id, setId] = useState<number | null>(null)
  const consulta = useAlertas(pagina, estado, urgente)
  return <>
    <section className="contenido-caja beneficios-directorio">
      <div className="contenido-cabecera"><h2>Alertas de mantención</h2>
        <button type="button" className="boton-enlace" onClick={() => void consulta.refetch()}>Actualizar</button></div>
      <div className="filtros">
        <select aria-label="Estado de la alerta" value={estado}
          onChange={(e) => { setEstado(e.target.value as EstadoTicket | ''); setPagina(1) }}>
          <option value="">Todos los estados</option>
          {ESTADOS_TICKET.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <label><input type="checkbox" checked={urgente} onChange={(e) => { setUrgente(e.target.checked); setPagina(1) }} />
          Solo urgentes</label>
      </div>
      {consulta.isPending ? <p role="status">Cargando alertas…</p> :
        consulta.isError ? <p className="alerta alerta-error" role="alert">{consulta.error.message}</p> :
          <div className="tabla-envoltura"><table className="tabla">
            <thead><tr><th>Alerta</th><th>Punto / tipo</th><th>Estado</th><th>Asignado</th><th>Acción</th></tr></thead>
            <tbody>{consulta.data.datos.map((a) => <tr key={a.ticket_mantenimiento_id}>
              <td>#{a.ticket_mantenimiento_id}<div className="secundario">{fecha(a.fecha_creacion)}</div></td>
              <td>{a.nombre_punto}<div className="secundario">{a.tipo_reporte}
                {a.urgente && <strong> · Urgente</strong>}</div></td>
              <td>{a.estado_ticket}</td><td>{a.asignado_admin_id ? `Admin #${a.asignado_admin_id}` : 'Sin asignar'}</td>
              <td><button type="button" className="accion" onClick={() => setId(a.ticket_mantenimiento_id)}>
                Ver / gestionar</button></td>
            </tr>)}
              {!consulta.data.datos.length && <tr><td colSpan={5} className="celda-vacia">No hay alertas.</td></tr>}</tbody>
          </table></div>}
      <Paginacion pagina={pagina} total={consulta.data?.paginacion.total ?? 0} alCambiar={setPagina} />
    </section>
    {id !== null && <DetalleAlerta key={id} id={id} usuarioId={usuarioId}
      alCerrar={() => setId(null)} alInformar={(s) => { setId(null); alInformar(s) }} />}
  </>
}

function DetalleAlerta({ id, usuarioId, alCerrar, alInformar }: {
  id: number; usuarioId: number; alCerrar: () => void; alInformar: (s: string) => void
}) {
  const consulta = useDetalleAlerta(id)
  const gestion = useGestionReportes()
  const [adminId, setAdminId] = useState('')
  const [buscarAdmin, setBuscarAdmin] = useState('')
  const [paginaAdmin, setPaginaAdmin] = useState(1)
  const [nota, setNota] = useState('')
  const [error, setError] = useState('')
  const alerta = consulta.data
  const administradores = useQuery({
    queryKey: ['alertas', usuarioId, 'administradores', paginaAdmin, buscarAdmin],
    queryFn: () => pedir<Paginado<AdministradorAsignable>>('/admin/alertas/administradores',
      { consulta: { pagina: paginaAdmin, por_pagina: 20, buscar: buscarAdmin || undefined } }),
    enabled: alerta?.estado_ticket === 'pendiente',
  })
  async function enviar(e: FormEvent, tipo: 'asignar' | 'iniciar' | 'resolver' | 'editar') {
    e.preventDefault()
    setError('')
    try {
      if (tipo === 'asignar' && (!Number.isInteger(Number(adminId)) || Number(adminId) < 1)) {
        throw new Error('Indica el ID de un administrador válido.')
      }
      if ((tipo === 'iniciar' || tipo === 'resolver') && !nota.trim()) throw new Error('Escribe una nota.')
      await gestion.mutateAsync(tipo === 'asignar' ? { tipo, id, administrador_id: Number(adminId) } :
        tipo === 'editar' ? { tipo, id, notas_mantenimiento: nota.trim() } : { tipo, id, nota: nota.trim() })
      alInformar(`Alerta #${id} actualizada.`)
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo actualizar la alerta.') }
  }
  return <Modal abierto alCerrar={() => { if (!gestion.isPending) alCerrar() }} tituloId="alerta-titulo">
    <div className="modal beneficio-formulario">
      <h2 id="alerta-titulo">Alerta #{id}</h2>
      {consulta.isPending ? <p role="status">Cargando detalle…</p> :
        consulta.isError ? <p className="texto-error" role="alert">{consulta.error.message}</p> :
          alerta && <>
            <p><strong>{alerta.nombre_punto}</strong> · {alerta.tipo_reporte}
              {alerta.urgente && ' · Urgente'}</p>
            <p>Reporte #{alerta.reporte_punto_id}: {alerta.descripcion_reporte ?? 'Sin descripción'}</p>
            {alerta.foto_disponible && <p className="nota">Foto privada: pendiente URL firmada F2-07.</p>}
            <p>Estado: <strong>{alerta.estado_ticket}</strong> · Responsable:
              {alerta.asignado_admin_id ? ` #${alerta.asignado_admin_id}` : ' sin asignar'}</p>
            {alerta.notas_mantenimiento && <p>Nota: {alerta.notas_mantenimiento}</p>}
            {alerta.fecha_resolucion && <p>Resuelta: {fecha(alerta.fecha_resolucion)}</p>}
            {alerta.estado_ticket === 'pendiente' && <form onSubmit={(e) => void enviar(e, 'asignar')}>
              <label htmlFor="alerta-buscar-admin">Buscar administrador por nombre o ID</label>
              <input id="alerta-buscar-admin" type="search" maxLength={100} value={buscarAdmin}
                onChange={(e) => { setBuscarAdmin(e.target.value); setPaginaAdmin(1) }} />
              <label htmlFor="alerta-admin">Administrador responsable</label>
              <select id="alerta-admin" required value={adminId}
                disabled={administradores.isPending || administradores.isError || gestion.isPending}
                onChange={(e) => setAdminId(e.target.value)}>
                <option value="">Selecciona un administrador</option>
                {adminId && !administradores.data?.datos.some((a) => String(a.usuario_id) === adminId) &&
                  <option value={adminId}>Administrador #{adminId} (seleccionado)</option>}
                {administradores.data?.datos.map((a) => <option key={a.usuario_id} value={a.usuario_id}>
                  {a.nombre_usuario} · #{a.usuario_id}
                </option>)}
              </select>
              {administradores.isPending && <p role="status">Cargando administradores…</p>}
              {administradores.isError && <p className="texto-error" role="alert">
                No se pudieron cargar los administradores.{' '}
                <button type="button" className="accion" onClick={() => void administradores.refetch()}>
                  Reintentar</button>
              </p>}
              {administradores.data && <div className="paginacion">
                <span>Administradores: página {paginaAdmin} de
                  {' '}{Math.max(1, Math.ceil(administradores.data.paginacion.total / 20))}
                  {!administradores.data.datos.length && ' · Sin resultados'}</span>
                <button type="button" disabled={paginaAdmin === 1}
                  onClick={() => setPaginaAdmin(paginaAdmin - 1)}>Anterior</button>
                <button type="button" disabled={paginaAdmin * 20 >= administradores.data.paginacion.total}
                  onClick={() => setPaginaAdmin(paginaAdmin + 1)}>Siguiente</button>
              </div>}
              <button className="boton" type="submit" disabled={gestion.isPending || !adminId ||
                administradores.isPending || administradores.isError}>Asignar</button>
            </form>}
            {['pendiente', 'en_proceso'].includes(alerta.estado_ticket) && <>
              <label htmlFor="alerta-nota">Nota de mantenimiento</label>
              <textarea id="alerta-nota" maxLength={2000} value={nota} onChange={(e) => setNota(e.target.value)} />
              <div className="acciones">
                <button className="boton boton-secundario" type="button" disabled={gestion.isPending}
                  onClick={(e) => void enviar(e, 'editar')}>Guardar nota</button>
                {alerta.asignado_admin_id === usuarioId &&
                  <button className="boton" type="button" disabled={gestion.isPending || !nota.trim()}
                    onClick={(e) => void enviar(e, alerta.estado_ticket === 'pendiente' ? 'iniciar' : 'resolver')}>
                    {alerta.estado_ticket === 'pendiente' ? 'Iniciar' : 'Resolver'}</button>}
              </div>
            </>}
          </>}
      {error && <p role="alert" className="texto-error">{error}</p>}
      <button className="boton boton-secundario" type="button" disabled={gestion.isPending} onClick={alCerrar}>Cerrar</button>
    </div>
  </Modal>
}

function BandejaModeracion({ alInformar }: { alInformar: (s: string) => void }) {
  const [pagina, setPagina] = useState(1)
  const [estado, setEstado] = useState<EstadoModeracion>('pendiente')
  const [ocultarId, setOcultarId] = useState<number | null>(null)
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')
  const consulta = useModeracion(pagina, estado)
  const gestion = useGestionModeracion()
  async function mantener(id: number) {
    setError('')
    try { await gestion.mutateAsync({ tipo: 'mantener', id }); alInformar('Comentario mantenido.') }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo moderar.') }
  }
  async function ocultar(e: FormEvent) {
    e.preventDefault()
    if (ocultarId === null) return
    setError('')
    try {
      await gestion.mutateAsync({ tipo: 'ocultar', id: ocultarId, motivo: motivo.trim() })
      setOcultarId(null); setMotivo(''); alInformar('Comentario oculto; ya no aparece en la app.')
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo ocultar.') }
  }
  return <>
    <section className="contenido-caja beneficios-directorio">
      <div className="contenido-cabecera"><h2>Comentarios</h2>
        <button className="boton-enlace" type="button" onClick={() => void consulta.refetch()}>Actualizar</button></div>
      <div className="filtros"><select aria-label="Estado de moderación" value={estado}
        onChange={(e) => { setEstado(e.target.value as EstadoModeracion); setPagina(1) }}>
        {MODERACION.map((v) => <option key={v} value={v}>{v} ({consulta.data?.conteos[
          v === 'pendiente' ? 'pendientes' : v === 'mantenido' ? 'mantenidos' : 'ocultos'] ?? '…'})</option>)}
      </select></div>
      {error && <p className="alerta alerta-error" role="alert">{error}</p>}
      {consulta.isPending ? <p role="status">Cargando comentarios…</p> :
        consulta.isError ? <p className="alerta alerta-error" role="alert">{consulta.error.message}</p> :
          <div className="tabla-envoltura"><table className="tabla">
            <thead><tr><th>Comentario</th><th>Punto</th><th>Alertas</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>{consulta.data.datos.map((c) => <tr key={c.calificacion_punto_id}>
              <td><strong>#{c.calificacion_punto_id} · {c.puntuacion}/5</strong>
                <div>{c.comentario}</div><div className="secundario">{fecha(c.fecha_calificacion)}</div></td>
              <td>{c.nombre_punto}</td><td>{c.alertas}</td>
              <td>{c.estado_moderacion}{c.motivo_moderacion && <div className="secundario">{c.motivo_moderacion}</div>}</td>
              <td>{c.estado_moderacion === 'pendiente' ? <>
                <button type="button" className="accion" disabled={gestion.isPending}
                  onClick={() => void mantener(c.calificacion_punto_id)}>Mantener</button>{' · '}
                <button type="button" className="accion" disabled={gestion.isPending}
                  onClick={() => { setOcultarId(c.calificacion_punto_id); setMotivo(''); setError('') }}>Ocultar</button>
              </> : 'Decisión registrada'}</td>
            </tr>)}
              {!consulta.data.datos.length && <tr><td colSpan={5} className="celda-vacia">Sin comentarios con este estado.</td></tr>}</tbody>
          </table></div>}
      <Paginacion pagina={pagina} total={consulta.data?.paginacion.total ?? 0} alCambiar={setPagina} />
    </section>
    {ocultarId !== null && <Modal abierto alCerrar={() => { if (!gestion.isPending) setOcultarId(null) }}
      tituloId="ocultar-titulo"><form className="modal beneficio-formulario" onSubmit={(e) => void ocultar(e)}>
      <h2 id="ocultar-titulo">Ocultar comentario #{ocultarId}</h2>
      <label htmlFor="ocultar-motivo">Motivo obligatorio</label>
      <input id="ocultar-motivo" autoFocus required maxLength={50} value={motivo}
        onChange={(e) => setMotivo(e.target.value)} />
      {error && <p className="texto-error" role="alert">{error}</p>}
      <div className="acciones"><button type="button" className="boton boton-secundario"
        disabled={gestion.isPending} onClick={() => setOcultarId(null)}>Cerrar</button>
        <button type="submit" className="boton" disabled={gestion.isPending || !motivo.trim()}>Confirmar ocultación</button>
      </div>
    </form></Modal>}
  </>
}
