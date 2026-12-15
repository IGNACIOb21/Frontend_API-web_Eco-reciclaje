import { http, HttpResponse } from 'msw'
import { API_BASE } from '../config'
import type { NuevoPunto, PuntoReciclaje, UsuarioActual } from '../api/tipos'
import type { Sugerencia } from '../api/sugerencias'
import { CATEGORIAS, ENTIDADES, PUNTOS } from './datos'

const sugerencias: Sugerencia[] = Array.from({ length: 12 }, (_, i) => ({
  sugerencia_punto_id: i + 1, usuario_id: 4,
  nombre_punto: `Punto propuesto ${i + 1}`, direccion_completa: `Calle ${100 + i}`,
  comuna: 'Santiago', coordenada_latitud: -33.45 + i * 0.001,
  coordenada_longitud: -70.65 + i * 0.001,
  categorias: [CATEGORIAS[0].categoria_residuo_id], comentario: 'Propuesta de la comunidad',
  foto_disponible: i % 2 === 0, estado: 'pendiente', motivo_rechazo: null,
  punto_reciclaje_id: null, revisado_por: null, revisado_en: null,
  fecha_sugerencia: new Date(Date.UTC(2026, 11, 1, 10, i)).toISOString(),
}))
const avisos: { usuario_id: number; mensaje: string }[] = []
const error = (status: number, codigo: string, mensaje: string) =>
  HttpResponse.json({ error: { codigo, mensaje, detalles: null } }, { status })
