// F4-11 (versión inicial): usuarios y administradores. Lista, búsqueda, detalle con auditoría reciente,
// activar/desactivar y dar/quitar el rol de administrador. Usa los estilos actuales: se pule con los
// componentes de F4-03 cuando estén.
import { useEffect, useState } from 'react'
import { useAccionUsuario, useDetalleUsuario, useUsuarios } from '../api/consultas'
import type { AccionUsuario, FiltrosUsuarios, UsuarioAdmin } from '../api/tipos'
import { useAuth } from '../auth/AuthContext'
import { API_SIMULADA } from '../config'
import { ErrorApi } from '../services/api'
import { nombreDeRol } from '../services/auth'

const POR_PAGINA = 10
const fechaHora = new Intl.DateTimeFormat('es-CL', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santiago' })

const ACCIONES_AUDITORIA: Record<string, string> = {
  cuenta_bloqueada: 'Cuenta bloqueada por intentos fallidos',
  recuperacion_solicitada: 'Pidió recuperar su contraseña',
  contrasena_restablecida: 'Restableció su contraseña',
  sesiones_cerradas: 'Cerró todas sus sesiones',
  usuario_activado: 'Cuenta activada',
  usuario_desactivado: 'Cuenta desactivada',
  rol_administrador_otorgado: 'Se le dio el rol de administrador',
  rol_administrador_quitado: 'Se le quitó el rol de administrador',
  punto_creado: 'Creó un punto',
  punto_desactivado: 'Desactivó un punto',
  punto_reactivado: 'Reactivó un punto',
  regla_creada: 'Creó una regla de puntuación',
  regla_editada: 'Editó una regla de puntuación',
  regla_cerrada: 'Cerró una regla (reemplazada por una versión nueva)',
  regla_desactivada: 'Desactivó una regla de puntuación',
  regla_reactivada: 'Reactivó una regla de puntuación',
  nivel_editado: 'Editó un nivel',
  deposito_aprobado: 'Aprobó un depósito',
  deposito_rechazado: 'Rechazó un depósito',
}

const CONFIRMACION: Record<AccionUsuario, (n: string) => string> = {
  desactivar: (n) => `¿Desactivar la cuenta de “${n}”? Se cerrarán sus sesiones y no podrá entrar.`,
  activar: (n) => `¿Activar la cuenta de “${n}”?`,
  'dar-administrador': (n) => `¿Darle a “${n}” el rol de administrador? Tendrá acceso al panel (en su próximo inicio de sesión).`,
  'quitar-administrador': (n) => `¿Quitarle a “${n}” el rol de administrador? Pierde el acceso al panel de inmediato.`,
}
const EXITO: Record<AccionUsuario, string> = {
  desactivar: 'Cuenta desactivada.',
  activar: 'Cuenta activada.',
  'dar-administrador': 'Rol de administrador otorgado.',
  'quitar-administrador': 'Rol de administrador quitado.',
}

type Mensaje = { texto: string; tipo: 'exito' | 'error' } | null

export function Usuarios() {
  const { sesion } = useAuth()
  const [filtros, setFiltros] = useState<FiltrosUsuarios>({ pagina: 1, por_pagina: POR_PAGINA, orden: 'nombre' })
  const [texto, setTexto] = useState('')
  const [seleccionado, setSeleccionado] = useState<number | null>(null)
  const [mensaje, setMensaje] = useState<Mensaje>(null)
  const usuarios = useUsuarios(filtros)
  const detalle = useDetalleUsuario(seleccionado)
  const accionar = useAccionUsuario()

  // Busca 300 ms después de dejar de escribir, no en cada tecla.
  useEffect(() => {
    const t = setTimeout(() => setFiltros((f) => ({ ...f, pagina: 1, buscar: texto.trim() || undefined })), 300)
    return () => clearTimeout(t)
  }, [texto])

  const cambiar = (cambio: Partial<FiltrosUsuarios>) => setFiltros((f) => ({ ...f, pagina: 1, ...cambio }))
  const total = usuarios.data?.paginacion.total ?? 0
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA))

  async function ejecutar(u: Pick<UsuarioAdmin, 'usuario_id' | 'nombre_usuario'>, accion: AccionUsuario) {
    if (accionar.isPending || !window.confirm(CONFIRMACION[accion](u.nombre_usuario))) return
    setMensaje(null)
    try {
      await accionar.mutateAsync({ id: u.usuario_id, accion })
      setMensaje({ texto: EXITO[accion], tipo: 'exito' })
    } catch (err) {
      // La API explica el motivo (por ejemplo, "dejaría al sistema sin administradores activos").
      setMensaje({ texto: err instanceof ErrorApi ? err.message : 'La operación no pudo completarse.', tipo: 'error' })
    }
  }

  const d = detalle.data
  const esAdministrador = (roles: string[]) => roles.includes('administrador')
  const soyYo = (id: number) => id === sesion?.usuarioId

  return (
    <>
      <div className="fila-titulo">
        <div>
          <h1>Usuarios y roles</h1>
          <p className="subtitulo">Busca cuentas, actívalas o desactívalas y administra quién es administrador.</p>
        </div>
      </div>

      {API_SIMULADA && (
        <div className="mensaje mensaje-error" role="note">El simulador no incluye este módulo: conéctate a la API real (VITE_API_SIMULADA=false).</div>
      )}
      {mensaje && (
        <div className={`mensaje ${mensaje.tipo === 'exito' ? 'mensaje-exito' : 'mensaje-error'}`} role="status">{mensaje.texto}</div>
      )}

      <section className="contenido-caja" aria-labelledby="lista-usuarios">
        <div className="contenido-cabecera">
          <div>
            <h2 id="lista-usuarios">Cuentas</h2>
            <p>{total} {total === 1 ? 'cuenta' : 'cuentas'} con estos filtros.</p>
          </div>
          <button className="boton-enlace" type="button" onClick={() => void usuarios.refetch()} disabled={usuarios.isFetching}>
            {usuarios.isFetching ? 'Actualizando…' : 'Actualizar lista'}
          </button>
        </div>

        <div className="filtros">
          <input type="search" placeholder="Buscar por nombre o correo" aria-label="Buscar" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <select aria-label="Rol" onChange={(e) => cambiar({ rol: e.target.value || undefined })}>
            <option value="">Todos los roles</option>
            <option value="administrador">Administradores</option>
            <option value="ciudadano">Ciudadanos</option>
          </select>
          <select aria-label="Estado" onChange={(e) => cambiar({ activo: (e.target.value || undefined) as FiltrosUsuarios['activo'] })}>
            <option value="">Activas y desactivadas</option>
            <option value="true">Solo activas</option>
            <option value="false">Solo desactivadas</option>
          </select>
          <select aria-label="Orden" value={filtros.orden} onChange={(e) => cambiar({ orden: e.target.value })}>
            <option value="nombre">Nombre (A-Z)</option>
            <option value="correo">Correo (A-Z)</option>
            <option value="-id">Más recientes</option>
          </select>
        </div>

        {usuarios.isError ? (
          <div className="alerta alerta-error" role="alert">{usuarios.error.message}</div>
        ) : (
          <div className={`tabla-envoltura ${usuarios.isFetching ? 'actualizando' : ''}`}>
            <table className="tabla">
              <thead><tr><th>Cuenta</th><th>Rol</th><th>Estado</th><th>Acción</th></tr></thead>
              <tbody>
                {usuarios.isPending && <tr><td colSpan={4} className="celda-vacia">Cargando cuentas…</td></tr>}
                {usuarios.data?.datos.length === 0 && <tr><td colSpan={4} className="celda-vacia">No encontramos cuentas con esos filtros.</td></tr>}
                {usuarios.data?.datos.map((u) => (
                  <tr key={u.usuario_id}>
                    <td><strong>{u.nombre_usuario}{soyYo(u.usuario_id) ? ' (tú)' : ''}</strong><div className="secundario">{u.correo_electronico ?? 'Sin correo'}</div></td>
                    <td>{u.roles.map(nombreDeRol).join(', ') || '—'}</td>
                    <td>
                      <span className={`insignia ${u.activo ? 'estado-operativo' : 'estado-fuera_servicio'}`}>{u.activo ? 'Activa' : 'Desactivada'}</span>
                      {u.bloqueado && <span className="insignia estado-mantenimiento" style={{ marginLeft: 6 }}>Bloqueada</span>}
                    </td>
                    <td>
                      <button type="button" className="accion" aria-label={`Ver detalle de ${u.nombre_usuario}`}
                        onClick={() => { setMensaje(null); setSeleccionado(u.usuario_id) }}>
                        Ver detalle
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="paginacion">
          <span>{total} {total === 1 ? 'cuenta' : 'cuentas'} · página {filtros.pagina} de {paginas}</span>
          <button disabled={filtros.pagina === 1} onClick={() => setFiltros((f) => ({ ...f, pagina: (f.pagina ?? 1) - 1 }))}>Anterior</button>
          <button disabled={(filtros.pagina ?? 1) >= paginas} onClick={() => setFiltros((f) => ({ ...f, pagina: (f.pagina ?? 1) + 1 }))}>Siguiente</button>
        </div>
      </section>

      {seleccionado !== null && (
        <section className="contenido-caja" aria-labelledby="detalle-usuario" style={{ marginTop: 20 }}>
          <div className="contenido-cabecera">
            <div>
              <h2 id="detalle-usuario">{d ? d.nombre_usuario : 'Detalle'}</h2>
              <p>{d?.correo_electronico ?? ''}</p>
            </div>
            <button className="boton-enlace" type="button" onClick={() => setSeleccionado(null)}>Cerrar</button>
          </div>

          {detalle.isError && <div className="alerta alerta-error" role="alert">{detalle.error.message}</div>}
          {detalle.isPending && <p className="celda-vacia">Cargando…</p>}
          {d && (
            <>
              <p className="secundario" style={{ padding: '0 24px', margin: '0 0 4px' }}>
                Roles: {d.roles.map(nombreDeRol).join(', ') || '—'} · Correo {d.correo_verificado ? 'verificado' : 'sin verificar'} ·
                Intentos fallidos: {d.intentos_fallidos}
                {d.bloqueado && d.bloqueado_hasta ? ` · Bloqueada hasta ${fechaHora.format(new Date(d.bloqueado_hasta))}` : ''}
              </p>

              <div className="acciones" style={{ margin: '12px 0', padding: '0 24px', justifyContent: 'flex-start' }}>
                {d.activo ? (
                  !soyYo(d.usuario_id) && (
                    <button type="button" className="boton-secundario" disabled={accionar.isPending} onClick={() => void ejecutar(d, 'desactivar')}>Desactivar cuenta</button>
                  )
                ) : (
                  <button type="button" className="boton" disabled={accionar.isPending} onClick={() => void ejecutar(d, 'activar')}>Activar cuenta</button>
                )}
                {d.activo && !esAdministrador(d.roles) && (
                  <button type="button" className="boton" disabled={accionar.isPending} onClick={() => void ejecutar(d, 'dar-administrador')}>Dar rol de administrador</button>
                )}
                {esAdministrador(d.roles) && (
                  <button type="button" className="boton-secundario" disabled={accionar.isPending} onClick={() => void ejecutar(d, 'quitar-administrador')}>Quitar rol de administrador</button>
                )}
              </div>

              <h3 style={{ fontSize: 16, padding: '0 24px' }}>Actividad reciente</h3>
              {d.auditoria_reciente.length === 0 ? (
                <p className="secundario" style={{ padding: '0 24px 20px' }}>Sin movimientos registrados.</p>
              ) : (
                <div className="tabla-envoltura">
                  <table className="tabla">
                    <thead><tr><th>Cuándo</th><th>Qué pasó</th><th>Quién</th></tr></thead>
                    <tbody>
                      {d.auditoria_reciente.map((m) => (
                        <tr key={m.auditoria_id}>
                          <td>{fechaHora.format(new Date(m.creado_en))}</td>
                          <td>{ACCIONES_AUDITORIA[m.accion] ?? m.accion}</td>
                          <td>{m.actor_id === null ? '—' : m.actor_id === d.usuario_id ? 'La propia cuenta' : soyYo(m.actor_id) ? 'Tú' : `Usuario #${m.actor_id}`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}

      <p className="pie">Rebin · Panel de administración</p>
    </>
  )
}
