import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthContext'
import { pedir } from '../services/api'
import type { EstadoReporte, EstadoTicket, Paginado } from './tipos'

export interface Reporte {
  reporte_punto_id: number
  punto_reciclaje_id: number
  nombre_punto: string
  usuario_id: number
  tipo_reporte: string
  subtipo: string | null
  descripcion_reporte: string | null
  estado_reporte: EstadoReporte
  fecha_reporte: string
  foto_disponible: boolean
  ticket_mantenimiento_id: number | null
}
export interface Alerta {
  ticket_mantenimiento_id: number
  reporte_punto_id: number
  punto_reciclaje_id: number
  nombre_punto: string
  tipo_reporte: string
  urgente: boolean
  asignado_admin_id: number | null
  fecha_asignacion: string | null
  trabajador_id: number | null
  estado_ticket: EstadoTicket
  fecha_creacion: string
  fecha_resolucion: string | null
  notas_mantenimiento: string | null
  descripcion_reporte?: string | null
  estado_reporte?: EstadoReporte
  fecha_reporte?: string
  foto_disponible?: boolean
}
export interface Comentario {
  calificacion_punto_id: number
  punto_reciclaje_id: number
  nombre_punto: string
  usuario_id: number
  puntuacion: number
  comentario: string
  fecha_calificacion: string
  estado_moderacion: 'pendiente' | 'mantenido' | 'oculto'
  motivo_moderacion: string | null
  moderado_por: number | null
  moderado_en: string | null
  alertas: number
}
export type EstadoModeracion = Comentario['estado_moderacion']
const pagina = (pagina: number, estado: string) => ({ pagina, por_pagina: 10, estado })

function useClave() {
  const { sesion } = useAuth()
  return ['f4-10', sesion?.usuarioId] as const
}
export function useReportes(p: number, estado: EstadoReporte | '') {
  const clave = useClave()
  return useQuery({ queryKey: [...clave, 'reportes', p, estado],
    queryFn: () => pedir<Paginado<Reporte>>('/admin/reportes', { consulta: pagina(p, estado) }) })
}
export function useAlertas(p: number, estado: EstadoTicket | '', urgente: boolean) {
  const clave = useClave()
  return useQuery({ queryKey: [...clave, 'alertas', p, estado, urgente],
    queryFn: () => pedir<Paginado<Alerta>>('/admin/alertas',
      { consulta: { ...pagina(p, estado), urgente: urgente ? 'true' : undefined } }) })
}
export function useDetalleAlerta(id: number) {
  const clave = useClave()
  return useQuery({ queryKey: [...clave, 'alerta', id],
    queryFn: () => pedir<{ datos: Alerta }>(`/admin/alertas/${id}`).then((r) => r.datos), gcTime: 0 })
}
export function useModeracion(p: number, estado: EstadoModeracion) {
  const clave = useClave()
  return useQuery({ queryKey: [...clave, 'moderacion', p, estado],
    queryFn: () => pedir<Paginado<Comentario> & { conteos: { pendientes: number; mantenidos: number; ocultos: number } }>(
      '/admin/moderacion', { consulta: pagina(p, estado) }) })
}
export function useGestionReportes() {
  const clave = useClave()
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (accion: { tipo: 'crear'; id: number } |
      { tipo: 'asignar'; id: number; administrador_id: number } |
      { tipo: 'iniciar' | 'resolver'; id: number; nota: string } |
      { tipo: 'editar'; id: number; notas_mantenimiento: string }) => {
      if (accion.tipo === 'crear') return pedir(`/admin/reportes/${accion.id}/alerta`, { method: 'POST' })
      return pedir(`/admin/alertas/${accion.id}${accion.tipo === 'editar' ? '' : `/${accion.tipo}`}`, {
        method: accion.tipo === 'editar' ? 'PATCH' : 'POST',
        cuerpo: accion.tipo === 'asignar' ? { administrador_id: accion.administrador_id }
          : accion.tipo === 'editar' ? { notas_mantenimiento: accion.notas_mantenimiento } : { nota: accion.nota },
      })
    },
    onSuccess: () => cliente.invalidateQueries({ queryKey: clave }),
  })
}
export function useGestionModeracion() {
  const clave = useClave()
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (accion: { id: number; tipo: 'mantener' } | { id: number; tipo: 'ocultar'; motivo: string }) =>
      pedir(`/admin/moderacion/${accion.id}/${accion.tipo}`,
        { method: 'POST', ...(accion.tipo === 'ocultar' ? { cuerpo: { motivo: accion.motivo } } : {}) }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: clave }),
  })
}
