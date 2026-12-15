// Secciones del panel, agrupadas como aparecen en el menú lateral.
// El panel tiene un solo rol, "administrador" (F2-05 / F4-02): quien entra, ve todas las secciones.
// `lista: false` = la pantalla aún no está construida: el menú la muestra atenuada con "Pronto".
import type { NombreIcono } from '../components/Icono'

export interface Seccion {
  ruta: string
  nombre: string
  tarjeta: string
  descripcion: string
  /** Nombre corto para el menú lateral (si el completo no cabe). */
  corto?: string
  grupo: Grupo
  icono: NombreIcono
  lista: boolean
}

export const GRUPOS = ['Inicio', 'Red de reciclaje', 'Puntos y recompensas', 'Comunidad', 'Administración'] as const
export type Grupo = (typeof GRUPOS)[number]

export const SECCIONES: Seccion[] = [
  { ruta: '/', nombre: 'Resumen', tarjeta: 'F4-04', grupo: 'Inicio', icono: 'inicio', lista: true,
    descripcion: 'Lo pendiente de hoy y las cifras clave.' },
  { ruta: '/estadisticas', nombre: 'Estadísticas', tarjeta: 'F4-13', grupo: 'Inicio', icono: 'grafico', lista: true,
    descripcion: 'Reciclaje por material y periodo, puntos emitidos y canjeados.' },

  { ruta: '/puntos', nombre: 'Puntos de reciclaje', tarjeta: 'F4-05', grupo: 'Red de reciclaje', icono: 'ubicacion', lista: true,
    descripcion: 'Crear, editar, desactivar y reactivar puntos; mapa y código QR.' },
  { ruta: '/reportes', nombre: 'Reportes y mantención', corto: 'Reportes', tarjeta: 'F4-10', grupo: 'Red de reciclaje', icono: 'alerta', lista: true,
    descripcion: 'Alertas de los usuarios: asignar, iniciar y resolver; moderación de opiniones.' },
  { ruta: '/sugerencias', nombre: 'Sugerencias de puntos', corto: 'Sugerencias', tarjeta: 'F4-07', grupo: 'Red de reciclaje', icono: 'idea', lista: true,
    descripcion: 'Puntos propuestos por usuarios: aprobar o rechazar.' },
  { ruta: '/categorias', nombre: 'Categorías', tarjeta: 'F4-05', grupo: 'Red de reciclaje', icono: 'hoja', lista: true,
    descripcion: 'Materiales que se reciclan y su presentación.' },
  { ruta: '/entidades', nombre: 'Entidades', tarjeta: 'F4-05', grupo: 'Red de reciclaje', icono: 'edificio', lista: true,
    descripcion: 'Municipalidades, empresas y organizaciones.' },

  { ruta: '/depositos', nombre: 'Depósitos', tarjeta: 'F4-08', grupo: 'Puntos y recompensas', icono: 'bandeja', lista: true,
    descripcion: 'Depósitos dudosos para aprobar o rechazar.' },
  { ruta: '/reglas', nombre: 'Reglas de puntuación', tarjeta: 'F4-06', grupo: 'Puntos y recompensas', icono: 'ajustes', lista: true,
    descripcion: 'Puntos por material y entidad, y niveles.' },
  { ruta: '/beneficios', nombre: 'Beneficios y canjes', corto: 'Beneficios', tarjeta: 'F4-09', grupo: 'Puntos y recompensas', icono: 'regalo', lista: true,
    descripcion: 'Catálogo de beneficios y canjes por código.' },

  { ruta: '/comunidad', nombre: 'Comunidad y eventos', corto: 'Comunidad', tarjeta: 'F4-12', grupo: 'Comunidad', icono: 'personas', lista: true,
    descripcion: 'Misiones, logros, metas por comuna, eventos y servicios.' },

  { ruta: '/usuarios', nombre: 'Usuarios y roles', tarjeta: 'F4-11', grupo: 'Administración', icono: 'usuario', lista: true,
    descripcion: 'Buscar cuentas, activarlas o desactivarlas y dar o quitar el rol de administrador.' },
  { ruta: '/auditoria', nombre: 'Auditoría', tarjeta: 'F4-14', grupo: 'Administración', icono: 'registro', lista: false,
    descripcion: 'Quién hizo qué y cuándo.' },
  { ruta: '/componentes', nombre: 'Guía de componentes', corto: 'Componentes', tarjeta: 'F4-03', grupo: 'Administración', icono: 'menu', lista: true,
    descripcion: 'Ejemplos interactivos de los componentes compartidos del panel.' },
]

/** La sección que corresponde a una ruta del navegador (la más específica). */
export function seccionDe(ruta: string): Seccion | undefined {
  return SECCIONES.find((s) => (s.ruta === '/' ? ruta === '/' : ruta === s.ruta || ruta.startsWith(`${s.ruta}/`)))
}
