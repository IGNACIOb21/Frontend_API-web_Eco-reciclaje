import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useCategorias, useDetallePunto, useEditarPunto, type DetallePunto } from '../api/consultas'
import type { EntidadAdministradora, Paginado } from '../api/tipos'
import { useAuth } from '../auth/AuthContext'
import { ErrorApi, pedir } from '../services/api'

/** Lee siempre el detalle antes de editar; la lista no incluye horario ni contacto. */
export function EditarPunto({ id, alCerrar, alGuardar }: {
  id: number
  alCerrar: () => void
  alGuardar: () => void
}) {
  const detalle = useDetallePunto(id)
  return <div className="catalogo-overlay" role="presentation">
    <section className="catalogo-dialogo" role="dialog" aria-modal="true" aria-labelledby="editar-punto-titulo"
      onKeyDown={(e) => { if (e.key === 'Escape') alCerrar() }}>
      {detalle.isPending && <div className="modal">Cargando punto…</div>}
      {detalle.isError && <div className="modal">
        <p className="texto-error" role="alert">{detalle.error.message}</p>
        <button type="button" className="boton boton-secundario" onClick={alCerrar}>Cerrar</button>
      </div>}
      {detalle.data && <FormularioEditar key={id} punto={detalle.data} alCerrar={alCerrar} alGuardar={alGuardar} />}
    </section>
  </div>
}

