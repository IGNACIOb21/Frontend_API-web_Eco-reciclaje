// F4-04: portada del panel. Lo que hay que atender hoy, las cifras del último mes y accesos a cada sección.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useEstadistica } from '../api/consultas'
import type { ResumenEstadisticas } from '../api/tipos'
import { useAuth } from '../auth/AuthContext'
import { Icono, type NombreIcono } from '../components/Icono'
import { GRUPOS, SECCIONES } from '../layout/secciones'
import { hoyEnChile, numero, sumarDias } from '../services/mensajes'

function saludo() {
  const hora = Number(new Intl.DateTimeFormat('es-CL', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/Santiago' }).format(new Date()))
  return hora < 12 ? 'Buenos días' : hora < 20 ? 'Buenas tardes' : 'Buenas noches'
}

const fechaLarga = new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Santiago' })

export function Resumen() {
  const { sesion } = useAuth()
  // Fecha y saludo se fijan al abrir la página (no cambian en cada render).
  const [{ fecha, hola, hasta }] = useState(() => {
    const f = fechaLarga.format(new Date())
    return { fecha: f.charAt(0).toUpperCase() + f.slice(1), hola: saludo(), hasta: hoyEnChile() }
  })
  const resumen = useEstadistica<ResumenEstadisticas>('resumen', { desde: sumarDias(hasta, -29), hasta })
  if (!sesion) return null
  const r = resumen.data

  const pendientes: { titulo: string; valor?: number; ruta: string; icono: NombreIcono; lista: boolean; texto: string }[] = [
    { titulo: 'Depósitos por revisar', valor: r?.depositos_por_revisar, ruta: '/depositos', icono: 'bandeja', lista: true, texto: 'Aprobar o rechazar' },
    { titulo: 'Reportes abiertos', valor: r?.reportes_abiertos, ruta: '/reportes', icono: 'alerta', lista: false, texto: 'Alertas de los puntos' },
    { titulo: 'Tickets de mantención', valor: r?.tickets_pendientes, ruta: '/reportes', icono: 'reloj', lista: false, texto: 'Pendientes o en proceso' },
  ]
  const cifras: [string, number | undefined, string][] = [
    ['Reciclajes', r?.reciclajes, `${numero.format(r?.articulos ?? 0)} artículos`],
    ['Usuarios activos', r?.usuarios_activos, `de ${numero.format(r?.cuentas_activas ?? 0)} cuentas`],
    ['Puntos emitidos', r?.puntos_emitidos, 'por depósitos y logros'],
    ['Puntos canjeados', r?.puntos_canjeados, `${numero.format(r?.canjes ?? 0)} canjes`],
  ]

  return (
    <>
      <div className="fila-titulo">
        <div>
          <p className="fecha-hoy">{fecha}</p>
          <h1>{hola}, {sesion.nombreUsuario}</h1>
          <p className="subtitulo">Esto es lo que necesita tu atención hoy.</p>
        </div>
      </div>

      {resumen.isError && <div className="mensaje mensaje-error">No se pudieron cargar las cifras. Revisa que la API esté encendida.</div>}

      <section aria-labelledby="pendiente" className="bloque">
        <h2 id="pendiente" className="titulo-bloque">Para atender</h2>
        <div className="pendientes">
          {pendientes.map((p) => {
            const alDia = p.valor === 0
            return (
              <Link key={p.titulo} to={p.ruta} className={`pendiente${alDia ? ' al-dia' : ''}${p.valor ? ' con-trabajo' : ''}`}>
                <span className="pendiente-icono"><Icono nombre={alDia ? 'check' : p.icono} tamano={20} /></span>
                <span className="pendiente-cuerpo">
                  <span className="pendiente-titulo">{p.titulo}</span>
                  <span className="pendiente-numero">{p.valor === undefined ? '—' : numero.format(p.valor)}</span>
                  <span className="pendiente-texto">{alDia ? 'Todo al día' : p.lista ? p.texto : `${p.texto} · sección en construcción`}</span>
                </span>
                <Icono nombre="flecha" tamano={16} className="pendiente-flecha" />
              </Link>
            )
          })}
        </div>
      </section>

      <section aria-labelledby="mes" className="bloque">
        <div className="titulo-bloque-fila">
          <h2 id="mes" className="titulo-bloque">Últimos 30 días</h2>
          <Link to="/estadisticas" className="boton-enlace">Ver estadísticas</Link>
        </div>
        <div className="cifras">
          {cifras.map(([etiqueta, valor, nota]) => (
            <div key={etiqueta} className="resumen-tarjeta">
              <div className="resumen-etiqueta">{etiqueta}</div>
              <div className="resumen-numero">{valor === undefined ? '—' : numero.format(valor)}</div>
              <small>{nota}</small>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="secciones" className="bloque">
        <h2 id="secciones" className="titulo-bloque">Secciones del panel</h2>
        <div className="accesos">
          {GRUPOS.filter((g) => g !== 'Inicio').map((grupo) => (
            <div key={grupo} className="acceso-grupo">
              <h3 className="acceso-grupo-titulo">{grupo}</h3>
              {SECCIONES.filter((s) => s.grupo === grupo).map((s) => (
                <Link key={s.ruta} to={s.ruta} className={`acceso${s.lista ? '' : ' acceso-pronto'}`}>
                  <span className="acceso-icono"><Icono nombre={s.icono} /></span>
                  <span className="acceso-cuerpo">
                    <span className="acceso-nombre">{s.nombre}{!s.lista && <span className="pronto-claro">Pronto</span>}</span>
                    <span className="acceso-texto">{s.descripcion}</span>
                  </span>
                </Link>
              ))}
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
