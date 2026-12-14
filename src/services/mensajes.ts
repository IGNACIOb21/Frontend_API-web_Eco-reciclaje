import { ErrorApi } from './api'

/** Primer mensaje útil de un error de la API (en un 422 viene el detalle por campo). */
export function mensajeDe(error: unknown) {
  if (!(error instanceof ErrorApi)) return 'Ocurrió un error inesperado. Inténtalo otra vez.'
  const detalles = error.detalles as Record<string, string[]> | null | undefined
  const primero = detalles && Object.entries(detalles).find(([, v]) => Array.isArray(v) && typeof v[0] === 'string' && !/^\d+$/.test(v[0]))
  return primero ? `${error.message}: ${primero[0]} — ${primero[1][0]}` : error.message
}

/** Fecha de hoy en Chile, "AAAA-MM-DD" (la API cuenta las vigencias en la hora de Santiago). */
export const hoyEnChile = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date())

/** Suma días a "AAAA-MM-DD". */
export function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

export const fechaCorta = (f: string) => {
  const [a, m, d] = f.split('-')
  return `${d}-${m}-${a}`
}

export const fechaHora = new Intl.DateTimeFormat('es-CL', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santiago' })
export const numero = new Intl.NumberFormat('es-CL')
