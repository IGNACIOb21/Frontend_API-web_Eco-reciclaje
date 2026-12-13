import { http, HttpResponse } from 'msw'
import type { Alerta, Comentario, Reporte } from '../api/reportes'
import type { UsuarioActual } from '../api/tipos'
import { API_BASE } from '../config'
import { USUARIOS } from './datos'

const error = (status: number, codigo: string, mensaje: string) =>
  HttpResponse.json({ error: { codigo, mensaje, detalles: null } }, { status })
const ahora = () => new Date().toISOString()
const reportes: Reporte[] = Array.from({ length: 12 }, (_, i) => ({
  reporte_punto_id: i + 1, punto_reciclaje_id: 1, nombre_punto: 'Punto de demostración',
  usuario_id: 4, tipo_reporte: i % 2 ? 'contenedor_lleno' : 'danio_estructura',
  subtipo: null, descripcion_reporte: `Reporte de prueba ${i + 1}`,
  estado_reporte: i < 2 ? 'en_revision' : 'pendiente',
  fecha_reporte: new Date(Date.UTC(2026, 11, 1, 10, i)).toISOString(),
  foto_disponible: i % 3 === 0, ticket_mantenimiento_id: i < 2 ? i + 1 : null,
}))
const alertas: Alerta[] = reportes.slice(0, 2).map((r) => ({
  ticket_mantenimiento_id: r.reporte_punto_id, reporte_punto_id: r.reporte_punto_id,
  punto_reciclaje_id: r.punto_reciclaje_id, nombre_punto: r.nombre_punto,
  tipo_reporte: r.tipo_reporte, urgente: r.tipo_reporte === 'danio_estructura',
  asignado_admin_id: null, fecha_asignacion: null, trabajador_id: null,
  estado_ticket: 'pendiente', fecha_creacion: r.fecha_reporte, fecha_resolucion: null,
  notas_mantenimiento: null,
}))
const comentarios: Comentario[] = Array.from({ length: 13 }, (_, i) => ({
  calificacion_punto_id: i + 1, punto_reciclaje_id: 1, nombre_punto: 'Punto de demostración',
  usuario_id: 4, puntuacion: i % 5 + 1, comentario: `Opinión de demostración ${i + 1}`,
  fecha_calificacion: new Date(Date.UTC(2026, 11, 2, 10, i)).toISOString(),
  estado_moderacion: 'pendiente', motivo_moderacion: null, moderado_por: null,
  moderado_en: null, alertas: i % 4,
}))