function FormularioEditar({ punto, alCerrar, alGuardar }: {
  punto: DetallePunto
  alCerrar: () => void
  alGuardar: () => void
}) {
  const categorias = useCategorias()
  const { sesion } = useAuth()
  const [buscarEntidad, setBuscarEntidad] = useState('')
  const [paginaEntidad, setPaginaEntidad] = useState(1)
  const entidades = useQuery({
    queryKey: ['editar-punto-entidades', sesion?.usuarioId, paginaEntidad, buscarEntidad],
    queryFn: () => pedir<Paginado<EntidadAdministradora>>('/admin/entidades',
      { consulta: { pagina: paginaEntidad, por_pagina: 100, buscar: buscarEntidad || undefined } }),
  })
  const editar = useEditarPunto()
  const [datos, setDatos] = useState({
    nombre: punto.nombre_punto, direccion: punto.direccion_completa ?? '', comuna: punto.comuna ?? '',
    latitud: String(punto.coordenada_latitud), longitud: String(punto.coordenada_longitud),
    entidad: String(punto.entidad_administradora_id), contacto: punto.contacto ?? '',
    horario: punto.horario ? JSON.stringify(punto.horario, null, 2) : '',
  })
  const [materiales, setMateriales] = useState(punto.materiales)
  const [error, setError] = useState('')

  function cambiar(campo: keyof typeof datos, valor: string) {
    setDatos((actual) => ({ ...actual, [campo]: valor }))
  }
  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    setError('')
    if (!materiales.length) { setError('Selecciona al menos un material.'); return }
    let horario: Record<string, unknown> | null = null
    if (datos.horario.trim()) {
      try {
        const valor: unknown = JSON.parse(datos.horario)
        if (!valor || typeof valor !== 'object' || Array.isArray(valor)) throw new Error('Formato incorrecto')
        horario = valor as Record<string, unknown>
      } catch {
        setError('El horario debe ser un objeto JSON válido, por ejemplo {"lunes":"9 a 18"}.')
        return
      }
    }
    try {
      await editar.mutateAsync({ id: punto.punto_reciclaje_id, datos: {
        nombre_punto: datos.nombre.trim(), direccion_completa: datos.direccion.trim(), comuna: datos.comuna.trim(),
        coordenada_latitud: Number(datos.latitud), coordenada_longitud: Number(datos.longitud),
        entidad_administradora_id: Number(datos.entidad), contacto: datos.contacto.trim() || null, horario, materiales,
      } })
      alGuardar()
    } catch (err) {
      setError(err instanceof ErrorApi ? err.message : 'No se pudo actualizar el punto.')
    }
  }
  return <form className="modal" onSubmit={(e) => void guardar(e)}>
    <h2 id="editar-punto-titulo">Editar punto</h2>
    <label htmlFor="ep-nombre">Nombre</label>
    <input id="ep-nombre" autoFocus required maxLength={100} value={datos.nombre} onChange={(e) => cambiar('nombre', e.target.value)} />
    <label htmlFor="ep-direccion">Dirección</label>
    <input id="ep-direccion" required maxLength={200} value={datos.direccion} onChange={(e) => cambiar('direccion', e.target.value)} />
    <div className="grid2">
      <div><label htmlFor="ep-comuna">Comuna</label><input id="ep-comuna" required maxLength={60}
        value={datos.comuna} onChange={(e) => cambiar('comuna', e.target.value)} /></div>
      <div><label htmlFor="ep-buscar-entidad">Buscar entidad por nombre</label>
        <input id="ep-buscar-entidad" type="search" maxLength={100} value={buscarEntidad}
          onChange={(e) => { setBuscarEntidad(e.target.value); setPaginaEntidad(1) }} />
        <label htmlFor="ep-entidad">Entidad</label><select id="ep-entidad" required value={datos.entidad}
        disabled={entidades.isPending || entidades.isError}
        onChange={(e) => cambiar('entidad', e.target.value)}>
        <option value="">Selecciona una entidad</option>
        {datos.entidad && !entidades.data?.datos.some((e) => String(e.entidad_administradora_id) === datos.entidad) &&
          <option value={datos.entidad}>Entidad #{datos.entidad} (seleccionada)</option>}
        {entidades.data?.datos.map((e) => <option key={e.entidad_administradora_id} value={e.entidad_administradora_id}
          disabled={e.activo === false && e.entidad_administradora_id !== punto.entidad_administradora_id}>
          {e.nombre}</option>)}
      </select></div>
    </div>
    {entidades.isPending && <p role="status">Cargando entidades…</p>}
    {entidades.isError && <p className="texto-error" role="alert">
      No se pudieron cargar las entidades.{' '}
      <button type="button" className="accion" onClick={() => void entidades.refetch()}>Reintentar</button>
    </p>}
    {entidades.data && <div className="paginacion">
      <span>Entidades: página {paginaEntidad} de {Math.max(1, Math.ceil(entidades.data.paginacion.total / 100))}
        {!entidades.data.datos.length && ' · Sin resultados'}</span>
      <button type="button" disabled={paginaEntidad === 1}
        onClick={() => setPaginaEntidad(paginaEntidad - 1)}>Anterior</button>
      <button type="button" disabled={paginaEntidad * 100 >= entidades.data.paginacion.total}
        onClick={() => setPaginaEntidad(paginaEntidad + 1)}>Siguiente</button>
    </div>}
    <div className="grid2">
      <div><label htmlFor="ep-lat">Latitud</label><input id="ep-lat" type="number" required step="any" min={-90} max={90}
        value={datos.latitud} onChange={(e) => cambiar('latitud', e.target.value)} /></div>
      <div><label htmlFor="ep-lng">Longitud</label><input id="ep-lng" type="number" required step="any" min={-180} max={180}
        value={datos.longitud} onChange={(e) => cambiar('longitud', e.target.value)} /></div>
    </div>
    <label htmlFor="ep-contacto">Contacto</label>
    <input id="ep-contacto" maxLength={150} value={datos.contacto} onChange={(e) => cambiar('contacto', e.target.value)} />
    <label htmlFor="ep-horario">Horario (objeto JSON)</label>
    <textarea id="ep-horario" value={datos.horario} onChange={(e) => cambiar('horario', e.target.value)}
      placeholder='{"lunes":"9 a 18"}' />
    <fieldset><legend>Materiales que recibe</legend><div className="checks">
      {categorias.data?.map((c) => <label key={c.categoria_residuo_id} className="check">
        <input type="checkbox" checked={materiales.includes(c.categoria_residuo_id)}
          disabled={c.activo === false && !materiales.includes(c.categoria_residuo_id)}
          onChange={() => setMateriales((actual) => actual.includes(c.categoria_residuo_id)
            ? actual.filter((id) => id !== c.categoria_residuo_id) : [...actual, c.categoria_residuo_id])} />
        {c.nombre}{c.activo === false ? ' (inactivo)' : ''}
      </label>)}
    </div></fieldset>
    {error && <p role="alert" className="texto-error">{error}</p>}
    <div className="acciones">
      <button type="button" className="boton boton-secundario" onClick={alCerrar}>Cancelar</button>
      <button type="submit" className="boton" disabled={editar.isPending || categorias.isPending ||
        entidades.isPending || entidades.isError}>
        {editar.isPending ? 'Guardando…' : 'Guardar cambios'}
      </button>
    </div>
  </form>
}
