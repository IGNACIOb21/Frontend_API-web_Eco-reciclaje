// Formulario "Agregar punto" (mismo contenido que el panel anterior, web/panel.html).
import { useEffect, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useCategorias, useCrearPunto } from '../api/consultas'
import type { EntidadAdministradora, NuevoPunto, Paginado } from '../api/tipos'
import { useAuth } from '../auth/AuthContext'
import { ErrorApi, pedir } from '../services/api'
import { Modal } from './Modal'
import { SelectorMapa } from './SelectorMapa'

interface Props {
  abierto: boolean
  alCerrar: () => void
  alGuardar: (mensaje: string) => void
  precarga?: { nombre: string; direccion: string; comuna: string; latitud: string;
    longitud: string; materiales: number[] }
  alEnviar?: (punto: NuevoPunto) => Promise<void>
}

const VACIO = { nombre: '', direccion: '', comuna: '', entidad: '', latitud: '', longitud: '' }

/** Primer mensaje útil de un error de la API (en un 422 viene el detalle por campo). */
function mensajeDe(error: unknown) {
  if (!(error instanceof ErrorApi)) return 'Ocurrió un error inesperado. Inténtalo otra vez.'
  const detalles = error.detalles as Record<string, string[]> | null | undefined
  const primero = detalles && Object.entries(detalles)[0]
  return primero ? `${error.message}: ${primero[0]} — ${primero[1][0]}` : error.message
}

