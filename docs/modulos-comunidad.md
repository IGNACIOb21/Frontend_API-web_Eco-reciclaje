# F4-12 · Módulos de comunidad

`/comunidad` presenta cinco vistas con la API de `F3-13`, `F3-16` y
`F3-19`, bajo JWT del panel:

- **Misiones:** lista, formulario, edición, activación y desactivación.
  Los ajustes generales permiten limitar las misiones semanales visibles y
  habilitar o deshabilitar el bonus, tras desplegar SQL 24.
- **Logros:** familias con niveles; crea familias, edita nombre y descripción,
  agrega o edita niveles. Se pueden crear logros de reciclajes, reportes,
  calificaciones, racha o un material activo del catálogo. La API limita a
  cinco niveles, exige metas crecientes y rechaza códigos de material inexistentes.
- **Metas:** filtro por mes, alta y cambio del objetivo por comuna. Muestra
  artículos aprobados y vecinos calculados por la API, con barra de avance;
  el simulador muestra cifras de ejemplo. La app necesita desplegar el SQL 26.
- **Eventos:** lista paginada, alta/edición con fechas, lugar y cupos; detalle
  de inscritos; eliminación con confirmación (bloqueada si hay inscritos).
  El formulario usa entidades paginadas y puntos buscables por nombre o
  dirección, filtrados por entidad. Conserva la selección actual al editar.
- **Servicios:** filtro por estado, alta, edición, aprobación o rechazo con
  motivo, desactivación y reactivación.

La API aún restringe estos módulos a `super_admin`; la cuenta de entidad ve
una explicación sin iniciar consultas de las cinco vistas. Los permisos
definitivos esperan F2-05. Los selectores buscan entidades por nombre y
puntos por nombre/dirección dentro de la entidad antes de paginar, usando
las rutas administrativas correspondientes.

El modo simulado (`VITE_API_SIMULADA=true`) aporta datos de ejemplo en
`src/mocks/modulos.ts`, que se reinician al recargar. Se verificó en navegador
el alta de una misión, la aprobación de un servicio, la lista de inscritos y
el 403 de una petición directa como entidad. `npm run build` y `npm run lint`
pasan con advertencias anteriores del proyecto. **El simulador no prueba**
que las misiones aparezcan en la app, que las inscripciones respeten cupos
ni que el despliegue oficial de SQL y permisos esté integrado.
También se comprobó en el simulador que el máximo pasa de 10 a 5 y que
el bonus se deshabilita; ambos valores se leen desde la API de ajustes.
Se comprobó que el formulario de eventos carga entidades y muestra solo los
puntos de la entidad elegida, con búsqueda desde la API simulada.
