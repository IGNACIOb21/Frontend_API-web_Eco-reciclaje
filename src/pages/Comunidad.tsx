import { useState, type FormEvent, type ReactNode } from 'react'
import { ROL_PANEL } from '../services/auth'
import { useQuery } from '@tanstack/react-query'
import type { EntidadSimple, ListaPuntos, Paginado } from '../api/tipos'
import { useCategorias } from '../api/consultas'
import { useAuth } from '../auth/AuthContext'
import { useDetalle, useEscribir, useLista, type Evento, type FamiliaLogro,
  type MetaComuna, type Mision, type Servicio, type EstadoServicio } from '../api/modulos'
import { pedir } from '../services/api'

const BASE = '/admin/gamificacion'
const fecha = (valor: string) => new Date(valor).toLocaleString('es-CL')
const numero = (form: FormData, clave: string) => Number(form.get(clave))
const texto = (form: FormData, clave: string) => String(form.get(clave) ?? '').trim()
const lista = (form: FormData, clave: string) => texto(form, clave).split(',').map((v) => v.trim()).filter(Boolean)
const fechaIso = (v: string) => new Date(v).toISOString()
const fechaLocal = (valor: string) => {
  const d = new Date(valor)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
const errorDe = (err: unknown) => err instanceof Error ? err.message : 'No se pudo guardar.'

function EstadoConsulta({ pendiente, error, hijos }: {
  pendiente: boolean; error: Error | null; hijos: ReactNode
}) {
  if (pendiente) return <p role="status">Cargando…</p>
  if (error) return <p className="alerta alerta-error" role="alert">{error.message}</p>
  return <>{hijos}</>
}
function Campo({ nombre, etiqueta, tipo = 'text', defecto, requerido = true }: {
  nombre: string; etiqueta: string; tipo?: string; defecto?: string | number | null; requerido?: boolean
}) {
  return <label>{etiqueta}<input name={nombre} type={tipo} defaultValue={defecto ?? ''}
    required={requerido} /></label>
}
function Formulario({ titulo, alEnviar, alCerrar, children }: {
  titulo: string; alEnviar: (datos: FormData) => Promise<void>; alCerrar: () => void; children: ReactNode
}) {
  const [error, setError] = useState('')
  const [pendiente, setPendiente] = useState(false)
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pendiente) return
    setPendiente(true); setError('')
    try { await alEnviar(new FormData(e.currentTarget)); alCerrar() }
    catch (err) { setError(errorDe(err)) }
    finally { setPendiente(false) }
  }
  return <form className="contenido-caja beneficio-formulario" onSubmit={(e) => void enviar(e)}>
    <h3>{titulo}</h3>{children}
    {error && <p className="alerta alerta-error" role="alert">{error}</p>}
    <div className="acciones"><button className="boton" disabled={pendiente} type="submit">
      {pendiente ? 'Guardando…' : 'Guardar'}</button>
      <button className="boton boton-secundario" disabled={pendiente} type="button" onClick={alCerrar}>
        Cancelar</button></div>
  </form>
}

export function Comunidad() {
  const { sesion } = useAuth()
  const [vista, setVista] = useState<'misiones' | 'logros' | 'metas' | 'eventos' | 'servicios'>('misiones')
  if (!sesion) return null
  if (!sesion.roles.includes(ROL_PANEL)) return <><h1>Comunidad y eventos</h1>
    <p className="nota">La configuración global solo está disponible para administración de plataforma
      hasta integrar los permisos F2-05.</p></>
  return <><div className="eyebrow">F4-12 · Módulos de comunidad</div>
    <h1>Comunidad y eventos</h1>
    <p className="subtitulo">Misiones, logros, metas mensuales, eventos y servicios.</p>
    <div className="beneficios-vistas" role="group" aria-label="Módulo">
      {(['misiones', 'logros', 'metas', 'eventos', 'servicios'] as const).map((v) =>
        <button key={v} className={`boton ${vista !== v ? 'boton-secundario' : ''}`} type="button"
          aria-pressed={vista === v} onClick={() => setVista(v)}>{v}</button>)}
    </div>
    {vista === 'misiones' && <Misiones />}
    {vista === 'logros' && <Logros />}
    {vista === 'metas' && <Metas />}
    {vista === 'eventos' && <Eventos />}
    {vista === 'servicios' && <Servicios />}
  </>
}

const METRICAS_MISION = ['materiales_distintos', 'escaneos', 'depositos', 'reportes',
  'sugerencias', 'calificaciones']
