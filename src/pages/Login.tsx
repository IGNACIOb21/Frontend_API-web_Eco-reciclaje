import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../api';
import { useAuth } from '../auth';
import { AuthLayout, AvisoLento, Campo, CampoClave, useLento } from '../components/ui';

type Campos = { correo_electronico?: string; contrasena?: string };

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [recordar, setRecordar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [campos, setCampos] = useState<Campos>({});
  const lento = useLento(enviando);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const faltas: Campos = {};
    if (!/^\S+@\S+\.\S+$/.test(correo.trim())) faltas.correo_electronico = 'Escribe un correo válido';
    if (!contrasena) faltas.contrasena = 'Escribe tu contraseña';
    setCampos(faltas);
    setError(null);
    if (Object.keys(faltas).length) return;

    setEnviando(true);
    try {
      await login(correo.trim(), contrasena, recordar);
    } catch (err) {
      if (err instanceof ApiError && err.codigo === 'CORREO_NO_VERIFICADO') {
        // La contraseña era correcta: se lleva a la persona a escribir el código.
        navigate('/verificar-correo', { state: { correo: correo.trim(), aviso: err.message } });
      } else if (err instanceof ApiError && err.status === 422 && err.detalles) {
        setCampos({ correo_electronico: err.detalles.correo_electronico?.[0], contrasena: err.detalles.contrasena?.[0] });
      } else {
        setError(err instanceof ApiError ? err.message : 'Ocurrió un error inesperado. Inténtalo otra vez.');
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <AuthLayout>
      <form className="form" onSubmit={enviar} noValidate>
        <h1>Iniciar sesión</h1>
        <p className="lead">Entra con tu correo y tu contraseña.</p>

        <Campo id="correo" etiqueta="Correo electrónico" error={campos.correo_electronico}>
          <input
            id="correo" type="email" inputMode="email" autoComplete="username" autoFocus
            value={correo} onChange={(e) => setCorreo(e.target.value)}
            aria-invalid={!!campos.correo_electronico}
            aria-describedby={campos.correo_electronico ? 'err-correo' : undefined}
          />
        </Campo>
        <CampoClave id="clave" etiqueta="Contraseña" valor={contrasena} onCambio={setContrasena}
          error={campos.contrasena} autoComplete="current-password" />

        <label className="check">
          <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />
          Mantener la sesión iniciada en este equipo
        </label>

        {error && <div className="alert" role="alert">{error}</div>}
        {enviando && lento && <AvisoLento />}

        <button className="btn" type="submit" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
        <p className="cambio">
          ¿No tienes cuenta? <Link to="/crear-cuenta">Crear cuenta</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
