import { http, HttpResponse } from 'msw'
import { API_BASE } from '../config'
import type { UsuarioActual } from '../api/tipos'
import type { EstadoServicio, Evento, FamiliaLogro, MetaComuna, Mision, Servicio } from '../api/modulos'

const misiones: Mision[] = [{
  mision_id: 1, codigo: 'semana_verde', titulo: 'Semana verde', detalle: 'Recicla tres veces',
  metrica: 'escaneos', meta: 3, puntos: 15, bonus: 5, activa: true,
}]
const config = [
  { clave: 'max_misiones_semana', valor: 10 as number | boolean },
  { clave: 'bonus_misiones_habilitado', valor: true as number | boolean },
]
const metas: MetaComuna[] = [{
  comuna: 'Santiago', mes: `${new Intl.DateTimeFormat('sv-SE',
    { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit' }).format(new Date())}-01`,
  objetivo: 100, actual: 35, vecinos: 8,
}]
const familias: FamiliaLogro[] = [{ codigo: 'explorador', nombre: 'Explorador',
  descripcion: 'Reciclajes acumulados', metrica: 'reciclajes',
  niveles: [{ logro_id: 1, umbral_logro: 1, puntos_recompensa: 10 },
    { logro_id: 2, umbral_logro: 5, puntos_recompensa: 25 }] }]
const eventos: Evento[] = [{ evento_reciclaje_id: 1, entidad_administradora_id: 1,
  punto_reciclaje_id: null, nombre_evento: 'Jornada verde', descripcion: 'Recicla con tu comunidad',
  lugar: 'Plaza central', fecha_inicio: '2027-02-01T12:00:00.000Z',
  fecha_fin: '2027-02-01T15:00:00.000Z', cupos: 20, puntos_bonificacion: 10, inscritos: 1,
  usuarios_inscritos: [{ usuario_id: 4, fecha_inscripcion: '2027-01-01T10:00:00.000Z' }] }]
const servicios: Servicio[] = [{ servicio_tercero_id: 1, usuario_id: 4,
  nombre: 'Retiro verde', contacto: 'retiro@verde.cl', descripcion: 'Recogemos papel',
  comunas: ['Santiago'], materiales: ['papel'], retira_a_domicilio: true, horario: null,
  estado: 'pendiente', motivo_rechazo: null }]
const fallo = (status: number, codigo: string, mensaje: string) =>
  HttpResponse.json({ error: { codigo, mensaje, detalles: null } }, { status })
const ok = (datos: unknown, status = 200) => HttpResponse.json({ datos }, { status })
const cuerpo = (r: Request) => r.json().catch(() => ({})) as Promise<Record<string, unknown>>
function paginar<T>(datos: T[], request: Request) {
  const q = new URL(request.url).searchParams
  const pagina = Math.max(1, Number(q.get('pagina') || 1))
  const por_pagina = Math.min(100, Math.max(1, Number(q.get('por_pagina') || 20)))
  return HttpResponse.json({ datos: datos.slice((pagina - 1) * por_pagina, pagina * por_pagina),
    paginacion: { pagina, por_pagina, total: datos.length } })
}
const buscar = <T extends object>(datos: T[], clave: keyof T, id: string | undefined) =>
  datos.find((v) => v[clave] === Number(id))
