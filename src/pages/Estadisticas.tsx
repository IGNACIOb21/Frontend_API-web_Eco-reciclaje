// F4-13: dashboard de estadísticas. Cifras clave, reciclaje por categoría y periodo, puntos emitidos vs. canjeados,
// reportes abiertos y beneficios más canjeados. Filtros por fecha y entidad; exportar a CSV.
import { useMemo, useState } from 'react'
import { useCategorias, useTodasLasEntidades, useEstadistica } from '../api/consultas'
import type {
  Agrupacion, EstadisticasReportes, FilaBeneficio, FilaPuntos, FilaReciclajeCategoria, FiltrosEstadisticas, ResumenEstadisticas,
} from '../api/tipos'
import { BarrasHorizontales, ColumnasApiladas, Leyenda, Lineas, PALETA, type Serie } from '../components/Graficos'
import { descargar } from '../services/api'
import { fechaCorta, hoyEnChile, mensajeDe, numero, sumarDias } from '../services/mensajes'

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** Todos los periodos entre dos fechas (lunes para semanas, día 1 para meses), igual que date_trunc de la API. */
function generarPeriodos(desde: string, hasta: string, agrupar: Agrupacion) {
  const inicio = new Date(`${desde}T00:00:00Z`)
  if (agrupar === 'semana') inicio.setUTCDate(inicio.getUTCDate() - ((inicio.getUTCDay() + 6) % 7))
  if (agrupar === 'mes') inicio.setUTCDate(1)
  const fin = new Date(`${hasta}T00:00:00Z`)
  const lista: string[] = []
  for (const d = inicio; d <= fin && lista.length < 400;) {
    lista.push(d.toISOString().slice(0, 10))
    if (agrupar === 'dia') d.setUTCDate(d.getUTCDate() + 1)
    else if (agrupar === 'semana') d.setUTCDate(d.getUTCDate() + 7)
    else d.setUTCMonth(d.getUTCMonth() + 1)
  }
  return lista
}

const etiquetaPeriodo = (agrupar: Agrupacion) => (p: string) => {
  const [a, m, d] = p.split('-')
  if (agrupar === 'mes') return `${MESES[Number(m) - 1]} ${a!.slice(2)}`
  return `${Number(d)} ${MESES[Number(m) - 1]}`
}

type Metrica = 'reciclajes' | 'kilos' | 'articulos'
const NOMBRE_METRICA: Record<Metrica, string> = { reciclajes: 'reciclajes', kilos: 'kg', articulos: 'artículos' }
const NOMBRE_ESTADO_REPORTE: Record<string, string> = { pendiente: 'Pendientes', en_revision: 'En revisión' }
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