export function FormularioPunto({ abierto, alCerrar, alGuardar, precarga, alEnviar }: Props) {
  const [datos, setDatos] = useState(VACIO)
  const [materiales, setMateriales] = useState<number[]>([])
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [buscarEntidad, setBuscarEntidad] = useState('')
  const [paginaEntidad, setPaginaEntidad] = useState(1)
  const { sesion } = useAuth()
  const categorias = useCategorias()
  const entidades = useQuery({
    queryKey: ['punto-selector-entidades', sesion?.usuarioId, paginaEntidad, buscarEntidad],
    queryFn: () => pedir<Paginado<EntidadAdministradora>>('/admin/entidades',
      { consulta: { pagina: paginaEntidad, por_pagina: 100, buscar: buscarEntidad || undefined } }),
    enabled: abierto,
  })
  const crear = useCrearPunto()

  // Cada apertura inicia un formulario nuevo.
  useEffect(() => {
    if (abierto) {
      setDatos(precarga ? { ...VACIO, nombre: precarga.nombre, direccion: precarga.direccion,
        comuna: precarga.comuna, latitud: precarga.latitud, longitud: precarga.longitud } : VACIO)
      setMateriales(precarga?.materiales ?? [])
      setError('')
    }
  }, [abierto, precarga])

  const cambiar = (campo: keyof typeof VACIO) => (e: { target: { value: string } }) =>
    setDatos((d) => ({ ...d, [campo]: e.target.value }))

  const alternar = (id: number) =>
    setMateriales((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (crear.isPending || enviando) return
    setError('')
    if (!materiales.length) return setError('Selecciona al menos un material.')
    if (!datos.entidad) return setError('Selecciona una entidad.')
    try {
      setEnviando(true)
      const punto: NuevoPunto = {
        nombre_punto: datos.nombre.trim(),
        direccion_completa: datos.direccion.trim(),
        comuna: datos.comuna.trim(),
        coordenada_latitud: Number(datos.latitud),
        coordenada_longitud: Number(datos.longitud),
        entidad_administradora_id: Number(datos.entidad),
        materiales,
      }
      if (alEnviar) await alEnviar(punto)
      else await crear.mutateAsync(punto)
      alGuardar(alEnviar ? 'Sugerencia aprobada. Punto creado y usuario avisado.' : 'Punto guardado correctamente.')
    } catch (err) {
      setError(mensajeDe(err))
    } finally {
      setEnviando(false)
    }
  }

  const sinCatalogos = !categorias.isPending && !entidades.isPending &&
    (!categorias.data?.length || (!buscarEntidad && entidades.data?.paginacion.total === 0))
  const latitud = Number(datos.latitud)
  const longitud = Number(datos.longitud)
  const coordenadas = datos.latitud && datos.longitud && Number.isFinite(latitud) && Number.isFinite(longitud) &&
    Math.abs(latitud) <= 90 && Math.abs(longitud) <= 180 ? { latitud, longitud } : null

  return (
    <Modal abierto={abierto} alCerrar={alCerrar} tituloId="titulo-formulario">
      <form className="modal" onSubmit={enviar}>
        <h2 id="titulo-formulario">Agregar punto</h2>
        <p>Completa los datos del punto. Se guardará en la base y podrá aparecer en la aplicación.</p>

        <label htmlFor="nombre">Nombre del punto</label>
        <input id="nombre" required maxLength={100} placeholder="Ej. Punto Verde Norte" value={datos.nombre} onChange={cambiar('nombre')} />

        <label htmlFor="direccion">Dirección</label>
        <input id="direccion" required maxLength={200} placeholder="Ej. Avenida Principal 123" value={datos.direccion} onChange={cambiar('direccion')} />

        <div className="grid2">
          <div>
            <label htmlFor="comuna">Comuna</label>
            <input id="comuna" required maxLength={60} placeholder="Ej. Santiago" value={datos.comuna} onChange={cambiar('comuna')} />
          </div>
          <div>
            <label htmlFor="buscar-entidad-punto">Buscar entidad por nombre</label>
            <input id="buscar-entidad-punto" type="search" maxLength={100}
              value={buscarEntidad} onChange={(e) => { setBuscarEntidad(e.target.value); setPaginaEntidad(1) }} />
            <label htmlFor="entidad">Entidad administradora</label>
            <select id="entidad" required value={datos.entidad} onChange={cambiar('entidad')}
              disabled={entidades.isPending || entidades.isError}>
              <option value="">Selecciona una entidad</option>
              {datos.entidad && !entidades.data?.datos.some((x) =>
                x.activo !== false && String(x.entidad_administradora_id) === datos.entidad) &&
                <option value={datos.entidad}>Entidad #{datos.entidad} (seleccionada)</option>}
              {entidades.data?.datos.filter((x) => x.activo !== false).map((x) => (
                <option key={x.entidad_administradora_id} value={x.entidad_administradora_id}>{x.nombre}</option>
              ))}
            </select>
          </div>
        </div>
        {entidades.isPending && <p role="status">Cargando entidades…</p>}
        {entidades.isError && <p role="alert" className="texto-error">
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
          <div>
            <label htmlFor="latitud">Latitud</label>
            <input id="latitud" type="number" required step="any" min={-90} max={90} placeholder="Ej. -33.45" value={datos.latitud} onChange={cambiar('latitud')} />
          </div>
          <div>
            <label htmlFor="longitud">Longitud</label>
            <input id="longitud" type="number" required step="any" min={-180} max={180} placeholder="Ej. -70.65" value={datos.longitud} onChange={cambiar('longitud')} />
          </div>
        </div>
        <p className="pista">Las coordenadas indican la ubicación que tendría el punto en el mapa.</p>
        {abierto && <SelectorMapa valor={coordenadas} alCambiar={({ latitud: lat, longitud: lng }) =>
          setDatos((actual) => ({ ...actual, latitud: lat.toFixed(6), longitud: lng.toFixed(6) }))} />}

        <fieldset>
          <legend>Materiales que recibe</legend>
          <div className="checks">
            {categorias.data?.filter((c) => c.activo !== false).map((c) => (
              <label key={c.categoria_residuo_id} className="check">
                <input type="checkbox" checked={materiales.includes(c.categoria_residuo_id)} onChange={() => alternar(c.categoria_residuo_id)} />
                {c.nombre}
              </label>
            ))}
          </div>
        </fieldset>

        {sinCatalogos && <p className="texto-error">Faltan entidades o materiales. No es posible agregar puntos todavía.</p>}
        <p className="texto-error" role="alert">{error}</p>

        <div className="acciones">
          <button type="button" className="boton boton-secundario" onClick={alCerrar}>Cancelar</button>
           <button type="submit" className="boton" disabled={crear.isPending || enviando || sinCatalogos ||
             entidades.isPending || entidades.isError}>
            {crear.isPending || enviando ? 'Guardando…' : alEnviar ? 'Aprobar y crear punto' : 'Guardar punto'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