function Misiones() {
  const consulta = useLista<Mision>(`${BASE}/misiones`)
  const escribir = useEscribir()
  const [editar, setEditar] = useState<Mision | null | 'nueva'>(null)
  const [error, setError] = useState('')
  const actual = editar === 'nueva' ? null : editar
  return <section className="contenido-caja beneficios-directorio">
    <div className="contenido-cabecera"><h2>Misiones</h2>
      <button className="boton" onClick={() => setEditar('nueva')}>Nueva misión</button></div>
    {error && <p className="alerta alerta-error" role="alert">{error}</p>}
    <EstadoConsulta pendiente={consulta.isPending} error={consulta.error} hijos={
      <div className="tabla-envoltura"><table className="tabla"><thead><tr>
        <th>Misión</th><th>Métrica y meta</th><th>Premio</th><th>Estado</th><th>Acción</th>
      </tr></thead><tbody>{consulta.data?.datos.map((m) => <tr key={m.mision_id}>
        <td>{m.titulo}<div className="secundario">{m.codigo}</div></td>
        <td>{m.metrica} · {m.meta}</td><td>{m.puntos} + {m.bonus} bonus</td>
        <td>{m.activa ? 'Activa' : 'Inactiva'}</td>
        <td><button className="accion" onClick={() => setEditar(m)}>Editar</button>{' · '}
          <button className="accion" disabled={escribir.isPending} onClick={() => {
            setError('')
            void escribir.mutateAsync({ ruta: `${BASE}/misiones/${m.mision_id}`, metodo: 'PATCH',
              cuerpo: { activa: !m.activa } }).catch((err: unknown) => setError(errorDe(err)))
          }}>{m.activa ? 'Desactivar' : 'Activar'}</button></td>
      </tr>)}</tbody></table></div>} />
    {editar && <Formulario key={actual?.mision_id ?? 'nueva'} titulo={actual ? 'Editar misión' : 'Nueva misión'}
      alCerrar={() => setEditar(null)} alEnviar={async (f) => {
        const cuerpo = { titulo: texto(f, 'titulo'), detalle: texto(f, 'detalle') || null,
          metrica: texto(f, 'metrica'), meta: numero(f, 'meta'), puntos: numero(f, 'puntos'),
          bonus: numero(f, 'bonus'), activa: actual?.activa ?? true }
        await escribir.mutateAsync({ ruta: actual ? `${BASE}/misiones/${actual.mision_id}` : `${BASE}/misiones`,
          metodo: actual ? 'PATCH' : 'POST',
          cuerpo: actual ? cuerpo : { ...cuerpo, codigo: texto(f, 'codigo') } })
      }}>
      {!actual && <Campo nombre="codigo" etiqueta="Código único (minúsculas y _)" />}
      <Campo nombre="titulo" etiqueta="Título" defecto={actual?.titulo} />
      <label>Detalle<textarea name="detalle" defaultValue={actual?.detalle ?? ''} /></label>
      <label>Métrica<select name="metrica" defaultValue={actual?.metrica ?? 'escaneos'}>
        {METRICAS_MISION.map((v) => <option key={v}>{v}</option>)}</select></label>
      <Campo nombre="meta" etiqueta="Meta" tipo="number" defecto={actual?.meta ?? 1} />
      <Campo nombre="puntos" etiqueta="Puntos" tipo="number" defecto={actual?.puntos ?? 0} />
      <Campo nombre="bonus" etiqueta="Bonus" tipo="number" defecto={actual?.bonus ?? 0} />
    </Formulario>}
    <AjustesMisiones />
  </section>
}

