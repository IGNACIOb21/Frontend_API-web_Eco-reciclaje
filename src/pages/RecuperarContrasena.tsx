// F4-02: "Olvidé mi contraseña". Pide a la API el enlace que se envía al correo.
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AuthLayout, AvisoLento, Campo, detallesDe, useLento } from '../components/AuthUI'
import { API_SIMULADA } from '../config'
import { ErrorApi } from '../services/api'
import { recuperarContrasena } from '../services/auth'

export function RecuperarContrasena() {
  const [correo, setCorreo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errorCorreo, setErrorCorreo] = useState<string | undefined>()
  const lento = useLento(enviando)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (enviando) return
    setError(null)
    if (!/^\S+@\S+\.\S+$/.test(correo.trim())) return setErrorCorreo('Escribe un correo válido')
    setErrorCorreo(undefined)

    setEnviando(true)
    try {
      await recuperarContrasena(correo.trim())
      setEnviado(true)
    } catch (err) {
      if (err instanceof ErrorApi && err.estado === 422) setErrorCorreo(detallesDe(err).correo_electronico?.[0] ?? err.message)
      else setError(err instanceof ErrorApi ? err.message : 'Ocurrió un error inesperado. Inténtalo otra vez.')
    } finally {
      setEnviando(false)
    }
  }

  if (enviado) {
    return (
      <AuthLayout>
        <div className="form">
          <h1>Revisa tu correo</h1>
          {/* La API responde igual exista o no la cuenta: este mensaje tampoco puede decir cuál de los dos fue. */}
          <p className="lead">
            Si <strong>{correo.trim()}</strong> tiene una cuenta verificada, te enviamos un enlace para elegir una contraseña nueva.
            El enlace sirve una sola vez y vence pronto.
          </p>
          <p className="lead">¿No llega? Mira en spam, o vuelve a pedirlo en un minuto.</p>
          {API_SIMULADA && (
            <div className="notice" role="note">Modo simulado: el enlace aparece en la consola del navegador (F12).</div>
          )}
          <Link className="btn" to="/login" style={{ textAlign: 'center', textDecoration: 'none' }}>Volver a iniciar sesión</Link>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <form className="form" onSubmit={enviar} noValidate>
        <h1>Recuperar contraseña</h1>
        <p className="lead">Escribe el correo de tu cuenta y te enviamos un enlace para elegir una contraseña nueva.</p>

        <Campo id="correo" etiqueta="Correo electrónico" error={errorCorreo}>
          <input
            id="correo" type="email" inputMode="email" autoComplete="username" autoFocus
            value={correo} onChange={(e) => setCorreo(e.target.value)}
            aria-invalid={!!errorCorreo} aria-describedby={errorCorreo ? 'err-correo' : undefined}
          />
        </Campo>

        {error && <div className="alert" role="alert">{error}</div>}
        {enviando && lento && <AvisoLento />}

        <button className="btn" type="submit" disabled={enviando}>{enviando ? 'Enviando…' : 'Enviar enlace'}</button>
        <p className="cambio"><Link to="/login">Volver a iniciar sesión</Link></p>
      </form>
    </AuthLayout>
  )
}