export function crearHandlersModulos(usuarioDelToken: (request: Request) => UsuarioActual | null) {
  function acceso(request: Request) {
    const u = usuarioDelToken(request)
    if (!u) return fallo(401, 'NO_AUTENTICADO', 'Sesión inválida.')
    if (!u.roles.includes('super_admin')) return fallo(403, 'PROHIBIDO', 'Solo administración de plataforma.')
    return null
  }
  const b = '/admin/gamificacion'
  return [
    http.get(`${API_BASE}${b}/config`, ({ request }) => acceso(request) ?? ok(config)),
    http.patch(`${API_BASE}${b}/config/:clave`, async ({ request, params }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const ajuste = config.find((v) => v.clave === params.clave)
      if (!ajuste) return fallo(422, 'DATOS_INVALIDOS', 'Ajuste desconocido.')
      const d = await cuerpo(request)
      if (Object.keys(d).some((k) => k !== 'valor') ||
        (ajuste.clave === 'max_misiones_semana'
          ? !Number.isInteger(d.valor) || Number(d.valor) < 1 || Number(d.valor) > 50
          : typeof d.valor !== 'boolean'))
        return fallo(422, 'DATOS_INVALIDOS', 'Valor inválido.')
      ajuste.valor = d.valor as number | boolean
      return ok(ajuste)
    }),
    http.get(`${API_BASE}${b}/misiones`, ({ request }) =>
      acceso(request) ?? ok(misiones)),
    http.post(`${API_BASE}${b}/misiones`, async ({ request }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const d = await cuerpo(request)
      if (!d.codigo || misiones.some((m) => m.codigo === d.codigo)) return fallo(409, 'MISION_DUPLICADA', 'Código repetido.')
      const m = { ...d, mision_id: Math.max(0, ...misiones.map((x) => x.mision_id)) + 1 } as unknown as Mision
      misiones.push(m); return ok(m, 201)
    }),
    http.patch(`${API_BASE}${b}/misiones/:id`, async ({ request, params }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const m = buscar(misiones, 'mision_id', String(params.id))
      if (!m) return fallo(404, 'NO_ENCONTRADO', 'Misión no encontrada.')
      Object.assign(m, await cuerpo(request)); return ok(m)
    }),
    http.get(`${API_BASE}${b}/metas`, ({ request }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const mes = new URL(request.url).searchParams.get('mes')
      return ok(metas.filter((m) => !mes || m.mes === mes))
    }),
    http.post(`${API_BASE}${b}/metas`, async ({ request }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const d = await cuerpo(request) as unknown as MetaComuna
      if (metas.some((m) => m.comuna === d.comuna && m.mes === d.mes))
        return fallo(409, 'META_DUPLICADA', 'Meta repetida.')
      const nueva = { ...d, actual: 0, vecinos: 0 }
      metas.push(nueva); return ok(nueva, 201)
    }),
    http.patch(`${API_BASE}${b}/metas`, async ({ request }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const d = await cuerpo(request) as unknown as MetaComuna
      const m = metas.find((v) => v.comuna === d.comuna && v.mes === d.mes)
      if (!m) return fallo(404, 'NO_ENCONTRADO', 'Meta no encontrada.')
      m.objetivo = d.objetivo; return ok(m)
    }),
    http.get(`${API_BASE}${b}/logros`, ({ request }) => acceso(request) ?? ok(familias)),
    http.post(`${API_BASE}${b}/logros`, async ({ request }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const d = await cuerpo(request) as unknown as FamiliaLogro
      if (familias.some((f) => f.codigo === d.codigo)) return fallo(409, 'FAMILIA_DUPLICADA', 'Código repetido.')
      const id = Math.max(0, ...familias.flatMap((f) => f.niveles.map((n) => n.logro_id))) + 1
      const f = { ...d, niveles: d.niveles.map((n) => ({ ...n, logro_id: id })) }
      familias.push(f); return ok(f.niveles, 201)
    }),
    http.patch(`${API_BASE}${b}/logros/:codigo`, async ({ request, params }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const f = familias.find((v) => v.codigo === params.codigo)
      if (!f) return fallo(404, 'NO_ENCONTRADO', 'Familia no encontrada.')
      Object.assign(f, await cuerpo(request)); return ok(f.niveles)
    }),
    http.post(`${API_BASE}${b}/logros/:codigo/niveles`, async ({ request, params }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const f = familias.find((v) => v.codigo === params.codigo)
      if (!f) return fallo(404, 'NO_ENCONTRADO', 'Familia no encontrada.')
      const d = await cuerpo(request)
      if (f.niveles.length >= 5 || Number(d.umbral_logro) <= f.niveles.at(-1)!.umbral_logro)
        return fallo(409, 'NIVEL_INVALIDO', 'La meta debe crecer y no superar cinco niveles.')
      const n = { logro_id: Math.max(0, ...familias.flatMap((v) => v.niveles.map((x) => x.logro_id))) + 1,
        umbral_logro: Number(d.umbral_logro), puntos_recompensa: Number(d.puntos_recompensa) }
      f.niveles.push(n); return ok(n, 201)
    }),
    http.patch(`${API_BASE}${b}/logros/:codigo/niveles/:id`, async ({ request, params }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const f = familias.find((v) => v.codigo === params.codigo)
      const i = f?.niveles.findIndex((n) => n.logro_id === Number(params.id)) ?? -1
      if (!f || i < 0) return fallo(404, 'NO_ENCONTRADO', 'Nivel no encontrado.')
      const d = await cuerpo(request)
      const meta = Number(d.umbral_logro ?? f.niveles[i].umbral_logro)
      if ((i > 0 && meta <= f.niveles[i - 1].umbral_logro) ||
        (i < f.niveles.length - 1 && meta >= f.niveles[i + 1].umbral_logro))
        return fallo(409, 'NIVEL_INVALIDO', 'Orden de metas inválido.')
      Object.assign(f.niveles[i], d); return ok(f.niveles[i])
    }),
    http.get(`${API_BASE}/admin/eventos`, ({ request }) => acceso(request) ?? paginar(eventos, request)),
    http.get(`${API_BASE}/admin/eventos/:id`, ({ request, params }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const e = buscar(eventos, 'evento_reciclaje_id', String(params.id))
      return e ? ok(e) : fallo(404, 'NO_ENCONTRADO', 'Evento no encontrado.')
    }),
    http.post(`${API_BASE}/admin/eventos`, async ({ request }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const d = await cuerpo(request)
      const e = { ...d, evento_reciclaje_id: Math.max(0, ...eventos.map((v) => v.evento_reciclaje_id)) + 1,
        inscritos: 0, usuarios_inscritos: [] } as unknown as Evento
      eventos.push(e); return ok(e, 201)
    }),
    http.patch(`${API_BASE}/admin/eventos/:id`, async ({ request, params }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const e = buscar(eventos, 'evento_reciclaje_id', String(params.id))
      if (!e) return fallo(404, 'NO_ENCONTRADO', 'Evento no encontrado.')
      const d = await cuerpo(request)
      if (d.cupos !== null && d.cupos !== undefined && Number(d.cupos) < e.inscritos)
        return fallo(409, 'CUPOS_INSUFICIENTES', 'Cupos menores a inscritos.')
      Object.assign(e, d); return ok(e)
    }),
    http.delete(`${API_BASE}/admin/eventos/:id`, ({ request, params }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const i = eventos.findIndex((v) => v.evento_reciclaje_id === Number(params.id))
      if (i < 0) return fallo(404, 'NO_ENCONTRADO', 'Evento no encontrado.')
      if (eventos[i].inscritos) return fallo(409, 'EVENTO_CON_INSCRITOS', 'Hay inscritos.')
      return ok(eventos.splice(i, 1)[0])
    }),
    http.get(`${API_BASE}/admin/servicios`, ({ request }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const estado = new URL(request.url).searchParams.get('estado')
      return paginar(servicios.filter((s) => !estado || s.estado === estado), request)
    }),
    http.get(`${API_BASE}/admin/servicios/:id`, ({ request, params }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const s = buscar(servicios, 'servicio_tercero_id', String(params.id))
      return s ? ok(s) : fallo(404, 'NO_ENCONTRADO', 'Servicio no encontrado.')
    }),
    http.post(`${API_BASE}/admin/servicios`, async ({ request }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const d = await cuerpo(request)
      const s = { ...d, servicio_tercero_id: Math.max(0, ...servicios.map((v) => v.servicio_tercero_id)) + 1,
        usuario_id: null, estado: 'activo', motivo_rechazo: null } as unknown as Servicio
      servicios.push(s); return ok(s, 201)
    }),
    http.patch(`${API_BASE}/admin/servicios/:id`, async ({ request, params }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const s = buscar(servicios, 'servicio_tercero_id', String(params.id))
      if (!s) return fallo(404, 'NO_ENCONTRADO', 'Servicio no encontrado.')
      Object.assign(s, await cuerpo(request)); return ok(s)
    }),
    http.post(`${API_BASE}/admin/servicios/:id/:accion`, async ({ request, params }) => {
      const denegado = acceso(request); if (denegado) return denegado
      const s = buscar(servicios, 'servicio_tercero_id', String(params.id))
      if (!s) return fallo(404, 'NO_ENCONTRADO', 'Servicio no encontrado.')
      const transiciones: Record<string, [EstadoServicio, EstadoServicio]> = {
        aprobar: ['pendiente', 'activo'], rechazar: ['pendiente', 'rechazado'],
        desactivar: ['activo', 'inactivo'], reactivar: ['inactivo', 'activo'],
      }
      const t = transiciones[String(params.accion)]
      if (!t || s.estado !== t[0]) return fallo(409, 'ESTADO_INVALIDO', 'Transición inválida.')
      if (params.accion === 'rechazar') {
        const d = await cuerpo(request)
        if (!String(d.motivo ?? '').trim()) return fallo(422, 'DATOS_INVALIDOS', 'Motivo obligatorio.')
        s.motivo_rechazo = String(d.motivo).trim()
      } else s.motivo_rechazo = null
      s.estado = t[1]; return ok(s)
    }),
  ]
}
