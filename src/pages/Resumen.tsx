import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { ListaPuntos, Paginado } from '../api/tipos'
import type { Alerta, Reporte } from '../api/reportes'
import { claves } from '../api/consultas'
import { useAuth } from '../auth/AuthContext'
import { SECCIONES } from '../layout/secciones'
import { pedir } from '../services/api'

export function Resumen() {
  const { sesion } = useAuth()
  if (!sesion) return null
  const visibles = SECCIONES.filter((s) => s.ruta !== '/' && s.alcances.includes(sesion.alcance))
  // F2-05 aún no autoriza admin_entidad/operador en estas rutas.
  const puedeConsultar = sesion.roles.some((r) => ['administrador', 'super_admin'].includes(r))

  return (
    <>
      <h1>Hola, {sesion.nombreUsuario}</h1>
      <p className="subtitulo">
        {sesion.alcance === 'plataforma' && 'Ves y gestionas toda la plataforma.'}
        {sesion.alcance === 'entidad' && `Administras tu entidad (id ${sesion.entidadId ?? '—'}). Los indicadores por entidad esperan F2-05.`}
        {(sesion.alcance === 'operador' || sesion.alcance === 'trabajador') && 'Ves las secciones de tu trabajo.'}
      </p>

      {puedeConsultar ? <>
        <IndicadoresPuntos usuarioId={sesion.usuarioId} />
        <IndicadoresReportes usuarioId={sesion.usuarioId} />
      </> : <p className="nota">Los indicadores de tu rol esperan los permisos de F2-05.
        No se hacen consultas que la API todavía deniega ni se muestran cifras ficticias.</p>}

      <h2 className="resumen-secciones-titulo">Secciones disponibles</h2>
      <div className="tarjetas">
        {visibles.map((s) => (
          <Link key={s.ruta} to={s.ruta} className="tarjeta">
            <h3>{s.nombre}</h3>
            <p>{s.descripcion}</p>
          </Link>
        ))}
      </div>
    </>
  )
}

function IndicadoresPuntos({ usuarioId }: { usuarioId: number }) {
  const consulta = useQuery({
    queryKey: [...claves.todosLosPuntos, 'resumen', usuarioId],
    queryFn: () => pedir<ListaPuntos>('/admin/puntos', { consulta: { pagina: 1, por_pagina: 1 } }),
    refetchInterval: 60_000,
  })
  const cifras = consulta.data?.resumen
  return <section aria-labelledby="resumen-indicadores">
    <div className="contenido-cabecera resumen-indicadores-cabecera">
      <div><h2 id="resumen-indicadores">Estado de la red</h2>
        <p>Indicadores obtenidos de la API; se actualizan automáticamente cada minuto.</p></div>
      <button type="button" className="boton-enlace" onClick={() => void consulta.refetch()} disabled={consulta.isFetching}>
        {consulta.isFetching ? 'Actualizando…' : 'Actualizar'}
      </button>
    </div>
    {consulta.isError && <div className="alerta alerta-error" role="alert">
      No se pudo consultar el resumen: {consulta.error.message}
    </div>}
    <div className="resumen resumen-inicio" aria-live="polite">
      <Link to="/puntos" className="resumen-tarjeta resumen-enlace">
        <span className="resumen-etiqueta">Puntos registrados</span>
        <strong className="resumen-numero">{cifras?.total ?? '—'}</strong>
        <small>Ver directorio de puntos</small>
      </Link>
      <div className="resumen-tarjeta">
        <span className="resumen-etiqueta">Operativos</span>
        <strong className="resumen-numero">{cifras?.operativos ?? '—'}</strong>
        <small>Disponibles para reciclar</small>
      </div>
      <div className="resumen-tarjeta">
        <span className="resumen-etiqueta">Fuera de servicio</span>
        <strong className="resumen-numero">{cifras?.desactivados ?? '—'}</strong>
        <small>Puntos desactivados</small>
      </div>
    </div>
    {consulta.isSuccess && !cifras && <p className="nota">La API aún no entrega los totales del panel.</p>}
  </section>
}

