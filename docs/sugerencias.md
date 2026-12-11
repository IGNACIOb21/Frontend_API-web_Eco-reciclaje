# F4-07 · Revisión de sugerencias de puntos

La ruta `/sugerencias` ofrece filtros por estado, paginación, detalle con
coordenadas en mapa y acciones de aprobar o rechazar. Al aprobar, reutiliza el
formulario de puntos con nombre, dirección, comuna, coordenadas y materiales
precargados; la entidad se elige antes de guardar. Al rechazar, exige motivo.
Los cambios invalidan la bandeja y las consultas de puntos.

La bandeja y las rutas de la API solo admiten `super_admin`. El panel oculta
la sección a otros roles y no inicia consultas de sugerencias para ellos;
el backend confirma los permisos con JWT propio. La foto privada se representa
solo mediante `foto_disponible`: mostrarla requiere una URL firmada F2-07, nunca
exponer `ruta_foto` directamente. Los permisos finales de entidad esperan F2-05.

## Simulador y verificación

```powershell
$env:VITE_API_SIMULADA='true'
npm.cmd run dev -- --host 127.0.0.1
```

Con `superadmin@rebin.cl` / `rebin1234` hay 12 propuestas. Se verificó en
navegador que aprobar la #12 crea un punto visible en la lista, que repetir
la aprobación devuelve 409 y que rechazar la #11 con motivo la mueve al
filtro «rechazada». La cuenta `entidad@rebin.cl` no tiene acceso a la
bandeja y una petición directa obtiene 403. Los datos simulados se
restablecen al recargar; no sustituyen pruebas con API real ni integración
de punta a punta. `npm run build` y `npm run lint` pasan con advertencias
preexistentes del proyecto.
