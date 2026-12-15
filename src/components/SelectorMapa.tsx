import { useEffect } from 'react'
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

export interface Coordenadas {
  latitud: number
  longitud: number
}

interface Props {
  valor: Coordenadas | null
  alCambiar: (coordenadas: Coordenadas) => void
}

function Seleccion({ alCambiar }: Pick<Props, 'alCambiar'>) {
  useMapEvents({
    click: (evento) => alCambiar({ latitud: evento.latlng.lat, longitud: evento.latlng.lng }),
  })
  return null
}

function CentrarSeleccion({ valor }: Pick<Props, 'valor'>) {
  const mapa = useMap()
  const latitud = valor?.latitud
  const longitud = valor?.longitud
  useEffect(() => {
    if (latitud !== undefined && longitud !== undefined && !mapa.getBounds().contains([latitud, longitud])) {
      mapa.panTo([latitud, longitud], { animate: false })
    }
  }, [mapa, latitud, longitud])
  return null
}

/** La selección manual por teclado debe ofrecerse junto a este mapa. */
export function SelectorMapa({ valor, alCambiar }: Props) {
  return (
    <div className="selector-mapa">
      <p className="pista">Selecciona una ubicación en el mapa o escribe las coordenadas arriba.</p>
      <MapContainer center={valor ? [valor.latitud, valor.longitud] : [-33.45, -70.65]}
        zoom={12} scrollWheelZoom={false} className="selector-mapa-lienzo">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">colaboradores de OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Seleccion alCambiar={alCambiar} />
        <CentrarSeleccion valor={valor} />
        {valor && <CircleMarker center={[valor.latitud, valor.longitud]} radius={9} pathOptions={{ color: '#235b39', fillOpacity: 0.8 }} />}
      </MapContainer>
    </div>
  )
}
