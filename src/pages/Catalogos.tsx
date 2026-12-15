import { useState, type FormEvent } from 'react'
import { useCategorias, useEntidades, useEstadoCatalogo, useGuardarCatalogo } from '../api/consultas'
import { TIPOS_ENTIDAD, type CategoriaResiduo, type EntidadAdministradora } from '../api/tipos'
import { ErrorApi } from '../services/api'

type Tipo = 'categorias' | 'entidades'
type Registro = CategoriaResiduo | EntidadAdministradora
const nombreDe = (registro: Registro) => registro.nombre

/** F4-05: gestión de catálogos. La API valida permisos y datos de nuevo. */
export function Catalogos({ tipo }: { tipo: Tipo }) {
  const categorias = useCategorias()
  const [busqueda, setBusqueda] = useState('')
  const [pagina, setPagina] = useState(1)
  const entidades = useEntidades(tipo === 'entidades', pagina, busqueda)
  const guardar = useGuardarCatalogo(tipo)
  const cambiarEstado = useEstadoCatalogo(tipo)
  const consulta = tipo === 'categorias' ? categorias : entidades
  const registros: Registro[] = tipo === 'categorias' ? categorias.data ?? [] : entidades.data?.datos ?? []
  const [editando, setEditando] = useState<Registro | null>(null)
  const [formulario, setFormulario] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [campos, setCampos] = useState({
    nombre: '', codigo: '', color: '#235b39', icono: '', descripcion: '', destino: '',
    tipoEntidad: 'otra', correo: '',
  })
  const titulo = tipo === 'categorias' ? 'Categorías de residuos' : 'Entidades administradoras'

  function abrir(registro: Registro | null) {
    setEditando(registro)
    setError('')
    setCampos(registro ? 'categoria_residuo_id' in registro ? {
      nombre: registro.nombre, codigo: registro.codigo ?? '', color: registro.codigo_color,
      icono: registro.icono ?? '', descripcion: registro.descripcion_categoria ?? '',
      destino: registro.destino_reciclaje ?? '', tipoEntidad: 'otra', correo: '',
    } : {
      nombre: registro.nombre, codigo: '', color: '#235b39', icono: '', descripcion: '', destino: '',
      tipoEntidad: registro.tipo_entidad, correo: registro.correo_contacto ?? '',
    } : {
      nombre: '', codigo: '', color: '#235b39', icono: '', descripcion: '', destino: '',
      tipoEntidad: 'otra', correo: '',
    })
    setFormulario(true)
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setError('')
    const id = editando && (tipo === 'categorias'
      ? (editando as CategoriaResiduo).categoria_residuo_id
      : (editando as EntidadAdministradora).entidad_administradora_id)
    const datos = tipo === 'categorias' ? {
      nombre_categoria: campos.nombre.trim(), codigo: campos.codigo.trim(),
      codigo_color: campos.color, icono: campos.icono.trim() || null,
      descripcion_categoria: campos.descripcion.trim() || null,
      destino_reciclaje: campos.destino.trim() || null,
    } : {
      nombre_entidad: campos.nombre.trim(), tipo_entidad: campos.tipoEntidad,
      correo_contacto: campos.correo.trim() || null,
    }
    try {
      await guardar.mutateAsync({ id: id || undefined, datos })
      setFormulario(false)
      setPagina(1)
      setMensaje(editando ? 'Registro actualizado.' : 'Registro creado.')
    } catch (err) {
      setError(err instanceof ErrorApi ? err.message : 'No se pudo guardar el registro.')
    }
  }

  async function alternar(registro: Registro) {
    const activo = registro.activo !== false
    const id = 'categoria_residuo_id' in registro ? registro.categoria_residuo_id : registro.entidad_administradora_id
    try {
      await cambiarEstado.mutateAsync({ id, activo: !activo })
      setMensaje(activo ? 'Registro desactivado; se conserva el historial.' : 'Registro reactivado.')
    } catch (err) {
      setError(err instanceof ErrorApi ? err.message : 'No se pudo cambiar el estado.')
    }
  }

  const visibles = tipo === 'categorias'
    ? registros.filter((r) => nombreDe(r).toLocaleLowerCase('es').includes(busqueda.toLocaleLowerCase('es')))
    : registros
  const total = tipo === 'categorias' ? visibles.length : entidades.data?.paginacion.total ?? 0
  const paginas = Math.max(1, Math.ceil(total / 10))
  return (
    <>
      <div className="fila-titulo">
        <div><div className="eyebrow">F4-05 · Catálogos</div><h1>{titulo}</h1>
          <p className="subtitulo">Gestiona el catálogo sin borrar registros históricos.</p></div>
        <button className="boton" type="button" onClick={() => abrir(null)}>+ Agregar</button>
      </div>
      {mensaje && <div className="mensaje mensaje-exito" role="status">{mensaje}</div>}
      {error && !formulario && <div className="mensaje mensaje-error" role="alert">{error}</div>}
      <section className="contenido-caja" aria-label={titulo}>
        <div className="contenido-cabecera"><h2>Directorio</h2></div>
        <div className="filtros"><input type="search" aria-label={`Buscar en ${titulo}`}
          placeholder="Buscar por nombre" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(1) }} /></div>
        {consulta.isError && <p className="alerta alerta-error" role="alert">{consulta.error.message}</p>}
        {consulta.isPending ? <p className="alerta">Cargando catálogo…</p> : <div className="tabla-envoltura">
          <table className="tabla"><thead><tr><th>Nombre</th><th>{tipo === 'categorias' ? 'Código / color' : 'Tipo / contacto'}</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>
              {(tipo === 'categorias' ? visibles.slice((pagina - 1) * 10, pagina * 10) : visibles).map((r) =>
                <tr key={'categoria_residuo_id' in r ? r.categoria_residuo_id : r.entidad_administradora_id}>
                  <td><strong>{r.nombre}</strong></td>
                  <td>{'categoria_residuo_id' in r ? <>{r.codigo} · <span style={{ color: r.codigo_color }}>■</span> {r.codigo_color}</>
                    : <>{r.tipo_entidad}<div className="secundario">{r.correo_contacto}</div></>}</td>
                  <td><span className={`insignia ${r.activo === false ? 'estado-fuera_servicio' : 'estado-operativo'}`}>{r.activo === false ? 'Inactivo' : 'Activo'}</span></td>
                  <td><button className="accion" type="button" onClick={() => abrir(r)}>Editar</button>{' · '}
                    <button className="accion" type="button" disabled={cambiarEstado.isPending} onClick={() => void alternar(r)}>
                      {r.activo === false ? 'Reactivar' : 'Desactivar'}</button></td>
                </tr>)}
              {!visibles.length && <tr><td colSpan={4} className="celda-vacia">No hay registros con esa búsqueda.</td></tr>}
            </tbody></table>
        </div>}
        <div className="paginacion"><span>{total} registros · página {pagina} de {paginas}</span>
          <button disabled={consulta.isFetching || pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</button>
          <button disabled={consulta.isFetching || pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Siguiente</button></div>
      </section>
      {formulario && <div className="catalogo-overlay" role="presentation">
        <section className="catalogo-dialogo" role="dialog" aria-modal="true" aria-labelledby="catalogo-titulo"
          onKeyDown={(e) => { if (e.key === 'Escape') setFormulario(false) }}>
          <form className="modal" onSubmit={(e) => void enviar(e)}>
            <h2 id="catalogo-titulo">{editando ? 'Editar' : 'Agregar'} {tipo === 'categorias' ? 'categoría' : 'entidad'}</h2>
            <label htmlFor="catalogo-nombre">Nombre</label>
            <input id="catalogo-nombre" autoFocus required maxLength={tipo === 'categorias' ? 50 : 100} value={campos.nombre}
              onChange={(e) => setCampos({ ...campos, nombre: e.target.value })} />
            {tipo === 'categorias' ? <>
              <label htmlFor="catalogo-codigo">Código</label><input id="catalogo-codigo" required maxLength={30} value={campos.codigo}
                onChange={(e) => setCampos({ ...campos, codigo: e.target.value })} />
              <label htmlFor="catalogo-color">Color</label><input id="catalogo-color" type="color" value={campos.color}
                onChange={(e) => setCampos({ ...campos, color: e.target.value })} />
              <label htmlFor="catalogo-icono">Icono (nombre)</label><input id="catalogo-icono" maxLength={40} value={campos.icono}
                onChange={(e) => setCampos({ ...campos, icono: e.target.value })} />
              <label htmlFor="catalogo-descripcion">Descripción</label><textarea id="catalogo-descripcion" maxLength={1000} value={campos.descripcion}
                onChange={(e) => setCampos({ ...campos, descripcion: e.target.value })} />
              <label htmlFor="catalogo-destino">Destino de reciclaje</label><textarea id="catalogo-destino" maxLength={1000} value={campos.destino}
                onChange={(e) => setCampos({ ...campos, destino: e.target.value })} />
            </> : <>
              <label htmlFor="catalogo-tipo">Tipo</label><select id="catalogo-tipo" value={campos.tipoEntidad}
                onChange={(e) => setCampos({ ...campos, tipoEntidad: e.target.value })}>
                {TIPOS_ENTIDAD.map((t) => <option key={t} value={t}>{t.replace('_', ' ')}</option>)}</select>
              <label htmlFor="catalogo-correo">Correo de contacto</label><input id="catalogo-correo" type="email" maxLength={150} value={campos.correo}
                onChange={(e) => setCampos({ ...campos, correo: e.target.value })} />
            </>}
            {error && <p className="texto-error" role="alert">{error}</p>}
            <div className="acciones"><button className="boton boton-secundario" type="button" onClick={() => setFormulario(false)}>Cancelar</button>
              <button className="boton" type="submit" disabled={guardar.isPending}>{guardar.isPending ? 'Guardando…' : 'Guardar'}</button></div>
          </form>
        </section>
      </div>}
    </>
  )
}
