// Tipos del contrato de la API (tarjeta F0-05).
// Enums: valores reales extraídos de la base en F0-01 (docs/esquema.md).
// ⚠️ Los campos de cada recurso son PROVISIONALES: ajustarlos a docs/esquema.md
//    y a docs/api.yaml cuando estén en el repositorio.

// ---------- Convenciones generales ----------
export interface ErrorContrato {
  error: { codigo: string; mensaje: string; detalles?: unknown }
}

export interface Paginado<T> {
  datos: T[]
  paginacion: { pagina: number; por_pagina: number; total: number }
}

export interface ParametrosLista {
  pagina?: number
  por_pagina?: number
  orden?: string // ej: "nombre" o "-actualizado_en" (descendente)
  buscar?: string
}

// ---------- Enums (F0-01) ----------
export const ESTADOS_OPERATIVOS = ['operativo', 'lleno', 'mantenimiento', 'fuera_servicio'] as const
export type EstadoOperativo = (typeof ESTADOS_OPERATIVOS)[number]

export const TIPOS_ENTIDAD = ['municipalidad', 'empresa', 'organizacion', 'centro_reciclaje', 'otra'] as const
export type TipoEntidad = (typeof TIPOS_ENTIDAD)[number]

export const ESTADOS_CANJE = ['pendiente', 'aprobado', 'entregado', 'cancelado', 'rechazado'] as const
export type EstadoCanje = (typeof ESTADOS_CANJE)[number]

export const ESTADOS_REPORTE = ['pendiente', 'en_revision', 'resuelto', 'rechazado'] as const
export type EstadoReporte = (typeof ESTADOS_REPORTE)[number]

export const ESTADOS_TICKET = ['pendiente', 'en_proceso', 'resuelto', 'cancelado'] as const
export type EstadoTicket = (typeof ESTADOS_TICKET)[number]

// ---------- Roles (F0-03) ----------
// Un solo rol de panel: "administrador". "ciudadano" y "trabajador" son de la app.
export const ROLES = ['ciudadano', 'administrador', 'trabajador'] as const
export type Rol = (typeof ROLES)[number]

// ---------- Autenticación ----------
export interface PeticionLogin {
  correo_electronico: string
  contrasena: string
}

export interface RespuestaTokens {
  token_acceso: string
  token_refresco: string
}

export interface UsuarioActual {
  usuario_id: number
  nombre_usuario: string
  correo_electronico: string
  roles: string[]
  entidad_administradora_id: number | null
}

// ---------- Recursos del panel ----------
export interface CategoriaResiduo {
  categoria_residuo_id: number
  nombre: string
  codigo_color: string
  codigo?: string
  icono?: string | null
  descripcion_categoria?: string | null
  destino_reciclaje?: string | null
  activo?: boolean
}

export interface EntidadAdministradora {
  entidad_administradora_id: number
  nombre: string
  tipo_entidad: TipoEntidad
  activo: boolean
  correo_contacto?: string | null
}

export interface PuntoReciclaje {
  punto_reciclaje_id: number
  nombre: string
  direccion: string
  comuna: string
  latitud: number
  longitud: number
  estado_operativo: EstadoOperativo
  entidad_administradora_id: number | null
  entidad_nombre: string | null
  categorias: Pick<CategoriaResiduo, 'categoria_residuo_id' | 'nombre'>[]
  actualizado_en: string // ISO 8601 UTC
  horario?: Record<string, unknown> | null
  contacto?: string | null
}

export interface FiltrosPuntos extends ParametrosLista {
  estado_operativo?: EstadoOperativo
  comuna?: string
  categoria_residuo_id?: number
}

// ---------- Gestión de puntos (funciones del panel anterior) ----------
export interface ResumenPuntos {
  total: number
  operativos: number
  desactivados: number
}

export interface ListaPuntos extends Paginado<PuntoReciclaje> {
  resumen?: ResumenPuntos
}

export interface EntidadSimple {
  entidad_administradora_id: number
  nombre: string
}

export interface NuevoPunto {
  nombre_punto: string
  direccion_completa: string
  comuna: string
  coordenada_latitud: number
  coordenada_longitud: number
  entidad_administradora_id: number
  materiales: number[]
}

// ---------- Usuarios y administradores (GET/POST /admin/usuarios, F3-12) ----------
export interface UsuarioAdmin {
  usuario_id: number
  nombre_usuario: string
  correo_electronico: string | null
  activo: boolean
  correo_verificado: boolean
  /** Bloqueada por demasiados intentos fallidos de login (se libera sola, o al activarla/restablecer la contraseña). */
  bloqueado: boolean
  roles: string[]
}

export interface MovimientoAuditoria {
  auditoria_id: number
  accion: string
  /** Quién hizo la acción (null si la cuenta fue borrada). */
  actor_id: number | null
  entidad: string | null
  entidad_id: string | null
  creado_en: string
}

export interface DetalleUsuario extends UsuarioAdmin {
  intentos_fallidos: number
  bloqueado_hasta: string | null
  tiene_contrasena: boolean
  auditoria_reciente: MovimientoAuditoria[]
}

export interface FiltrosUsuarios {
  pagina?: number
  por_pagina?: number
  orden?: string // nombre | correo | id, con "-" para invertir
  buscar?: string
  rol?: string
  activo?: 'true' | 'false'
}