function AjustesMisiones() {
  const consulta = useLista<{ clave: string; valor: number | boolean }>(`${BASE}/config`)
  const escribir = useEscribir()
  const [error, setError] = useState('')
  const maximo = consulta.data?.datos.find((v) => v.clave === 'max_misiones_semana')?.valor
  const bonus = consulta.data?.datos.find((v) => v.clave === 'bonus_misiones_habilitado')?.valor
  async function guardar(clave: string, valor: number | boolean) {
    setError('')
    try { await escribir.mutateAsync({ ruta: `${BASE}/config/${clave}`, metodo: 'PATCH', cuerpo: { valor } }) }
    catch (err) { setError(errorDe(err)) }
  }
  return <div className="contenido-caja" aria-label="Ajustes de misiones">
    <h3>Ajustes generales</h3>
    <p className="nota">Los valores se aplicarán a la app al desplegar el SQL oficial de F3-13.</p>
    {error && <p className="alerta alerta-error" role="alert">{error}</p>}
    <EstadoConsulta pendiente={consulta.isPending} error={consulta.error} hijos={<>
      <form key={`max:${maximo}`} onSubmit={(e) => {
        e.preventDefault()
        void guardar('max_misiones_semana', numero(new FormData(e.currentTarget), 'maximo'))
      }}><label>Máximo de misiones visibles por semana
        <input name="maximo" type="number" min={1} max={50} required defaultValue={Number(maximo ?? 10)} />
      </label><button type="submit" className="boton" disabled={escribir.isPending}>Guardar máximo</button></form>
      <form key={`bonus:${bonus}`} onSubmit={(e) => {
        e.preventDefault()
        void guardar('bonus_misiones_habilitado', new FormData(e.currentTarget).has('bonus'))
      }}><label><input name="bonus" type="checkbox" defaultChecked={Boolean(bonus)} />
        Habilitar bonus de misiones</label>
        <button type="submit" className="boton" disabled={escribir.isPending}>Guardar bonus</button></form>
    </>} />
  </div>
}

function Metas() {
  const [mes, setMes] = useState(() => new Date().toISOString().slice(0, 7))
  const consulta = useLista<MetaComuna>(`${BASE}/metas`, { mes: `${mes}-01` })
  const escribir = useEscribir()
  const [editar, setEditar] = useState<MetaComuna | 'nueva' | null>(null)
  const actual = editar === 'nueva' ? null : editar
  return <section className="contenido-caja beneficios-directorio">
    <div className="contenido-cabecera"><h2>Metas comunales</h2>
      <button className="boton" onClick={() => setEditar('nueva')}>Nueva meta</button></div>
    <label>Mes <input type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></label>
    <EstadoConsulta pendiente={consulta.isPending} error={consulta.error} hijos={
      <div className="tabla-envoltura"><table className="tabla"><thead><tr>
        <th>Comuna</th><th>Mes</th><th>Avance / objetivo</th><th>Vecinos</th><th>Acción</th>
      </tr></thead><tbody>{consulta.data?.datos.map((m) => <tr key={`${m.comuna}:${m.mes}`}>
        <td>{m.comuna}</td><td>{m.mes}</td>
        <td>{m.actual} / {m.objetivo}{' '}
          <progress value={Math.min(m.actual, m.objetivo)} max={m.objetivo}
            aria-label={`Avance de ${m.comuna} en ${m.mes}`} />
        </td><td>{m.vecinos}</td>
        <td><button className="accion" onClick={() => setEditar(m)}>Editar</button></td>
      </tr>)}</tbody></table></div>} />
    <p className="nota">El avance cuenta artículos aprobados del mes en Chile; la app verá la meta al
      desplegar `26_meta_comuna_app.sql` en el entorno acordado.</p>
    {editar && <Formulario key={actual ? `${actual.comuna}:${actual.mes}` : 'nueva'}
      titulo={actual ? 'Editar meta' : 'Nueva meta'} alCerrar={() => setEditar(null)}
      alEnviar={async (f) => {
        await escribir.mutateAsync({ ruta: `${BASE}/metas`, metodo: actual ? 'PATCH' : 'POST',
          cuerpo: { comuna: actual?.comuna ?? texto(f, 'comuna'),
            mes: actual?.mes ?? `${texto(f, 'mes')}-01`, objetivo: numero(f, 'objetivo') } })
      }}>
      {actual ? <p>{actual.comuna} · {actual.mes}</p> : <>
        <Campo nombre="comuna" etiqueta="Comuna" />
        <Campo nombre="mes" etiqueta="Mes" tipo="month" defecto={mes} /></>}
      <Campo nombre="objetivo" etiqueta="Objetivo" tipo="number" defecto={actual?.objetivo ?? 100} />
    </Formulario>}
  </section>
}

