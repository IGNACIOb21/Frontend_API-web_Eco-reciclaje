# Rebin v2 · Panel de administración (frontend)

La API (backend) está en su propio repositorio, en la carpeta `API-web_Eco-reciclaje`.

Tarjeta **F4-01 · Proyecto React del panel y cliente de la API**.
React + Vite + TypeScript, React Router, TanStack Query y un servidor simulado (MSW) para avanzar sin esperar la API.

## Con Docker

Primero levanta la API con el `docker compose` de `API-web_Eco-reciclaje`. Después, aquí:

```powershell
docker compose up -d --build     # panel en http://localhost:5173 (servido por nginx)
```

La URL de la API queda dentro del JavaScript al compilar. Por defecto es `http://localhost:3000`; para otra, usa `$env:REBIN_API_URL="https://..."` antes de `docker compose up --build`.

## Cómo correrlo sin Docker

```bash
npm install
cp .env.example .env
npm run dev          # http://localhost:5173
```

| Variable | Para qué |
|---|---|
| `VITE_API_URL` | URL de la API, sin `/api/v1` (por ejemplo, `http://localhost:3000`) |
| `VITE_API_SIMULADA` | `true` = responde el simulador (MSW) con datos falsos · `false` = API real |

> Nunca poner secretos en el `.env` del panel: todo lo que empieza con `VITE_` termina en el navegador.

### Usuarios del simulador (contraseña `rebin1234`)

| Correo | Rol (F0-03) | Qué ve |
|---|---|---|
| `superadmin@rebin.cl` | super_admin | Todo |
| `entidad@rebin.cl` | admin_entidad | Solo lo de su entidad (8 de 38 puntos) |
| `operador@rebin.cl` | operador | Resumen, Reportes y Depósitos |
| `ciudadano@rebin.cl` | ciudadano | No entra al panel |

## Checklist de F4-01

- [x] Proyecto React + Vite + TypeScript con enrutador (React Router) y TanStack Query
- [ ] Librería de UI: **por decidir** (por ahora, CSS propio con los colores de Rebin)
- [x] Cliente HTTP único (`src/services/api.ts`): agrega el token, **renueva con el refresh** si recibe 401 y, si no puede, lleva al login
- [x] Tipos del contrato (`src/api/tipos.ts`), con los enums reales de F0-01 y los roles de F0-03
- [x] Servidor simulado MSW (`src/mocks/`) con datos falsos que respetan el contrato de F0-05
- [x] Variables de entorno; sin secretos en el front
- [x] **Listo cuando:** el panel arranca y una pantalla de prueba lee datos del simulador → **Puntos de reciclaje** (filtros, orden y paginación)

## Contrato que asume el panel (F0-05)

Rutas bajo `/api/v1`; las del panel, bajo `/api/v1/admin/...`. Esta tabla refleja la API real de este repositorio (ver el `README.md` del repositorio de la API).

| Endpoint | Envía | Responde |
|---|---|---|
| `POST /auth/login` | `{ correo_electronico, contrasena }` | `{ usuario, sesion: { access_token, refresh_token, expires_in } }` |
| `POST /auth/refresh` | `{ refresh_token }` | `{ access_token, refresh_token, expires_in }` (rotativo) |
| `POST /auth/logout` | `{ refresh_token }` | `204` |
| `GET /auth/me` | Bearer | `{ usuario: { usuario_id, nombre_usuario, correo_electronico, roles[] } }` |
| `GET /admin/puntos` | `?pagina&por_pagina&orden&buscar&estado_operativo&comuna&categoria_residuo_id` | `{ datos[], paginacion: { pagina, por_pagina, total } }` |
| `GET /admin/categorias` | Bearer | `{ datos[] }` |
| `GET /admin/entidades` | `?pagina&por_pagina` | `{ datos[], paginacion }` |

- Errores: `{ error: { codigo, mensaje, detalles } }`, con los códigos 401, 403, 404, 409, 422 y 429.
- Fechas en ISO 8601 UTC. El panel las muestra en hora de Chile.
- ⚠️ **Los campos de cada recurso son provisionales.** Hay que ajustarlos a `docs/esquema.md` y `docs/api.yaml` cuando estén en el repositorio.

