// F4-02: elegir la contraseña nueva con el enlace del correo (/restablecer-contrasena#token=...).
// El token va en el fragmento (#), que el navegador no envía a ningún servidor; aquí se lee y se borra de la barra.
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthLayout, AvisoLento, CampoClave, detallesDe, useLento } from '../components/AuthUI'
import { ErrorApi } from '../services/api'
import { restablecerContrasena } from '../services/auth'

type Campos = { nueva?: string; repetir?: string }

export function RestablecerContrasena() {
  const navigate = useNavigate()
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '')
  const [nueva, setNueva] = useState('')
  const [repetir, setRepetir] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enlaceInvalido, setEnlaceInvalido] = useState(false)
  const [campos, setCampos] = useState<Campos>({})
  const lento = useLento(enviando)

  // El token no debe quedarse en la barra de direcciones ni en el historial.
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname)
  }, [])

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (enviando) return
    const faltas: Campos = {}
    if (nueva.length < 8) faltas.nueva = 'La contraseña debe tener al menos 8 caracteres'
    else if (nueva.length > 128) faltas.nueva = 'La contraseña es demasiado larga'
    if (repetir !== nueva) faltas.repetir = 'Las contraseñas no coinciden'
    setCampos(faltas)
    setError(null)
    if (Object.keys(faltas).length) return

    setEnviando(true)
    try {
      await restablecerContrasena(token, nueva)
      // La API cerró todas las sesiones de la cuenta: hay que entrar con la contraseña nueva.
      navigate('/login', { replace: true, state: { aviso: 'Listo: tu contraseña se actualizó. Inicia sesión con la nueva.' } })
    } catch (err) {
      if (err instanceof ErrorApi && err.codigo === 'TOKEN_INVALIDO') {
        setEnlaceInvalido(true)
      } else if (err instanceof ErrorApi && err.estado === 422) {
        // Contraseña débil: el token NO se gasta, se puede elegir otra.
        setCampos({ nueva: detallesDe(err).contrasena_nueva?.[0] ?? err.message })
      } else {
        setError(err instanceof ErrorApi ? err.message : 'Ocurrió un error inesperado. Inténtalo otra vez.')
      }
    } finally {
      setEnviando(false)
    }
  }

  if (!token || enlaceInvalido) {
    return (
      <AuthLayout>
        <div className="form">
          <h1>Enlace no válido</h1>
          <p className="lead">
            {token ? 'Este enlace ya se usó o venció.' : 'Falta el enlace de recuperación.'} Pide uno nuevo para elegir tu contraseña.
          </p>
          <Link className="btn" to="/recuperar-contrasena" style={{ textAlign: 'center', textDecoration: 'none' }}>Pedir un enlace nuevo</Link>
          <p className="cambio"><Link to="/login">Volver a iniciar sesión</Link></p>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <form className="form" onSubmit={enviar} noValidate>
        <h1>Elige tu contraseña nueva</h1>
        <p className="lead">Al guardarla se cierran tus otras sesiones abiertas.</p>

        <CampoClave id="nueva" etiqueta="Contraseña nueva" valor={nueva} onCambio={setNueva} error={campos.nueva} autoComplete="new-password" />
        <CampoClave id="repetir" etiqueta="Repite la contraseña" valor={repetir} onCambio={setRepetir} error={campos.repetir} autoComplete="new-password" />

        {error && <div className="alert" role="alert">{error}</div>}
        {enviando && lento && <AvisoLento />}

        <button className="btn" type="submit" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar contraseña'}</button>
      </form>
    </AuthLayout>
  )
}
