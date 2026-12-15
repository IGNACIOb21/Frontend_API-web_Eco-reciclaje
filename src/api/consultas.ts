// Consultas de datos con TanStack Query (caché, reintentos, estados de carga).
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { pedir } from '../services/api'
import type {
  AccionUsuario, CambiosRegla, CategoriaResiduo, DetalleDeposito, DetalleUsuario, EntidadAdministradora, EntidadSimple,
  FiltrosDepositos, FiltrosEstadisticas, FiltrosPuntos, FiltrosReglas, FiltrosUsuarios, ListaDepositos, ListaPuntos, Nivel,
  NuevaRegla, NuevoPunto, Paginado, Regla, ResultadoLote, ResultadoRevision, UsuarioAdmin, VistaPrevia,
} from './tipos'
import { useAuth } from '../auth/AuthContext'

export const claves = {
  puntos: (f: FiltrosPuntos) => ['puntos', f] as const,
  todosLosPuntos: ['puntos'] as const,
  mapaPuntos: ['mapa-puntos'] as const,
  categorias: ['categorias'] as const,
  entidades: ['entidades'] as const,
  usuarios: (f: FiltrosUsuarios) => ['usuarios', 'lista', f] as const,
  detalleUsuario: (id: number | null) => ['usuarios', 'detalle', id] as const,
  todosLosUsuarios: ['usuarios'] as const,
}

export function usePuntos(filtros: FiltrosPuntos) {
  return useQuery({
    queryKey: claves.puntos(filtros),
    queryFn: () => pedir<ListaPuntos>('/admin/puntos', { consulta: { ...filtros } }),
    placeholderData: keepPreviousData,
  })
}

export function useCategorias() {
  return useQuery({
    queryKey: claves.categorias,
    queryFn: () => pedir<{ datos: CategoriaResiduo[] }>('/admin/categorias').then((r) => r.datos),
    staleTime: 10 * 60 * 1000,
  })
}

/** Directorio de entidades con búsqueda y paginación desde la API. */
export function useEntidades(activo: boolean, pagina = 1, buscar = '') {
  const { sesion } = useAuth()
  return useQuery({
    queryKey: [...claves.entidades, sesion?.usuarioId, pagina, buscar],
    queryFn: () => pedir<Paginado<EntidadAdministradora>>('/admin/entidades',
      { consulta: { pagina, por_pagina: 10, buscar: buscar || undefined } }),
    staleTime: 10 * 60 * 1000,
    enabled: activo,
  })
}

/** Todas las entidades (hasta 100) como lista simple, para los selectores de Reglas y Estadísticas. */
export function useTodasLasEntidades(activo: boolean) {
  return useQuery({
    queryKey: [...claves.entidades, 'todas'],
    queryFn: () => pedir<Paginado<EntidadSimple>>('/admin/entidades', { consulta: { por_pagina: 100 } }).then((r) => r.datos),
    staleTime: 10 * 60 * 1000,
    enabled: activo,
  })
}

/** Crea un punto (POST /puntos). Al terminar, recarga la lista. */
export function useCrearPunto() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (punto: NuevoPunto) =>
      pedir<{ datos: { punto_reciclaje_id: number } }>('/puntos', { method: 'POST', cuerpo: punto }).then((r) => r.datos),
    onSuccess: async () => {
      await Promise.all([
        cliente.invalidateQueries({ queryKey: claves.todosLosPuntos }),
        cliente.invalidateQueries({ queryKey: claves.mapaPuntos }),
      ])
    },
  })
}

/** Desactiva (fuera de servicio) o reactiva un punto. Al terminar, recarga la lista. */
export function useCambiarEstadoPunto() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: ({ id, accion }: { id: number; accion: 'desactivar' | 'reactivar' }) =>
      pedir(`/puntos/${id}/${accion}`, { method: 'POST', cuerpo: {} }),
    onSuccess: async () => {
      await Promise.all([
        cliente.invalidateQueries({ queryKey: claves.todosLosPuntos }),
        cliente.invalidateQueries({ queryKey: claves.mapaPuntos }),
      ])
    },
  })
}

export function useGuardarCatalogo(tipo: 'categorias' | 'entidades') {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: ({ id, datos }: { id?: number; datos: Record<string, unknown> }) =>
      pedir(`/admin/${tipo}${id ? `/${id}` : ''}`, { method: id ? 'PATCH' : 'POST', cuerpo: datos }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: tipo === 'categorias' ? claves.categorias : claves.entidades }),
  })
}

