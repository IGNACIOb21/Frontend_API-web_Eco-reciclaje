// Simulador (MSW) de reglas y niveles (F3-07), depósitos (F3-08) y estadísticas (F3-18).
// Imita el contrato de la API real para revisar las pantallas sin base de datos. Los cálculos son aproximados.
import { http, HttpResponse, delay } from 'msw'
import { API_BASE } from '../config'
import type { Deposito, Nivel, Regla } from '../api/tipos'
import { CATEGORIAS, ENTIDADES, PUNTOS, USUARIOS } from './datos'

const errorApi = (estado: number, codigo: string, mensaje: string, detalles?: unknown) =>
  HttpResponse.json({ error: { codigo, mensaje, detalles } }, { status: estado })

const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date())
const sumar = (f: string, n: number) => { const d = new Date(`${f}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }

function admin(request: Request) {
  const [tipo, id, vence] = (request.headers.get('Authorization') ?? '').replace('Bearer ', '').split('.')
  if (tipo !== 'acceso' || Number(vence) < Date.now()) return errorApi(401, 'NO_AUTENTICADO', 'Falta iniciar sesión o la sesión venció')
  const u = USUARIOS.find((x) => x.usuario_id === Number(id))
  if (!u?.roles.includes('administrador')) return errorApi(403, 'PROHIBIDO', 'No tienes permiso para esto')
  return null
}

// ---------- Datos ----------
let siguienteRegla = 1
const reglas: Omit<Regla, 'vigente' | 'nombre_categoria' | 'nombre_entidad' | 'depositos'>[] = []
const nuevaRegla = (categoria: number, entidad: number | null, puntos: number, inicio: string, fin: string | null = null, reemplaza: number | null = null) =>
  reglas.push({ regla_puntuacion_id: siguienteRegla++, categoria_residuo_id: categoria, entidad_administradora_id: entidad, puntos_unitarios: puntos, fecha_inicio_vigencia: inicio, fecha_fin_vigencia: fin, activa: true, reemplaza_a: reemplaza })
CATEGORIAS.forEach((c, i) => nuevaRegla(c.categoria_residuo_id, null, [10, 8, 6, 12, 15][i] ?? 5, '2026-01-01'))
nuevaRegla(1, 1, 14, '2026-01-01')
nuevaRegla(3, 2, 9, sumar(hoy(), 10))

const niveles: Nivel[] = [
  { nivel_id: 1, nombre: 'Novato', puntos_minimos: 0, descripcion: 'Recién empieza a reciclar' },
  { nivel_id: 2, nombre: 'Aprendiz', puntos_minimos: 200, descripcion: 'Recicla con frecuencia' },
  { nivel_id: 3, nombre: 'Pro', puntos_minimos: 600, descripcion: 'Recicla de forma constante' },
  { nivel_id: 4, nombre: 'Experto', puntos_minimos: 1500, descripcion: 'Referente de su comunidad' },
  { nivel_id: 5, nombre: 'Maestro', puntos_minimos: 3000, descripcion: 'Máximo nivel' },
]

const NOMBRES = ['ana.rojas', 'beto99', 'carla_m', 'diego.p', 'eli_recicla', 'fran.t']
let semilla = 7
const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647)
const depositos: Deposito[] = Array.from({ length: 140 }, (_, i) => {
  const punto = PUNTOS[Math.floor(azar() * PUNTOS.length)]!
  const cat = CATEGORIAS[Math.floor(azar() * 4)]!
  const usuario = Math.floor(azar() * NOMBRES.length)
  const cantidad = azar() < 0.05 ? 40 + Math.floor(azar() * 30) : 1 + Math.floor(azar() * 6)
  const fecha = new Date(Date.now() - Math.floor(azar() * 45 * 86400000))
  const estado = i < 18 ? 'en_revision' : azar() < 0.1 ? 'rechazado' : 'aprobado'
  const lejos = azar() < 0.15
  const senales: Deposito['senales'] = []
  if (lejos) senales.push('distancia')
  if (cantidad > 20) senales.push('cantidad_atipica')
  if (i % 9 === 0) senales.push('foto_duplicada')
  if (usuario === 1 && i < 18) senales.push('frecuencia')
  return {
    reciclaje_id: 1000 + i, usuario_id: 100 + usuario, nombre_usuario: NOMBRES[usuario]!,
    punto_reciclaje_id: punto.punto_reciclaje_id, nombre_punto: punto.nombre,
    categoria_residuo_id: cat.categoria_residuo_id, nombre_categoria: cat.nombre,
    cantidad_articulos: cantidad, peso_kg: Math.round(cantidad * (0.2 + azar() * 0.5) * 10) / 10, puntos_obtenidos: cantidad * 10,
    fecha_reciclaje: fecha.toISOString(), estado_validacion: estado, motivo_rechazo: estado === 'rechazado' ? 'Foto repetida' : null,
    revisado_por: estado === 'aprobado' || estado === 'rechazado' ? 1 : null, revisado_por_nombre: estado === 'aprobado' || estado === 'rechazado' ? 'admin' : null,
    revisado_en: estado === 'aprobado' || estado === 'rechazado' ? fecha.toISOString() : null,
    tiene_foto: i % 4 !== 3, distancia_m: lejos ? 350 + Math.floor(azar() * 2000) : Math.floor(azar() * 80),
    depositos_24h: usuario === 1 && i < 18 ? 14 : 1 + Math.floor(azar() * 4), fotos_repetidas: i % 9 === 0 ? 1 : 0, mediana_categoria: 3, senales,
  }
})

const conNombres = (r: (typeof reglas)[number]): Regla => {
  const h = hoy()
  return {
    ...r,
    nombre_categoria: CATEGORIAS.find((c) => c.categoria_residuo_id === r.categoria_residuo_id)?.nombre ?? '?',
    nombre_entidad: ENTIDADES.find((e) => e.entidad_administradora_id === r.entidad_administradora_id)?.nombre ?? null,
    vigente: r.activa && r.fecha_inicio_vigencia <= h && (!r.fecha_fin_vigencia || r.fecha_fin_vigencia >= h),
    depositos: r.fecha_inicio_vigencia <= h ? 12 : 0,
  }
}
const cruza = (a: { i: string; f: string | null }, b: { i: string; f: string | null }) => a.i <= (b.f ?? '9999') && b.i <= (a.f ?? '9999')
const traslape = (cat: number, ent: number | null, i: string, f: string | null, excluir: number[]) =>
  reglas.filter((x) => x.activa && !excluir.includes(x.regla_puntuacion_id) && x.categoria_residuo_id === cat && x.entidad_administradora_id === ent && cruza({ i: x.fecha_inicio_vigencia, f: x.fecha_fin_vigencia }, { i, f }))
const error409 = (t: typeof reglas) =>
  errorApi(409, 'REGLA_TRASLAPADA', `Ya hay una regla activa para esa categoría y entidad en esas fechas: ${t.map((x) => `Regla ${x.regla_puntuacion_id}`).join(', ')}`, { traslapa_con: t.map((x) => String(x.regla_puntuacion_id)) })

function vigenteEn(cat: number, ent: number | null, fecha: string) {
  const ok = (r: (typeof reglas)[number]) => r.activa && r.categoria_residuo_id === cat && r.fecha_inicio_vigencia <= fecha && (!r.fecha_fin_vigencia || r.fecha_fin_vigencia >= fecha)
  return reglas.find((r) => ok(r) && ent !== null && r.entidad_administradora_id === ent) ?? reglas.find((r) => ok(r) && r.entidad_administradora_id === null) ?? null
}

const fechaLocal = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date(iso))
function truncar(f: string, agrupar: string) {
  const d = new Date(`${f}T00:00:00Z`)
  if (agrupar === 'semana') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  if (agrupar === 'mes') d.setUTCDate(1)
  return d.toISOString().slice(0, 10)
}
function periodo(url: URL) {
  const hasta = url.searchParams.get('hasta') ?? hoy()
  return { desde: url.searchParams.get('desde') ?? sumar(hasta, -29), hasta, entidad: url.searchParams.get('entidad_administradora_id'), agrupar: url.searchParams.get('agrupar') ?? 'dia' }
}
const entidadDePunto = (id: number | null) => PUNTOS.find((p) => p.punto_reciclaje_id === id)?.entidad_administradora_id ?? null
const depositosDe = (p: ReturnType<typeof periodo>) => depositos.filter((d) => {
  const f = fechaLocal(d.fecha_reciclaje)
  return d.estado_validacion !== 'rechazado' && f >= p.desde && f <= p.hasta && (!p.entidad || entidadDePunto(d.punto_reciclaje_id) === Number(p.entidad))
})

export const handlersPanel = [
  // ---------- Reglas y niveles ----------
  http.get(`${API_BASE}/admin/reglas/vista-previa`, ({ request }) => {
    const no = admin(request); if (no) return no
    const p = new URL(request.url).searchParams
    const cat = Number(p.get('categoria_residuo_id'))
    const ent = p.get('entidad_administradora_id') ? Number(p.get('entidad_administradora_id')) : null
    const cantidad = Number(p.get('cantidad') ?? 1)
    const fecha = p.get('fecha') ?? hoy()
    const r = vigenteEn(cat, ent, fecha)
    return HttpResponse.json({ datos: { fecha, cantidad, regla: r ? conNombres(r) : null, usa_regla_general: !!r && r.entidad_administradora_id === null && ent !== null, puntos: r ? Math.floor(r.puntos_unitarios * cantidad) : 0 } })
  }),
  http.get(`${API_BASE}/admin/reglas`, async ({ request }) => {
    await delay(200)
    const no = admin(request); if (no) return no
    const p = new URL(request.url).searchParams
    let lista = reglas.map(conNombres)
    if (p.get('categoria_residuo_id')) lista = lista.filter((r) => r.categoria_residuo_id === Number(p.get('categoria_residuo_id')))
    const e = p.get('entidad_administradora_id')
    if (e === 'general') lista = lista.filter((r) => r.entidad_administradora_id === null)
    else if (e) lista = lista.filter((r) => r.entidad_administradora_id === Number(e))
    if (p.get('activa')) lista = lista.filter((r) => String(r.activa) === p.get('activa'))
    lista.sort((a, b) => a.nombre_categoria.localeCompare(b.nombre_categoria, 'es') || (a.nombre_entidad ?? '').localeCompare(b.nombre_entidad ?? '', 'es') || b.fecha_inicio_vigencia.localeCompare(a.fecha_inicio_vigencia))
    return HttpResponse.json({ datos: lista, paginacion: { pagina: 1, por_pagina: 100, total: lista.length } })
  }),
  http.post(`${API_BASE}/admin/reglas`, async ({ request }) => {
    const no = admin(request); if (no) return no
    const b = (await request.json()) as { categoria_residuo_id: number; entidad_administradora_id: number | null; puntos_unitarios: number; fecha_inicio_vigencia?: string; fecha_fin_vigencia: string | null }
    const inicio = b.fecha_inicio_vigencia ?? hoy()
    if (inicio < hoy()) return errorApi(422, 'VIGENCIA_EN_EL_PASADO', 'La vigencia no puede empezar en el pasado')
    const t = traslape(b.categoria_residuo_id, b.entidad_administradora_id, inicio, b.fecha_fin_vigencia, [])
    if (t.length) return error409(t)
    nuevaRegla(b.categoria_residuo_id, b.entidad_administradora_id, b.puntos_unitarios, inicio, b.fecha_fin_vigencia)
    return HttpResponse.json({ datos: conNombres(reglas.at(-1)!) }, { status: 201 })
  }),
  http.patch(`${API_BASE}/admin/reglas/:id`, async ({ request, params }) => {
    const no = admin(request); if (no) return no
    const r = reglas.find((x) => x.regla_puntuacion_id === Number(params.id))
    if (!r) return errorApi(404, 'NO_ENCONTRADO', 'Regla no encontrada')
    const b = (await request.json()) as { puntos_unitarios?: number; fecha_inicio_vigencia?: string; fecha_fin_vigencia?: string | null }
    const h = hoy()
    const fin = b.fecha_fin_vigencia !== undefined ? b.fecha_fin_vigencia : r.fecha_fin_vigencia
    if (r.fecha_inicio_vigencia <= h && b.puntos_unitarios !== undefined && b.puntos_unitarios !== r.puntos_unitarios) {
      const t = traslape(r.categoria_residuo_id, r.entidad_administradora_id, h, fin, [r.regla_puntuacion_id])
      if (t.length) return error409(t)
      if (r.fecha_inicio_vigencia < h) r.fecha_fin_vigencia = sumar(h, -1); else r.activa = false
      nuevaRegla(r.categoria_residuo_id, r.entidad_administradora_id, b.puntos_unitarios, h, fin, r.regla_puntuacion_id)
      return HttpResponse.json({ datos: conNombres(reglas.at(-1)!), versionada: true })
    }
    const inicio = r.fecha_inicio_vigencia <= h ? r.fecha_inicio_vigencia : b.fecha_inicio_vigencia ?? r.fecha_inicio_vigencia
    const t = traslape(r.categoria_residuo_id, r.entidad_administradora_id, inicio, fin, [r.regla_puntuacion_id])
    if (t.length) return error409(t)
    Object.assign(r, { puntos_unitarios: b.puntos_unitarios ?? r.puntos_unitarios, fecha_inicio_vigencia: inicio, fecha_fin_vigencia: fin })
    return HttpResponse.json({ datos: conNombres(r), versionada: false })
  }),
  http.post(`${API_BASE}/admin/reglas/:id/:accion`, ({ request, params }) => {
    const no = admin(request); if (no) return no
    const r = reglas.find((x) => x.regla_puntuacion_id === Number(params.id))
    if (!r) return errorApi(404, 'NO_ENCONTRADO', 'Regla no encontrada')
    const activar = params.accion === 'reactivar'
    if (r.activa === activar) return errorApi(409, activar ? 'REGLA_YA_ACTIVA' : 'REGLA_YA_DESACTIVADA', activar ? 'La regla ya está activa' : 'La regla ya está desactivada')
    if (activar) { const t = traslape(r.categoria_residuo_id, r.entidad_administradora_id, r.fecha_inicio_vigencia, r.fecha_fin_vigencia, [r.regla_puntuacion_id]); if (t.length) return error409(t) }
    r.activa = activar
    return HttpResponse.json({ datos: conNombres(r) })
  }),
  http.get(`${API_BASE}/admin/niveles`, ({ request }) => admin(request) ?? HttpResponse.json({ datos: [...niveles].sort((a, b) => a.puntos_minimos - b.puntos_minimos) })),
  http.patch(`${API_BASE}/admin/niveles/:id`, async ({ request, params }) => {
    const no = admin(request); if (no) return no
    const n = niveles.find((x) => x.nivel_id === Number(params.id))
    if (!n) return errorApi(404, 'NO_ENCONTRADO', 'Nivel no encontrado')
    const b = (await request.json()) as Partial<Nivel>
    if (b.puntos_minimos !== undefined && niveles.some((x) => x !== n && x.puntos_minimos === b.puntos_minimos)) return errorApi(409, 'NIVEL_DUPLICADO', 'Ya hay otro nivel con esos puntos mínimos')
    Object.assign(n, b)
    return HttpResponse.json({ datos: n })
  }),

  // ---------- Depósitos ----------
  http.get(`${API_BASE}/admin/depositos`, async ({ request }) => {
    await delay(200)
    const no = admin(request); if (no) return no
    const url = new URL(request.url)
    const p = url.searchParams
    const estado = p.get('estado') ?? 'por_revisar'
    let lista = depositos.filter((d) => estado === 'todos' || (estado === 'por_revisar' ? d.estado_validacion === 'en_revision' : d.estado_validacion === estado))
    if (p.get('punto_reciclaje_id')) lista = lista.filter((d) => d.punto_reciclaje_id === Number(p.get('punto_reciclaje_id')))
    if (p.get('usuario_id')) lista = lista.filter((d) => d.usuario_id === Number(p.get('usuario_id')))
    if (p.get('desde')) lista = lista.filter((d) => fechaLocal(d.fecha_reciclaje) >= p.get('desde')!)
    if (p.get('hasta')) lista = lista.filter((d) => fechaLocal(d.fecha_reciclaje) <= p.get('hasta')!)
    if (p.get('con_senales') === 'true') lista = lista.filter((d) => d.senales.length)
    const asc = ['por_revisar', 'en_revision'].includes(estado)
    lista = [...lista].sort((a, b) => (asc ? 1 : -1) * a.fecha_reciclaje.localeCompare(b.fecha_reciclaje))
    const pagina = Number(p.get('pagina') ?? 1), por = Number(p.get('por_pagina') ?? 20)
    return HttpResponse.json({ datos: lista.slice((pagina - 1) * por, pagina * por), paginacion: { pagina, por_pagina: por, total: lista.length }, umbrales: { distancia_maxima_m: 200, frecuencia_maxima_24h: 10, factor_cantidad_atipica: 3 } })
  }),
  http.post(`${API_BASE}/admin/depositos/lote`, async ({ request }) => {
    const no = admin(request); if (no) return no
    const b = (await request.json()) as { ids: number[]; accion: 'aprobar' | 'rechazar'; motivo?: string }
    const resultados = b.ids.map((id) => {
      const d = depositos.find((x) => x.reciclaje_id === id)
      if (!d) return { reciclaje_id: id, ok: false, error: 'NO_ENCONTRADO' }
      if (d.estado_validacion !== 'en_revision') return { reciclaje_id: id, ok: false, error: 'DEPOSITO_YA_REVISADO' }
      Object.assign(d, { estado_validacion: b.accion === 'aprobar' ? 'aprobado' : 'rechazado', motivo_rechazo: b.motivo ?? null, revisado_por: 1, revisado_por_nombre: 'admin', revisado_en: new Date().toISOString() })
      return { reciclaje_id: id, ok: true }
    })
    return HttpResponse.json({ datos: { procesados: resultados.filter((r) => r.ok).length, con_error: resultados.filter((r) => !r.ok).length, resultados } })
  }),
  http.get(`${API_BASE}/admin/depositos/:id`, async ({ request, params }) => {
    await delay(150)
    const no = admin(request); if (no) return no
    const d = depositos.find((x) => x.reciclaje_id === Number(params.id))
    if (!d) return errorApi(404, 'NO_ENCONTRADO', 'Depósito no encontrado')
    const suyos = depositos.filter((x) => x.usuario_id === d.usuario_id).sort((a, b) => b.fecha_reciclaje.localeCompare(a.fecha_reciclaje))
    const color = CATEGORIAS.find((c) => c.categoria_residuo_id === d.categoria_residuo_id)?.codigo_color ?? '#888'
    const foto = d.tiene_foto ? `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="#e9efe9"/><rect x="250" y="110" width="140" height="220" rx="18" fill="${color}"/><text x="320" y="390" font-family="sans-serif" font-size="22" text-anchor="middle" fill="#456">Foto simulada · depósito #${d.reciclaje_id}</text></svg>`)}` : null
    return HttpResponse.json({ datos: {
      ...d, foto_url_firmada: foto,
      historial_usuario: { resumen: {
        total: suyos.length, aprobados: suyos.filter((x) => x.estado_validacion === 'aprobado').length, rechazados: suyos.filter((x) => x.estado_validacion === 'rechazado').length,
        por_revisar: suyos.filter((x) => x.estado_validacion === 'en_revision').length, ultimas_24h: 2, ultimos_7_dias: 5,
        saldo_puntos: suyos.filter((x) => x.estado_validacion !== 'rechazado').reduce((s, x) => s + x.puntos_obtenidos, 0),
      }, datos: suyos.slice(0, 10) },
    } })
  }),
  http.post(`${API_BASE}/admin/depositos/:id/:accion`, async ({ request, params }) => {
    const no = admin(request); if (no) return no
    const d = depositos.find((x) => x.reciclaje_id === Number(params.id))
    if (!d) return errorApi(404, 'NO_ENCONTRADO', 'Depósito no encontrado')
    if (d.estado_validacion !== 'en_revision') return errorApi(409, 'DEPOSITO_YA_REVISADO', `El depósito ya fue revisado (estado: ${d.estado_validacion})`)
    const rechazar = params.accion === 'rechazar'
    const motivo = rechazar ? ((await request.json()) as { motivo?: string }).motivo?.trim() : null
    if (rechazar && (!motivo || motivo.length < 3)) return errorApi(422, 'DATOS_INVALIDOS', 'Hay datos que corregir', { motivo: ['Escribe el motivo (al menos 3 letras)'] })
    Object.assign(d, { estado_validacion: rechazar ? 'rechazado' : 'aprobado', motivo_rechazo: motivo, revisado_por: 1, revisado_por_nombre: 'admin', revisado_en: new Date().toISOString() })
    return HttpResponse.json({ datos: { reciclaje_id: d.reciclaje_id, estado_validacion: d.estado_validacion, ajuste_puntos: rechazar ? -d.puntos_obtenidos : 0, saldo_usuario: 0 } })
  }),

  // ---------- Estadísticas ----------
  http.get(`${API_BASE}/admin/estadisticas/:ruta`, async ({ request, params }) => {
    await delay(250)
    const no = admin(request); if (no) return no
    const url = new URL(request.url)
    if (url.searchParams.get('formato') === 'csv') {
      return new HttpResponse('﻿indicador;valor\r\nsimulado;1\r\n', { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="rebin-${String(params.ruta)}-simulado.csv"` } })
    }
    const p = periodo(url)
    const deps = depositosDe(p)
    const canjeados = Math.round(deps.reduce((s, d) => s + d.puntos_obtenidos, 0) * 0.45)
    if (params.ruta === 'resumen') {
      return HttpResponse.json({
        periodo: { desde: p.desde, hasta: p.hasta, entidad_administradora_id: p.entidad ? Number(p.entidad) : null },
        usuarios_activos: new Set(deps.map((d) => d.usuario_id)).size, cuentas_activas: 128, reciclajes: deps.length,
        articulos: deps.reduce((s, d) => s + d.cantidad_articulos, 0), kilos: Math.round(deps.reduce((s, d) => s + (d.peso_kg ?? 0), 0) * 10) / 10,
        puntos_emitidos: deps.reduce((s, d) => s + d.puntos_obtenidos, 0), puntos_canjeados: canjeados, canjes: Math.round(canjeados / 60),
        reportes_abiertos: 7, tickets_pendientes: 3, depositos_por_revisar: depositos.filter((d) => d.estado_validacion === 'en_revision').length,
      })
    }
    if (params.ruta === 'reciclaje') {
      const m = new Map<string, { periodo: string; categoria_residuo_id: number; nombre_categoria: string; reciclajes: number; articulos: number; kilos: number }>()
      for (const d of deps) {
        const per = truncar(fechaLocal(d.fecha_reciclaje), p.agrupar)
        const k = `${per}|${d.categoria_residuo_id}`
        const f = m.get(k) ?? { periodo: per, categoria_residuo_id: d.categoria_residuo_id, nombre_categoria: d.nombre_categoria, reciclajes: 0, articulos: 0, kilos: 0 }
        f.reciclajes++; f.articulos += d.cantidad_articulos; f.kilos = Math.round((f.kilos + (d.peso_kg ?? 0)) * 10) / 10
        m.set(k, f)
      }
      return HttpResponse.json({ periodo: p, agrupar: p.agrupar, datos: [...m.values()].sort((a, b) => a.periodo.localeCompare(b.periodo)) })
    }
    if (params.ruta === 'puntos') {
      const filas: { periodo: string; emitidos: number; canjeados: number }[] = []
      for (let f = truncar(p.desde, p.agrupar); f <= p.hasta;) {
        const sig = p.agrupar === 'mes' ? (() => { const d = new Date(`${f}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); return d.toISOString().slice(0, 10) })() : sumar(f, p.agrupar === 'semana' ? 7 : 1)
        const emitidos = deps.filter((d) => truncar(fechaLocal(d.fecha_reciclaje), p.agrupar) === f).reduce((s, d) => s + d.puntos_obtenidos, 0)
        filas.push({ periodo: f, emitidos, canjeados: Math.round(emitidos * (0.2 + ((f.charCodeAt(9) % 5) / 10))) })
        f = sig
      }
      return HttpResponse.json({ periodo: p, agrupar: p.agrupar, datos: filas })
    }
    if (params.ruta === 'beneficios') {
      return HttpResponse.json({ periodo: p, datos: [
        { canjeo_beneficio_id: 1, nombre_beneficio: 'Café en local adherido', nombre_entidad: 'Municipalidad de Providencia', canjes: 18, puntos: 900 },
        { canjeo_beneficio_id: 2, nombre_beneficio: 'Bolsa reutilizable', nombre_entidad: 'Recicla Chile SpA', canjes: 11, puntos: 330 },
        { canjeo_beneficio_id: 3, nombre_beneficio: 'Entrada al cine', nombre_entidad: 'Municipalidad de Ñuñoa', canjes: 4, puntos: 800 },
      ] })
    }
    return HttpResponse.json({ periodo: p, agrupar: p.agrupar, abiertos: [
      { estado_reporte: 'pendiente', tipo_reporte: 'lleno', reportes: 4 },
      { estado_reporte: 'pendiente', tipo_reporte: 'dañado', reportes: 2 },
      { estado_reporte: 'en_revision', tipo_reporte: 'sucio', reportes: 1 },
    ], nuevos: [] })
  }),
]
