import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { RespuestaTokens, UsuarioActual } from '../api/tipos'
import { guardarTokens, leerTokenRefresco, registrarAlExpirarSesion } from '../services/api'
import { aSesion, cerrarSesionApi, esAdministrador, iniciarSesion, obtenerUsuarioActual, type Sesion } from '../services/auth'

interface ValorAuth {
  /** Cualquier persona con sesión iniciada (ciudadano o personal). */
  usuario: UsuarioActual | null
  /** Solo administradores: null si la persona no tiene el rol "administrador". */
  sesion: Sesion | null
  cargando: boolean
  aviso: string | null
  entrar: (correo: string, contrasena: string) => Promise<void>
  /** Abre la sesión con tokens ya emitidos por la API (por ejemplo, al verificar el correo). */
  abrirSesion: (tokens: RespuestaTokens) => Promise<void>
  salir: (aviso?: string) => void
}

const AuthContext = createContext<ValorAuth | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioActual | null>(null)
  const [sesion, setSesion] = useState<Sesion | null>(null)
  // Los tokens viven solo en memoria (F4-02): al abrir la página nunca hay sesión que recuperar, así que no hay nada que esperar.
  const cargando = false
  const [aviso, setAviso] = useState<string | null>(null)

  const olvidar = useCallback(() => {
    guardarTokens(null)
    setUsuario(null)
    setSesion(null)
  }, [])

  const salir = useCallback((motivo?: string) => {
    const refresco = leerTokenRefresco()
    if (refresco) void cerrarSesionApi(refresco).catch(() => undefined)
    olvidar()
    setAviso(motivo ?? null)
  }, [olvidar])

  // Pregunta a la API quién es. Los administradores entran al panel; el resto, a su cuenta.
  const cargarSesion = useCallback(async () => {
    const u = await obtenerUsuarioActual()
    setUsuario(u)
    setSesion(esAdministrador(u.roles) ? aSesion(u) : null)
  }, [])

  useEffect(() => {
    registrarAlExpirarSesion(() => {
      olvidar()
      setAviso('Tu sesión expiró. Vuelve a iniciar sesión.')
    })
  }, [olvidar])

  const abrirSesion = useCallback(async (tokens: RespuestaTokens) => {
    setAviso(null)
    guardarTokens(tokens)
    try {
      await cargarSesion()
    } catch (e) {
      salir()
      throw e
    }
  }, [cargarSesion, salir])

  const entrar = useCallback(async (correo: string, contrasena: string) => {
    await abrirSesion(await iniciarSesion({ correo_electronico: correo, contrasena }))
  }, [abrirSesion])

  return (
    <AuthContext.Provider value={{ usuario, sesion, cargando, aviso, entrar, abrirSesion, salir }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return ctx
}
