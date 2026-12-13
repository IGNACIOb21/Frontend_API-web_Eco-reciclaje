import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useGuardarBeneficio, type Beneficio, type DatosBeneficio } from '../api/beneficios'
import type { EntidadSimple, Paginado } from '../api/tipos'
import { useAuth } from '../auth/AuthContext'
import { pedir } from '../services/api'
import { Modal } from './Modal'

// El control muestra la zona local del navegador; la API siempre recibe ISO con zona.
function fechaLocal(iso: string | null) {
  if (!iso) return ''
  const fecha = new Date(iso)
  if (!Number.isFinite(fecha.getTime())) return ''
  return new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60_000).toISOString().slice(0, 23)
}

function inicial(beneficio: Beneficio | null) {
  return {
    nombre_beneficio: beneficio?.nombre_beneficio ?? '',
    descripcion: beneficio?.descripcion ?? '',
    costo_puntos: beneficio ? String(beneficio.costo_puntos) : '',
    cantidad_disponible: beneficio?.cantidad_disponible == null ? '' : String(beneficio.cantidad_disponible),
    entidad_administradora_id: beneficio ? String(beneficio.entidad_administradora_id) : '',
    imagen_url: beneficio?.imagen_url ?? '',
    vigencia_inicio: fechaLocal(beneficio?.vigencia_inicio ?? null),
    vigencia_fin: fechaLocal(beneficio?.vigencia_fin ?? null),
  }
}