export function useEstadoCatalogo(tipo: 'categorias' | 'entidades') {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: ({ id, activo }: { id: number; activo: boolean }) =>
      pedir(`/admin/${tipo}/${id}/${activo ? 'reactivar' : 'desactivar'}`, { method: 'POST' }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: tipo === 'categorias' ? claves.categorias : claves.entidades }),
  })
}

export interface QrPunto {
  codigo: string
  contenido: string
  actualizado_en: string
}

export function useQrPunto(id: number | null) {
  return useQuery({
    queryKey: ['punto-qr', id],
    queryFn: () => pedir<{ datos: QrPunto }>(`/admin/puntos/${id}/qr`).then((r) => r.datos),
    enabled: id !== null,
    staleTime: 0,
    gcTime: 0,
  })
}

export function useRotarQrPunto() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (id: number) =>
      pedir<{ datos: QrPunto }>(`/admin/puntos/${id}/qr/rotar`, { method: 'POST' }).then((r) => r.datos),
    onSuccess: (qr, id) => cliente.setQueryData(['punto-qr', id], qr),
  })
}

export interface DetallePunto {
  punto_reciclaje_id: number
  nombre_punto: string
  direccion_completa: string
  comuna: string
  coordenada_latitud: number
  coordenada_longitud: number
  entidad_administradora_id: number
  horario: Record<string, unknown> | null
  contacto: string | null
  materiales: number[]
}

export function useDetallePunto(id: number) {
  return useQuery({
    queryKey: ['detalle-punto', id],
    queryFn: () => pedir<{ datos: DetallePunto }>(`/admin/puntos/${id}`).then((r) => r.datos),
    staleTime: 0,
    gcTime: 0,
  })
}

export function useEditarPunto() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: ({ id, datos }: { id: number; datos: Omit<DetallePunto, 'punto_reciclaje_id'> }) =>
      pedir(`/admin/puntos/${id}`, { method: 'PATCH', cuerpo: datos }),
    onSuccess: (_resultado, { id }) => {
      void cliente.invalidateQueries({ queryKey: claves.todosLosPuntos })
      void cliente.invalidateQueries({ queryKey: claves.mapaPuntos })
      void cliente.invalidateQueries({ queryKey: ['detalle-punto', id] })
    },
  })
}

// ---------- Usuarios y administradores (F3-12) ----------

export function useUsuarios(filtros: FiltrosUsuarios) {
  return useQuery({
    queryKey: claves.usuarios(filtros),
    queryFn: () => pedir<Paginado<UsuarioAdmin>>('/admin/usuarios', { consulta: { ...filtros } }),
    placeholderData: keepPreviousData,
  })
}

export function useDetalleUsuario(id: number | null) {
  return useQuery({
    queryKey: claves.detalleUsuario(id),
    queryFn: () => pedir<{ datos: DetalleUsuario }>(`/admin/usuarios/${id}`).then((r) => r.datos),
    enabled: id !== null,
  })
}

// Roles (F3-12): POST /usuarios/:id/roles { rol } y DELETE /usuarios/:id/roles/:rol (el rol por nombre o por rol_id).
const RUTA_ACCION: Record<AccionUsuario, { metodo: 'POST' | 'DELETE'; ruta: string; cuerpo?: unknown }> = {
  desactivar: { metodo: 'POST', ruta: 'desactivar' },
  activar: { metodo: 'POST', ruta: 'activar' },
  'dar-administrador': { metodo: 'POST', ruta: 'roles', cuerpo: { rol: 'administrador' } },
  'quitar-administrador': { metodo: 'DELETE', ruta: 'roles/administrador' },
}

/** Activar/desactivar una cuenta o dar/quitar el rol de administrador. Al terminar, recarga la lista y el detalle. */
export function useAccionUsuario() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: ({ id, accion }: { id: number; accion: AccionUsuario }) => {
      const { metodo, ruta, cuerpo } = RUTA_ACCION[accion]
      return pedir<{ datos: DetalleUsuario }>(`/admin/usuarios/${id}/${ruta}`, { method: metodo, cuerpo }).then((r) => r.datos)
    },
    onSuccess: () => cliente.invalidateQueries({ queryKey: claves.todosLosUsuarios }),
  })
}

// ---------- Reglas de puntuación y niveles (F3-07) ----------

export const clavesReglas = {
  todas: ['reglas'] as const,
  lista: (f: FiltrosReglas) => ['reglas', 'lista', f] as const,
  vistaPrevia: (c: Record<string, unknown>) => ['reglas', 'vista-previa', c] as const,
  niveles: ['niveles'] as const,
}

