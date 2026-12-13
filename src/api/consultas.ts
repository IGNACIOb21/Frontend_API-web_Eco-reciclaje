// Consultas de datos con TanStack Query (caché, reintentos, estados de carga).
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { pedir } from '../services/api'
import type { CategoriaResiduo, EntidadAdministradora, FiltrosPuntos, ListaPuntos, NuevoPunto, Paginado } from './tipos'
import { useAuth } from '../auth/AuthContext'

export const claves = {
  puntos: (f: FiltrosPuntos) => ['puntos', f] as const,
  todosLosPuntos: ['puntos'] as const,
  mapaPuntos: ['mapa-puntos'] as const,
  categorias: ['categorias'] as const,
  entidades: ['entidades'] as const,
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