export type AccionUsuario = 'desactivar' | 'activar' | 'dar-administrador' | 'quitar-administrador'

// ---------- Reglas de puntuación y niveles (F3-07) ----------
export interface Regla {
  regla_puntuacion_id: number
  categoria_residuo_id: number
  nombre_categoria: string
  /** null = regla general (vale para las entidades sin regla propia). */
  entidad_administradora_id: number | null
  nombre_entidad: string | null
  puntos_unitarios: number
  fecha_inicio_vigencia: string // AAAA-MM-DD
  fecha_fin_vigencia: string | null
  activa: boolean
  vigente: boolean
  reemplaza_a: number | null
  depositos: number
}

export interface FiltrosReglas {
  pagina?: number
  por_pagina?: number
  categoria_residuo_id?: number
  entidad_administradora_id?: number | 'general'
  activa?: 'true' | 'false'
}

export interface NuevaRegla {
  categoria_residuo_id: number
  entidad_administradora_id: number | null
  puntos_unitarios: number
  fecha_inicio_vigencia?: string
  fecha_fin_vigencia: string | null
}

export interface CambiosRegla {
  puntos_unitarios?: number
  fecha_inicio_vigencia?: string
  fecha_fin_vigencia?: string | null
}

export interface VistaPrevia {
  fecha: string
  cantidad: number
  regla: Regla | null
  usa_regla_general: boolean
  puntos: number
}

export interface Nivel {
  nivel_id: number
  nombre: string
  puntos_minimos: number
  descripcion: string | null
}

// ---------- Depósitos (F3-08) ----------
/** Mismos valores que reciclaje.estado_validacion en la base del equipo. */
export const ESTADOS_DEPOSITO = ['en_revision', 'aprobado', 'rechazado'] as const
export type EstadoDeposito = (typeof ESTADOS_DEPOSITO)[number]
export type Senal = 'distancia' | 'frecuencia' | 'foto_duplicada' | 'cantidad_atipica'

export interface Deposito {
  reciclaje_id: number
  usuario_id: number
  nombre_usuario: string
  punto_reciclaje_id: number | null
  nombre_punto: string | null
  categoria_residuo_id: number
  nombre_categoria: string
  cantidad_articulos: number
  peso_kg: number | null
  puntos_obtenidos: number
  fecha_reciclaje: string
  estado_validacion: EstadoDeposito
  motivo_rechazo: string | null
  revisado_por: number | null
  revisado_por_nombre: string | null
  revisado_en: string | null
  tiene_foto: boolean
  distancia_m: number | null
  depositos_24h: number
  fotos_repetidas: number
  mediana_categoria: number | null
  senales: Senal[]
}

export interface ResumenDepositosUsuario {
  total: number
  aprobados: number
  rechazados: number
  por_revisar: number
  ultimas_24h: number
  ultimos_7_dias: number
  saldo_puntos: number
}

export interface DetalleDeposito extends Deposito {
  foto_url_firmada: string | null
  historial_usuario: { resumen: ResumenDepositosUsuario; datos: Deposito[] } | null
}

export interface ListaDepositos extends Paginado<Deposito> {
  umbrales: { distancia_maxima_m: number; frecuencia_maxima_24h: number; factor_cantidad_atipica: number }
}

export interface FiltrosDepositos {
  pagina?: number
  por_pagina?: number
  estado?: EstadoDeposito | 'por_revisar' | 'todos'
  punto_reciclaje_id?: number
  usuario_id?: number
  desde?: string
  hasta?: string
  con_senales?: 'true' | 'false'
}

export interface ResultadoRevision {
  reciclaje_id: number
  estado_validacion: EstadoDeposito
  ajuste_puntos: number
  saldo_usuario: number
}

export interface ResultadoLote {
  procesados: number
  con_error: number
  resultados: { reciclaje_id: number; ok: boolean; error?: string }[]
}

// ---------- Estadísticas (F3-18) ----------
export type Agrupacion = 'dia' | 'semana' | 'mes'

export interface FiltrosEstadisticas {
  desde?: string
  hasta?: string
  entidad_administradora_id?: number
  agrupar?: Agrupacion
}

export interface ResumenEstadisticas {
  periodo: { desde: string; hasta: string; entidad_administradora_id: number | null }
  usuarios_activos: number
  cuentas_activas: number
  reciclajes: number
  articulos: number
  kilos: number
  puntos_emitidos: number
  puntos_canjeados: number
  canjes: number
  reportes_abiertos: number
  tickets_pendientes: number
  depositos_por_revisar: number
}

export interface FilaReciclajeCategoria {
  periodo: string
  categoria_residuo_id: number
  nombre_categoria: string
  reciclajes: number
  articulos: number
  kilos: number
}

export interface FilaPuntos {
  periodo: string
  emitidos: number
  canjeados: number
}

export interface FilaBeneficio {
  canjeo_beneficio_id: number
  nombre_beneficio: string
  nombre_entidad: string | null
  canjes: number
  puntos: number
}

export interface EstadisticasReportes {
  abiertos: { estado_reporte: string; tipo_reporte: string; reportes: number }[]
  nuevos: { periodo: string; reportes: number }[]
}