## Estructura

```
src/
  config.ts              variables de entorno
  api/tipos.ts           tipos del contrato (F0-05) y enums (F0-01)
  api/consultas.ts       hooks de TanStack Query (usePuntos, useCategorias)
  services/api.ts        cliente HTTP único: token, refresh, errores
  services/auth.ts       login, /auth/me, roles → alcance
  auth/AuthContext.tsx   estado de la sesión
  components/            RutaProtegida
  layout/                barra lateral y pestañas por rol
  pages/                 Login, Resumen, Puntos (prueba) y "en construcción"
  mocks/                 servidor simulado MSW y datos falsos
```

## Acceso (login de Joaquín, F4-02)

Las pantallas de acceso vienen de `FrontEndRebinLogin` (Joaquín) y usan el cliente y la sesión de este panel:

| Ruta | Pantalla |
|---|---|
| `/login` | Iniciar sesión (con "mantener la sesión") |
| `/crear-cuenta` | Crear cuenta: la API envía un código al correo |
| `/verificar-correo` | Escribir el código de 6 dígitos o pedir uno nuevo |
| `/cuenta` | Cuenta de quien no es personal (ciudadanos) |

Al iniciar sesión, el personal entra al panel y el resto va a `/cuenta`. Los estilos están en `src/auth/auth.css` y solo se aplican dentro de `.auth`, así que no afectan al panel.

## Relación con otras tarjetas

- **F4-05 (avance separado):** `/categorias` y `/entidades` permiten listar, crear, editar y cambiar el estado de los catálogos; el directorio de entidades busca y pagina desde la API, sin límite de primeras 100. En Puntos, «Editar» carga primero el detalle completo, incluido horario, contacto y materiales; los formularios de crear/editar (y aprobar sugerencias) buscan y paginan entidades sin perder la selección. «Ver QR» muestra una imagen descargable en PNG y permite rotar el secreto. «Ver mapa de puntos» carga todas las páginas del filtro y ubica los puntos con coordenadas válidas. En modo simulado son datos temporales; con API real requieren F3-01, F3-02 y sus migraciones. Quedan pendientes las pruebas de integración con la base y comprobar la aparición en la app.

- **F4-02 (Login, sesión y rutas por rol, de Joaquín):** aquí hay un login **provisorio sin diseño** (`src/pages/Login.tsx`), solo para poder probar el panel. Su pantalla de login lo reemplaza y llama a `useAuth().entrar(correo, contrasena, recordar)`. Quedan pendientes para F4-02: recuperar contraseña, la pantalla de 403, la política final de almacenamiento del token y la matriz oficial de F0-03.
- **F4-03:** modal, selector de mapa, selector local de imágenes y guía visual interactiva en `/componentes`. Ver [guía de componentes](docs/componentes.md). Pendiente: subida real de imágenes e integración con la API de archivos.
- **F4-09:** catálogo de beneficios y gestión de canjes en `/beneficios`, conectado al contrato F3-09. Incluye imagen por URL, vigencia, cambios de estado, entrega por código y cancelación con devolución histórica. Ver [alcance y verificación](docs/beneficios-canjes.md).
- **F4-10:** bandeja de reportes, seguimiento de alertas y moderación en `/reportes`, conectadas a F3-10/F3-11. Ver [alcance y verificación](docs/reportes-moderacion.md).
- **F4-07:** bandeja de sugerencias, mapa y revisión en `/sugerencias`, conectada a la API F4-07. Ver [alcance y verificación](docs/sugerencias.md).
- **F4-12:** módulos de misiones, logros, metas, eventos y servicios en `/comunidad`. Ver [alcance y verificación](docs/modulos-comunidad.md).
- **F4-04 (avance separado):** el inicio muestra totales globales de puntos, reportes pendientes, alertas abiertas y cinco reportes recientes desde la API, con estados de carga/error y actualización automática. Solo consulta para `administrador`/`super_admin`; los indicadores por entidad esperan F2-05. Los depósitos siguen pendientes de su API; las demás secciones sin API continúan «en construcción».