function IndicadoresReportes({ usuarioId }: { usuarioId: number }) {
  const consulta = useQuery({
    queryKey: ['f4-10', usuarioId, 'resumen'],
    queryFn: async () => {
      const [pendientes, alertasPendientes, alertasEnProceso, urgentesPendientes,
        urgentesEnProceso, recientes] = await Promise.all([
        pedir<Paginado<Reporte>>('/admin/reportes',
          { consulta: { estado: 'pendiente', pagina: 1, por_pagina: 1 } }),
        pedir<Paginado<Alerta>>('/admin/alertas',
          { consulta: { estado: 'pendiente', pagina: 1, por_pagina: 1 } }),
        pedir<Paginado<Alerta>>('/admin/alertas',
          { consulta: { estado: 'en_proceso', pagina: 1, por_pagina: 1 } }),
        pedir<Paginado<Alerta>>('/admin/alertas',
          { consulta: { estado: 'pendiente', urgente: 'true', pagina: 1, por_pagina: 1 } }),
        pedir<Paginado<Alerta>>('/admin/alertas',
          { consulta: { estado: 'en_proceso', urgente: 'true', pagina: 1, por_pagina: 1 } }),
        pedir<Paginado<Reporte>>('/admin/reportes',
          { consulta: { pagina: 1, por_pagina: 5 } }),
      ])
      return {
        pendientes: pendientes.paginacion.total,
        alertasAbiertas: alertasPendientes.paginacion.total + alertasEnProceso.paginacion.total,
        urgentesAbiertas: urgentesPendientes.paginacion.total + urgentesEnProceso.paginacion.total,
        recientes: recientes.datos,
      }
    },
    refetchInterval: 60_000,
  })
  const datos = consulta.data
  return <section aria-labelledby="resumen-reportes">
    <div className="contenido-cabecera resumen-indicadores-cabecera">
      <div><h2 id="resumen-reportes">Reportes y mantención</h2>
        <p>Totales de toda la red; se actualizan cada minuto.</p></div>
      <button type="button" className="boton-enlace" onClick={() => void consulta.refetch()}
        disabled={consulta.isFetching}>
        {consulta.isFetching ? 'Actualizando…' : 'Actualizar'}
      </button>
    </div>
    {consulta.isError && <div className="alerta alerta-error" role="alert">
      No se pudieron consultar los reportes: {consulta.error.message}
    </div>}
    <div className="resumen resumen-inicio" aria-live="polite">
      <Link to="/reportes" className="resumen-tarjeta resumen-enlace">
        <span className="resumen-etiqueta">Reportes pendientes</span>
        <strong className="resumen-numero">{datos?.pendientes ?? '—'}</strong>
        <small>Revisar bandeja de reportes</small>
      </Link>
      <Link to="/reportes" className="resumen-tarjeta resumen-enlace">
        <span className="resumen-etiqueta">Alertas abiertas</span>
        <strong className="resumen-numero">{datos?.alertasAbiertas ?? '—'}</strong>
        <small>Pendientes y en proceso</small>
      </Link>
      <Link to="/reportes?vista=alertas&urgente=1" className="resumen-tarjeta resumen-enlace">
        <span className="resumen-etiqueta">Alertas urgentes</span>
        <strong className="resumen-numero">{datos?.urgentesAbiertas ?? '—'}</strong>
        <small>Abiertas · ver bandeja urgente</small>
      </Link>
    </div>
    {datos && <div className="contenido-caja">
      <h3>Reportes recientes</h3>
      {datos.recientes.length ? <ul>
        {datos.recientes.map((r) => <li key={r.reporte_punto_id}>
          <Link to="/reportes">{r.nombre_punto} · {r.tipo_reporte}</Link>
          {' · '}{r.estado_reporte} · {new Date(r.fecha_reporte).toLocaleString('es-CL')}
        </li>)}
      </ul> : <p className="nota">Todavía no hay reportes.</p>}
    </div>}
  </section>
}
