const BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export interface Usuario {
  usuario_id: number;
  nombre_usuario: string;
  correo_electronico: string | null;
  roles: string[];
}

export interface Sesion {
  token_type: 'Bearer';
  access_token: string;
  expires_in: number; // segundos
  refresh_token: string;
}

/** Error con la misma forma que devuelve la API: { error: { codigo, mensaje, detalles } }. */
export class ApiError extends Error {
  constructor(
    public status: number, // 0 = no se pudo conectar
    public codigo: string,
    mensaje: string,
    public detalles: Record<string, string[]> | null = null,
  ) {
    super(mensaje);
  }
}

interface Opciones {
  method?: 'GET' | 'POST';
  body?: unknown;
  token?: string;
}

/** Llamada genérica a la API. Reutilízala en los módulos siguientes del panel. */
export async function pedir<T>(ruta: string, { method = 'GET', body, token }: Opciones = {}): Promise<T> {
  // La API gratuita de Render puede tardar en despertar: se espera hasta 60 s.
  const control = new AbortController();
  const temporizador = setTimeout(() => control.abort(), 60_000);
  let res: Response;
  try {
    res = await fetch(`${BASE}${ruta}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: control.signal,
    });
  } catch {
    throw new ApiError(0, 'SIN_CONEXION', 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo otra vez.');
  } finally {
    clearTimeout(temporizador);
  }
  if (res.status === 204) return undefined as T;
  const datos = await res.json().catch(() => null);
  if (!res.ok) {
    const e = datos?.error;
    throw new ApiError(res.status, e?.codigo ?? 'ERROR', e?.mensaje ?? 'Ocurrió un error inesperado', e?.detalles ?? null);
  }
  return datos as T;
}

export interface RegistroRespuesta {
  correo_electronico: string;
  codigo_enviado: boolean;
  codigo_valido_minutos: number;
  reenvio_en_segundos: number;
}

export const api = {
  registro: (nombre_usuario: string, correo_electronico: string, contrasena: string) =>
    pedir<RegistroRespuesta>('/api/v1/auth/registro', {
      method: 'POST',
      body: { nombre_usuario, correo_electronico, contrasena },
    }),
  verificarCorreo: (correo_electronico: string, codigo: string) =>
    pedir<{ usuario: Usuario; sesion: Sesion }>('/api/v1/auth/verificar-correo', {
      method: 'POST',
      body: { correo_electronico, codigo },
    }),
  reenviarCodigo: (correo_electronico: string) =>
    pedir<void>('/api/v1/auth/reenviar-codigo', { method: 'POST', body: { correo_electronico } }),
  login: (correo_electronico: string, contrasena: string) =>
    pedir<{ usuario: Usuario; sesion: Sesion }>('/api/v1/auth/login', {
      method: 'POST',
      body: { correo_electronico, contrasena },
    }),
  refresh: (refresh_token: string) => pedir<Sesion>('/api/v1/auth/refresh', { method: 'POST', body: { refresh_token } }),
  logout: (refresh_token: string) => pedir<void>('/api/v1/auth/logout', { method: 'POST', body: { refresh_token } }),
  me: (token: string) => pedir<{ usuario: Usuario }>('/api/v1/auth/me', { token }),
};
