// Cliente HTTP único del panel. Ninguna pantalla usa fetch directo.
// - Agrega el token de acceso.
// - Si la API responde 401, intenta renovar UNA vez con el token de refresco y repite la petición.
// - Si no se puede renovar, avisa al AuthContext para que lleve al login.
import { API_BASE } from '../config'
import type { RespuestaTokens } from '../api/tipos'

export class ErrorApi extends Error {
  estado: number
  codigo: string
  detalles?: unknown
  /** Id de la petición (cabecera X-Request-Id de la API): sirve para encontrar el caso en los logs del servidor. */
  peticionId?: string

  constructor(estado: number, codigo: string, mensaje: string, detalles?: unknown, peticionId?: string) {
    super(mensaje)
    this.estado = estado
    this.codigo = codigo
    this.detalles = detalles
    this.peticionId = peticionId
  }
}

// ---------- Tokens ----------
// Política de F4-02: NINGÚN token se guarda en localStorage ni sessionStorage. Si alguien lograra ejecutar
// código en la página (XSS), no encontraría tokens de larga vida para llevarse. El costo: al recargar la
// página o cerrar la pestaña hay que iniciar sesión de nuevo. (Para mantener la sesión sin guardar el token en
// JavaScript, la salida es una cookie HttpOnly emitida por la API; es un cambio de la API, no del panel.)
let tokenAcceso: string | null = null
let tokenRefresco: string | null = null
let alExpirarSesion: (() => void) | null = null

export function registrarAlExpirarSesion(fn: () => void) {
  alExpirarSesion = fn
}

/** Guarda los tokens SOLO en memoria. Con null, los olvida (cerrar sesión). */
export function guardarTokens(tokens: RespuestaTokens | null) {
  tokenAcceso = tokens?.token_acceso ?? null
  tokenRefresco = tokens?.token_refresco || null
}

export function leerTokenRefresco(): string | null {
  return tokenRefresco
}

// Si varias peticiones reciben 401 a la vez, todas esperan la misma renovación.
let renovacionEnCurso: Promise<boolean> | null = null

export function renovarSesion(): Promise<boolean> {
  if (!renovacionEnCurso) {
    renovacionEnCurso = (async () => {
      const guardado = leerTokenRefresco()
      if (!guardado) return false
      try {
        const r = await fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ refresh_token: guardado }),
        })
        if (!r.ok) return false
        const { normalizarTokens } = await import('./auth')
        const nuevos = normalizarTokens(await r.json())
        // Si la API no rota el refresco, se conserva el anterior.
        guardarTokens({ ...nuevos, token_refresco: nuevos.token_refresco || guardado })
        return true
      } catch {
        return false
      }
    })().finally(() => {
      renovacionEnCurso = null
    })
  }
  return renovacionEnCurso
}

// ---------- Peticiones ----------
const TIEMPO_MAXIMO_MS = 15_000
type Consulta = Record<string, string | number | boolean | undefined | null>

export interface OpcionesPedir extends Omit<RequestInit, 'body'> {
  cuerpo?: unknown
  consulta?: Consulta
  sinRenovar?: boolean
}

function armarUrl(ruta: string, consulta?: Consulta) {
  const url = new URL(`${API_BASE}${ruta}`)
  for (const [k, v] of Object.entries(consulta ?? {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
  }
  return url.toString()
}

export async function pedir<T>(ruta: string, opciones: OpcionesPedir = {}): Promise<T> {
  const { cuerpo, consulta, sinRenovar, ...init } = opciones
  const hacer = () => {
    const cabeceras = new Headers(init.headers)
    cabeceras.set('Accept', 'application/json')
    if (cuerpo !== undefined) cabeceras.set('Content-Type', 'application/json')
    if (tokenAcceso) cabeceras.set('Authorization', `Bearer ${tokenAcceso}`)
    return fetch(armarUrl(ruta, consulta), {
      ...init,
      // Si la API no responde en 15 s se corta la espera y se muestra el error, en vez de cargar para siempre.
      signal: init.signal ?? AbortSignal.timeout(TIEMPO_MAXIMO_MS),
      headers: cabeceras,
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
    })
  }

  let respuesta: Response
  try {
    respuesta = await hacer()
    if (respuesta.status === 401 && !sinRenovar && (await renovarSesion())) {
      respuesta = await hacer()
    }
  } catch (e) {
    if ((e as Error)?.name === 'TimeoutError') {
      throw new ErrorApi(0, 'TIEMPO_AGOTADO', 'La API tardó demasiado en responder. Inténtalo de nuevo.')
    }
    throw new ErrorApi(0, 'SIN_CONEXION', 'No se pudo conectar con la API. ¿Está encendida?')
  }

  if (respuesta.status === 204) return undefined as T
  const datos = await respuesta.json().catch(() => null)

  if (!respuesta.ok) {
    // Forma de error acordada en F0-05: { error: { codigo, mensaje, detalles } }
    const err = datos?.error ?? {}
    const peticionId = respuesta.headers.get('X-Request-Id') ?? undefined
    if (respuesta.status === 401 && !sinRenovar) alExpirarSesion?.()
    const mensaje = err.mensaje ?? 'Ocurrió un error inesperado.'
    throw new ErrorApi(
      respuesta.status,
      err.codigo ?? `HTTP_${respuesta.status}`,
      // En errores del servidor se muestra el id de la petición, para que soporte lo encuentre en los logs.
      respuesta.status >= 500 && peticionId ? `${mensaje} (ref. ${peticionId})` : mensaje,
      err.detalles,
      peticionId,
    )
  }
  return datos as T
}

/**
 * Descarga un archivo de la API (por ejemplo, un CSV) con la sesión actual y lo guarda con su nombre.
 * Igual que pedir(): si el token venció, intenta renovarlo una vez.
 */
export async function descargar(ruta: string, consulta: Consulta, nombrePorDefecto: string): Promise<void> {
  const hacer = () =>
    fetch(armarUrl(ruta, consulta), {
      headers: tokenAcceso ? { Authorization: `Bearer ${tokenAcceso}` } : {},
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
    })
  let r = await hacer().catch(() => null)
  if (r?.status === 401 && (await renovarSesion())) r = await hacer().catch(() => null)
  if (!r) throw new ErrorApi(0, 'SIN_CONEXION', 'No se pudo conectar con la API. ¿Está encendida?')
  if (!r.ok) {
    const datos = await r.json().catch(() => null)
    if (r.status === 401) alExpirarSesion?.()
    throw new ErrorApi(r.status, datos?.error?.codigo ?? `HTTP_${r.status}`, datos?.error?.mensaje ?? 'No se pudo descargar el archivo.')
  }
  const nombre = /filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') ?? '')?.[1] ?? nombrePorDefecto
  const url = URL.createObjectURL(await r.blob())
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
