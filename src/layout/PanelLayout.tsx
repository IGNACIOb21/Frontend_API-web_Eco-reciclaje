import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useDepositos } from '../api/consultas'
import { useAuth } from '../auth/AuthContext'
import { Icono } from '../components/Icono'
import { nombreDeRol } from '../services/auth'
import { GRUPOS, SECCIONES, seccionDe } from './secciones'

export function PanelLayout() {
  const { sesion, salir } = useAuth()
  const [menuAbierto, setMenuAbierto] = useState(false)
  const { pathname } = useLocation()
  // Contador del menú: depósitos que esperan revisión (se actualiza solo al aprobar o rechazar).
  const pendientes = useDepositos({ estado: 'por_revisar', pagina: 1, por_pagina: 1 })
  const porRevisar = pendientes.data?.paginacion.total ?? 0

  // En el celular el menú se cierra con Escape, al tocar fuera o al elegir una sección.
  useEffect(() => {
    if (!menuAbierto) return
    const cerrar = (e: KeyboardEvent) => e.key === 'Escape' && setMenuAbierto(false)
    window.addEventListener('keydown', cerrar)
    return () => window.removeEventListener('keydown', cerrar)
  }, [menuAbierto])

  if (!sesion) return null
  const actual = seccionDe(pathname)
  const inicial = sesion.nombreUsuario.trim().charAt(0).toUpperCase() || '?'

  return (
    <div className="panel">
      <aside className={`lateral ${menuAbierto ? 'abierto' : ''}`} aria-label="Menú principal">
        <Link to="/" className="marca" onClick={() => setMenuAbierto(false)}>
          <span className="marca-logo" aria-hidden><Icono nombre="hoja" tamano={20} /></span>
          <span className="marca-nombre">rebin <span className="marca-sufijo">admin</span></span>
        </Link>

        <nav className="menu" onClick={() => setMenuAbierto(false)}>
          {GRUPOS.map((grupo) => (
            <div key={grupo} className="menu-grupo">
              <div className="menu-titulo">{grupo}</div>
              {SECCIONES.filter((s) => s.grupo === grupo).map((s) => (
                <NavLink key={s.ruta} to={s.ruta} end={s.ruta === '/'}
                  className={({ isActive }) => `enlace${isActive ? ' active' : ''}${s.lista ? '' : ' enlace-pronto'}`}
                  title={s.lista ? undefined : 'Esta sección aún no está disponible'}>
                  <Icono nombre={s.icono} />
                  <span className="enlace-texto">{s.corto ?? s.nombre}</span>
                  {s.ruta === '/depositos' && porRevisar > 0 && (
                    <span className="contador" aria-label={`${porRevisar} por revisar`}>{porRevisar > 99 ? '99+' : porRevisar}</span>
                  )}
                  {!s.lista && <span className="pronto">Pronto</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      {menuAbierto && <div className="velo" onClick={() => setMenuAbierto(false)} aria-hidden />}

      <div className="contenido">
        <header className="barra-superior">
          <button className="boton-menu" onClick={() => setMenuAbierto((v) => !v)} aria-label="Abrir menú" aria-expanded={menuAbierto}>
            <Icono nombre="menu" tamano={22} />
          </button>
          <nav className="migas" aria-label="Estás en">
            {actual && actual.ruta !== '/' ? (
              <>
                <span className="migas-grupo">{actual.grupo}</span>
                <Icono nombre="flecha" tamano={14} className="migas-grupo" />
                <span aria-current="page" className="migas-actual">{actual.nombre}</span>
              </>
            ) : (
              <span aria-current="page" className="migas-actual">Resumen</span>
            )}
          </nav>
          <div className="usuario">
            <span className="avatar" aria-hidden>{inicial}</span>
            <span className="usuario-datos">
              <span className="usuario-nombre">{sesion.nombreUsuario}</span>
              <span className="usuario-rol">{nombreDeRol('administrador')}</span>
            </span>
            <button className="boton-salir" onClick={() => salir()} title="Cerrar sesión">
              <Icono nombre="salir" />
              <span>Salir</span>
            </button>
          </div>
        </header>
        <main className="principal">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
