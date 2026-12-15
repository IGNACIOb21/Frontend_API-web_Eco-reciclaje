import { http, HttpResponse } from 'msw'
import { API_BASE } from '../config'
import type { Beneficio, Canje, DatosBeneficio } from '../api/beneficios'
import { ESTADOS_CANJE, type UsuarioActual } from '../api/tipos'
import { ENTIDADES } from './datos'

const BENEFICIOS: Beneficio[] = Array.from({ length: 12 }, (_, i) => ({
  canjeo_beneficio_id: i + 1,
  nombre_beneficio: ['Entrada al parque', 'Botella reutilizable', 'Descuento en taller'][i % 3] + ` ${i + 1}`,
  descripcion: 'Beneficio de demostración. Los cambios se reinician al recargar.',
  costo_puntos: 150 + i * 25,
  cantidad_disponible: i % 3 === 0 ? null : 20,
  entidad_administradora_id: ENTIDADES[0].entidad_administradora_id,
  entidad_nombre: ENTIDADES[0].nombre,
  activo: i !== 11, imagen_url: null, vigencia_inicio: null, vigencia_fin: null,
}))

const CANJES: Canje[] = Array.from({ length: 22 }, (_, i) => ({
  canjeo_id: i + 1, usuario_id: 4, canjeo_beneficio_id: i % 12 + 1,
  nombre_beneficio: BENEFICIOS[i % 12].nombre_beneficio,
  estado_canje: i < 2 ? 'pendiente' : ESTADOS_CANJE[i % ESTADOS_CANJE.length],
  fecha: new Date(Date.UTC(2026, 11, 1, 12, i)).toISOString(),
  codigo_canje: `C${String(i + 1).padStart(7, '0')}`,
  fecha_validacion: i % 5 === 2 ? '2026-12-02T15:00:00.000Z' : null,
  validado_por: i >= 2 && i % 5 >= 2 ? 1 : null,
  motivo_cancelacion: i % 5 === 3 ? 'Cancelación de demostración' : null,
}))
// Simula el cargo histórico. Nunca se recalcula con el precio que se edite después.
const CARGOS = new Map(CANJES.map((c) => [c.canjeo_id, 100 + c.canjeo_id]))
const REEMBOLSADOS = new Set(CANJES.filter((c) => c.estado_canje === 'cancelado').map((c) => c.canjeo_id))
const error = (status: number, codigo: string, mensaje: string) =>
  HttpResponse.json({ error: { codigo, mensaje, detalles: null } }, { status })
const campos = ['nombre_beneficio', 'descripcion', 'costo_puntos', 'cantidad_disponible',
  'entidad_administradora_id', 'imagen_url', 'vigencia_inicio', 'vigencia_fin']

function validarBeneficio(datos: DatosBeneficio) {
  if (typeof datos.nombre_beneficio !== 'string' || !datos.nombre_beneficio.trim() || datos.nombre_beneficio.length > 100 ||
    !Number.isInteger(datos.costo_puntos) || datos.costo_puntos < 1 || datos.costo_puntos > 2147483647 ||
    (datos.cantidad_disponible !== null && (!Number.isInteger(datos.cantidad_disponible) ||
      datos.cantidad_disponible < 0 || datos.cantidad_disponible > 2147483647)) ||
    !ENTIDADES.some((e) => e.entidad_administradora_id === datos.entidad_administradora_id)) return false
  if (datos.descripcion !== null && (typeof datos.descripcion !== 'string' || datos.descripcion.length > 5000)) return false
  if (datos.imagen_url !== null) {
    if (typeof datos.imagen_url !== 'string' || datos.imagen_url.length > 2048) return false
    try { if (!['http:', 'https:'].includes(new URL(datos.imagen_url).protocol)) return false } catch { return false }
  }
  for (const fecha of [datos.vigencia_inicio, datos.vigencia_fin]) {
    if (fecha !== null && (typeof fecha !== 'string' || !/(Z|[+-]\d\d:\d\d)$/.test(fecha) || !Number.isFinite(Date.parse(fecha)))) return false
  }
  return !datos.vigencia_inicio || !datos.vigencia_fin || Date.parse(datos.vigencia_fin) >= Date.parse(datos.vigencia_inicio)
}

