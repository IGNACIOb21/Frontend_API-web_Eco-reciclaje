import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { ListaPuntos } from '../api/tipos'
import { useAuth } from '../auth/AuthContext'
import { SECCIONES } from '../layout/secciones'
import { pedir } from '../services/api'

export function Resumen() {
  const { sesion } = useAuth()
  if (!sesion) return null
  const visibles = SECCIONES.filter((s) => s.ruta !== '/' && s.alcances.includes(sesion.alcance))
  const puedeVerPuntos = sesion.alcance === 'plataforma' || sesion.alcance === 'entidad'

  return (
    <>
      <h1>Hola, {sesion.nombreUsuario}</h1>
      <p className="subtitulo">
        {sesion.alcance === 'plataforma' && 'Ves y gestionas toda la plataforma.'}
        {sesion.alcance === 'entidad' && `Administras tu entidad (id ${sesion.entidadId ?? '—'}). Los totales de puntos corresponden a toda la red.`}
        {(sesion.alcance === 'operador' || sesion.alcance === 'trabajador') && 'Ves las secciones de tu trabajo.'}
      </p>

      {puedeVerPuntos && <IndicadoresPuntos />}
      {!puedeVerPuntos && <p className="nota">Los indicadores de tu rol se conectarán cuando la API de reportes esté disponible. No se muestran cifras ficticias.</p>}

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

function IndicadoresPuntos() {
  const consulta = useQuery({
    queryKey: ['resumen-panel', 'puntos'],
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
