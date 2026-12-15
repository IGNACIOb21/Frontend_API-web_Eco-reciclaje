// F4-06: reglas de puntuación (por categoría + entidad, con vigencia) y niveles.
// Cambiar una regla solo afecta a los depósitos FUTUROS: si ya empezó, la API crea una versión nueva desde hoy.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  useCategorias, useEditarNivel, useTodasLasEntidades, useGuardarRegla, useNiveles, useReglas, useVistaPrevia,
} from '../api/consultas'
import type { FiltrosReglas, Nivel, Regla } from '../api/tipos'
import { fechaCorta, hoyEnChile, mensajeDe, numero } from '../services/mensajes'

type Mensaje = { texto: string; tipo: 'exito' | 'error' } | null

function estadoDe(r: Regla, hoy: string): { texto: string; clase: string } {
  if (!r.activa) return { texto: 'Desactivada', clase: 'estado-fuera_servicio' }
  if (r.fecha_inicio_vigencia > hoy) return { texto: 'Programada', clase: 'estado-mantenimiento' }
  if (r.fecha_fin_vigencia && r.fecha_fin_vigencia < hoy) return { texto: 'Vencida', clase: 'estado-fuera_servicio' }
  return { texto: 'Vigente', clase: 'estado-operativo' }
}

/** ¿Se cruzan dos vigencias [inicio, fin] (fin null = sin término)? */
const cruzan = (a: { i: string; f: string | null }, b: { i: string; f: string | null }) =>
  a.i <= (b.f ?? '9999-12-31') && b.i <= (a.f ?? '9999-12-31')

/** Reglas activas de la misma categoría y entidad cuyas fechas se cruzan con la dada. */
function traslapesDe(reglas: Regla[], r: { id?: number; categoria: number; entidad: number | null; i: string; f: string | null }) {
  return reglas.filter(
    (x) => x.activa && x.regla_puntuacion_id !== r.id && x.categoria_residuo_id === r.categoria &&
      x.entidad_administradora_id === r.entidad && cruzan({ i: x.fecha_inicio_vigencia, f: x.fecha_fin_vigencia }, { i: r.i, f: r.f }),
  )
}

