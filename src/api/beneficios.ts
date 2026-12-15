import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthContext'
import { pedir } from '../services/api'
import type { EstadoCanje, Paginado } from './tipos'

export interface DatosBeneficio {
  nombre_beneficio: string
  descripcion: string | null
  costo_puntos: number
  cantidad_disponible: number | null
  entidad_administradora_id: number
  imagen_url: string | null
  vigencia_inicio: string | null
  vigencia_fin: string | null
}

export interface Beneficio extends DatosBeneficio {
  canjeo_beneficio_id: number
  activo: boolean | null
  entidad_nombre: string
}

export interface Canje {
  canjeo_id: number
  usuario_id: number
  canjeo_beneficio_id: number
  nombre_beneficio: string
  estado_canje: EstadoCanje | null
  fecha: string | null
  codigo_canje: string | null
  fecha_validacion: string | null
  validado_por: number | null
  motivo_cancelacion: string | null
}

// Las escrituras retornan la fila de la tabla, sin los nombres añadidos por JOIN.
type BeneficioGuardado = Omit<Beneficio, 'entidad_nombre'>
type CanjeProcesado = Omit<Canje, 'nombre_beneficio'> & { puntos_devueltos?: number }

function useClave() {
  const { sesion } = useAuth()
  return ['f4-09', sesion?.usuarioId] as const
}

export function useBeneficios(pagina: number) {
  const clave = useClave()
  return useQuery({
    queryKey: [...clave, 'beneficios', pagina],
    queryFn: () => pedir<Paginado<Beneficio>>('/admin/beneficios', { consulta: { pagina, por_pagina: 10 } }),
  })
}

export function useCanjes(pagina: number, estado: EstadoCanje | '') {
  const clave = useClave()
  return useQuery({
    queryKey: [...clave, 'canjes', pagina, estado],
    queryFn: () => pedir<Paginado<Canje>>('/admin/canjes', { consulta: { pagina, por_pagina: 10, estado } }),
  })
}

export function useDetalleCanje(id: number) {
  const clave = useClave()
  return useQuery({
    queryKey: [...clave, 'canje', id],
    queryFn: () => pedir<{ datos: Canje }>(`/admin/canjes/${id}`).then((r) => r.datos),
    gcTime: 0,
  })
}

export function useGuardarBeneficio() {
  const clave = useClave()
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: ({ id, datos }: { id?: number; datos: Partial<DatosBeneficio> }) =>
      pedir<{ datos: BeneficioGuardado }>(`/admin/beneficios${id ? `/${id}` : ''}`, { method: id ? 'PATCH' : 'POST', cuerpo: datos }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: clave }),
  })
}

export function useEstadoBeneficio() {
  const clave = useClave()
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: ({ id, activo }: { id: number; activo: boolean }) =>
      pedir(`/admin/beneficios/${id}/${activo ? 'reactivar' : 'desactivar'}`, { method: 'POST' }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: clave }),
  })
}

export function useGestionCanje() {
  const clave = useClave()
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (accion: { id: number; tipo: 'validar'; codigo: string } | { id: number; tipo: 'cancelar'; motivo: string }) =>
      pedir<{ datos: CanjeProcesado }>(`/admin/canjes/${accion.id}/${accion.tipo}`, {
        method: 'POST', cuerpo: accion.tipo === 'validar' ? { codigo: accion.codigo } : { motivo: accion.motivo },
      }).then((r) => r.datos),
    onSuccess: () => cliente.invalidateQueries({ queryKey: clave }),
  })
}