function paginar<T>(datos: T[], request: Request, extras = {}) {
  const q = new URL(request.url).searchParams
  const pagina = Number(q.get('pagina') ?? 1)
  const por_pagina = Number(q.get('por_pagina') ?? 20)
  if (!Number.isInteger(pagina) || pagina < 1 || pagina > 10000 ||
    !Number.isInteger(por_pagina) || por_pagina < 1 || por_pagina > 100) {
    return error(422, 'DATOS_INVALIDOS', 'Paginación inválida.')
  }
  return HttpResponse.json({ datos: datos.slice((pagina - 1) * por_pagina, pagina * por_pagina),
    paginacion: { pagina, por_pagina, total: datos.length }, ...extras })
}
export function crearHandlersReportes(usuarioDelToken: (request: Request) => UsuarioActual | null) {
  function autorizar(request: Request) {
    const u = usuarioDelToken(request)
    if (!u) return error(401, 'NO_AUTENTICADO', 'Sesión no válida.')
    if (!u.roles.some((r) => ['administrador', 'super_admin'].includes(r))) {
      return error(403, 'PROHIBIDO', 'No tienes permiso para esta sección.')
    }
    return null
  }
  const buscar = (id: string | readonly string[] | undefined) => alertas.find((a) => a.ticket_mantenimiento_id === Number(id))
  return [
    http.get(`${API_BASE}/admin/reportes`, ({ request }) => {
      const denegado = autorizar(request); if (denegado) return denegado
      const estado = new URL(request.url).searchParams.get('estado')
      if (estado && !['pendiente', 'en_revision', 'resuelto', 'rechazado'].includes(estado))
        return error(422, 'DATOS_INVALIDOS', 'Estado inválido.')
      return paginar(reportes.filter((r) => !estado || r.estado_reporte === estado)
        .sort((a, b) => b.reporte_punto_id - a.reporte_punto_id), request)
    }),
    http.post(`${API_BASE}/admin/reportes/:id/alerta`, ({ request, params }) => {
      const denegado = autorizar(request); if (denegado) return denegado
      const r = reportes.find((item) => item.reporte_punto_id === Number(params.id))
      if (!r) return error(404, 'NO_ENCONTRADO', 'Reporte no encontrado.')
      if (r.ticket_mantenimiento_id || r.estado_reporte !== 'pendiente')
        return error(409, 'REPORTE_NO_PENDIENTE', 'Solo se convierte un reporte pendiente.')
      const id = Math.max(...alertas.map((a) => a.ticket_mantenimiento_id)) + 1
      const a: Alerta = {
        ticket_mantenimiento_id: id, reporte_punto_id: r.reporte_punto_id,
        punto_reciclaje_id: r.punto_reciclaje_id, nombre_punto: r.nombre_punto,
        tipo_reporte: r.tipo_reporte, urgente: r.tipo_reporte === 'danio_estructura',
        asignado_admin_id: null, fecha_asignacion: null, trabajador_id: null,
        estado_ticket: 'pendiente', fecha_creacion: ahora(), fecha_resolucion: null, notas_mantenimiento: null,
      }
      alertas.push(a); r.estado_reporte = 'en_revision'; r.ticket_mantenimiento_id = id
      return HttpResponse.json({ datos: a }, { status: 201 })
    }),
    http.get(`${API_BASE}/admin/alertas`, ({ request }) => {
      const denegado = autorizar(request); if (denegado) return denegado
      const q = new URL(request.url).searchParams
      const estado = q.get('estado'), urgente = q.get('urgente')
      if ((estado && !['pendiente', 'en_proceso', 'resuelto', 'cancelado'].includes(estado)) ||
        (urgente && !['true', 'false'].includes(urgente)))
        return error(422, 'DATOS_INVALIDOS', 'Filtro inválido.')
      return paginar(alertas.filter((a) => (!estado || a.estado_ticket === estado) &&
        (!urgente || String(a.urgente) === urgente))
        .sort((a, b) => Number(b.urgente) - Number(a.urgente) ||
          b.fecha_creacion.localeCompare(a.fecha_creacion)), request)
    }),
    http.get(`${API_BASE}/admin/alertas/administradores`, ({ request }) => {
      const denegado = autorizar(request); if (denegado) return denegado
      const buscar = new URL(request.url).searchParams.get('buscar')?.trim().toLowerCase() ?? ''
      if (buscar.length > 100) return error(422, 'DATOS_INVALIDOS', 'Búsqueda demasiado larga.')
      return paginar(USUARIOS.filter((u) =>
        u.roles.some((r) => ['administrador', 'super_admin'].includes(r)) &&
        (!buscar || u.nombre_usuario.toLowerCase().includes(buscar) || String(u.usuario_id) === buscar))
        .map((u) => ({ usuario_id: u.usuario_id, nombre_usuario: u.nombre_usuario })), request)
    }),
    http.get(`${API_BASE}/admin/alertas/:id`, ({ request, params }) => {
      const denegado = autorizar(request); if (denegado) return denegado
      const a = buscar(params.id)
      if (!a) return error(404, 'NO_ENCONTRADO', 'Alerta no encontrada.')
      const r = reportes.find((item) => item.reporte_punto_id === a.reporte_punto_id)!
      return HttpResponse.json({ datos: { ...a, descripcion_reporte: r.descripcion_reporte,
        estado_reporte: r.estado_reporte, fecha_reporte: r.fecha_reporte, foto_disponible: r.foto_disponible } })
    }),
    ...(['asignar', 'iniciar', 'resolver', 'editar'] as const).map((tipo) =>
      http.all(`${API_BASE}/admin/alertas/:id${tipo === 'editar' ? '' : `/${tipo}`}`, async ({ request, params }) => {
        const denegado = autorizar(request); if (denegado) return denegado
        if (request.method !== (tipo === 'editar' ? 'PATCH' : 'POST')) return error(405, 'METODO', 'Método inválido.')
        const a = buscar(params.id)
        if (!a) return error(404, 'NO_ENCONTRADO', 'Alerta no encontrada.')
        const body = await request.json() as Record<string, unknown>
        const campo = tipo === 'asignar' ? 'administrador_id' : tipo === 'editar' ? 'notas_mantenimiento' : 'nota'
        if (Object.keys(body).some((k) => k !== campo) || !(campo in body))
          return error(422, 'DATOS_INVALIDOS', 'Revisa el cuerpo.')
        if (tipo === 'asignar') {
          if (a.estado_ticket !== 'pendiente') return error(409, 'ESTADO_NO_VALIDO', 'Alerta finalizada.')
          if (body.administrador_id !== 1) return error(422, 'ADMIN_INVALIDO', 'Demo: asigna al administrador #1.')
          a.asignado_admin_id = 1; a.fecha_asignacion = ahora()
        } else if (tipo === 'editar') {
          if (!['pendiente', 'en_proceso'].includes(a.estado_ticket) ||
            typeof body.notas_mantenimiento !== 'string' || body.notas_mantenimiento.length > 2000)
            return error(422, 'DATOS_INVALIDOS', 'Nota inválida.')
          a.notas_mantenimiento = body.notas_mantenimiento
        } else {
          if (typeof body.nota !== 'string' || !body.nota.trim() || body.nota.length > 2000)
            return error(422, 'DATOS_INVALIDOS', 'Nota requerida.')
          if (a.estado_ticket !== (tipo === 'iniciar' ? 'pendiente' : 'en_proceso'))
            return error(409, 'ESTADO_NO_VALIDO', 'Transición no válida.')
          if (!a.asignado_admin_id) return error(409, 'SIN_ASIGNACION', 'Asigna primero.')
          if (a.asignado_admin_id !== usuarioDelToken(request)!.usuario_id)
            return error(403, 'NO_ASIGNADO', 'Solo el asignado procesa la alerta.')
          a.estado_ticket = tipo === 'iniciar' ? 'en_proceso' : 'resuelto'
          a.notas_mantenimiento = body.nota.trim()
          if (tipo === 'resolver') {
            a.fecha_resolucion = ahora()
            reportes.find((r) => r.reporte_punto_id === a.reporte_punto_id)!.estado_reporte = 'resuelto'
          }
        }
        return HttpResponse.json({ datos: a })
      })),
    http.get(`${API_BASE}/admin/moderacion`, ({ request }) => {
      const denegado = autorizar(request); if (denegado) return denegado
      const estado = new URL(request.url).searchParams.get('estado') ?? 'pendiente'
      if (!['pendiente', 'mantenido', 'oculto'].includes(estado)) return error(422, 'DATOS_INVALIDOS', 'Estado inválido.')
      const conteos = {
        pendientes: comentarios.filter((c) => c.estado_moderacion === 'pendiente').length,
        mantenidos: comentarios.filter((c) => c.estado_moderacion === 'mantenido').length,
        ocultos: comentarios.filter((c) => c.estado_moderacion === 'oculto').length,
      }
      return paginar(comentarios.filter((c) => c.estado_moderacion === estado)
        .sort((a, b) => b.alertas - a.alertas || b.calificacion_punto_id - a.calificacion_punto_id), request, { conteos })
    }),
    ...(['mantener', 'ocultar'] as const).map((tipo) =>
      http.post(`${API_BASE}/admin/moderacion/:id/${tipo}`, async ({ request, params }) => {
        const denegado = autorizar(request); if (denegado) return denegado
        const c = comentarios.find((item) => item.calificacion_punto_id === Number(params.id))
        if (!c) return error(404, 'NO_ENCONTRADO', 'Comentario no encontrado.')
        if (c.estado_moderacion !== 'pendiente') return error(409, 'YA_MODERADO', 'Ya moderado.')
        if (tipo === 'ocultar') {
          const body = await request.json() as Record<string, unknown>
          if (Object.keys(body).some((k) => k !== 'motivo') || typeof body.motivo !== 'string' ||
            !body.motivo.trim() || body.motivo.trim().length > 50)
            return error(422, 'DATOS_INVALIDOS', 'Motivo obligatorio.')
          c.motivo_moderacion = body.motivo.trim()
        }
        c.estado_moderacion = tipo === 'ocultar' ? 'oculto' : 'mantenido'
        c.moderado_por = usuarioDelToken(request)!.usuario_id
        c.moderado_en = ahora()
        return HttpResponse.json({ datos: c })
      })),
  ]
}
