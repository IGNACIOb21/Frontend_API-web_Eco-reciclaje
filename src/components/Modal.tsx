import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  abierto: boolean
  alCerrar: () => void
  tituloId: string
  children: ReactNode
}

/** Ventana modal controlada; el título debe tener el id indicado en tituloId. */
export function Modal({ abierto, alCerrar, tituloId, children }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const elemento = dialogo.current
    if (!elemento) return
    if (abierto && !elemento.open) elemento.showModal()
    if (!abierto && elemento.open) elemento.close()
  }, [abierto])

  return (
    <dialog ref={dialogo} aria-labelledby={tituloId} onCancel={(evento) => {
      evento.preventDefault()
      alCerrar()
    }}>
      {children}
    </dialog>
  )
}