export function FormularioBeneficio({ beneficio, alCerrar, alGuardar }: {
  beneficio: Beneficio | null
  alCerrar: () => void
  alGuardar: (mensaje: string) => void
}) {
  const [datos, setDatos] = useState(() => inicial(beneficio))
  const [error, setError] = useState('')
  const [buscarEntidad, setBuscarEntidad] = useState('')
  const [paginaEntidad, setPaginaEntidad] = useState(1)
  const { sesion } = useAuth()
  const entidades = useQuery({
    queryKey: ['beneficio-selector', sesion?.usuarioId, paginaEntidad, buscarEntidad],
    queryFn: () => pedir<Paginado<EntidadSimple>>('/admin/entidades',
      { consulta: { pagina: paginaEntidad, por_pagina: 100, buscar: buscarEntidad || undefined } }),
  })
  const guardar = useGuardarBeneficio()
  const cambiar = (campo: keyof typeof datos, valor: string) => setDatos((d) => ({ ...d, [campo]: valor }))
  const cerrar = () => { if (!guardar.isPending) alCerrar() }

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (guardar.isPending) return
    setError('')
    try {
      if (!datos.nombre_beneficio.trim()) throw new Error('Escribe el nombre del beneficio.')
      const inicio = datos.vigencia_inicio ? new Date(datos.vigencia_inicio).toISOString() : null
      const fin = datos.vigencia_fin ? new Date(datos.vigencia_fin).toISOString() : null
      if (inicio && fin && Date.parse(fin) < Date.parse(inicio)) throw new Error('El fin no puede ser anterior al inicio.')
      if (datos.imagen_url.trim() && !/^https?:\/\//i.test(datos.imagen_url.trim())) {
        throw new Error('La imagen debe tener una URL HTTP o HTTPS.')
      }
      const completo: DatosBeneficio = {
        nombre_beneficio: datos.nombre_beneficio.trim(), descripcion: datos.descripcion.trim() || null,
        costo_puntos: Number(datos.costo_puntos),
        cantidad_disponible: datos.cantidad_disponible === '' ? null : Number(datos.cantidad_disponible),
        entidad_administradora_id: Number(datos.entidad_administradora_id),
        imagen_url: datos.imagen_url.trim() || null, vigencia_inicio: inicio, vigencia_fin: fin,
      }
      // PATCH solo de campos modificados: no pisa fechas ni valores que no se editaron.
      const originales = inicial(beneficio)
      const cuerpo = beneficio ? Object.fromEntries(Object.entries(completo)
        .filter(([campo]) => datos[campo as keyof typeof datos] !== originales[campo as keyof typeof datos])) : completo
      if (!Object.keys(cuerpo).length) { setError('No hay cambios para guardar.'); return }
      await guardar.mutateAsync({ id: beneficio?.canjeo_beneficio_id, datos: cuerpo })
      alGuardar(beneficio ? 'Beneficio actualizado.' : 'Beneficio creado.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el beneficio.')
    }
  }

  return <Modal abierto alCerrar={cerrar} tituloId="beneficio-titulo">
    <form className="modal beneficio-formulario" onSubmit={(e) => void enviar(e)}>
      <h2 id="beneficio-titulo">{beneficio ? 'Editar beneficio' : 'Crear beneficio'}</h2>
      <fieldset disabled={guardar.isPending}>
        <legend>Datos del beneficio</legend>
        <label htmlFor="beneficio-nombre">Nombre</label>
        <input id="beneficio-nombre" autoFocus required maxLength={100} value={datos.nombre_beneficio}
          onChange={(e) => cambiar('nombre_beneficio', e.target.value)} />
        <label htmlFor="beneficio-descripcion">Descripción</label>
        <textarea id="beneficio-descripcion" maxLength={5000} value={datos.descripcion}
          onChange={(e) => cambiar('descripcion', e.target.value)} />
        <div className="grid2">
          <div><label htmlFor="beneficio-costo">Costo en puntos</label>
            <input id="beneficio-costo" type="number" required min={1} max={2147483647} step={1}
              value={datos.costo_puntos} onChange={(e) => cambiar('costo_puntos', e.target.value)} /></div>
          <div><label htmlFor="beneficio-stock">Cupos totales</label>
            <input id="beneficio-stock" type="number" min={0} max={2147483647} step={1} placeholder="Sin límite"
              value={datos.cantidad_disponible} onChange={(e) => cambiar('cantidad_disponible', e.target.value)} /></div>
        </div>
        <p className="pista">Los cupos son la capacidad total. Déjalos vacíos para no limitarla.</p>
        <label htmlFor="beneficio-buscar-entidad">Buscar entidad por nombre</label>
        <input id="beneficio-buscar-entidad" type="search" maxLength={100} value={buscarEntidad}
          onChange={(e) => { setBuscarEntidad(e.target.value); setPaginaEntidad(1) }} />
        <label htmlFor="beneficio-entidad">Entidad</label>
        <select id="beneficio-entidad" required value={datos.entidad_administradora_id}
          disabled={entidades.isPending || entidades.isError}
          onChange={(e) => cambiar('entidad_administradora_id', e.target.value)}>
          <option value="">Selecciona una entidad</option>
          {datos.entidad_administradora_id &&
            !entidades.data?.datos.some((e) => String(e.entidad_administradora_id) === datos.entidad_administradora_id) &&
            <option value={datos.entidad_administradora_id}>
              {beneficio && String(beneficio.entidad_administradora_id) === datos.entidad_administradora_id
                ? beneficio.entidad_nombre : `Entidad #${datos.entidad_administradora_id} (seleccionada)`}
            </option>}
          {entidades.data?.datos.map((e) => <option key={e.entidad_administradora_id}
            value={e.entidad_administradora_id}>{e.nombre}</option>)}
        </select>
        {entidades.isPending && <p role="status">Cargando entidades…</p>}
        {entidades.isError && <p className="texto-error" role="alert">No se pudieron cargar las entidades.
          {' '}<button type="button" className="accion" onClick={() => void entidades.refetch()}>Reintentar</button></p>}
        {entidades.data && <div className="paginacion">
          <span>Entidades: página {paginaEntidad} de {Math.max(1, Math.ceil(entidades.data.paginacion.total / 100))}
            {!entidades.data.datos.length && ' · Sin resultados'}</span>
          <button type="button" disabled={paginaEntidad === 1}
            onClick={() => setPaginaEntidad(paginaEntidad - 1)}>Anterior</button>
          <button type="button" disabled={paginaEntidad * 100 >= entidades.data.paginacion.total}
            onClick={() => setPaginaEntidad(paginaEntidad + 1)}>Siguiente</button>
        </div>}
        <label htmlFor="beneficio-imagen">URL de imagen</label>
        <input id="beneficio-imagen" type="url" maxLength={2048} placeholder="https://..."
          value={datos.imagen_url} onChange={(e) => cambiar('imagen_url', e.target.value)} />
        <p className="pista">Usa una imagen ya publicada. Este formulario no sube archivos.</p>
        <div className="grid2">
          <div><label htmlFor="beneficio-inicio">Inicio de vigencia</label>
            <input id="beneficio-inicio" type="datetime-local" step="0.001" value={datos.vigencia_inicio}
              onChange={(e) => cambiar('vigencia_inicio', e.target.value)} /></div>
          <div><label htmlFor="beneficio-fin">Fin de vigencia</label>
            <input id="beneficio-fin" type="datetime-local" step="0.001" value={datos.vigencia_fin}
              onChange={(e) => cambiar('vigencia_fin', e.target.value)} /></div>
        </div>
        <p className="pista">Fechas en tu zona horaria ({Intl.DateTimeFormat().resolvedOptions().timeZone}).
          Vacío significa sin límite.</p>
      </fieldset>
      {error && <p className="texto-error" role="alert">{error}</p>}
      <div className="acciones">
        <button className="boton boton-secundario" type="button" disabled={guardar.isPending} onClick={cerrar}>Cerrar</button>
        <button className="boton" type="submit" disabled={guardar.isPending || entidades.isPending || entidades.isError}>
          {guardar.isPending ? 'Guardando…' : 'Guardar beneficio'}
        </button>
      </div>
    </form>
  </Modal>
}
