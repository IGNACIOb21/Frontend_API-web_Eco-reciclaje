// Gráficos del dashboard (F4-13), en SVG sin librerías.
// Reglas: un solo eje Y; colores categóricos en orden fijo por entidad (nunca por ranking);
// leyenda siempre con 2+ series; tooltip al pasar el mouse; tabla equivalente para quien no distingue colores.
// Paleta categórica validada (8 colores, scripts/validate_palette.js de la guía de dataviz).
import { useEffect, useRef, useState, type ReactNode } from 'react'

export const PALETA = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948']
const numero = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 })
const compacto = new Intl.NumberFormat('es-CL', { notation: 'compact', maximumFractionDigits: 1 })

/** Ancho real del contenedor (los SVG se dibujan a ese ancho, sin estirar el texto). */
function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [ancho, setAncho] = useState(640)
  useEffect(() => {
    if (!ref.current) return
    const o = new ResizeObserver(([e]) => setAncho(Math.max(280, Math.floor(e!.contentRect.width))))
    o.observe(ref.current)
    return () => o.disconnect()
  }, [])
  return [ref, ancho] as const
}

/** Marcas limpias del eje Y: 0 y 4 divisiones redondas. */
function marcasY(maximo: number) {
  if (maximo <= 0) return { tope: 4, marcas: [0, 1, 2, 3, 4] }
  const crudo = maximo / 4
  const potencia = 10 ** Math.floor(Math.log10(crudo))
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * potencia).find((p) => p >= crudo)!
  const tope = paso * 4
  return { tope, marcas: [0, 1, 2, 3, 4].map((i) => i * paso) }
}
const textoMarca = (v: number, tope: number) => (tope >= 10000 ? compacto.format(v) : numero.format(v))

export interface Serie {
  clave: string
  nombre: string
  color: string
}

export function Leyenda({ series }: { series: Serie[] }) {
  if (series.length < 2) return null
  return (
    <ul className="leyenda">
      {series.map((s) => (
        <li key={s.clave}><span className="muestra" style={{ background: s.color }} aria-hidden />{s.nombre}</li>
      ))}
    </ul>
  )
}

interface Tooltip { x: number; y: number; contenido: ReactNode }

function CajaTooltip({ t, ancho }: { t: Tooltip | null; ancho: number }) {
  if (!t) return null
  const izquierda = t.x > ancho - 200
  return (
    <div className="tooltip-grafico" style={{ top: t.y, left: izquierda ? undefined : t.x + 12, right: izquierda ? ancho - t.x + 12 : undefined }} role="tooltip">
      {t.contenido}
    </div>
  )
}

const ALTO = 240
const M = { arriba: 12, derecha: 12, abajo: 28, izquierda: 48 }