function Logros() {
  const consulta = useLista<FamiliaLogro>(`${BASE}/logros`)
  const categorias = useCategorias()
  const escribir = useEscribir()
  const [familia, setFamilia] = useState<FamiliaLogro | null>(null)
  const [creando, setCreando] = useState(false)
  const [nivel, setNivel] = useState<number | null>(null)
  return <section className="contenido-caja beneficios-directorio">
    <div className="contenido-cabecera"><h2>Familias de logros</h2>
      <button className="boton" onClick={() => setCreando(true)}>Nueva familia</button></div>
    <EstadoConsulta pendiente={consulta.isPending} error={consulta.error} hijos={
      <div className="tabla-envoltura"><table className="tabla"><thead><tr>
        <th>Familia</th><th>Métrica</th><th>Niveles</th><th>Acción</th>
      </tr></thead><tbody>{consulta.data?.datos.map((f) => <tr key={f.codigo}>
        <td>{f.nombre}<div className="secundario">{f.codigo}</div></td><td>{f.metrica}</td>
        <td>{f.niveles.map((n) => `${n.umbral_logro} (${n.puntos_recompensa} puntos)`).join(' · ')}</td>
        <td><button className="accion" onClick={() => setFamilia(f)}>Administrar niveles</button></td>
      </tr>)}</tbody></table></div>} />
    {creando && <Formulario titulo="Nueva familia de logros" alCerrar={() => setCreando(false)}
      alEnviar={async (f) => { await escribir.mutateAsync({ ruta: `${BASE}/logros`, metodo: 'POST',
        cuerpo: { codigo: texto(f, 'codigo'), nombre: texto(f, 'nombre'),
          descripcion: texto(f, 'descripcion') || null, metrica: texto(f, 'metrica'),
          niveles: [{ umbral_logro: numero(f, 'umbral'), puntos_recompensa: numero(f, 'puntos') }] } }) }}>
      <Campo nombre="codigo" etiqueta="Código único" /><Campo nombre="nombre" etiqueta="Nombre" />
      <Campo nombre="descripcion" etiqueta="Descripción" requerido={false} />
       <label>Métrica<select name="metrica">
         {['reciclajes', 'reportes', 'calificaciones', 'racha']
           .map((m) => <option key={m} value={m}>{m}</option>)}
         {categorias.data?.filter((c) => c.activo !== false && c.codigo &&
           /^[a-z0-9_]{1,20}$/.test(c.codigo)).map((c) =>
           <option key={c.categoria_residuo_id} value={`categoria:${c.codigo}`}>
             Material: {c.nombre}</option>)}
       </select></label>
       {categorias.isPending && <p role="status">Cargando materiales para logros…</p>}
       {categorias.isError && <p className="nota">No se cargaron los materiales; puedes elegir otra métrica.</p>}
      <Campo nombre="umbral" etiqueta="Meta inicial" tipo="number" defecto={1} />
      <Campo nombre="puntos" etiqueta="Puntos iniciales" tipo="number" defecto={10} />
    </Formulario>}
    {familia && <div className="contenido-caja"><h3>{familia.nombre} · niveles</h3>
      <p className="nota">Máximo cinco niveles; metas estrictamente crecientes.</p>
      <ul>{familia.niveles.map((n) => <li key={n.logro_id}>
        Meta {n.umbral_logro} · {n.puntos_recompensa} puntos{' '}
        <button className="accion" onClick={() => setNivel(n.logro_id)}>Editar</button>
      </li>)}</ul>
      <button className="boton boton-secundario" onClick={() => setFamilia(null)}>Cerrar</button>
      <Formulario titulo="Nombre y descripción" alCerrar={() => setFamilia(null)}
        alEnviar={async (f) => { await escribir.mutateAsync({
          ruta: `${BASE}/logros/${familia.codigo}`, metodo: 'PATCH',
          cuerpo: { nombre: texto(f, 'nombre'), descripcion: texto(f, 'descripcion') || null },
        }) }}>
        <Campo nombre="nombre" etiqueta="Nombre" defecto={familia.nombre} />
        <Campo nombre="descripcion" etiqueta="Descripción" defecto={familia.descripcion} requerido={false} />
      </Formulario>
      {familia.niveles.length < 5 && <Formulario titulo="Agregar nivel" alCerrar={() => setFamilia(null)}
        alEnviar={async (f) => { await escribir.mutateAsync({
          ruta: `${BASE}/logros/${familia.codigo}/niveles`, metodo: 'POST',
          cuerpo: { umbral_logro: numero(f, 'umbral'), puntos_recompensa: numero(f, 'puntos') },
        }) }}>
        <Campo nombre="umbral" etiqueta="Meta mayor a la anterior" tipo="number"
          defecto={familia.niveles.at(-1)!.umbral_logro + 1} />
        <Campo nombre="puntos" etiqueta="Puntos" tipo="number" defecto={10} />
      </Formulario>}
      {nivel !== null && <Formulario key={nivel} titulo={`Editar nivel #${nivel}`}
        alCerrar={() => { setNivel(null); setFamilia(null) }} alEnviar={async (f) => {
          await escribir.mutateAsync({ ruta: `${BASE}/logros/${familia.codigo}/niveles/${nivel}`,
            metodo: 'PATCH', cuerpo: { umbral_logro: numero(f, 'umbral'),
              puntos_recompensa: numero(f, 'puntos') } })
        }}>
        <Campo nombre="umbral" etiqueta="Meta" tipo="number"
          defecto={familia.niveles.find((n) => n.logro_id === nivel)?.umbral_logro} />
        <Campo nombre="puntos" etiqueta="Puntos" tipo="number"
          defecto={familia.niveles.find((n) => n.logro_id === nivel)?.puntos_recompensa} />
      </Formulario>}
    </div>}
  </section>
}

