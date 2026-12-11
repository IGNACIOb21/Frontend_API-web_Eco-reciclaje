import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext'
import './auth/auth.css'
import { RequiereUsuario, RutaProtegida, SoloVisitantes } from './components/RutaProtegida'
import { PanelLayout } from './layout/PanelLayout'
import { SECCIONES } from './layout/secciones'
import { EnConstruccion } from './pages/EnConstruccion'
import { Cuenta } from './pages/Cuenta'
import { Login } from './pages/Login'
import { Puntos } from './pages/Puntos'
import { Registro } from './pages/Registro'
import { Resumen } from './pages/Resumen'
import { Verificar } from './pages/Verificar'
import { Catalogos } from './pages/Catalogos'
import { Componentes } from './pages/Componentes'
import { Beneficios } from './pages/Beneficios'
import { Reportes } from './pages/Reportes'
import { Sugerencias } from './pages/Sugerencias'
import { Comunidad } from './pages/Comunidad'

// Pantallas ya construidas; el resto muestra "en construcción".
const PANTALLAS: Record<string, React.ReactNode> = {
  '/puntos': <Puntos />,
  '/categorias': <Catalogos tipo="categorias" />,
  '/entidades': <Catalogos tipo="entidades" />,
  '/componentes': <Componentes />,
  '/beneficios': <Beneficios />,
  '/reportes': <Reportes />,
  '/sugerencias': <Sugerencias />,
  '/comunidad': <Comunidad />,
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Acceso (Joaquín): cualquiera puede crear su cuenta; solo el personal entra al panel. */}
          <Route path="/login" element={<SoloVisitantes><Login /></SoloVisitantes>} />
          <Route path="/crear-cuenta" element={<SoloVisitantes><Registro /></SoloVisitantes>} />
          <Route path="/verificar-correo" element={<SoloVisitantes><Verificar /></SoloVisitantes>} />
          <Route path="/cuenta" element={<RequiereUsuario><Cuenta /></RequiereUsuario>} />
          <Route element={<RutaProtegida><PanelLayout /></RutaProtegida>}>
            <Route index element={<Resumen />} />
            {SECCIONES.filter((s) => s.ruta !== '/').map((s) => (
              <Route key={s.ruta} path={s.ruta.slice(1)}
                element={<RutaProtegida alcances={s.alcances}>{PANTALLAS[s.ruta] ?? <EnConstruccion seccion={s} />}</RutaProtegida>} />
            ))}
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
