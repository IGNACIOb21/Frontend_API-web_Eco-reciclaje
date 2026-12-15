import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthContext'
import { pedir } from '../services/api'
import type { NuevoPunto, Paginado } from './tipos'
import { claves } from './consultas'

export type EstadoSugerencia = 'pendiente' | 'aprobada' | 'rechazada'
export interface Sugerencia {
  sugerencia_punto_id: number
  usuario_id: number | null
  nombre_punto: string
  direccion_completa: string | null
  comuna: string | null
  coordenada_latitud: number
  coordenada_longitud: number
  categorias: number[]
  comentario: string | null
  foto_disponible: boolean
  estado: EstadoSugerencia
  motivo_rechazo: string | null
  punto_reciclaje_id: number | null
  revisado_por: number | null
  revisado_en: string | null
  fecha_sugerencia: string
}
function useClave() {
  const { sesion } = useAuth()
  return ['f4-07', sesion?.usuarioId] as const
}
export function useSugerencias(pagina: number, estado: EstadoSugerencia) {
  const clave = useClave()
  return useQuery({
    queryKey: [...clave, 'sugerencias', pagina, estado],
    queryFn: () => pedir<Paginado<Sugerencia>>('/admin/sugerencias',
      { consulta: { pagina, por_pagina: 10, estado } }),
  })
}
export function useDetalleSugerencia(id: number) {
  const clave = useClave()
  return useQuery({
    queryKey: [...clave, 'detalle', id],
    queryFn: () => pedir<{ datos: Sugerencia }>(`/admin/sugerencias/${id}`).then((r) => r.datos),
    gcTime: 0,
  })
}
export function useRevisarSugerencia() {
  const clave = useClave()
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (accion: { tipo: 'aprobar'; id: number; punto: NuevoPunto } |
      { tipo: 'rechazar'; id: number; motivo: string }) =>
      pedir(`/admin/sugerencias/${accion.id}/${accion.tipo}`,
        { method: 'POST', cuerpo: accion.tipo === 'aprobar' ? accion.punto : { motivo: accion.motivo } }),
    onSuccess: async () => {
      await Promise.all([
        cliente.invalidateQueries({ queryKey: clave }),
        cliente.invalidateQueries({ queryKey: claves.todosLosPuntos }),
        cliente.invalidateQueries({ queryKey: claves.mapaPuntos }),
      ])
    },
  })
}