function Eventos() {
  const [pagina, setPagina] = useState(1)
  const consulta = useLista<Evento>('/admin/eventos', { pagina, por_pagina: 10 })
  const [editar, setEditar] = useState<Evento | 'nuevo' | null>(null)
  const [detalleId, setDetalleId] = useState<number | null>(null)
  const [confirmarId, setConfirmarId] = useState<number | null>(null)
  const detalle = useDetalle<Evento>(detalleId ? `/admin/eventos/${detalleId}` : null)
  const [error, setError] = useState('')
  const escribir = useEscribir()
  const actual = editar === 'nuevo' ? null : editar
  return <section className="contenido-caja beneficios-directorio">
    <div className="contenido-cabecera"><h2>Eventos de reciclaje</h2>
      <button className="boton" onClick={() => setEditar('nuevo')}>Nuevo evento</button></div>
    {error && <p className="alerta alerta-error" role="alert">{error}</p>}
    <EstadoConsulta pendiente={consulta.isPending} error={consulta.error} hijos={
      <div className="tabla-envoltura"><table className="tabla"><thead><tr>
        <th>Evento</th><th>Fecha y lugar</th><th>Inscritos / cupos</th><th>Acciones</th>
      </tr></thead><tbody>{consulta.data?.datos.map((e) => <tr key={e.evento_reciclaje_id}>
        <td>{e.nombre_evento}</td><td>{fecha(e.fecha_inicio)}<div>{e.lugar ?? 'Lugar sin informar'}</div></td>
        <td>{e.inscritos} / {e.cupos ?? 'Sin límite'}</td><td>
          <button className="accion" onClick={() => setDetalleId(e.evento_reciclaje_id)}>Inscritos</button>{' · '}
          <button className="accion" onClick={() => setEditar(e)}>Editar</button>{' · '}
          <button className="accion" disabled={escribir.isPending || e.inscritos > 0}
            title={e.inscritos ? 'No se elimina un evento con inscritos' : undefined}
            onClick={() => setConfirmarId(e.evento_reciclaje_id)}>Eliminar</button>
        </td>
      </tr>)}</tbody></table></div>} />
    <div className="paginacion"><span>Página {pagina} · {consulta.data?.paginacion?.total ?? 0} eventos</span>
      <button disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>Anterior</button>
      <button disabled={pagina * 10 >= (consulta.data?.paginacion?.total ?? 0)}
        onClick={() => setPagina(pagina + 1)}>Siguiente</button></div>
    {confirmarId && <div className="alerta" role="group" aria-label="Confirmar eliminación">
      <p>¿Eliminar el evento #{confirmarId}? Esta acción no se puede deshacer.</p>
      <button className="boton" disabled={escribir.isPending} onClick={() => {
        setError('')
        void escribir.mutateAsync({ ruta: `/admin/eventos/${confirmarId}`, metodo: 'DELETE' })
          .then(() => setConfirmarId(null)).catch((err: unknown) => setError(errorDe(err)))
      }}>Confirmar eliminación</button>{' '}
      <button className="boton boton-secundario" onClick={() => setConfirmarId(null)}>Cancelar</button>
    </div>}
    {detalleId && <div className="contenido-caja"><h3>Inscritos del evento #{detalleId}</h3>
      <EstadoConsulta pendiente={detalle.isPending} error={detalle.error} hijos={
        <ul>{detalle.data?.usuarios_inscritos?.map((u) => <li key={u.usuario_id}>
          Usuario #{u.usuario_id} · {fecha(u.fecha_inscripcion)}</li>)}
          {!detalle.data?.usuarios_inscritos?.length && <li>Sin inscritos</li>}</ul>} />
      <button className="boton boton-secundario" onClick={() => setDetalleId(null)}>Cerrar</button>
    </div>}
    {editar && <Formulario key={actual?.evento_reciclaje_id ?? 'nuevo'}
       titulo={actual ? 'Editar evento' : 'Nuevo evento'} alCerrar={() => setEditar(null)}
       alEnviar={async (f) => {
         if (numero(f, 'entidad') <= 0) throw new Error('Selecciona una entidad antes de guardar.')
         await escribir.mutateAsync({ ruta: actual ? `/admin/eventos/${actual.evento_reciclaje_id}` : '/admin/eventos',
          metodo: actual ? 'PATCH' : 'POST',
          cuerpo: { nombre_evento: texto(f, 'nombre_evento'), entidad_administradora_id: numero(f, 'entidad'),
            punto_reciclaje_id: texto(f, 'punto') ? numero(f, 'punto') : null,
            descripcion: texto(f, 'descripcion') || null, lugar: texto(f, 'lugar') || null,
            fecha_inicio: fechaIso(texto(f, 'inicio')), fecha_fin: fechaIso(texto(f, 'fin')),
            cupos: texto(f, 'cupos') ? numero(f, 'cupos') : null,
            puntos_bonificacion: numero(f, 'puntos') } })
      }}>
      <Campo nombre="nombre_evento" etiqueta="Nombre" defecto={actual?.nombre_evento} />
      <SelectoresEvento actual={actual} />
      <Campo nombre="lugar" etiqueta="Lugar" defecto={actual?.lugar} requerido={false} />
      <label>Descripción<textarea name="descripcion" defaultValue={actual?.descripcion ?? ''} /></label>
      <Campo nombre="inicio" etiqueta="Inicio" tipo="datetime-local"
        defecto={actual?.fecha_inicio ? fechaLocal(actual.fecha_inicio) : undefined} />
      <Campo nombre="fin" etiqueta="Fin" tipo="datetime-local"
        defecto={actual?.fecha_fin ? fechaLocal(actual.fecha_fin) : undefined} />
      <Campo nombre="cupos" etiqueta="Cupos (vacío = sin límite)" tipo="number"
        defecto={actual?.cupos} requerido={false} />
      <Campo nombre="puntos" etiqueta="Puntos extra" tipo="number" defecto={actual?.puntos_bonificacion ?? 0} />
    </Formulario>}
  </section>
}

function SelectoresEvento({ actual }: { actual: Evento | null }) {
  const { sesion } = useAuth()
  const [entidad, setEntidad] = useState(actual?.entidad_administradora_id ?? 0)
  const [punto, setPunto] = useState(actual?.punto_reciclaje_id ?? 0)
  const [paginaEntidad, setPaginaEntidad] = useState(1)
  const [paginaPunto, setPaginaPunto] = useState(1)
  const [buscarEntidad, setBuscarEntidad] = useState('')
  const [buscarPunto, setBuscarPunto] = useState('')
  const entidades = useQuery({
    queryKey: ['evento-selector', sesion?.usuarioId, 'entidades', paginaEntidad, buscarEntidad],
    queryFn: () => pedir<Paginado<EntidadSimple>>('/admin/entidades',
      { consulta: { pagina: paginaEntidad, por_pagina: 100, buscar: buscarEntidad || undefined } }),
  })
  const puntos = useQuery({
    queryKey: ['evento-selector', sesion?.usuarioId, 'puntos', entidad, paginaPunto, buscarPunto],
    queryFn: () => pedir<ListaPuntos>('/admin/puntos',
      { consulta: { pagina: paginaPunto, por_pagina: 100, entidad_administradora_id: entidad,
        buscar: buscarPunto || undefined } }),
    enabled: entidad > 0,
  })
  const entidadActual = entidades.data?.datos.find((e) => e.entidad_administradora_id === entidad)
  const puntoActual = puntos.data?.datos.find((p) => p.punto_reciclaje_id === punto)
  return <>
    <label>Buscar entidad por nombre
      <input type="search" maxLength={100} value={buscarEntidad}
        onChange={(e) => { setBuscarEntidad(e.target.value); setPaginaEntidad(1) }} />
    </label>
    <label>Entidad administradora
      <select name="entidad" required value={entidad || ''} disabled={entidades.isPending || entidades.isError}
        onChange={(e) => { setEntidad(Number(e.target.value)); setPunto(0); setPaginaPunto(1) }}>
        <option value="">Selecciona una entidad</option>
        {entidad > 0 && !entidadActual && <option value={entidad}>Entidad #{entidad} (seleccionada)</option>}
        {entidades.data?.datos.map((e) => <option key={e.entidad_administradora_id}
          value={e.entidad_administradora_id}>{e.nombre}</option>)}
      </select>
    </label>
    {(entidades.isPending || entidades.isError) && entidad > 0 &&
      <input type="hidden" name="entidad" value={entidad} />}
    {entidades.isPending && <p role="status">Cargando entidades…</p>}
    {entidades.isError && <p className="alerta alerta-error" role="alert">
      No se pudieron cargar las entidades. <button type="button" onClick={() => void entidades.refetch()}>Reintentar</button>
    </p>}
    {entidades.data && <div className="paginacion">
      <span>Entidades: página {paginaEntidad} de {Math.max(1, Math.ceil(entidades.data.paginacion.total / 100))}</span>
      <button type="button" disabled={paginaEntidad === 1} onClick={() => setPaginaEntidad(paginaEntidad - 1)}>Anterior</button>
      <button type="button" disabled={paginaEntidad * 100 >= entidades.data.paginacion.total}
        onClick={() => setPaginaEntidad(paginaEntidad + 1)}>Siguiente</button>
    </div>}
    <label>Buscar punto de reciclaje de la entidad (opcional)
      <input type="search" maxLength={100} value={buscarPunto} disabled={!entidad}
        onChange={(e) => { setBuscarPunto(e.target.value); setPaginaPunto(1) }} />
    </label>
    <label>Punto de reciclaje (opcional)
      <select name="punto" value={punto || ''} disabled={!entidad || puntos.isPending || puntos.isError}
        onChange={(e) => setPunto(Number(e.target.value))}>
        <option value="">Sin punto</option>
        {punto > 0 && (!puntoActual || puntoActual.entidad_administradora_id !== entidad) &&
          <option value={punto}>Punto #{punto} (seleccionado)</option>}
        {puntos.data?.datos.map((p) => <option key={p.punto_reciclaje_id}
          value={p.punto_reciclaje_id}>{p.nombre} · {p.comuna}</option>)}
      </select>
    </label>
    {punto > 0 && (!entidad || puntos.isPending || puntos.isError) &&
      <input type="hidden" name="punto" value={punto} />}
    {entidad > 0 && puntos.isPending && <p role="status">Cargando puntos…</p>}
    {puntos.isError && <p className="alerta alerta-error" role="alert">
      No se pudieron cargar los puntos. <button type="button" onClick={() => void puntos.refetch()}>Reintentar</button>
    </p>}
    {puntos.data && <div className="paginacion">
      <span>Puntos de la entidad: página {paginaPunto} de {Math.max(1, Math.ceil(puntos.data.paginacion.total / 100))}
        {!puntos.data.datos.length && ' · Sin resultados'}</span>
      <button type="button" disabled={paginaPunto === 1} onClick={() => setPaginaPunto(paginaPunto - 1)}>Anterior</button>
      <button type="button" disabled={paginaPunto * 100 >= puntos.data.paginacion.total}
        onClick={() => setPaginaPunto(paginaPunto + 1)}>Siguiente</button>
    </div>}
  </>
}

const ESTADOS_SERVICIO: (EstadoServicio | '')[] = ['', 'pendiente', 'activo', 'rechazado', 'inactivo']
function Servicios() {
  const [pagina, setPagina] = useState(1)
  const [estado, setEstado] = useState<EstadoServicio | ''>('')
  const consulta = useLista<Servicio>('/admin/servicios', { pagina, por_pagina: 10, estado })
  const [editar, setEditar] = useState<Servicio | 'nuevo' | null>(null)
  const [rechazar, setRechazar] = useState<number | null>(null)
  const [error, setError] = useState('')
  const escribir = useEscribir()
  const actual = editar === 'nuevo' ? null : editar
  async function accion(id: number, tipo: 'aprobar' | 'desactivar' | 'reactivar') {
    setError('')
    try { await escribir.mutateAsync({ ruta: `/admin/servicios/${id}/${tipo}`, metodo: 'POST' }) }
    catch (err) { setError(errorDe(err)) }
  }
  return <section className="contenido-caja beneficios-directorio">
    <div className="contenido-cabecera"><h2>Servicios de terceros</h2>
      <button className="boton" onClick={() => setEditar('nuevo')}>Nuevo servicio</button></div>
    <label>Estado <select aria-label="Estado de servicio" value={estado}
      onChange={(e) => { setEstado(e.target.value as EstadoServicio | ''); setPagina(1) }}>
      {ESTADOS_SERVICIO.map((v) => <option key={v} value={v}>{v || 'Todos'}</option>)}
    </select></label>
    {error && <p className="alerta alerta-error" role="alert">{error}</p>}
    <EstadoConsulta pendiente={consulta.isPending} error={consulta.error} hijos={
      <div className="tabla-envoltura"><table className="tabla"><thead><tr>
        <th>Servicio</th><th>Contacto</th><th>Cobertura</th><th>Estado</th><th>Acciones</th>
      </tr></thead><tbody>{consulta.data?.datos.map((s) => <tr key={s.servicio_tercero_id}>
        <td>{s.nombre}<div>{s.descripcion}</div></td><td>{s.contacto}</td>
        <td>{s.comunas.join(', ')}<div>{s.materiales.join(', ')}</div></td>
        <td>{s.estado}{s.motivo_rechazo && <div className="secundario">{s.motivo_rechazo}</div>}</td>
        <td>{['activo', 'inactivo'].includes(s.estado) && <>
          <button className="accion" onClick={() => setEditar(s)}>Editar</button>{' · '}</>}
          {s.estado === 'pendiente' && <>
            <button className="accion" disabled={escribir.isPending}
              onClick={() => void accion(s.servicio_tercero_id, 'aprobar')}>Aprobar</button>{' · '}
            <button className="accion" onClick={() => setRechazar(s.servicio_tercero_id)}>Rechazar</button></>}
          {s.estado === 'activo' && <button className="accion" disabled={escribir.isPending}
            onClick={() => void accion(s.servicio_tercero_id, 'desactivar')}>Desactivar</button>}
          {s.estado === 'inactivo' && <button className="accion" disabled={escribir.isPending}
            onClick={() => void accion(s.servicio_tercero_id, 'reactivar')}>Reactivar</button>}
        </td>
      </tr>)}</tbody></table></div>} />
    <div className="paginacion"><span>Página {pagina} · {consulta.data?.paginacion?.total ?? 0} servicios</span>
      <button disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>Anterior</button>
      <button disabled={pagina * 10 >= (consulta.data?.paginacion?.total ?? 0)}
        onClick={() => setPagina(pagina + 1)}>Siguiente</button></div>
    {rechazar && <Formulario titulo={`Rechazar servicio #${rechazar}`}
      alCerrar={() => setRechazar(null)} alEnviar={async (f) => {
        await escribir.mutateAsync({ ruta: `/admin/servicios/${rechazar}/rechazar`,
          metodo: 'POST', cuerpo: { motivo: texto(f, 'motivo') } })
      }}><label>Motivo<textarea name="motivo" required maxLength={500} /></label></Formulario>}
    {editar && <Formulario key={actual?.servicio_tercero_id ?? 'nuevo'}
      titulo={actual ? 'Editar servicio' : 'Nuevo servicio'} alCerrar={() => setEditar(null)}
      alEnviar={async (f) => {
        await escribir.mutateAsync({ ruta: actual ? `/admin/servicios/${actual.servicio_tercero_id}` :
          '/admin/servicios', metodo: actual ? 'PATCH' : 'POST',
          cuerpo: { nombre: texto(f, 'nombre'), contacto: texto(f, 'contacto'),
            descripcion: texto(f, 'descripcion') || null, comunas: lista(f, 'comunas'),
            materiales: lista(f, 'materiales'), retira_a_domicilio: f.has('retira'),
            horario: null } })
      }}>
      <Campo nombre="nombre" etiqueta="Nombre" defecto={actual?.nombre} />
      <Campo nombre="contacto" etiqueta="Contacto" defecto={actual?.contacto} />
      <label>Descripción<textarea name="descripcion" defaultValue={actual?.descripcion ?? ''} /></label>
      <Campo nombre="comunas" etiqueta="Comunas (separadas por comas)" defecto={actual?.comunas.join(', ')} />
      <Campo nombre="materiales" etiqueta="Materiales (separados por comas)" defecto={actual?.materiales.join(', ')} />
      <label><input type="checkbox" name="retira" defaultChecked={actual?.retira_a_domicilio} />
        Retira a domicilio</label>
    </Formulario>}
  </section>
}
