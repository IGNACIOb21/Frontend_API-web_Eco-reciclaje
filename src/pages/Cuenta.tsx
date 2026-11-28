import { useAuth } from '../auth';

export default function Cuenta() {
  const { estado, logout } = useAuth();
  if (estado.fase !== 'autenticado') return null;
  const { usuario } = estado;

  return (
    <main className="home">
      <h1>Hola, {usuario.nombre_usuario}</h1>
      <p>
        Tu cuenta está verificada ({usuario.correo_electronico}). Desde aquí vas a poder ver tus puntos, tus
        agrupaciones y tus canjes.
      </p>
      <button className="btn btn-outline" onClick={() => void logout()}>
        Cerrar sesión
      </button>
    </main>
  );
}
