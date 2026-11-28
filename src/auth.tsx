import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, type Sesion, type Usuario } from './api';

/** Rol que da acceso al panel de administración. Los demás usuarios van a su cuenta. */
export const ROL_ADMIN = 'administrador';
export const esAdministrador = (u: Usuario) => u.roles.includes(ROL_ADMIN);

const CLAVE = 'rebin.refresh';

// El refresh token vive en localStorage ("mantener sesión") o sessionStorage (solo esta pestaña).
// El access token (15 min) vive solo en memoria.
const guardado = () => {
  try {
    return { local: localStorage.getItem(CLAVE), sesion: sessionStorage.getItem(CLAVE) };
  } catch {
    return { local: null, sesion: null };
  }
};
function guardarRefresh(token: string, recordar: boolean) {
  try {
    (recordar ? localStorage : sessionStorage).setItem(CLAVE, token);
    (recordar ? sessionStorage : localStorage).removeItem(CLAVE);
  } catch {
    /* almacenamiento bloqueado: la sesión dura hasta cerrar la pestaña */
  }
}
function borrarRefresh() {
  try {
    localStorage.removeItem(CLAVE);
    sessionStorage.removeItem(CLAVE);
  } catch {
    /* nada que borrar */
  }
}

type Estado =
  | { fase: 'cargando' }
  | { fase: 'anonimo' }
  | { fase: 'autenticado'; usuario: Usuario; accessToken: string };

interface Contexto {
  estado: Estado;
  login: (correo: string, contrasena: string, recordar: boolean) => Promise<void>;
  /** Abre la sesión con lo que devuelve la API (p. ej. al verificar el correo). */
  entrar: (usuario: Usuario, sesion: Sesion, recordar: boolean) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<Contexto | null>(null);

// Cada refresh token sirve UNA sola vez: si dos llamadas lo usan, la API revoca toda la sesión.
// Por eso la restauración se hace una sola vez, aunque React monte el componente dos veces en desarrollo.
let restauracion: Promise<{ usuario: Usuario; accessToken: string } | null> | null = null;

function restaurar() {
  restauracion ??= (async () => {
    const { local, sesion: delaPestana } = guardado();
    const token = local ?? delaPestana;
    if (!token) return null;
    try {
      const s = await api.refresh(token);
      guardarRefresh(s.refresh_token, local !== null);
      const { usuario } = await api.me(s.access_token);
      return { usuario, accessToken: s.access_token };
    } catch (e) {
      if (e instanceof ApiError && e.status !== 0) borrarRefresh();
      return null;
    }
  })();
  return restauracion;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>({ fase: 'cargando' });

  useEffect(() => {
    let activo = true;
    restaurar().then((r) => {
      if (activo) setEstado(r ? { fase: 'autenticado', ...r } : { fase: 'anonimo' });
    });
    return () => {
      activo = false;
    };
  }, []);

  const entrar = useCallback((usuario: Usuario, sesion: Sesion, recordar: boolean) => {
    guardarRefresh(sesion.refresh_token, recordar);
    restauracion = null;
    setEstado({ fase: 'autenticado', usuario, accessToken: sesion.access_token });
  }, []);

  const login = useCallback(
    async (correo: string, contrasena: string, recordar: boolean) => {
      const { usuario, sesion } = await api.login(correo, contrasena);
      entrar(usuario, sesion, recordar);
    },
    [entrar],
  );

  const logout = useCallback(async () => {
    const { local, sesion } = guardado();
    const token = local ?? sesion;
    borrarRefresh();
    restauracion = null;
    setEstado({ fase: 'anonimo' });
    if (token) await api.logout(token).catch(() => undefined);
  }, []);

  const valor = useMemo(() => ({ estado, login, entrar, logout }), [estado, login, entrar, logout]);
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const c = useContext(AuthContext);
  if (!c) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return c;
}
