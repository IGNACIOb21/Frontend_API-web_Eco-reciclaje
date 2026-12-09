import { useState } from 'react'
import { Modal } from '../components/Modal'
import { SelectorImagen } from '../components/SelectorImagen'
import { SelectorMapa } from '../components/SelectorMapa'

const EJEMPLOS = [
  { nombre: 'Punto Plaza', comuna: 'Santiago', estado: 'operativo', etiqueta: 'Operativo' },
  { nombre: 'Punto Biblioteca', comuna: 'Providencia', estado: 'lleno', etiqueta: 'Lleno' },
  { nombre: 'Punto Parque', comuna: 'Ñuñoa', estado: 'mantenimiento', etiqueta: 'En mantenimiento' },
  { nombre: 'Punto Estación', comuna: 'Santiago', estado: 'fuera_servicio', etiqueta: 'Desactivado' },
]

/** F4-03: ejemplos interactivos locales; no escribe en la API. */
export function Componentes() {
  const [abierto, setAbierto] = useState(false)
  const [confirmado, setConfirmado] = useState(false)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [latitud, setLatitud] = useState('-33.45')
  const [longitud, setLongitud] = useState('-70.65')
  const [buscar, setBuscar] = useState('')
  const [estado, setEstado] = useState('')
  const [pagina, setPagina] = useState(1)
  const lat = Number(latitud)
  const lng = Number(longitud)
  const coordenadas = latitud.trim() && longitud.trim() && Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { latitud: lat, longitud: lng } : null
  const filas = EJEMPLOS.filter((fila) => fila.nombre.toLocaleLowerCase('es').includes(buscar.toLocaleLowerCase('es')) &&
    (!estado || fila.estado === estado))
  const paginas = Math.max(1, Math.ceil(filas.length / 2))

  return (
    <div className="guia-componentes">
      <header>
        <div className="eyebrow">F4-03 · Biblioteca del panel</div>
        <h1>Guía de componentes</h1>
        <p className="subtitulo">Ejemplos interactivos para construir las pantallas de Rebin. Los datos de esta guía son ficticios y los cambios quedan en esta pantalla.</p>
      </header>

      <section className="guia-seccion" aria-labelledby="guia-estilo">
        <h2 id="guia-estilo">Identidad y botones</h2>
        <p>Tipografía del sistema, superficies claras y verde Rebin. Usa los mismos estilos en todos los módulos.</p>
        <div className="guia-muestras">
          {['verde', 'lima', 'lateral', 'fondo'].map((color) => (
            <div key={color}><span className="guia-color" style={{ background: `var(--${color})` }} /><code>--{color}</code></div>
          ))}
        </div>
        <div className="guia-fila">
          <button className="boton" onClick={() => setAbierto(true)}>Abrir modal de ejemplo</button>
          <button className="boton boton-secundario" onClick={() => { setConfirmado(false); setBuscar(''); setEstado(''); setPagina(1) }}>Restablecer ejemplo</button>
          <button className="boton" disabled>Acción no disponible</button>
        </div>
      </section>

      <section className="guia-seccion" aria-labelledby="guia-mensajes">
        <h2 id="guia-mensajes">Avisos e insignias</h2>
        <div className="mensaje mensaje-exito">Ejemplo de éxito: los cambios se guardaron.</div>
        <div className="mensaje mensaje-error">Ejemplo de error: revisa los campos del formulario.</div>
        <p className="nota">Ejemplo de aviso: hay información pendiente de revisar.</p>
        <div className="guia-fila">{EJEMPLOS.map((fila) => <span key={fila.estado} className={`insignia estado-${fila.estado}`}>{fila.etiqueta}</span>)}</div>
        <p role="status">{confirmado ? 'Confirmaste el ejemplo. No se envió nada a la API.' : ''}</p>
      </section>

      <section className="guia-seccion" aria-labelledby="guia-tabla">
        <h2 id="guia-tabla">Tabla, filtros y paginación</h2>
        <div className="filtros">
          <input type="search" aria-label="Buscar punto de ejemplo" placeholder="Buscar punto" value={buscar}
            onChange={(e) => { setBuscar(e.target.value); setPagina(1) }} />
          <select aria-label="Estado de ejemplo" value={estado} onChange={(e) => { setEstado(e.target.value); setPagina(1) }}>
            <option value="">Todos los estados</option>
            {EJEMPLOS.map((fila) => <option key={fila.estado} value={fila.estado}>{fila.etiqueta}</option>)}
          </select>
        </div>
        <div className="tabla-envoltura">
          <table className="tabla">
            <caption className="guia-caption">Puntos ficticios · 2 registros por página</caption>
            <thead><tr><th scope="col">Punto</th><th scope="col">Comuna</th><th scope="col">Estado</th></tr></thead>
            <tbody>
              {filas.slice((pagina - 1) * 2, pagina * 2).map((fila) => <tr key={fila.nombre}>
                <td>{fila.nombre}</td><td>{fila.comuna}</td><td><span className={`insignia estado-${fila.estado}`}>{fila.etiqueta}</span></td>
              </tr>)}
              {!filas.length && <tr><td colSpan={3} className="celda-vacia">No encontramos puntos con esos filtros.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="paginacion">
          <span aria-live="polite">{filas.length} puntos · página {pagina} de {paginas}</span>
          <button disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>Anterior</button>
          <button disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Siguiente</button>
        </div>
      </section>

      <section className="guia-seccion" aria-labelledby="guia-ubicacion">
        <h2 id="guia-ubicacion">Selector de ubicación</h2>
        <div className="grid2 guia-campos">
          <label>Latitud<input type="number" step="any" min={-90} max={90} value={latitud} onChange={(e) => setLatitud(e.target.value)} /></label>
          <label>Longitud<input type="number" step="any" min={-180} max={180} value={longitud} onChange={(e) => setLongitud(e.target.value)} /></label>
        </div>
        {!coordenadas && <p role="alert" className="texto-error">Introduce una latitud entre −90 y 90 y una longitud entre −180 y 180.</p>}
        <SelectorMapa valor={coordenadas} alCambiar={(valor) => { setLatitud(valor.latitud.toFixed(6)); setLongitud(valor.longitud.toFixed(6)) }} />
        <p className="pista" role="status">{coordenadas ? `Ubicación seleccionada: ${latitud}, ${longitud}` : 'Sin ubicación válida.'}</p>
      </section>

      <section className="guia-seccion" aria-labelledby="guia-imagen">
        <h2 id="guia-imagen">Selector de imagen</h2>
        <p>Prueba la selección, los límites y la vista previa. La subida al servidor se conectará con el módulo de archivos de la API.</p>
        <SelectorImagen etiqueta="Imagen de ejemplo" archivo={archivo} alCambiar={setArchivo} />
        <p className="pista" role="status">{archivo ? `Archivo seleccionado: ${archivo.name}` : 'No hay imagen seleccionada.'}</p>
      </section>

      <Modal abierto={abierto} alCerrar={() => setAbierto(false)} tituloId="guia-modal-titulo">
        <div className="modal">
          <h2 id="guia-modal-titulo">Confirmación de ejemplo</h2>
          <p>Esta ventana reutiliza el mismo componente que el formulario de puntos. Puedes cerrarla con Escape o con Cancelar.</p>
          <div className="acciones">
            <button className="boton boton-secundario" onClick={() => setAbierto(false)}>Cancelar</button>
            <button className="boton" onClick={() => { setConfirmado(true); setAbierto(false) }}>Confirmar ejemplo</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
