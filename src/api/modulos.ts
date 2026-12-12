import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthContext'
import { pedir } from '../services/api'
import type { Paginado } from './tipos'

export interface Mision {
  mision_id: number; codigo: string; titulo: string; detalle: string | null
  metrica: string; meta: number; puntos: number; bonus: number; activa: boolean
}
export interface MetaComuna {
  comuna: string; mes: string; objetivo: number; actual: number; vecinos: number; creado_en?: string
}
export interface NivelLogro { logro_id: number; umbral_logro: number; puntos_recompensa: number }
export interface FamiliaLogro {
  codigo: string; nombre: string; descripcion: string | null; metrica: string; niveles: NivelLogro[]
}
export interface Evento {
  evento_reciclaje_id: number; entidad_administradora_id: number; punto_reciclaje_id: number | null
  nombre_evento: string; descripcion: string | null; lugar: string | null
  fecha_inicio: string; fecha_fin: string; cupos: number | null; puntos_bonificacion: number
  inscritos: number; usuarios_inscritos?: { usuario_id: number; fecha_inscripcion: string }[]
}
export type EstadoServicio = 'pendiente' | 'activo' | 'rechazado' | 'inactivo'
export interface Servicio {
  servicio_tercero_id: number; nombre: string; contacto: string; descripcion: string | null
  comunas: string[]; materiales: string[]; retira_a_domicilio: boolean
  horario: Record<string, unknown> | null; estado: EstadoServicio
  usuario_id: number | null; motivo_rechazo: string | null
}
export type NuevoEvento = Omit<Evento, 'evento_reciclaje_id' | 'inscritos' | 'usuarios_inscritos'>
export type NuevoServicio = Pick<Servicio, 'nombre' | 'contacto' | 'descripcion' | 'comunas' |
  'materiales' | 'retira_a_domicilio' | 'horario'>
export type NuevaMision = Omit<Mision, 'mision_id'>
export type NuevaFamilia = Omit<FamiliaLogro, 'niveles'> & {
  niveles: { umbral_logro: number; puntos_recompensa: number }[]
}

function useClave() {
  const { sesion } = useAuth()
  return ['f4-12', sesion?.usuarioId] as const
}
export function useLista<T>(ruta: string, consulta?: Record<string, string | number | undefined>) {
  const clave = useClave()
  return useQuery({
    queryKey: [...clave, ruta, consulta],
    queryFn: () => pedir<{ datos: T[]; paginacion?: Paginado<T>['paginacion'] }>(ruta, { consulta }),
  })
}
export function useDetalle<T>(ruta: string | null) {
  const clave = useClave()
  return useQuery({ queryKey: [...clave, ruta],
    queryFn: () => pedir<{ datos: T }>(ruta!).then((r) => r.datos), enabled: !!ruta })
}
export function useEscribir() {
  const clave = useClave()
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: ({ ruta, metodo, cuerpo }: { ruta: string; metodo: 'POST' | 'PATCH' | 'DELETE'; cuerpo?: unknown }) =>
      pedir(ruta, { method: metodo, cuerpo }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: clave }),
  })
}