export function useReglas(filtros: FiltrosReglas) {
  return useQuery({
    queryKey: clavesReglas.lista(filtros),
    queryFn: () => pedir<Paginado<Regla>>('/admin/reglas', { consulta: { ...filtros } }),
    placeholderData: keepPreviousData,
  })
}

export function useVistaPrevia(c: { categoria_residuo_id?: number; entidad_administradora_id?: number; cantidad: number; fecha?: string }) {
  return useQuery({
    queryKey: clavesReglas.vistaPrevia(c),
    queryFn: () => pedir<{ datos: VistaPrevia }>('/admin/reglas/vista-previa', { consulta: { ...c } }).then((r) => r.datos),
    enabled: !!c.categoria_residuo_id && c.cantidad > 0,
  })
}

/** Crear, editar, desactivar o reactivar una regla. Al terminar, recarga las reglas y la vista previa. */
export function useGuardarRegla() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (op: { tipo: 'crear'; regla: NuevaRegla } | { tipo: 'editar'; id: number; cambios: CambiosRegla } | { tipo: 'desactivar' | 'reactivar'; id: number }) => {
      if (op.tipo === 'crear') return pedir<{ datos: Regla }>('/admin/reglas', { method: 'POST', cuerpo: op.regla })
      if (op.tipo === 'editar') return pedir<{ datos: Regla; versionada: boolean }>(`/admin/reglas/${op.id}`, { method: 'PATCH', cuerpo: op.cambios })
      return pedir<{ datos: Regla }>(`/admin/reglas/${op.id}/${op.tipo}`, { method: 'POST', cuerpo: {} })
    },
    onSuccess: () => cliente.invalidateQueries({ queryKey: clavesReglas.todas }),
  })
}

export function useNiveles() {
  return useQuery({ queryKey: clavesReglas.niveles, queryFn: () => pedir<{ datos: Nivel[] }>('/admin/niveles').then((r) => r.datos) })
}

export function useEditarNivel() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: ({ id, cambios }: { id: number; cambios: Partial<Omit<Nivel, 'nivel_id'>> }) =>
      pedir<{ datos: Nivel }>(`/admin/niveles/${id}`, { method: 'PATCH', cuerpo: cambios }).then((r) => r.datos),
    onSuccess: () => cliente.invalidateQueries({ queryKey: clavesReglas.niveles }),
  })
}

// ---------- Depósitos (F3-08) ----------

export const clavesDepositos = {
  todos: ['depositos'] as const,
  lista: (f: FiltrosDepositos) => ['depositos', 'lista', f] as const,
  detalle: (id: number | null) => ['depositos', 'detalle', id] as const,
}

export function useDepositos(filtros: FiltrosDepositos) {
  return useQuery({
    queryKey: clavesDepositos.lista(filtros),
    queryFn: () => pedir<ListaDepositos>('/admin/depositos', { consulta: { ...filtros } }),
    placeholderData: keepPreviousData,
  })
}

export function useDetalleDeposito(id: number | null) {
  return useQuery({
    queryKey: clavesDepositos.detalle(id),
    queryFn: () => pedir<{ datos: DetalleDeposito }>(`/admin/depositos/${id}`).then((r) => r.datos),
    enabled: id !== null,
  })
}

/** Aprobar o rechazar uno o varios depósitos. Recarga la cola, el detalle y las estadísticas. */
export function useRevisarDepositos() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: ({ ids, accion, motivo }: { ids: number[]; accion: 'aprobar' | 'rechazar'; motivo?: string }): Promise<ResultadoLote> => {
      if (ids.length === 1) {
        return pedir<{ datos: ResultadoRevision }>(`/admin/depositos/${ids[0]}/${accion}`, {
          method: 'POST',
          cuerpo: accion === 'rechazar' ? { motivo } : {},
        }).then(() => ({ procesados: 1, con_error: 0, resultados: [{ reciclaje_id: ids[0]!, ok: true }] }))
      }
      return pedir<{ datos: ResultadoLote }>('/admin/depositos/lote', { method: 'POST', cuerpo: { ids, accion, motivo } }).then((r) => r.datos)
    },
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: clavesDepositos.todos })
      void cliente.invalidateQueries({ queryKey: ['estadisticas'] })
    },
  })
}

// ---------- Estadísticas (F3-18) ----------

export function useEstadistica<T>(ruta: 'resumen' | 'reciclaje' | 'puntos' | 'beneficios' | 'reportes', filtros: FiltrosEstadisticas) {
  return useQuery({
    queryKey: ['estadisticas', ruta, filtros] as const,
    queryFn: () => pedir<T>(`/admin/estadisticas/${ruta}`, { consulta: { ...filtros } }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  })
}
