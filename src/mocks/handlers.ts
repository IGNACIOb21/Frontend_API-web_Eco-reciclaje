// Servidor simulado (MSW): imita la API según el contrato de F0-05,
// para que el panel avance en paralelo con la API real.
import { http, HttpResponse, delay } from 'msw'
import { API_BASE } from '../config'
import { ESTADOS_OPERATIVOS, type CategoriaResiduo, type EntidadAdministradora, type PuntoReciclaje, type UsuarioActual } from '../api/tipos'
import { CATEGORIAS, CONTRASENA_DEMO, ENTIDADES, PUNTOS, USUARIOS } from './datos'
import { crearHandlersBeneficios } from './beneficios'
import { crearHandlersReportes } from './reportes'
import { crearHandlersSugerencias } from './sugerencias'
import { crearHandlersModulos } from './modulos'

const DURACION_ACCESO_MS = 15 * 60 * 1000

// Enlaces de recuperación pendientes (token → usuario) y contraseñas que la API real rechaza por débiles.
const tokensRecuperacion = new Map<string, number>()
const CONTRASENAS_DEBILES = ['12345678', 'password', 'contrasena', 'qwerty123', 'rebin123', 'admin123']

const errorApi = (estado: number, codigo: string, mensaje: string, detalles?: unknown) =>
  HttpResponse.json({ error: { codigo, mensaje, detalles } }, { status: estado })

// Tokens de mentira: "acceso.<usuario>.<vence>" y "refresco.<usuario>.<azar>".
// El simulador corre en la página, así que guarda los refrescos válidos en localStorage
// para sobrevivir a una recarga (la API real los guarda como hash en la tabla refresh_token).
const CLAVE_SIMULADOR = 'rebin_simulador_refrescos'
const refrescosValidos = {
  leer(): Record<string, number> {
    try { return JSON.parse(localStorage.getItem(CLAVE_SIMULADOR) ?? '{}') } catch { return {} }
  },
  escribir(m: Record<string, number>) {
    try { localStorage.setItem(CLAVE_SIMULADOR, JSON.stringify(m)) } catch { /* sin almacenamiento */ }
  },
  get(t: string) { return this.leer()[t] },
  set(t: string, id: number) { this.escribir({ ...this.leer(), [t]: id }) },
  delete(t: string) { const m = this.leer(); delete m[t]; this.escribir(m) },
}

function emitirTokens(usuarioId: number) {
  const token_refresco = `refresco.${usuarioId}.${crypto.randomUUID()}`
  refrescosValidos.set(token_refresco, usuarioId)
  return { token_acceso: `acceso.${usuarioId}.${Date.now() + DURACION_ACCESO_MS}`, token_refresco }
}

function usuarioDelToken(request: Request): UsuarioActual | null {
  const [tipo, id, vence] = (request.headers.get('Authorization') ?? '').replace('Bearer ', '').split('.')
  if (tipo !== 'acceso' || Number(vence) < Date.now()) return null
  return USUARIOS.find((u) => u.usuario_id === Number(id)) ?? null
}

const esPersonal = (u: UsuarioActual) => u.roles.includes('administrador')

function soloAdmin(request: Request) {
  const u = usuarioDelToken(request)
  if (!u) return errorApi(401, 'TOKEN_INVALIDO', 'Sesión no válida o vencida.')
  if (!u.roles.some((r) => ['super_admin', 'administrador'].includes(r))) {
    return errorApi(403, 'SIN_PERMISO', 'No tienes permiso para modificar catálogos.')
  }
  return null
}

const datosCatalogo = (request: Request) => request.json().catch(() => ({})) as Promise<Record<string, string | null>>

const secretosQr = new Map<number, string>()
const qrSimulado = (id: number) => {
  const codigo = `RB${String(id).padStart(10, '0')}`
  let secreto = secretosQr.get(id)
  if (!secreto) { secreto = crypto.randomUUID().replaceAll('-', ''); secretosQr.set(id, secreto) }
  return { codigo, contenido: `rebin://punto/${codigo}?s=${secreto}&id=${id}`, actualizado_en: new Date().toISOString() }
}

