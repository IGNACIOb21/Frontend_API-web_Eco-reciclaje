import { useState } from 'react'
import { ROL_PANEL } from '../services/auth'
import { useBeneficios, useCanjes, useEstadoBeneficio, type Beneficio } from '../api/beneficios'
import { ESTADOS_CANJE, type EstadoCanje } from '../api/tipos'
import { useAuth } from '../auth/AuthContext'
import { FormularioBeneficio } from '../components/FormularioBeneficio'
import { GestionCanje } from '../components/GestionCanje'

const fecha = (valor: string | null) => valor ? new Date(valor).toLocaleString('es-CL') : 'Sin límite'

/** F3-09 todavía autoriza solo administradores de plataforma. */
export function Beneficios() {
  const { sesion } = useAuth()
  if (!sesion) return null
  if (!sesion.roles.includes(ROL_PANEL)) {
    return <><h1>Beneficios y canjes</h1><p className="nota">
      El acceso por entidad estará disponible al integrar los permisos de F2-05.
    </p></>
  }
  return <GestionBeneficios key={sesion.usuarioId} />
}

function GestionBeneficios() {
  const [vista, setVista] = useState<'beneficios' | 'canjes'>('beneficios')
  const [mensaje, setMensaje] = useState('')
  return <>
    <div className="eyebrow">F4-09 · Beneficios y canjes</div>
    <h1>Beneficios y canjes</h1>
    <p className="subtitulo">Gestiona el catálogo y procesa los retiros de los usuarios.</p>
    <div className="beneficios-vistas" role="group" aria-label="Vista">
      <button type="button" className={`boton ${vista !== 'beneficios' ? 'boton-secundario' : ''}`}
        aria-pressed={vista === 'beneficios'} onClick={() => setVista('beneficios')}>Catálogo de beneficios</button>
      <button type="button" className={`boton ${vista !== 'canjes' ? 'boton-secundario' : ''}`}
        aria-pressed={vista === 'canjes'} onClick={() => setVista('canjes')}>Canjes</button>
    </div>
    {mensaje && <div className="mensaje mensaje-exito" role="status">{mensaje}</div>}
    {vista === 'beneficios' ? <Catalogo alInformar={setMensaje} /> : <Canjes alInformar={setMensaje} />}
  </>
}

function Paginacion({ pagina, total, pendiente, alCambiar }: {
  pagina: number; total: number; pendiente: boolean; alCambiar: (pagina: number) => void
}) {
  const paginas = Math.max(1, Math.ceil(total / 10))
  return <div className="paginacion">
    <span>{total} registros · página {pagina} de {paginas}</span>
    <button type="button" disabled={pendiente || pagina <= 1} onClick={() => alCambiar(pagina - 1)}>Anterior</button>
    <button type="button" disabled={pendiente || pagina >= paginas} onClick={() => alCambiar(pagina + 1)}>Siguiente</button>
  </div>
}

