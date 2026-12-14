// Autenticación: los mismos endpoints que la app (registro, verificación, login).
// Todos pueden tener cuenta; solo el rol "administrador" entra al panel (F2-05 / F4-02: un solo rol de panel).
import type { PeticionLogin, RespuestaTokens, UsuarioActual } from '../api/tipos'
import { pedir } from './api'

/** Único rol con acceso al panel. Es el mismo que exige la API (requerirAdministrador). */
export const ROL_PANEL = 'administrador'

export interface Sesion {
  usuarioId: number
  nombreUsuario: string
  correo: string
  roles: string[]
}

const NOMBRE_ROL: Record<string, string> = {
  administrador: 'Administrador',
  ciudadano: 'Ciudadano',
  trabajador: 'Trabajador',
}

export const nombreDeRol = (rol: string) => NOMBRE_ROL[rol] ?? rol

/** true si la persona puede entrar al panel. */
export const esAdministrador = (roles: string[]) => roles.includes(ROL_PANEL)

// ---------- Adaptador para unificar con la API real ----------
// Acepta los nombres de campo más comunes, para que el panel funcione aunque la API
// use otros (camelCase, "token", "user", etc.). Al acordar el contrato final, se simplifica aquí.
type Suelto = Record<string, unknown>
const primero = (o: Suelto, ...claves: string[]) => claves.map((k) => o?.[k]).find((v) => v !== undefined && v !== null)

export function normalizarTokens(r: Suelto): RespuestaTokens {
  // La API devuelve { usuario, sesion: { access_token, refresh_token } } al iniciar sesión y la sesión sola al refrescar.
  const fuente = (primero(r, 'sesion', 'datos', 'data') as Suelto) ?? r
  const token_acceso = primero(fuente, 'token_acceso', 'tokenAcceso', 'accessToken', 'access_token', 'token') as string
  const token_refresco = primero(fuente, 'token_refresco', 'tokenRefresco', 'refreshToken', 'refresh_token') as string
  if (!token_acceso) throw new Error('La API no devolvió un token de acceso.')
  return { token_acceso, token_refresco: token_refresco ?? '' }
}

export function normalizarUsuario(r: Suelto): UsuarioActual {
  const u = (primero(r, 'usuario', 'user', 'datos', 'data') as Suelto) ?? r
  const roles = (primero(u, 'roles') as unknown[] | undefined) ?? [primero(u, 'rol', 'role')].filter(Boolean)
  return {
    usuario_id: Number(primero(u, 'usuario_id', 'usuarioId', 'id') ?? 0),
    nombre_usuario: String(primero(u, 'nombre_usuario', 'nombreUsuario', 'username', 'nombre') ?? ''),
    correo_electronico: String(primero(u, 'correo_electronico', 'correoElectronico', 'correo', 'email') ?? ''),
    roles: roles.map((x) => (typeof x === 'string' ? x : String(primero(x as Suelto, 'nombre', 'name', 'rol')))),
    entidad_administradora_id: (primero(u, 'entidad_administradora_id', 'entidadAdministradoraId', 'entidad_id') as number) ?? null,
  }
}

export async function iniciarSesion(datos: PeticionLogin) {
  const r = await pedir<Suelto>('/auth/login', { method: 'POST', cuerpo: datos, sinRenovar: true })
  return normalizarTokens(r)
}

export async function obtenerUsuarioActual() {
  return normalizarUsuario(await pedir<Suelto>('/auth/me'))
}

export function cerrarSesionApi(tokenRefresco: string | undefined) {
  return pedir<void>('/auth/logout', { method: 'POST', cuerpo: { refresh_token: tokenRefresco }, sinRenovar: true })
}

export function aSesion(u: UsuarioActual): Sesion {
  return { usuarioId: u.usuario_id, nombreUsuario: u.nombre_usuario, correo: u.correo_electronico, roles: u.roles }
}

// ---------- Crear cuenta y verificar el correo ----------

export interface RespuestaRegistro {
  correo_electronico: string
  codigo_enviado: boolean
  codigo_valido_minutos: number
  reenvio_en_segundos: number
}

/** Crea la cuenta sin verificar; la API envía un código de 6 dígitos al correo. */
export function registrar(nombre_usuario: string, correo_electronico: string, contrasena: string) {
  return pedir<RespuestaRegistro>('/auth/registro', {
    method: 'POST',
    cuerpo: { nombre_usuario, correo_electronico, contrasena },
    sinRenovar: true,
  })
}

/** Comprueba el código y la contraseña de la cuenta. Si son correctos, la API entrega la sesión. */
export async function verificarCorreo(correo_electronico: string, codigo: string, contrasena: string) {
  const r = await pedir<Suelto>('/auth/verificar-correo', {
    method: 'POST',
    cuerpo: { correo_electronico, codigo, contrasena },
    sinRenovar: true,
  })
  return normalizarTokens(r)
}

// La contraseña recién escrita (al crear la cuenta o al intentar entrar sin verificar) se recuerda SOLO en
// memoria, para no pedirla de nuevo en "Verificar correo". Nunca va a localStorage ni al historial.
let contrasenaPendiente: { correo: string; contrasena: string } | null = null

export function recordarContrasenaPendiente(correo: string, contrasena: string) {
  contrasenaPendiente = { correo: correo.trim().toLowerCase(), contrasena }
}

export function contrasenaRecordada(correo: string) {
  return contrasenaPendiente?.correo === correo.trim().toLowerCase() ? contrasenaPendiente.contrasena : null
}

export function olvidarContrasenaPendiente() {
  contrasenaPendiente = null
}

export function reenviarCodigo(correo_electronico: string) {
  return pedir<void>('/auth/reenviar-codigo', { method: 'POST', cuerpo: { correo_electronico }, sinRenovar: true })
}

// ---------- Recuperar la contraseña ----------

/** Pide el enlace para elegir contraseña nueva. La API responde 204 siempre, exista o no el correo. */
export function recuperarContrasena(correo_electronico: string) {
  return pedir<void>('/auth/recuperar-contrasena', { method: 'POST', cuerpo: { correo_electronico }, sinRenovar: true })
}

/** Cambia la contraseña con el token del enlace (sirve una sola vez). Cierra las demás sesiones de la cuenta. */
export function restablecerContrasena(token: string, contrasena_nueva: string) {
  return pedir<void>('/auth/restablecer-contrasena', { method: 'POST', cuerpo: { token, contrasena_nueva }, sinRenovar: true })
}
