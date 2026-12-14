import { Link } from 'react-router-dom'
import { Icono } from '../components/Icono'
import type { Seccion } from '../layout/secciones'

export function EnConstruccion({ seccion }: { seccion: Seccion }) {
  return (
    <>
      <div className="fila-titulo">
        <div>
          <h1>{seccion.nombre}</h1>
          <p className="subtitulo">{seccion.descripcion}</p>
        </div>
      </div>
      <div className="vacio en-construccion">
        <span className="vacio-icono"><Icono nombre={seccion.icono} tamano={26} /></span>
        <h2>Esta sección todavía está en construcción</h2>
        <p>Muy pronto podrás trabajar aquí. Mientras tanto, vuelve al resumen para ver lo pendiente.</p>
        <Link to="/" className="boton boton-secundario">Volver al resumen</Link>
      </div>
    </>
  )
}