function ImagenBeneficio({ url, nombre }: { url: string; nombre: string }) {
  const [fallo, setFallo] = useState(false)
  if (fallo || !/^https?:\/\//i.test(url)) return <div className="secundario">Imagen no disponible</div>
  return <img className="beneficio-imagen" src={url} alt={nombre} loading="lazy" referrerPolicy="no-referrer"
    onError={() => setFallo(true)} />
}

function Catalogo({ alInformar }: { alInformar: (mensaje: string) => void }) {
  const [pagina, setPagina] = useState(1)
  const [formulario, setFormulario] = useState<{ beneficio: Beneficio | null } | null>(null)
  const [error, setError] = useState('')
  const consulta = useBeneficios(pagina)
  const estado = useEstadoBeneficio()
  async function alternar(beneficio: Beneficio) {
    if (estado.isPending) return
    setError('')
    try {
      const activo = beneficio.activo === false
      await estado.mutateAsync({ id: beneficio.canjeo_beneficio_id, activo })
      alInformar(activo ? 'Beneficio reactivado.' : 'Beneficio desactivado; se conserva su historial.')
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado.') }
  }
  return <>
    <section className="contenido-caja beneficios-directorio" aria-label="Catálogo de beneficios">
      <div className="contenido-cabecera"><h2>Catálogo</h2>
        <div className="beneficios-vistas">
          <button className="boton-enlace" type="button" disabled={consulta.isFetching} onClick={() => void consulta.refetch()}>Actualizar</button>
          <button className="boton" type="button" onClick={() => setFormulario({ beneficio: null })}>Crear beneficio</button>
        </div>
      </div>
      {error && <p className="alerta alerta-error" role="alert">{error}</p>}
      {consulta.isError && <p className="alerta alerta-error" role="alert">{consulta.error.message}</p>}
      {consulta.isPending ? <p className="alerta" role="status">Cargando beneficios…</p> :
        !consulta.isError && <div className="tabla-envoltura"><table className="tabla">
          <thead><tr><th>Beneficio</th><th>Costo / cupos</th><th>Entidad</th><th>Vigencia</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>{consulta.data?.datos.map((b) => <tr key={b.canjeo_beneficio_id}>
            <td>{b.imagen_url && <ImagenBeneficio key={b.imagen_url} url={b.imagen_url} nombre={b.nombre_beneficio} />}
              <strong>{b.nombre_beneficio}</strong><div className="secundario">{b.descripcion}</div></td>
            <td>{b.costo_puntos} puntos<div className="secundario">Cupos totales: {b.cantidad_disponible ?? 'Sin límite'}</div></td>
            <td>{b.entidad_nombre}</td>
            <td><div>Inicio: {fecha(b.vigencia_inicio)}</div><div>Fin: {fecha(b.vigencia_fin)}</div></td>
            <td><span className={`insignia ${b.activo === false ? 'estado-fuera_servicio' : 'estado-operativo'}`}>
              {b.activo === false ? 'Inactivo' : 'Activo'}</span></td>
            <td><button className="accion" type="button" aria-label={`Editar ${b.nombre_beneficio}`}
              onClick={() => setFormulario({ beneficio: b })}>Editar</button>{' · '}
              <button className="accion" type="button" disabled={estado.isPending} onClick={() => void alternar(b)}>
                {b.activo === false ? 'Reactivar' : 'Desactivar'}</button></td>
          </tr>)}
          {!consulta.data?.datos.length && <tr><td colSpan={6} className="celda-vacia">Todavía no hay beneficios.</td></tr>}</tbody>
        </table></div>}
      <Paginacion pagina={pagina} total={consulta.data?.paginacion.total ?? 0} pendiente={consulta.isFetching} alCambiar={setPagina} />
    </section>
    {formulario && <FormularioBeneficio beneficio={formulario.beneficio} alCerrar={() => setFormulario(null)}
      alGuardar={(mensaje) => { setFormulario(null); setPagina(1); alInformar(mensaje) }} />}
  </>
}

function Canjes({ alInformar }: { alInformar: (mensaje: string) => void }) {
  const [pagina, setPagina] = useState(1)
  const [estado, setEstado] = useState<EstadoCanje | ''>('')
  const [id, setId] = useState<number | null>(null)
  const consulta = useCanjes(pagina, estado)
  return <>
    <section className="contenido-caja beneficios-directorio" aria-label="Lista de canjes">
      <div className="contenido-cabecera"><h2>Canjes</h2>
        <button className="boton-enlace" type="button" disabled={consulta.isFetching} onClick={() => void consulta.refetch()}>Actualizar</button></div>
      <div className="filtros">
        <select aria-label="Estado del canje" value={estado} onChange={(e) => { setEstado(e.target.value as EstadoCanje | ''); setPagina(1) }}>
          <option value="">Todos los estados</option>
          {ESTADOS_CANJE.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      {consulta.isError && <p className="alerta alerta-error" role="alert">{consulta.error.message}</p>}
      {consulta.isPending ? <p className="alerta" role="status">Cargando canjes…</p> :
        !consulta.isError && <div className="tabla-envoltura"><table className="tabla">
          <thead><tr><th>Canje / usuario</th><th>Beneficio</th><th>Fecha</th><th>Estado</th><th>Acción</th></tr></thead>
          <tbody>{consulta.data?.datos.map((c) => <tr key={c.canjeo_id}>
            <td>#{c.canjeo_id}<div className="secundario">Usuario #{c.usuario_id}</div></td>
            <td>{c.nombre_beneficio}</td><td>{c.fecha ? fecha(c.fecha) : 'Sin fecha'}</td>
            <td>{c.estado_canje ?? 'Sin estado'}</td>
            <td><button className="accion" type="button" aria-label={`Abrir canje ${c.canjeo_id}`} onClick={() => setId(c.canjeo_id)}>
              {c.estado_canje === 'pendiente' || c.estado_canje === 'aprobado' ? 'Gestionar' : 'Ver detalle'}</button></td>
          </tr>)}
          {!consulta.data?.datos.length && <tr><td colSpan={5} className="celda-vacia">No hay canjes con ese estado.</td></tr>}</tbody>
        </table></div>}
      <Paginacion pagina={pagina} total={consulta.data?.paginacion.total ?? 0} pendiente={consulta.isFetching} alCambiar={setPagina} />
    </section>
    {id !== null && <GestionCanje key={id} id={id} alCerrar={() => setId(null)}
      alGuardar={(mensaje) => { setId(null); setPagina(1); alInformar(mensaje) }} />}
  </>
}
