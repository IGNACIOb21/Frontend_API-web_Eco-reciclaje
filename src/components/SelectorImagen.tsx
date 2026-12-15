import { useEffect, useId, useRef, useState } from 'react'

interface Props {
  etiqueta: string
  archivo: File | null
  alCambiar: (archivo: File | null) => void
  maxBytes?: number
}

/** Selección local; la pantalla es responsable de subir el archivo a la API. */
export function SelectorImagen({ etiqueta, archivo, alCambiar, maxBytes = 1024 * 1024 }: Props) {
  const id = useId()
  const imagen = useRef<HTMLImageElement>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!archivo || !imagen.current) return
    const url = URL.createObjectURL(archivo)
    imagen.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [archivo])

  return (
    <div className="selector-imagen">
      <label htmlFor={id}>{etiqueta}</label>
      <input id={id} type="file" accept="image/jpeg,image/png,image/webp" aria-describedby={`${id}-ayuda`}
        onChange={(evento) => {
          const seleccionado = evento.target.files?.[0]
          evento.target.value = ''
          if (!seleccionado) return
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(seleccionado.type)) {
            setError('Selecciona una imagen JPEG, PNG o WebP.')
            return
          }
          if (seleccionado.size === 0 || seleccionado.size > maxBytes) {
            setError(`La imagen debe pesar más de 0 y hasta ${Math.round(maxBytes / 1024)} KB.`)
            return
          }
          setError('')
          alCambiar(seleccionado)
        }} />
      <small id={`${id}-ayuda`}>JPEG, PNG o WebP. Máximo {Math.round(maxBytes / 1024)} KB.</small>
      {error && <p className="texto-error" role="alert">{error}</p>}
      {archivo && <div className="selector-imagen-vista">
        <img ref={imagen} alt="Vista previa de la imagen seleccionada" />
        <button type="button" className="boton boton-secundario" onClick={() => { setError(''); alCambiar(null) }}>Quitar imagen</button>
      </div>}
    </div>
  )
}
