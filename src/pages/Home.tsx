import { useAuth } from '../auth';

/** Panel de administración (por ahora solo un saludo; los módulos se agregan aquí). */
export default function Home() {
  const { estado, logout } = useAuth();
  if (estado.fase !== 'autenticado') return null;
  const { usuario } = estado;

  return (
    <main className="home">
      <h1>Panel de administración</h1>
      <p>Hola, {usuario.nombre_usuario}. Entraste con el rol: {usuario.roles.join(', ')}.</p>
      <button className="btn btn-outline" onClick={() => void logout()}>
        Cerrar sesión
      </button>
    </main>
  );
}
