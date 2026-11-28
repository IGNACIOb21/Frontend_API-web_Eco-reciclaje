import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { esAdministrador, useAuth } from './auth';
import Cuenta from './pages/Cuenta';
import Home from './pages/Home';
import Login from './pages/Login';
import Registro from './pages/Registro';
import Verificar from './pages/Verificar';

const Cargando = () => <div className="splash">Cargando…</div>;

/** Pantallas para quien aún no inició sesión: si ya la tiene, va a su inicio. */
function SoloVisitantes({ children }: { children: ReactNode }) {
  const { estado } = useAuth();
  if (estado.fase === 'cargando') return <Cargando />;
  if (estado.fase === 'autenticado') return <Navigate to="/" replace />;
  return <>{children}</>;
}

function RequiereSesion({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { estado } = useAuth();
  if (estado.fase === 'cargando') return <Cargando />;
  if (estado.fase === 'anonimo') return <Navigate to="/login" replace />;
  if (admin && !esAdministrador(estado.usuario)) return <Navigate to="/cuenta" replace />;
  return <>{children}</>;
}

/** "/" lleva a cada persona a lo suyo: el panel si es administrador, su cuenta si no. */
function Inicio() {
  const { estado } = useAuth();
  if (estado.fase === 'cargando') return <Cargando />;
  if (estado.fase === 'anonimo') return <Navigate to="/login" replace />;
  return <Navigate to={esAdministrador(estado.usuario) ? '/panel' : '/cuenta'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Inicio />} />
      <Route path="/login" element={<SoloVisitantes><Login /></SoloVisitantes>} />
      <Route path="/crear-cuenta" element={<SoloVisitantes><Registro /></SoloVisitantes>} />
      <Route path="/verificar-correo" element={<SoloVisitantes><Verificar /></SoloVisitantes>} />
      <Route path="/panel" element={<RequiereSesion admin><Home /></RequiereSesion>} />
      <Route path="/cuenta" element={<RequiereSesion><Cuenta /></RequiereSesion>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