export function Estadisticas() {
  const hoy = hoyEnChile()
  const [filtros, setFiltros] = useState<Required<Pick<FiltrosEstadisticas, 'desde' | 'hasta' | 'agrupar'>> & { entidad_administradora_id?: number }>({
    desde: sumarDias(hoy, -29),
    hasta: hoy,
    agrupar: 'dia',
  })
  const [metrica, setMetrica] = useState<Metrica>('reciclajes')
  const [tablas, setTablas] = useState(false)
  const [errorCsv, setErrorCsv] = useState('')
  const entidades = useTodasLasEntidades(true)
  const categorias = useCategorias()

  const resumen = useEstadistica<ResumenEstadisticas>('resumen', filtros)
  const reciclaje = useEstadistica<{ datos: FilaReciclajeCategoria[] }>('reciclaje', filtros)
  const puntos = useEstadistica<{ datos: FilaPuntos[] }>('puntos', filtros)
  const beneficios = useEstadistica<{ datos: FilaBeneficio[] }>('beneficios', filtros)
  const reportes = useEstadistica<EstadisticasReportes>('reportes', filtros)

  const cambiar = (c: Partial<typeof filtros>) => setFiltros((f) => {
    const n = { ...f, ...c }
    // Al cambiar el rango, se ajusta la agrupación para que el gráfico no quede con cientos de columnas.
    if ((c.desde || c.hasta) && !c.agrupar) {
      const dias = (Date.parse(n.hasta) - Date.parse(n.desde)) / 86400000
      n.agrupar = dias <= 62 ? 'dia' : dias <= 366 ? 'semana' : 'mes'
    }
    return n
  })
  const rango = (dias: number) => cambiar({ desde: sumarDias(hoy, -(dias - 1)), hasta: hoy })

  // Color por categoría: fijo por su id (no cambia al filtrar). Más de 8 categorías → "Otras".
  const series: Serie[] = useMemo(() => {
    const lista = [...(categorias.data ?? [])].sort((a, b) => a.categoria_residuo_id - b.categoria_residuo_id)
    const s = lista.slice(0, lista.length > 8 ? 7 : 8).map((c, i) => ({ clave: String(c.categoria_residuo_id), nombre: c.nombre, color: PALETA[i]! }))
    if (lista.length > 8) s.push({ clave: 'otras', nombre: 'Otras', color: PALETA[7]! })
    return s
  }, [categorias.data])

  const periodos = useMemo(() => generarPeriodos(filtros.desde, filtros.hasta, filtros.agrupar), [filtros.desde, filtros.hasta, filtros.agrupar])
  const valoresReciclaje = useMemo(() => {
    const porPeriodo = new Map(periodos.map((p) => [p, {} as Record<string, number>]))
    for (const f of reciclaje.data?.datos ?? []) {
      const clave = series.some((s) => s.clave === String(f.categoria_residuo_id)) ? String(f.categoria_residuo_id) : 'otras'
      const fila = porPeriodo.get(f.periodo)
      if (fila) fila[clave] = (fila[clave] ?? 0) + f[metrica]
    }
    return periodos.map((p) => porPeriodo.get(p)!)
  }, [reciclaje.data, periodos, series, metrica])
  const seriesConDatos = series.filter((s) => valoresReciclaje.some((v) => (v[s.clave] ?? 0) > 0))

  const seriesPuntos: Serie[] = [
    { clave: 'emitidos', nombre: 'Emitidos', color: PALETA[0]! },
    { clave: 'canjeados', nombre: 'Canjeados', color: PALETA[1]! },
  ]
  const filasPuntos = puntos.data?.datos ?? []

  async function exportar(ruta: string) {
    setErrorCsv('')
    try {
      await descargar(`/admin/estadisticas/${ruta}`, { ...filtros, formato: 'csv' }, `rebin-${ruta}.csv`)
    } catch (e) {
      setErrorCsv(mensajeDe(e))
    }
  }

  const r = resumen.data
  const cifras: [string, number | undefined, string?][] = [
    ['Usuarios activos', r?.usuarios_activos, `de ${numero.format(r?.cuentas_activas ?? 0)} cuentas activas`],
    ['Reciclajes', r?.reciclajes, `${numero.format(r?.articulos ?? 0)} artículos`],
    ['Kilos reciclados', r?.kilos],
    ['Puntos emitidos', r?.puntos_emitidos],
    ['Puntos canjeados', r?.puntos_canjeados, `${numero.format(r?.canjes ?? 0)} canjes`],
    ['Reportes abiertos', r?.reportes_abiertos, 'hoy'],
    ['Tickets pendientes', r?.tickets_pendientes, 'hoy'],
    ['Depósitos por revisar', r?.depositos_por_revisar, 'hoy'],
  ]

  return (
    <>
      <div className="fila-titulo">
        <div>
          <h1>Estadísticas</h1>
          <p className="subtitulo">
            Del {fechaCorta(filtros.desde)} al {fechaCorta(filtros.hasta)}
            {filtros.entidad_administradora_id ? ` · ${entidades.data?.find((e) => e.entidad_administradora_id === filtros.entidad_administradora_id)?.nombre ?? 'entidad'}` : ' · todas las entidades'}.
            Los depósitos rechazados no se cuentan.
          </p>
        </div>
        <button type="button" className="boton boton-secundario" onClick={() => void exportar('resumen')}>Exportar CSV</button>
      </div>

      <div className="filtros" style={{ marginTop: 18 }}>
        <div className="grupo-botones" role="group" aria-label="Rango rápido">
          <button type="button" onClick={() => rango(7)}>7 días</button>
          <button type="button" onClick={() => rango(30)}>30 días</button>
          <button type="button" onClick={() => rango(90)}>90 días</button>
          <button type="button" onClick={() => rango(365)}>1 año</button>
        </div>
        <input aria-label="Desde" type="date" value={filtros.desde} max={filtros.hasta} onChange={(e) => e.target.value && cambiar({ desde: e.target.value })} style={{ flex: '0 1 170px' }} />
        <input aria-label="Hasta" type="date" value={filtros.hasta} min={filtros.desde} onChange={(e) => e.target.value && cambiar({ hasta: e.target.value })} style={{ flex: '0 1 170px' }} />
        <select aria-label="Entidad" value={filtros.entidad_administradora_id ?? ''} onChange={(e) => cambiar({ entidad_administradora_id: e.target.value ? Number(e.target.value) : undefined })}>
          <option value="">Todas las entidades</option>
          {entidades.data?.map((x) => <option key={x.entidad_administradora_id} value={x.entidad_administradora_id}>{x.nombre}</option>)}
        </select>
        <select aria-label="Agrupar por" value={filtros.agrupar} onChange={(e) => cambiar({ agrupar: e.target.value as Agrupacion })}>
          <option value="dia">Por día</option>
          <option value="semana">Por semana</option>
          <option value="mes">Por mes</option>
        </select>
        <label className="check" style={{ padding: '0 6px' }}>
          <input type="checkbox" checked={tablas} onChange={(e) => setTablas(e.target.checked)} /> Ver como tablas
        </label>
      </div>
      {errorCsv && <div className="alerta alerta-error" role="alert">{errorCsv}</div>}
      {resumen.isError && <div className="alerta alerta-error" role="alert">{resumen.error.message}</div>}

      <div className="cifras" aria-busy={resumen.isFetching}>
        {cifras.map(([nombre, valor, nota]) => (
          <div key={nombre} className="resumen-tarjeta">
            <div className="resumen-etiqueta">{nombre}</div>
            <div className="resumen-numero">{valor === undefined ? '—' : numero.format(valor)}</div>
            {nota && <small>{nota}</small>}
          </div>
        ))}
      </div>

      <section className="contenido-caja panel-grafico" aria-labelledby="g-reciclaje">
        <div className="contenido-cabecera">
          <div>
            <h2 id="g-reciclaje">Reciclaje por categoría</h2>
            <p>{NOMBRE_METRICA[metrica][0]!.toUpperCase() + NOMBRE_METRICA[metrica].slice(1)} por {filtros.agrupar === 'dia' ? 'día' : filtros.agrupar}.</p>
          </div>
          <div className="grupo-botones" role="group" aria-label="Medida">
            {(['reciclajes', 'kilos', 'articulos'] as Metrica[]).map((m) => (
              <button key={m} type="button" aria-pressed={metrica === m} onClick={() => setMetrica(m)}>{m === 'kilos' ? 'Kilos' : m === 'articulos' ? 'Artículos' : 'Reciclajes'}</button>
            ))}
          </div>
        </div>
        {reciclaje.isError ? <div className="alerta alerta-error">{reciclaje.error.message}</div> : tablas ? (
          <TablaSimple
            columnas={['Periodo', ...seriesConDatos.map((s) => s.nombre), 'Total']}
            filas={periodos.map((p, i) => [etiquetaPeriodo(filtros.agrupar)(p), ...seriesConDatos.map((s) => valoresReciclaje[i]![s.clave] ?? 0), seriesConDatos.reduce((t, s) => t + (valoresReciclaje[i]![s.clave] ?? 0), 0)])}
          />
        ) : (
          <div className="cuerpo-grafico">
            <Leyenda series={seriesConDatos} />
            {seriesConDatos.length === 0 && !reciclaje.isPending
              ? <p className="celda-vacia">Sin depósitos en este periodo.</p>
              : <ColumnasApiladas periodos={periodos} series={seriesConDatos} valores={valoresReciclaje} etiqueta={etiquetaPeriodo(filtros.agrupar)} unidad={NOMBRE_METRICA[metrica]} />}
          </div>
        )}
        <div className="pie-grafico"><button type="button" className="boton-enlace" onClick={() => void exportar('reciclaje')}>Exportar CSV</button></div>
      </section>

      <section className="contenido-caja panel-grafico" aria-labelledby="g-puntos">
        <div className="contenido-cabecera">
          <div>
            <h2 id="g-puntos">Puntos emitidos vs. canjeados</h2>
            <p>Emitidos: puntos de depósitos no rechazados y logros. Canjeados: canjes aprobados o entregados.</p>
          </div>
        </div>
        {puntos.isError ? <div className="alerta alerta-error">{puntos.error.message}</div> : tablas ? (
          <TablaSimple columnas={['Periodo', 'Emitidos', 'Canjeados']} filas={filasPuntos.map((f) => [etiquetaPeriodo(filtros.agrupar)(f.periodo), f.emitidos, f.canjeados])} />
        ) : (
          <div className="cuerpo-grafico">
            <Leyenda series={seriesPuntos} />
            <Lineas periodos={filasPuntos.map((f) => f.periodo)} series={seriesPuntos}
              valores={filasPuntos.map((f) => ({ emitidos: f.emitidos, canjeados: f.canjeados }))}
              etiqueta={etiquetaPeriodo(filtros.agrupar)} unidad="puntos" />
          </div>
        )}
        <div className="pie-grafico"><button type="button" className="boton-enlace" onClick={() => void exportar('puntos')}>Exportar CSV</button></div>
      </section>

      <div className="dos-columnas">
        <section className="contenido-caja panel-grafico" aria-labelledby="g-reportes">
          <div className="contenido-cabecera">
            <div>
              <h2 id="g-reportes">Reportes abiertos</h2>
              <p>{numero.format(r?.reportes_abiertos ?? 0)} abiertos hoy, por tipo y estado.</p>
            </div>
          </div>
          <div className="cuerpo-grafico">
            {reportes.isError && <div className="alerta alerta-error">{reportes.error.message}</div>}
            {reportes.data?.abiertos.length === 0 && <p className="celda-vacia">No hay reportes abiertos. 🎉</p>}
            {reportes.data && reportes.data.abiertos.length > 0 && (tablas
              ? <TablaSimple columnas={['Tipo', 'Estado', 'Reportes']} filas={reportes.data.abiertos.map((x) => [mayuscula(x.tipo_reporte), NOMBRE_ESTADO_REPORTE[x.estado_reporte] ?? x.estado_reporte, x.reportes])} />
              : <BarrasHorizontales unidad="reportes" filas={reportes.data.abiertos.map((x) => ({ etiqueta: `${mayuscula(x.tipo_reporte)} · ${NOMBRE_ESTADO_REPORTE[x.estado_reporte] ?? x.estado_reporte}`, valor: x.reportes }))} />)}
          </div>
          <div className="pie-grafico"><button type="button" className="boton-enlace" onClick={() => void exportar('reportes')}>Exportar CSV</button></div>
        </section>

        <section className="contenido-caja panel-grafico" aria-labelledby="g-beneficios">
          <div className="contenido-cabecera">
            <div>
              <h2 id="g-beneficios">Beneficios más canjeados</h2>
              <p>Canjes aprobados o entregados en el periodo.</p>
            </div>
          </div>
          <div className="cuerpo-grafico">
            {beneficios.isError && <div className="alerta alerta-error">{beneficios.error.message}</div>}
            {beneficios.data?.datos.length === 0 && <p className="celda-vacia">Sin canjes en este periodo.</p>}
            {beneficios.data && beneficios.data.datos.length > 0 && (tablas
              ? <TablaSimple columnas={['Beneficio', 'Entidad', 'Canjes', 'Puntos']} filas={beneficios.data.datos.map((b) => [b.nombre_beneficio, b.nombre_entidad ?? '—', b.canjes, b.puntos])} />
              : <BarrasHorizontales unidad="canjes" filas={beneficios.data.datos.map((b) => ({ etiqueta: b.nombre_beneficio, valor: b.canjes, detalle: `${numero.format(b.puntos)} puntos` }))} />)}
          </div>
          <div className="pie-grafico"><button type="button" className="boton-enlace" onClick={() => void exportar('beneficios')}>Exportar CSV</button></div>
        </section>
      </div>

      <p className="pie">Rebin · Panel de administración</p>
    </>
  )
}

function TablaSimple({ columnas, filas }: { columnas: string[]; filas: (string | number)[][] }) {
  return (
    <div className="tabla-envoltura">
      <table className="tabla">
        <thead><tr>{columnas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {filas.length === 0 && <tr><td colSpan={columnas.length} className="celda-vacia">Sin datos.</td></tr>}
          {filas.map((f, i) => <tr key={i}>{f.map((v, j) => <td key={j}>{typeof v === 'number' ? numero.format(v) : v}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  )
}