function paginar<T>(datos: T[], request: Request) {
  const params = new URL(request.url).searchParams
  const pagina = Number(params.get('pagina') ?? 1)
  const por_pagina = Number(params.get('por_pagina') ?? 20)
  if (!Number.isInteger(pagina) || pagina < 1 || pagina > 10000 ||
    !Number.isInteger(por_pagina) || por_pagina < 1 || por_pagina > 100) {
    return error(422, 'DATOS_INVALIDOS', 'Paginación inválida.')
  }
  return HttpResponse.json({
    datos: datos.slice((pagina - 1) * por_pagina, pagina * por_pagina),
    paginacion: { pagina, por_pagina, total: datos.length },
  })
}

export function crearHandlersBeneficios(usuarioDelToken: (request: Request) => UsuarioActual | null) {
  function autorizar(request: Request) {
    const usuario = usuarioDelToken(request)
    if (!usuario) return error(401, 'NO_AUTENTICADO', 'Sesión no válida.')
    if (!usuario.roles.some((r) => ['administrador', 'super_admin'].includes(r))) {
      return error(403, 'PROHIBIDO', 'No tienes permiso para gestionar beneficios y canjes.')
    }
    return null
  }
  const detalle = (canje: Canje) => {
    const beneficio = BENEFICIOS.find((b) => b.canjeo_beneficio_id === canje.canjeo_beneficio_id)!
    return { ...canje, nombre_beneficio: beneficio.nombre_beneficio,
      costo_puntos: beneficio.costo_puntos, entidad_administradora_id: beneficio.entidad_administradora_id }
  }
  return [
    http.get(`${API_BASE}/admin/beneficios`, ({ request }) =>
      autorizar(request) ?? paginar([...BENEFICIOS].sort((a, b) => b.canjeo_beneficio_id - a.canjeo_beneficio_id), request)),
    http.post(`${API_BASE}/admin/beneficios`, async ({ request }) => {
      const sinPermiso = autorizar(request)
      if (sinPermiso) return sinPermiso
      const cuerpo = await request.json() as Record<string, unknown> | null
      if (!cuerpo || Object.keys(cuerpo).some((k) => !campos.includes(k))) return error(422, 'DATOS_INVALIDOS', 'Campos inválidos.')
      const datos = { descripcion: null, cantidad_disponible: null, imagen_url: null,
        vigencia_inicio: null, vigencia_fin: null, ...cuerpo } as DatosBeneficio
      if (!validarBeneficio(datos)) return error(422, 'DATOS_INVALIDOS', 'Revisa los datos del beneficio.')
      const beneficio: Beneficio = { ...datos, activo: true,
        canjeo_beneficio_id: Math.max(0, ...BENEFICIOS.map((b) => b.canjeo_beneficio_id)) + 1,
        entidad_nombre: ENTIDADES.find((e) => e.entidad_administradora_id === datos.entidad_administradora_id)!.nombre }
      BENEFICIOS.push(beneficio)
      return HttpResponse.json({ datos: beneficio }, { status: 201 })
    }),
    http.patch(`${API_BASE}/admin/beneficios/:id`, async ({ request, params }) => {
      const sinPermiso = autorizar(request)
      if (sinPermiso) return sinPermiso
      const cuerpo = await request.json() as Record<string, unknown> | null
      if (!cuerpo || !Object.keys(cuerpo).length || Object.keys(cuerpo).some((k) => !campos.includes(k))) {
        return error(422, 'DATOS_INVALIDOS', 'Indica campos editables.')
      }
      const beneficio = BENEFICIOS.find((b) => b.canjeo_beneficio_id === Number(params.id))
      if (!beneficio) return error(404, 'NO_ENCONTRADO', 'Beneficio no encontrado.')
      const datos = { ...beneficio, ...cuerpo }
      if (!validarBeneficio(datos)) return error(422, 'DATOS_INVALIDOS', 'Revisa los datos y la vigencia.')
      Object.assign(beneficio, datos, {
        entidad_nombre: ENTIDADES.find((e) => e.entidad_administradora_id === datos.entidad_administradora_id)!.nombre,
      })
      return HttpResponse.json({ datos: beneficio })
    }),
    ...(['desactivar', 'reactivar'] as const).map((accion) =>
      http.post(`${API_BASE}/admin/beneficios/:id/${accion}`, ({ request, params }) => {
        const sinPermiso = autorizar(request)
        if (sinPermiso) return sinPermiso
        const beneficio = BENEFICIOS.find((b) => b.canjeo_beneficio_id === Number(params.id))
        if (!beneficio) return error(404, 'NO_ENCONTRADO', 'Beneficio no encontrado.')
        const activo = accion === 'reactivar'
        if (beneficio.activo === activo) return error(409, 'ESTADO_SIN_CAMBIOS', 'El beneficio ya tiene ese estado.')
        beneficio.activo = activo
        return HttpResponse.json({ datos: beneficio })
      })),
    http.get(`${API_BASE}/admin/canjes`, ({ request }) => {
      const sinPermiso = autorizar(request)
      if (sinPermiso) return sinPermiso
      const estado = new URL(request.url).searchParams.get('estado')
      if (estado && !(ESTADOS_CANJE as readonly string[]).includes(estado)) return error(422, 'DATOS_INVALIDOS', 'Estado inválido.')
      return paginar(CANJES.filter((c) => !estado || c.estado_canje === estado)
        .sort((a, b) => b.canjeo_id - a.canjeo_id).map(detalle), request)
    }),
    http.get(`${API_BASE}/admin/canjes/:id`, ({ request, params }) => {
      const sinPermiso = autorizar(request)
      if (sinPermiso) return sinPermiso
      const canje = CANJES.find((c) => c.canjeo_id === Number(params.id))
      return canje ? HttpResponse.json({ datos: detalle(canje) }) : error(404, 'NO_ENCONTRADO', 'Canje no encontrado.')
    }),
    ...(['validar', 'cancelar'] as const).map((accion) =>
      http.post(`${API_BASE}/admin/canjes/:id/${accion}`, async ({ request, params }) => {
        const sinPermiso = autorizar(request)
        if (sinPermiso) return sinPermiso
        const cuerpo = await request.json() as Record<string, unknown> | null
        const campo = accion === 'validar' ? 'codigo' : 'motivo'
        const valor = cuerpo?.[campo]
        if (!cuerpo || Object.keys(cuerpo).some((k) => k !== campo) ||
          typeof valor !== 'string' || !valor.trim() || valor.trim().length > (accion === 'validar' ? 12 : 1000)) {
          return error(422, 'DATOS_INVALIDOS', 'Revisa el código o motivo.')
        }
        const canje = CANJES.find((c) => c.canjeo_id === Number(params.id))
        if (!canje) return error(404, 'NO_ENCONTRADO', 'Canje no encontrado.')
        if (accion === 'validar' && valor.trim().toUpperCase() !== canje.codigo_canje) {
          return error(422, 'CODIGO_INCORRECTO', 'El código no corresponde a este canje.')
        }
        if (!['pendiente', 'aprobado'].includes(canje.estado_canje ?? '')) {
          return error(409, accion === 'validar' ? 'CANJE_NO_VALIDO' : 'CANJE_NO_CANCELABLE', 'El canje ya fue procesado.')
        }
        if (accion === 'validar') {
          canje.validado_por = usuarioDelToken(request)!.usuario_id
          canje.estado_canje = 'entregado'
          canje.fecha_validacion = new Date().toISOString()
          return HttpResponse.json({ datos: detalle(canje) })
        }
        if (REEMBOLSADOS.has(canje.canjeo_id)) return error(409, 'CANJE_YA_REEMBOLSADO', 'Ya existe una devolución.')
        canje.validado_por = usuarioDelToken(request)!.usuario_id
        canje.estado_canje = 'cancelado'
        canje.motivo_cancelacion = valor.trim()
        REEMBOLSADOS.add(canje.canjeo_id)
        return HttpResponse.json({ datos: { ...detalle(canje), puntos_devueltos: CARGOS.get(canje.canjeo_id) ?? 0 } })
      })),
  ]
}
