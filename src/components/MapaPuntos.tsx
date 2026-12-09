import { useQuery } from '@tanstack/react-query'
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet'
import { claves } from '../api/consultas'
import type { FiltrosPuntos, ListaPuntos, PuntoReciclaje } from '../api/tipos'
import { pedir } from '../services/api'
import 'leaflet/dist/leaflet.css'

const POR_PAGINA_MAPA = 100

async function obtenerPuntosMapa(filtros: FiltrosPuntos): Promise<PuntoReciclaje[]> {
  const puntos: PuntoReciclaje[] = []
  for (let pagina = 1; pagina <= 100; pagina++) {
    const respuesta = await pedir<ListaPuntos>('/admin/puntos', {
      consulta: { ...filtros, pagina, por_pagina: POR_PAGINA_MAPA },
    })
    puntos.push(...respuesta.datos)
    if (!respuesta.datos.length || puntos.length >= respuesta.paginacion.total) return puntos
  }
  throw new Error('El mapa alcanzó su límite de páginas. Acota los filtros para continuar.')
}

const COLOR_ESTADO: Record<PuntoReciclaje['estado_operativo'], string> = {
  operativo: '#235b39',
  lleno: '#9b691c',
  mantenimiento: '#a87323',
  fuera_servicio: '#6d7770',
}

/** Carga todas las páginas del filtro, no solo la página visible en la tabla. */
export function MapaPuntos({ filtros }: { filtros: FiltrosPuntos }) {
  const mapa = useQuery({
    queryKey: [...claves.mapaPuntos, filtros],
    queryFn: () => obtenerPuntosMapa(filtros),
  })
  const validos = mapa.data?.filter((p) =>
    Number.isFinite(p.latitud) && Number.isFinite(p.longitud) &&
    Math.abs(p.latitud) <= 90 && Math.abs(p.longitud) <= 180) ?? []

  return <section className="contenido-caja mapa-puntos" aria-labelledby="titulo-mapa-puntos">
    <div className="contenido-cabecera">
      <div>
        <h2 id="titulo-mapa-puntos">Mapa de puntos</h2>
        <p>Se muestran todos los puntos que coinciden con los filtros, no solo la página actual.</p>
      </div>
    </div>
    {mapa.isPending && <p role="status">Cargando ubicaciones…</p>}
    {mapa.isError && <div className="alerta alerta-error" role="alert">{mapa.error.message}</div>}
    {mapa.isSuccess && <>
      <p className="mapa-puntos-conteo">{validos.length} de {mapa.data.length} puntos con coordenadas válidas.</p>
      <MapContainer center={[-33.45, -70.65]} zoom={11} scrollWheelZoom={false} className="mapa-puntos-lienzo">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">colaboradores de OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {validos.map((p) => <CircleMarker key={p.punto_reciclaje_id}
          center={[p.latitud, p.longitud]} radius={9}
          pathOptions={{ color: COLOR_ESTADO[p.estado_operativo], fillOpacity: 0.8 }}>
          <Popup>
            <strong>{p.nombre}</strong><br />
            {p.direccion}<br />
            {p.estado_operativo.replace('_', ' ')}
          </Popup>
        </CircleMarker>)}
      </MapContainer>
    </>}
  </section>
}
