# F4-10 · Reportes, alertas y moderación

`/reportes` incorpora tres vistas. La API real usa JWT del panel, las rutas
F3-10/F3-11 y los esquemas `0008`/`0009`; `src/api/reportes.ts` centraliza
peticiones, cache por usuario e invalidación tras escrituras.

- **Reportes:** filtros y paginación; convertir un reporte pendiente en una
  alerta una sola vez. `foto_disponible` no es una imagen: no se muestra la
  ruta privada de Storage ni se inventa una URL sin firma. F2-07 queda pendiente.
- **Alertas:** urgentes primero (tipo `danio_estructura`), filtro de estado y
  solo urgentes, detalle, asignación por ID de administrador, nota, inicio y
  resolución. Solo el asignado ve los botones de iniciar/resolver; el backend
  valida de nuevo. Al iniciar/resolver F3-10 actualiza el punto y deja auditoría.
  Resumen cuenta las urgentes **abiertas** (pendientes y en proceso) y enlaza
  a `/reportes?vista=alertas&urgente=1`, con la bandeja ya filtrada.
- **Moderación:** comentarios pendientes ordenados por alertas, conteos por
  estado, paginación, mantener u ocultar con motivo obligatorio. El backend
  conserva el actor y la app excluye comentarios ocultos después del SQL 19.

La sección lateral la ven también operador y administrador de entidad según
la matriz provisional F4-02, pero **no se hacen consultas** a estas rutas
cuando F3-10/F3-11 aún no autorizan esos roles; se presenta una explicación.
Permisos por entidad y operador esperan F2-05.

## Simulador y comprobación

```powershell
$env:VITE_API_SIMULADA='true'
npm.cmd run dev -- --host 127.0.0.1
```

`superadmin@rebin.cl` / `rebin1234`: 12 reportes, 2 alertas iniciales y 13
comentarios. Los datos simulados se reinician al recargar. Para probar el
recorrido: convertir reporte 12, abrir alerta 3, asignar administrador `1`,
escribir nota, iniciar y resolver. Moderar un comentario y comprobarlo en el
filtro «oculto». En navegador se verificaron paginación, urgentes, orden por
alertas, flujo de alerta y moderación, además de acceso por entidad sin
consultas automáticas. `npm run build` y `npm run lint` pasan (advertencias
previas del proyecto).

**Pendiente:** fotos firmadas F2-07, permisos definitivos F2-05, selectores de
administradores con búsqueda (hoy se introduce su ID), pruebas con API real,
SQL oficial y app. El simulador no sustituye la integración de punta a punta.