/** Barra con el extremo de datos redondeado (4px) y la base recta. */
function barra(x: number, y: number, w: number, h: number, redondear: boolean) {
  if (h <= 0) return ''
  const r = redondear ? Math.min(4, w / 2, h) : 0
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`
}

/**
 * Columnas apiladas: una columna por periodo, un segmento por serie (2px de separación entre segmentos).
 * `datos[i].valores[clave]` es el valor de cada serie en el periodo i.
 */
export function ColumnasApiladas({ periodos, series, valores, etiqueta, unidad }: {
  periodos: string[]
  series: Serie[]
  valores: Record<string, number>[]
  etiqueta: (p: string) => string
  unidad: string
}) {
  const [ref, ancho] = useAncho<HTMLDivElement>()
  const [tip, setTip] = useState<Tooltip | null>(null)
  const totales = valores.map((v) => series.reduce((s, x) => s + (v[x.clave] ?? 0), 0))
  const { tope, marcas } = marcasY(Math.max(0, ...totales))
  const anchoPlot = ancho - M.izquierda - M.derecha
  const altoPlot = ALTO - M.arriba - M.abajo
  const banda = anchoPlot / Math.max(1, periodos.length)
  const w = Math.max(2, Math.min(24, banda * 0.6))
  const y = (v: number) => M.arriba + altoPlot - (v / tope) * altoPlot
  const cadaCuanto = Math.ceil(periodos.length / Math.max(1, Math.floor(anchoPlot / 70)))

  return (
    <div ref={ref} className="grafico" onMouseLeave={() => setTip(null)}>
      <svg width={ancho} height={ALTO} role="img" aria-label={`Columnas apiladas por periodo (${unidad})`}>
        {marcas.map((m) => (
          <g key={m}>
            <line x1={M.izquierda} x2={ancho - M.derecha} y1={y(m)} y2={y(m)} className="grilla" />
            <text x={M.izquierda - 8} y={y(m)} className="eje" textAnchor="end" dominantBaseline="middle">{textoMarca(m, tope)}</text>
          </g>
        ))}
        {periodos.map((p, i) => {
          const x = M.izquierda + i * banda + (banda - w) / 2
          let base = 0
          const visibles = series.filter((s) => (valores[i]![s.clave] ?? 0) > 0)
          return (
            <g key={p}>
              {visibles.map((s, j) => {
                const v = valores[i]![s.clave]!
                const y0 = y(base)
                base += v
                const y1 = y(base)
                const gap = j < visibles.length - 1 ? 2 : 0 // separación con el segmento de arriba
                return <path key={s.clave} d={barra(x, y1 + gap, w, Math.max(0, y0 - y1 - gap), j === visibles.length - 1)} fill={s.color} />
              })}
              {/* Zona de hover más grande que la barra */}
              <rect x={M.izquierda + i * banda} y={M.arriba} width={banda} height={altoPlot} fill="transparent"
                onMouseMove={(e) => setTip({
                  x: e.clientX - (ref.current?.getBoundingClientRect().left ?? 0), y: Math.max(0, y(totales[i]!) - 10),
                  contenido: (
                    <>
                      <strong>{etiqueta(p)}</strong>
                      {[...visibles].reverse().map((s) => (
                        <div key={s.clave}><span className="muestra" style={{ background: s.color }} />{s.nombre}: {numero.format(valores[i]![s.clave]!)}</div>
                      ))}
                      <div className="tooltip-total">Total: {numero.format(totales[i]!)} {unidad}</div>
                    </>
                  ),
                })} />
              {i % cadaCuanto === 0 && <text x={x + w / 2} y={ALTO - 8} className="eje" textAnchor="middle">{etiqueta(p)}</text>}
            </g>
          )
        })}
        <line x1={M.izquierda} x2={ancho - M.derecha} y1={y(0)} y2={y(0)} className="eje-base" />
      </svg>
      <CajaTooltip t={tip} ancho={ancho} />
    </div>
  )
}

/** Líneas (2px) con un solo eje, punto final marcado, valor al final y cruz + tooltip al pasar el mouse. */
export function Lineas({ periodos, series, valores, etiqueta, unidad }: {
  periodos: string[]
  series: Serie[]
  valores: Record<string, number>[]
  etiqueta: (p: string) => string
  unidad: string
}) {
  const [ref, ancho] = useAncho<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const maximo = Math.max(0, ...valores.flatMap((v) => series.map((s) => v[s.clave] ?? 0)))
  const { tope, marcas } = marcasY(maximo)
  const derecha = M.derecha + 44 // espacio para el valor final
  const anchoPlot = ancho - M.izquierda - derecha
  const altoPlot = ALTO - M.arriba - M.abajo
  const x = (i: number) => M.izquierda + (periodos.length <= 1 ? anchoPlot / 2 : (i / (periodos.length - 1)) * anchoPlot)
  const y = (v: number) => M.arriba + altoPlot - (v / tope) * altoPlot
  const cadaCuanto = Math.ceil(periodos.length / Math.max(1, Math.floor(anchoPlot / 70)))
  const ultimo = periodos.length - 1

  return (
    <div ref={ref} className="grafico"
      onMouseMove={(e) => {
        const rel = e.clientX - (ref.current?.getBoundingClientRect().left ?? 0) - M.izquierda
        const i = periodos.length <= 1 ? 0 : Math.round((rel / anchoPlot) * (periodos.length - 1))
        setHover(i >= 0 && i <= ultimo ? i : null)
      }}
      onMouseLeave={() => setHover(null)}>
      <svg width={ancho} height={ALTO} role="img" aria-label={`Líneas por periodo (${unidad})`}>
        {marcas.map((m) => (
          <g key={m}>
            <line x1={M.izquierda} x2={ancho - derecha} y1={y(m)} y2={y(m)} className="grilla" />
            <text x={M.izquierda - 8} y={y(m)} className="eje" textAnchor="end" dominantBaseline="middle">{textoMarca(m, tope)}</text>
          </g>
        ))}
        {periodos.map((p, i) => i % cadaCuanto === 0 && <text key={p} x={x(i)} y={ALTO - 8} className="eje" textAnchor="middle">{etiqueta(p)}</text>)}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={M.arriba} y2={M.arriba + altoPlot} className="cruz" />}
        {series.map((s) => (
          <g key={s.clave}>
            <polyline fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
              points={valores.map((v, i) => `${x(i)},${y(v[s.clave] ?? 0)}`).join(' ')} />
            {ultimo >= 0 && (
              <>
                <circle cx={x(ultimo)} cy={y(valores[ultimo]![s.clave] ?? 0)} r={4} fill={s.color} stroke="#fff" strokeWidth={2} />
                <text x={x(ultimo) + 8} y={y(valores[ultimo]![s.clave] ?? 0)} className="valor-final" dominantBaseline="middle">
                  {compacto.format(valores[ultimo]![s.clave] ?? 0)}
                </text>
              </>
            )}
            {hover !== null && <circle cx={x(hover)} cy={y(valores[hover]![s.clave] ?? 0)} r={4} fill={s.color} stroke="#fff" strokeWidth={2} />}
          </g>
        ))}
        <line x1={M.izquierda} x2={ancho - derecha} y1={y(0)} y2={y(0)} className="eje-base" />
      </svg>
      <CajaTooltip ancho={ancho} t={hover === null ? null : {
        x: x(hover), y: M.arriba,
        contenido: (
          <>
            <strong>{etiqueta(periodos[hover]!)}</strong>
            {series.map((s) => <div key={s.clave}><span className="muestra" style={{ background: s.color }} />{s.nombre}: {numero.format(valores[hover]![s.clave] ?? 0)} {unidad}</div>)}
          </>
        ),
      }} />
    </div>
  )
}

/** Barras horizontales de una sola serie (sin leyenda: el título dice qué es), con el valor en la punta. */
export function BarrasHorizontales({ filas, color = PALETA[0]!, unidad }: { filas: { etiqueta: string; valor: number; detalle?: string }[]; color?: string; unidad: string }) {
  const maximo = Math.max(1, ...filas.map((f) => f.valor))
  return (
    <ul className="barras-h">
      {filas.map((f) => (
        <li key={f.etiqueta} title={`${f.etiqueta}: ${numero.format(f.valor)} ${unidad}${f.detalle ? ` · ${f.detalle}` : ''}`}>
          <span className="barras-h-etiqueta">{f.etiqueta}</span>
          <span className="barras-h-pista">
            <span className="barras-h-barra" style={{ width: `${(f.valor / maximo) * 100}%`, background: color }} />
          </span>
          <span className="barras-h-valor">{numero.format(f.valor)}</span>
        </li>
      ))}
    </ul>
  )
}