function validarPunto(p: NuevoPunto) {
  return typeof p.nombre_punto === 'string' && !!p.nombre_punto.trim() && p.nombre_punto.length <= 100 &&
    typeof p.direccion_completa === 'string' && !!p.direccion_completa.trim() &&
    typeof p.comuna === 'string' && !!p.comuna.trim() &&
    Number.isFinite(p.coordenada_latitud) && Math.abs(p.coordenada_latitud) <= 90 &&
    Number.isFinite(p.coordenada_longitud) && Math.abs(p.coordenada_longitud) <= 180 &&
    ENTIDADES.some((e) => e.entidad_administradora_id === p.entidad_administradora_id && e.activo !== false) &&
    Array.isArray(p.materiales) && p.materiales.length > 0 &&
    new Set(p.materiales).size === p.materiales.length &&
    p.materiales.every((id) => CATEGORIAS.some((c) => c.categoria_residuo_id === id && c.activo !== false))
}
export function crearHandlersSugerencias(usuarioDelToken: (request: Request) => UsuarioActual | null) {
  function autorizar(request: Request) {
    const usuario = usuarioDelToken(request)
    if (!usuario) return error(401, 'NO_AUTENTICADO', 'Sesión no válida.')
    if (!usuario.roles.includes('super_admin')) return error(403, 'PROHIBIDO', 'Solo administración de plataforma.')
    return null
  }
  const buscar = (id: string | readonly string[] | undefined) =>
    sugerencias.find((s) => s.sugerencia_punto_id === Number(id))
  return [
    http.get(`${API_BASE}/admin/sugerencias`, ({ request }) => {
      const denegado = autorizar(request); if (denegado) return denegado
      const q = new URL(request.url).searchParams
      const estado = q.get('estado') ?? 'pendiente'
      const pagina = Number(q.get('pagina') ?? 1), por_pagina = Number(q.get('por_pagina') ?? 20)
      if (!['pendiente', 'aprobada', 'rechazada'].includes(estado) ||
        !Number.isInteger(pagina) || pagina < 1 || pagina > 10000 ||
        !Number.isInteger(por_pagina) || por_pagina < 1 || por_pagina > 100)
        return error(422, 'DATOS_INVALIDOS', 'Filtros inválidos.')
      const lista = sugerencias.filter((s) => s.estado === estado)
        .sort((a, b) => b.sugerencia_punto_id - a.sugerencia_punto_id)
      return HttpResponse.json({ datos: lista.slice((pagina - 1) * por_pagina, pagina * por_pagina),
        paginacion: { pagina, por_pagina, total: lista.length } })
    }),
    http.get(`${API_BASE}/admin/sugerencias/:id`, ({ request, params }) => {
      const denegado = autorizar(request); if (denegado) return denegado
      const s = buscar(params.id)
      return s ? HttpResponse.json({ datos: s }) : error(404, 'NO_ENCONTRADO', 'Sugerencia no encontrada.')
    }),
    http.post(`${API_BASE}/admin/sugerencias/:id/aprobar`, async ({ request, params }) => {
      const denegado = autorizar(request); if (denegado) return denegado
      const s = buscar(params.id)
      if (!s) return error(404, 'NO_ENCONTRADO', 'Sugerencia no encontrada.')
      if (s.estado !== 'pendiente') return error(409, 'SUGERENCIA_REVISADA', 'Ya fue revisada.')
      const p = await request.json() as NuevoPunto
      if (!validarPunto(p)) return error(422, 'DATOS_INVALIDOS', 'Revisa los datos del punto.')
      const puntoId = Math.max(0, ...PUNTOS.map((item) => item.punto_reciclaje_id)) + 1
      const nuevo: PuntoReciclaje = {
        punto_reciclaje_id: puntoId, nombre: p.nombre_punto, direccion: p.direccion_completa,
        comuna: p.comuna, latitud: p.coordenada_latitud, longitud: p.coordenada_longitud,
        entidad_administradora_id: p.entidad_administradora_id,
        entidad_nombre: ENTIDADES.find((e) => e.entidad_administradora_id === p.entidad_administradora_id)!.nombre,
        categorias: p.materiales.map((id) => ({
          categoria_residuo_id: id, nombre: CATEGORIAS.find((c) => c.categoria_residuo_id === id)!.nombre,
        })), estado_operativo: 'operativo', actualizado_en: new Date().toISOString(),
      }
      PUNTOS.push(nuevo)
      s.estado = 'aprobada'; s.punto_reciclaje_id = puntoId
      s.revisado_por = usuarioDelToken(request)!.usuario_id; s.revisado_en = new Date().toISOString()
      if (s.usuario_id) avisos.push({ usuario_id: s.usuario_id, mensaje: `Punto creado #${puntoId}` })
      return HttpResponse.json({ datos: { sugerencia_punto_id: s.sugerencia_punto_id,
        estado: s.estado, punto_reciclaje_id: puntoId } })
    }),
    http.post(`${API_BASE}/admin/sugerencias/:id/rechazar`, async ({ request, params }) => {
      const denegado = autorizar(request); if (denegado) return denegado
      const s = buscar(params.id)
      if (!s) return error(404, 'NO_ENCONTRADO', 'Sugerencia no encontrada.')
      if (s.estado !== 'pendiente') return error(409, 'SUGERENCIA_REVISADA', 'Ya fue revisada.')
      const cuerpo = await request.json() as { motivo?: string }
      if (Object.keys(cuerpo).some((k) => k !== 'motivo') ||
        !cuerpo.motivo?.trim() || cuerpo.motivo.trim().length > 500)
        return error(422, 'DATOS_INVALIDOS', 'Motivo obligatorio.')
      s.estado = 'rechazada'; s.motivo_rechazo = cuerpo.motivo.trim()
      s.revisado_por = usuarioDelToken(request)!.usuario_id; s.revisado_en = new Date().toISOString()
      if (s.usuario_id) avisos.push({ usuario_id: s.usuario_id, mensaje: `Rechazada: ${s.motivo_rechazo}` })
      return HttpResponse.json({ datos: { sugerencia_punto_id: s.sugerencia_punto_id,
        estado: s.estado, motivo_rechazo: s.motivo_rechazo } })
    }),
  ]
}