export function Reglas() {
  const hoy = hoyEnChile()
  const [filtros, setFiltros] = useState<FiltrosReglas>({ pagina: 1, por_pagina: 100 })
  const [mensaje, setMensaje] = useState<Mensaje>(null)
  const [editando, setEditando] = useState<Regla | 'nueva' | null>(null)
  const reglas = useReglas(filtros)
  // Todas las reglas activas (para avisar traslapes en el formulario, aunque la tabla esté filtrada).
  const activas = useReglas({ pagina: 1, por_pagina: 100, activa: 'true' })
  const categorias = useCategorias()
  const entidades = useTodasLasEntidades(true)
  const guardar = useGuardarRegla()

  const lista = useMemo(() => reglas.data?.datos ?? [], [reglas.data])
  const conTraslape = useMemo(() => {
    const ids = new Set<number>()
    for (const r of lista) {
      if (traslapesDe(lista, { id: r.regla_puntuacion_id, categoria: r.categoria_residuo_id, entidad: r.entidad_administradora_id, i: r.fecha_inicio_vigencia, f: r.fecha_fin_vigencia }).length && r.activa) {
        ids.add(r.regla_puntuacion_id)
      }
    }
    return ids
  }, [lista])

  const cambiar = (c: Partial<FiltrosReglas>) => setFiltros((f) => ({ ...f, pagina: 1, ...c }))

  async function alternar(r: Regla) {
    const accion = r.activa ? 'desactivar' : 'reactivar'
    const pregunta = r.activa
      ? `¿Desactivar la regla de ${r.nombre_categoria} (${r.nombre_entidad ?? 'general'})? Los depósitos nuevos dejarán de usarla.`
      : `¿Reactivar la regla de ${r.nombre_categoria} (${r.nombre_entidad ?? 'general'})?`
    if (guardar.isPending || !window.confirm(pregunta)) return
    setMensaje(null)
    try {
      await guardar.mutateAsync({ tipo: accion, id: r.regla_puntuacion_id })
      setMensaje({ texto: r.activa ? 'Regla desactivada.' : 'Regla reactivada.', tipo: 'exito' })
    } catch (e) {
      setMensaje({ texto: mensajeDe(e), tipo: 'error' })
    }
  }

  return (
    <>
      <div className="fila-titulo">
        <div>
          <h1>Reglas de puntuación y niveles</h1>
          <p className="subtitulo">Cuántos puntos da cada material en cada entidad. Los cambios solo afectan a los depósitos nuevos.</p>
        </div>
        <button className="boton" type="button" onClick={() => { setMensaje(null); setEditando('nueva') }}>+ Nueva regla</button>
      </div>

      {mensaje && <div className={`mensaje ${mensaje.tipo === 'exito' ? 'mensaje-exito' : 'mensaje-error'}`} role="status">{mensaje.texto}</div>}

      <VistaPreviaPuntos />

      <section className="contenido-caja" aria-labelledby="titulo-reglas" style={{ marginTop: 20 }}>
        <div className="contenido-cabecera">
          <div>
            <h2 id="titulo-reglas">Reglas</h2>
            <p>Sin entidad = regla general: vale para las entidades que no tienen una regla propia.</p>
          </div>
        </div>
        <div className="filtros">
          <select aria-label="Categoría" onChange={(e) => cambiar({ categoria_residuo_id: e.target.value ? Number(e.target.value) : undefined })}>
            <option value="">Todas las categorías</option>
            {categorias.data?.map((c) => <option key={c.categoria_residuo_id} value={c.categoria_residuo_id}>{c.nombre}</option>)}
          </select>
          <select aria-label="Entidad" onChange={(e) => {
            const v = e.target.value
            cambiar({ entidad_administradora_id: v === '' ? undefined : v === 'general' ? 'general' : Number(v) })
          }}>
            <option value="">Todas las entidades</option>
            <option value="general">Solo reglas generales</option>
            {entidades.data?.map((x) => <option key={x.entidad_administradora_id} value={x.entidad_administradora_id}>{x.nombre}</option>)}
          </select>
          <select aria-label="Estado" onChange={(e) => cambiar({ activa: (e.target.value || undefined) as FiltrosReglas['activa'] })}>
            <option value="">Activas y desactivadas</option>
            <option value="true">Solo activas</option>
            <option value="false">Solo desactivadas</option>
          </select>
        </div>

        {conTraslape.size > 0 && (
          <div className="alerta aviso-traslape" role="alert">
            ⚠ Hay {conTraslape.size} reglas activas que se traslapan (misma categoría y entidad en fechas que se cruzan). Revisa las marcadas.
          </div>
        )}

        {reglas.isError ? (
          <div className="alerta alerta-error" role="alert">{reglas.error.message}</div>
        ) : (
          <div className={`tabla-envoltura ${reglas.isFetching ? 'actualizando' : ''}`}>
            <table className="tabla">
              <thead><tr><th>Categoría</th><th>Entidad</th><th>Puntos por unidad</th><th>Vigencia</th><th>Estado</th><th>Depósitos</th><th>Acciones</th></tr></thead>
              <tbody>
                {reglas.isPending && <tr><td colSpan={7} className="celda-vacia">Cargando reglas…</td></tr>}
                {reglas.data?.datos.length === 0 && <tr><td colSpan={7} className="celda-vacia">No hay reglas con esos filtros.</td></tr>}
                {lista.map((r) => {
                  const e = estadoDe(r, hoy)
                  return (
                    <tr key={r.regla_puntuacion_id} className={conTraslape.has(r.regla_puntuacion_id) ? 'fila-aviso' : undefined}>
                      <td><strong>{r.nombre_categoria}</strong><div className="secundario">Regla #{r.regla_puntuacion_id}{r.reemplaza_a ? ` · reemplaza a #${r.reemplaza_a}` : ''}</div></td>
                      <td>{r.nombre_entidad ?? <span className="secundario">General</span>}</td>
                      <td><strong>{numero.format(r.puntos_unitarios)}</strong></td>
                      <td className="nowrap">{fechaCorta(r.fecha_inicio_vigencia)} → {r.fecha_fin_vigencia ? fechaCorta(r.fecha_fin_vigencia) : 'sin término'}</td>
                      <td>
                        <span className={`insignia ${e.clase}`}>{e.texto}</span>
                        {conTraslape.has(r.regla_puntuacion_id) && <div className="secundario texto-aviso">⚠ Se traslapa</div>}
                      </td>
                      <td>{r.depositos}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {r.activa && !(r.fecha_fin_vigencia && r.fecha_fin_vigencia < hoy) && (
                          <button type="button" className="accion" onClick={() => { setMensaje(null); setEditando(r) }}>Editar</button>
                        )}{' '}
                        <button type="button" className="accion" disabled={guardar.isPending} onClick={() => void alternar(r)} style={{ marginLeft: 10 }}>
                          {r.activa ? 'Desactivar' : 'Reactivar'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Niveles />

      <FormularioRegla
        regla={editando}
        reglasActivas={activas.data?.datos ?? []}
        alCerrar={() => setEditando(null)}
        alGuardar={(texto) => { setEditando(null); setMensaje({ texto, tipo: 'exito' }) }}
      />

      <p className="pie">Rebin · Panel de administración</p>
    </>
  )
}

// ---------- Vista previa: "¿cuántos puntos da 1 kg de plástico en la entidad X hoy?" ----------

function VistaPreviaPuntos() {
  const categorias = useCategorias()
  const entidades = useTodasLasEntidades(true)
  const [categoria, setCategoria] = useState<number | undefined>()
  const [entidad, setEntidad] = useState<number | undefined>()
  const [cantidad, setCantidad] = useState('1')
  const [fecha, setFecha] = useState(hoyEnChile())
  const cant = Number(cantidad.replace(',', '.'))
  const vista = useVistaPrevia({ categoria_residuo_id: categoria, entidad_administradora_id: entidad, cantidad: Number.isFinite(cant) ? cant : 0, fecha })
  const nombreCategoria = categorias.data?.find((c) => c.categoria_residuo_id === categoria)?.nombre
  const nombreEntidad = entidades.data?.find((e) => e.entidad_administradora_id === entidad)?.nombre

  return (
    <section className="contenido-caja" aria-labelledby="titulo-vista" style={{ marginTop: 20 }}>
      <div className="contenido-cabecera">
        <div>
          <h2 id="titulo-vista">Vista previa</h2>
          <p>Calcula cuántos puntos daría un depósito con las reglas de ese día.</p>
        </div>
      </div>
      <div className="filtros">
        <select aria-label="Categoría de la vista previa" value={categoria ?? ''} onChange={(e) => setCategoria(e.target.value ? Number(e.target.value) : undefined)}>
          <option value="">Elige una categoría…</option>
          {categorias.data?.map((c) => <option key={c.categoria_residuo_id} value={c.categoria_residuo_id}>{c.nombre}</option>)}
        </select>
        <select aria-label="Entidad de la vista previa" value={entidad ?? ''} onChange={(e) => setEntidad(e.target.value ? Number(e.target.value) : undefined)}>
          <option value="">Sin entidad (regla general)</option>
          {entidades.data?.map((x) => <option key={x.entidad_administradora_id} value={x.entidad_administradora_id}>{x.nombre}</option>)}
        </select>
        <input aria-label="Cantidad" inputMode="decimal" value={cantidad} onChange={(e) => setCantidad(e.target.value)} style={{ flex: '0 1 120px' }} />
        <input aria-label="Fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} style={{ flex: '0 1 170px' }} />
      </div>
      <div style={{ padding: '0 24px 22px' }} aria-live="polite">
        {!categoria && <p className="secundario">Elige una categoría para ver el cálculo.</p>}
        {categoria && vista.isError && <div className="alerta alerta-error">{vista.error.message}</div>}
        {categoria && vista.data && (
          <p className="vista-previa-resultado">
            {numero.format(vista.data.cantidad)} de {nombreCategoria} en {nombreEntidad ?? 'cualquier entidad sin regla propia'} el {fechaCorta(vista.data.fecha)} ={' '}
            <strong>{numero.format(vista.data.puntos)} puntos</strong>
            <span className="secundario" style={{ display: 'block' }}>
              {vista.data.regla
                ? `Regla #${vista.data.regla.regla_puntuacion_id}: ${vista.data.regla.puntos_unitarios} puntos por unidad${vista.data.usa_regla_general ? ' (la entidad no tiene regla propia: se usa la general)' : ''}.`
                : 'No hay una regla vigente para esa combinación: el depósito no daría puntos.'}
            </span>
          </p>
        )}
      </div>
    </section>
  )
}

// ---------- Formulario de regla (nueva o editar) ----------

function FormularioRegla({ regla, reglasActivas, alCerrar, alGuardar }: {
  regla: Regla | 'nueva' | null
  reglasActivas: Regla[]
  alCerrar: () => void
  alGuardar: (mensaje: string) => void
}) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const categorias = useCategorias()
  const entidades = useTodasLasEntidades(regla !== null)
  const guardar = useGuardarRegla()
  const hoy = hoyEnChile()
  const [d, setD] = useState({ categoria: '', entidad: '', puntos: '', inicio: hoy, fin: '' })
  const [error, setError] = useState('')
  const editar = regla !== null && regla !== 'nueva' ? regla : null
  const yaEmpezo = !!editar && editar.fecha_inicio_vigencia <= hoy

  useEffect(() => {
    const dlg = dialogo.current
    if (!dlg) return
    if (regla !== null && !dlg.open) {
      setError('')
      setD(editar
        ? { categoria: String(editar.categoria_residuo_id), entidad: editar.entidad_administradora_id ? String(editar.entidad_administradora_id) : '', puntos: String(editar.puntos_unitarios), inicio: yaEmpezo ? hoy : editar.fecha_inicio_vigencia, fin: editar.fecha_fin_vigencia ?? '' }
        : { categoria: '', entidad: '', puntos: '', inicio: hoy, fin: '' })
      dlg.showModal()
    }
    if (regla === null && dlg.open) dlg.close()
  }, [regla, editar, yaEmpezo, hoy])

  const cambia = (k: keyof typeof d) => (e: { target: { value: string } }) => setD((x) => ({ ...x, [k]: e.target.value }))
  const puntosCambian = !!editar && Number(d.puntos) !== editar.puntos_unitarios
  // La propia regla no cuenta (al editarla con puntos nuevos, la API la cierra antes de crear la versión nueva).
  const traslapes = d.categoria
    ? traslapesDe(reglasActivas, {
        id: editar?.regla_puntuacion_id,
        categoria: Number(d.categoria),
        entidad: d.entidad ? Number(d.entidad) : null,
        i: d.inicio || hoy,
        f: d.fin || null,
      })
    : []

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (guardar.isPending) return
    setError('')
    const puntos = Number(d.puntos)
    if (!Number.isInteger(puntos) || puntos < 1) return setError('Los puntos deben ser un número entero mayor que 0.')
    if (!d.categoria) return setError('Elige una categoría.')
    if (d.fin && d.fin < (d.inicio || hoy)) return setError('La vigencia no puede terminar antes de empezar.')
    try {
      if (!editar) {
        await guardar.mutateAsync({
          tipo: 'crear',
          regla: { categoria_residuo_id: Number(d.categoria), entidad_administradora_id: d.entidad ? Number(d.entidad) : null, puntos_unitarios: puntos, fecha_inicio_vigencia: d.inicio || undefined, fecha_fin_vigencia: d.fin || null },
        })
        alGuardar('Regla creada.')
      } else {
        const cambios: Record<string, unknown> = {}
        if (puntosCambian) cambios.puntos_unitarios = puntos
        if (!yaEmpezo && d.inicio !== editar.fecha_inicio_vigencia) cambios.fecha_inicio_vigencia = d.inicio
        if ((d.fin || null) !== editar.fecha_fin_vigencia) cambios.fecha_fin_vigencia = d.fin || null
        if (!Object.keys(cambios).length) return setError('No hay cambios que guardar.')
        const r = await guardar.mutateAsync({ tipo: 'editar', id: editar.regla_puntuacion_id, cambios })
        alGuardar('versionada' in r && r.versionada
          ? `Se creó la regla #${r.datos.regla_puntuacion_id} con los puntos nuevos desde hoy. Los depósitos anteriores conservan sus puntos.`
          : 'Regla actualizada.')
      }
    } catch (err) {
      setError(mensajeDe(err))
    }
  }

  return (
    <dialog ref={dialogo} onClose={alCerrar} aria-labelledby="titulo-form-regla">
      <form className="modal" onSubmit={(e) => void enviar(e)}>
        <h2 id="titulo-form-regla">{editar ? `Editar regla #${editar.regla_puntuacion_id}` : 'Nueva regla'}</h2>
        <p>
          {editar
            ? yaEmpezo
              ? 'Esta regla ya está en uso. Si cambias los puntos, se cierra y se crea una versión nueva desde hoy: los depósitos ya hechos no cambian.'
              : 'Esta regla todavía no empieza: se edita directamente.'
            : 'Los puntos se multiplican por la cantidad de cada depósito.'}
        </p>
        <label htmlFor="r-cat">Categoría</label>
        <select id="r-cat" value={d.categoria} onChange={cambia('categoria')} disabled={!!editar} required>
          <option value="">Elige…</option>
          {categorias.data?.map((c) => <option key={c.categoria_residuo_id} value={c.categoria_residuo_id}>{c.nombre}</option>)}
        </select>
        <label htmlFor="r-ent">Entidad</label>
        <select id="r-ent" value={d.entidad} onChange={cambia('entidad')} disabled={!!editar}>
          <option value="">General (todas las entidades sin regla propia)</option>
          {entidades.data?.map((x) => <option key={x.entidad_administradora_id} value={x.entidad_administradora_id}>{x.nombre}</option>)}
        </select>
        <label htmlFor="r-pts">Puntos por unidad</label>
        <input id="r-pts" inputMode="numeric" value={d.puntos} onChange={cambia('puntos')} required />
        <div className="grid2">
          <div>
            <label htmlFor="r-ini">Desde</label>
            <input id="r-ini" type="date" min={hoy} value={d.inicio} onChange={cambia('inicio')} disabled={yaEmpezo} />
          </div>
          <div>
            <label htmlFor="r-fin">Hasta (opcional)</label>
            <input id="r-fin" type="date" min={d.inicio || hoy} value={d.fin} onChange={cambia('fin')} />
          </div>
        </div>
        {traslapes.length > 0 && (
          <div className="alerta aviso-traslape" role="alert">
            ⚠ Se traslaparía con {traslapes.map((t) => `#${t.regla_puntuacion_id} (${fechaCorta(t.fecha_inicio_vigencia)} → ${t.fecha_fin_vigencia ? fechaCorta(t.fecha_fin_vigencia) : 'sin término'})`).join(', ')}.
            Ponle término a esa regla o cambia las fechas.
          </div>
        )}
        <p className="texto-error" role="alert">{error}</p>
        <div className="acciones">
          <button type="button" className="boton boton-secundario" onClick={alCerrar}>Cancelar</button>
          <button type="submit" className="boton" disabled={guardar.isPending}>{guardar.isPending ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </dialog>
  )
}

// ---------- Niveles ----------

function Niveles() {
  const niveles = useNiveles()
  const editar = useEditarNivel()
  const [borrador, setBorrador] = useState<Record<number, Partial<Nivel>>>({})
  const [mensaje, setMensaje] = useState<Mensaje>(null)

  const valor = <K extends keyof Nivel>(n: Nivel, k: K) => (borrador[n.nivel_id]?.[k] ?? n[k]) as Nivel[K]
  const cambiar = (id: number, k: keyof Nivel, v: unknown) => setBorrador((b) => ({ ...b, [id]: { ...b[id], [k]: v } }))

  async function guardarNivel(n: Nivel) {
    const b = borrador[n.nivel_id]
    if (!b) return
    const cambios: Partial<Nivel> = {}
    if (b.nombre !== undefined && b.nombre.trim() !== n.nombre) cambios.nombre = b.nombre.trim()
    if (b.puntos_minimos !== undefined && Number(b.puntos_minimos) !== n.puntos_minimos) cambios.puntos_minimos = Number(b.puntos_minimos)
    if (b.descripcion !== undefined && (b.descripcion || null) !== n.descripcion) cambios.descripcion = b.descripcion || null
    if (!Object.keys(cambios).length) return
    setMensaje(null)
    try {
      await editar.mutateAsync({ id: n.nivel_id, cambios })
      setBorrador((x) => { const y = { ...x }; delete y[n.nivel_id]; return y })
      setMensaje({ texto: `Nivel "${cambios.nombre ?? n.nombre}" guardado.`, tipo: 'exito' })
    } catch (e) {
      setMensaje({ texto: mensajeDe(e), tipo: 'error' })
    }
  }

  return (
    <section className="contenido-caja" aria-labelledby="titulo-niveles" style={{ marginTop: 20 }}>
      <div className="contenido-cabecera">
        <div>
          <h2 id="titulo-niveles">Niveles</h2>
          <p>Cada usuario está en el nivel más alto cuyos puntos mínimos alcanza. El primero siempre parte en 0.</p>
        </div>
      </div>
      {mensaje && <div className={`mensaje ${mensaje.tipo === 'exito' ? 'mensaje-exito' : 'mensaje-error'}`} role="status" style={{ margin: '0 24px 16px' }}>{mensaje.texto}</div>}
      {niveles.isError && <div className="alerta alerta-error" role="alert">{niveles.error.message}</div>}
      <div className="tabla-envoltura">
        <table className="tabla">
          <thead><tr><th>Nombre</th><th>Puntos mínimos</th><th>Descripción</th><th></th></tr></thead>
          <tbody>
            {niveles.isPending && <tr><td colSpan={4} className="celda-vacia">Cargando niveles…</td></tr>}
            {niveles.data?.map((n) => (
              <tr key={n.nivel_id}>
                <td><input className="campo-tabla" aria-label={`Nombre del nivel ${n.nombre}`} value={valor(n, 'nombre')} onChange={(e) => cambiar(n.nivel_id, 'nombre', e.target.value)} /></td>
                <td><input className="campo-tabla" aria-label={`Puntos mínimos de ${n.nombre}`} inputMode="numeric" value={String(valor(n, 'puntos_minimos'))} onChange={(e) => cambiar(n.nivel_id, 'puntos_minimos', e.target.value)} style={{ maxWidth: 120 }} /></td>
                <td><input className="campo-tabla" aria-label={`Descripción de ${n.nombre}`} value={valor(n, 'descripcion') ?? ''} onChange={(e) => cambiar(n.nivel_id, 'descripcion', e.target.value)} /></td>
                <td>
                  <button type="button" className="accion" disabled={!borrador[n.nivel_id] || editar.isPending} onClick={() => void guardarNivel(n)}>Guardar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