function paginar<T>(lista: T[], url: URL) {
  const pagina = Math.max(1, Number(url.searchParams.get('pagina') ?? 1))
  const por_pagina = Math.min(100, Math.max(1, Number(url.searchParams.get('por_pagina') ?? 20)))
  return {
    datos: lista.slice((pagina - 1) * por_pagina, pagina * por_pagina),
    paginacion: { pagina, por_pagina, total: lista.length },
  }
}

export const handlers = [
  ...crearHandlersBeneficios(usuarioDelToken),
  ...crearHandlersReportes(usuarioDelToken),
  ...crearHandlersSugerencias(usuarioDelToken),
  ...crearHandlersModulos(usuarioDelToken),
  // ---------- Autenticación ----------
  http.post(`${API_BASE}/auth/login`, async ({ request }) => {
    await delay(400)
    const cuerpo = (await request.json().catch(() => ({}))) as { correo_electronico?: string; contrasena?: string }
    const u = USUARIOS.find((x) => x.correo_electronico === cuerpo.correo_electronico?.trim().toLowerCase())
    // Mismo mensaje si el correo no existe o la contraseña es incorrecta (no revelar cuál).
    if (!u || cuerpo.contrasena !== CONTRASENA_DEMO) {
      return errorApi(401, 'CREDENCIALES_INVALIDAS', 'Correo o contraseña incorrectos.')
    }
    return HttpResponse.json(emitirTokens(u.usuario_id))
  }),

  http.post(`${API_BASE}/auth/refresh`, async ({ request }) => {
    const { refresh_token: token_refresco } = (await request.json().catch(() => ({}))) as { refresh_token?: string }
    const usuarioId = token_refresco ? refrescosValidos.get(token_refresco) : undefined
    if (!usuarioId) return errorApi(401, 'REFRESCO_INVALIDO', 'La sesión ya no es válida.')
    refrescosValidos.delete(token_refresco!) // rotativo: el anterior deja de servir
    return HttpResponse.json(emitirTokens(usuarioId))
  }),

  http.post(`${API_BASE}/auth/logout`, async ({ request }) => {
    const { refresh_token: token_refresco } = (await request.json().catch(() => ({}))) as { refresh_token?: string }
    if (token_refresco) refrescosValidos.delete(token_refresco)
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(`${API_BASE}/auth/me`, ({ request }) => {
    const u = usuarioDelToken(request)
    if (!u) return errorApi(401, 'TOKEN_INVALIDO', 'Sesión no válida o vencida.')
    return HttpResponse.json(u)
  }),

  // Recuperar contraseña: como la API real, responde 204 exista o no el correo. El "correo" es un enlace en la consola.
  http.post(`${API_BASE}/auth/recuperar-contrasena`, async ({ request }) => {
    await delay(400)
    const { correo_electronico } = (await request.json().catch(() => ({}))) as { correo_electronico?: string }
    const u = USUARIOS.find((x) => x.correo_electronico === correo_electronico?.trim().toLowerCase())
    if (u) {
      const token = `simulado-${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, '')
      tokensRecuperacion.set(token, u.usuario_id)
      console.info(`[Simulador] Enlace de recuperación para ${u.correo_electronico}: ${location.origin}/restablecer-contrasena#token=${token}`)
    }
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${API_BASE}/auth/restablecer-contrasena`, async ({ request }) => {
    await delay(400)
    const { token, contrasena_nueva } = (await request.json().catch(() => ({}))) as { token?: string; contrasena_nueva?: string }
    if (!token || !contrasena_nueva || contrasena_nueva.length < 8) {
      return errorApi(422, 'DATOS_INVALIDOS', 'Hay datos que corregir', { contrasena_nueva: ['La contraseña debe tener al menos 8 caracteres'] })
    }
    if (!tokensRecuperacion.has(token)) return errorApi(422, 'TOKEN_INVALIDO', 'El enlace no es válido o venció. Pide uno nuevo')
    // Una contraseña débil no gasta el token (igual que la API real).
    if (CONTRASENAS_DEBILES.includes(contrasena_nueva.toLowerCase())) {
      return errorApi(422, 'DATOS_INVALIDOS', 'Hay datos que corregir', {
        contrasena_nueva: ['Esa contraseña es muy fácil de adivinar. Usa una frase o combina palabras y números'],
      })
    }
    tokensRecuperacion.delete(token) // de un solo uso
    return new HttpResponse(null, { status: 204 })
  }),

  // ---------- Panel ----------
  http.get(`${API_BASE}/admin/categorias`, ({ request }) => {
    const u = usuarioDelToken(request)
    if (!u) return errorApi(401, 'TOKEN_INVALIDO', 'Sesión no válida o vencida.')
    return HttpResponse.json({ datos: CATEGORIAS })
  }),

  http.get(`${API_BASE}/admin/entidades`, ({ request }) => {
    const u = usuarioDelToken(request)
    if (!u) return errorApi(401, 'TOKEN_INVALIDO', 'Sesión no válida o vencida.')
    if (!esPersonal(u)) return errorApi(403, 'SIN_PERMISO', 'No tienes permiso para ver entidades.')
    const url = new URL(request.url)
    const buscar = url.searchParams.get('buscar')?.toLocaleLowerCase('es') ?? ''
    return HttpResponse.json(paginar(ENTIDADES.filter((e) =>
      e.nombre.toLocaleLowerCase('es').includes(buscar)), url))
  }),

  http.post(`${API_BASE}/admin/categorias`, async ({ request }) => {
    const error = soloAdmin(request)
    if (error) return error
    const datos = await datosCatalogo(request)
    if (!datos.nombre_categoria || !datos.codigo || !/^#[0-9a-fA-F]{6}$/.test(datos.codigo_color ?? '')) {
      return errorApi(422, 'DATOS_INVALIDOS', 'Revisa los datos de la categoría.')
    }
    if (CATEGORIAS.some((c) => c.codigo === datos.codigo || c.nombre === datos.nombre_categoria)) {
      return errorApi(409, 'CATALOGO_DUPLICADO', 'Ya existe una categoría con ese código o nombre.')
    }
    const registro: CategoriaResiduo = {
      categoria_residuo_id: Math.max(0, ...CATEGORIAS.map((c) => c.categoria_residuo_id)) + 1,
      nombre: datos.nombre_categoria, codigo: datos.codigo, codigo_color: datos.codigo_color!,
      icono: datos.icono, descripcion_categoria: datos.descripcion_categoria,
      destino_reciclaje: datos.destino_reciclaje, activo: true,
    }
    CATEGORIAS.push(registro)
    return HttpResponse.json({ datos: registro }, { status: 201 })
  }),

  http.patch(`${API_BASE}/admin/categorias/:id`, async ({ request, params }) => {
    const error = soloAdmin(request)
    if (error) return error
    const registro = CATEGORIAS.find((c) => c.categoria_residuo_id === Number(params.id))
    if (!registro) return errorApi(404, 'NO_ENCONTRADO', 'Categoría no encontrada.')
    const datos = await datosCatalogo(request)
    if (!datos.nombre_categoria || !datos.codigo || !/^#[0-9a-fA-F]{6}$/.test(datos.codigo_color ?? '')) {
      return errorApi(422, 'DATOS_INVALIDOS', 'Revisa los datos de la categoría.')
    }
    if (CATEGORIAS.some((c) => c !== registro && (c.codigo === datos.codigo || c.nombre === datos.nombre_categoria))) {
      return errorApi(409, 'CATALOGO_DUPLICADO', 'Ya existe una categoría con ese código o nombre.')
    }
    Object.assign(registro, { nombre: datos.nombre_categoria, codigo: datos.codigo, codigo_color: datos.codigo_color,
      icono: datos.icono, descripcion_categoria: datos.descripcion_categoria, destino_reciclaje: datos.destino_reciclaje })
    return HttpResponse.json({ datos: registro })
  }),

  http.post(`${API_BASE}/admin/entidades`, async ({ request }) => {
    const error = soloAdmin(request)
    if (error) return error
    const datos = await datosCatalogo(request)
    if (!datos.nombre_entidad || !datos.tipo_entidad) return errorApi(422, 'DATOS_INVALIDOS', 'Revisa los datos de la entidad.')
    const registro: EntidadAdministradora = {
      entidad_administradora_id: Math.max(0, ...ENTIDADES.map((e) => e.entidad_administradora_id)) + 1,
      nombre: datos.nombre_entidad, tipo_entidad: datos.tipo_entidad as EntidadAdministradora['tipo_entidad'],
      correo_contacto: datos.correo_contacto, activo: true,
    }
    ENTIDADES.push(registro)
    return HttpResponse.json({ datos: registro }, { status: 201 })
  }),

  http.patch(`${API_BASE}/admin/entidades/:id`, async ({ request, params }) => {
    const error = soloAdmin(request)
    if (error) return error
    const registro = ENTIDADES.find((e) => e.entidad_administradora_id === Number(params.id))
    if (!registro) return errorApi(404, 'NO_ENCONTRADO', 'Entidad no encontrada.')
    const datos = await datosCatalogo(request)
    if (!datos.nombre_entidad || !datos.tipo_entidad) return errorApi(422, 'DATOS_INVALIDOS', 'Revisa los datos de la entidad.')
    Object.assign(registro, { nombre: datos.nombre_entidad, tipo_entidad: datos.tipo_entidad, correo_contacto: datos.correo_contacto })
    return HttpResponse.json({ datos: registro })
  }),

  ...(['categorias', 'entidades'] as const).flatMap((tipo) =>
    (['desactivar', 'reactivar'] as const).map((accion) =>
      http.post(`${API_BASE}/admin/${tipo}/:id/${accion}`, ({ request, params }) => {
        const error = soloAdmin(request)
        if (error) return error
        const registros = tipo === 'categorias' ? CATEGORIAS : ENTIDADES
        const registro = registros.find((r) => (tipo === 'categorias'
          ? (r as CategoriaResiduo).categoria_residuo_id : (r as EntidadAdministradora).entidad_administradora_id) === Number(params.id))
        if (!registro) return errorApi(404, 'NO_ENCONTRADO', 'Registro no encontrado.')
        registro.activo = accion === 'reactivar'
        return HttpResponse.json({ datos: registro })
      }))),

  http.get(`${API_BASE}/admin/puntos/:id/qr`, ({ request, params }) => {
    const error = soloAdmin(request)
    if (error) return error
    const id = Number(params.id)
    if (!PUNTOS.some((p) => p.punto_reciclaje_id === id)) return errorApi(404, 'NO_ENCONTRADO', 'Punto no encontrado.')
    return HttpResponse.json({ datos: qrSimulado(id) }, { headers: { 'Cache-Control': 'no-store' } })
  }),

  http.post(`${API_BASE}/admin/puntos/:id/qr/rotar`, ({ request, params }) => {
    const error = soloAdmin(request)
    if (error) return error
    const id = Number(params.id)
    if (!PUNTOS.some((p) => p.punto_reciclaje_id === id)) return errorApi(404, 'NO_ENCONTRADO', 'Punto no encontrado.')
    secretosQr.set(id, crypto.randomUUID().replaceAll('-', ''))
    return HttpResponse.json({ datos: qrSimulado(id) }, { headers: { 'Cache-Control': 'no-store' } })
  }),

  http.get(`${API_BASE}/admin/puntos/:id`, ({ request, params }) => {
    const error = soloAdmin(request)
    if (error) return error
    const punto = PUNTOS.find((p) => p.punto_reciclaje_id === Number(params.id))
    if (!punto) return errorApi(404, 'NO_ENCONTRADO', 'Punto no encontrado.')
    return HttpResponse.json({ datos: {
      punto_reciclaje_id: punto.punto_reciclaje_id, nombre_punto: punto.nombre,
      direccion_completa: punto.direccion, comuna: punto.comuna, coordenada_latitud: punto.latitud,
      coordenada_longitud: punto.longitud, entidad_administradora_id: punto.entidad_administradora_id,
      horario: punto.horario ?? null, contacto: punto.contacto ?? null,
      materiales: punto.categorias.map((c) => c.categoria_residuo_id),
    } })
  }),

  http.patch(`${API_BASE}/admin/puntos/:id`, async ({ request, params }) => {
    const error = soloAdmin(request)
    if (error) return error
    const punto = PUNTOS.find((p) => p.punto_reciclaje_id === Number(params.id))
    if (!punto) return errorApi(404, 'NO_ENCONTRADO', 'Punto no encontrado.')
    const datos = (await request.json().catch(() => ({}))) as {
      nombre_punto?: string; direccion_completa?: string; comuna?: string
      coordenada_latitud?: number; coordenada_longitud?: number
      entidad_administradora_id?: number; contacto?: string | null
      horario?: Record<string, unknown> | null; materiales?: number[]
    }
    if (!datos.nombre_punto?.trim() || !datos.materiales?.length ||
      !ENTIDADES.some((e) => e.entidad_administradora_id === datos.entidad_administradora_id)) {
      return errorApi(422, 'DATOS_INVALIDOS', 'Revisa los datos del punto.')
    }
    punto.nombre = datos.nombre_punto
    punto.direccion = datos.direccion_completa ?? punto.direccion
    punto.comuna = datos.comuna ?? punto.comuna
    punto.latitud = datos.coordenada_latitud ?? punto.latitud
    punto.longitud = datos.coordenada_longitud ?? punto.longitud
    punto.entidad_administradora_id = datos.entidad_administradora_id!
    punto.entidad_nombre = ENTIDADES.find((e) => e.entidad_administradora_id === datos.entidad_administradora_id)?.nombre ?? null
    punto.contacto = datos.contacto ?? null
    punto.horario = datos.horario ?? null
    punto.categorias = datos.materiales.map((id) => {
      const c = CATEGORIAS.find((categoria) => categoria.categoria_residuo_id === id)
      return { categoria_residuo_id: id, nombre: c?.nombre ?? 'Desconocido' }
    })
    punto.actualizado_en = new Date().toISOString()
    return HttpResponse.json({ datos: punto })
  }),

  http.get(`${API_BASE}/admin/puntos`, async ({ request }) => {
    await delay(300)
    const u = usuarioDelToken(request)
    if (!u) return errorApi(401, 'TOKEN_INVALIDO', 'Sesión no válida o vencida.')
    if (!esPersonal(u)) return errorApi(403, 'SIN_PERMISO', 'No tienes permiso para el panel.')

    const url = new URL(request.url)
    const p = url.searchParams
    const estado = p.get('estado_operativo')
    if (estado && !(ESTADOS_OPERATIVOS as readonly string[]).includes(estado)) {
      return errorApi(422, 'VALIDACION', 'Filtro inválido.', { estado_operativo: `Debe ser uno de: ${ESTADOS_OPERATIVOS.join(', ')}` })
    }

    let lista: PuntoReciclaje[] = PUNTOS
    if (p.get('entidad_administradora_id')) {
      const id = Number(p.get('entidad_administradora_id'))
      lista = lista.filter((x) => x.entidad_administradora_id === id)
    }
    if (estado) lista = lista.filter((x) => x.estado_operativo === estado)
    if (p.get('comuna')) lista = lista.filter((x) => x.comuna === p.get('comuna'))
    if (p.get('categoria_residuo_id')) {
      const id = Number(p.get('categoria_residuo_id'))
      lista = lista.filter((x) => x.categorias.some((c) => c.categoria_residuo_id === id))
    }
    const buscar = p.get('buscar')?.toLowerCase()
    if (buscar) lista = lista.filter((x) => `${x.nombre} ${x.direccion}`.toLowerCase().includes(buscar))

    const orden = p.get('orden') ?? 'nombre'
    const campo = orden.replace(/^-/, '') as keyof PuntoReciclaje
    const signo = orden.startsWith('-') ? -1 : 1
    lista = [...lista].sort((a, b) => String(a[campo]).localeCompare(String(b[campo]), 'es') * signo)

    // La API actual devuelve el resumen global de la red, aun para admin_entidad.
    const totalRed = PUNTOS
    return HttpResponse.json({
      ...paginar(lista, url),
      resumen: {
        total: totalRed.length,
        operativos: totalRed.filter((x) => x.estado_operativo === 'operativo').length,
        desactivados: totalRed.filter((x) => x.estado_operativo === 'fuera_servicio').length,
      },
    })
  }),
]
