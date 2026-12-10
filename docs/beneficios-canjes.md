# F4-09 · Beneficios y canjes

## Implementación

La ruta `/beneficios` utiliza el cliente HTTP común y TanStack Query. El catálogo
y los canjes se paginan de diez en diez. Cada escritura invalida las consultas
del usuario; los detalles de canje se descartan al cerrar el modal.

- Crear/editar nombre, descripción, costo, cupos totales, entidad, URL de imagen
  HTTP/HTTPS y vigencia opcional.
- Los cupos vacíos significan capacidad ilimitada; cero es un valor válido.
- Las fechas se introducen y muestran en la zona horaria del navegador; se
  envían en ISO con zona. Un campo vacío elimina ese límite.
- PATCH envía únicamente los campos modificados. Se comprueba el rango de
  fechas y se muestran los errores devueltos por la API.
- Activar/desactivar conserva el historial. La imagen tiene un reemplazo textual
  si no puede cargarse.
- Filtrar canjes por estado; consultar detalle; entregar un canje pendiente o
  aprobado con el código presentado por el usuario.
- Cancelar exige motivo y muestra `puntos_devueltos` recibido del servidor,
  nunca un cálculo basado en el precio actual. Los finalizados son de solo lectura.

## Contrato F3-09

Rutas relativas a `/api/v1`, autenticadas con el JWT del cliente común:

| Método | Ruta | Uso |
|---|---|---|
| GET | `/admin/beneficios?pagina&por_pagina` | Catálogo, incluidos inactivos y fuera de vigencia |
| POST | `/admin/beneficios` | Crear beneficio |
| PATCH | `/admin/beneficios/:id` | Actualizar campos modificados |
| POST | `/admin/beneficios/:id/desactivar` o `/reactivar` | Cambiar estado |
| GET | `/admin/canjes?pagina&por_pagina&estado` | Listado filtrado |
| GET | `/admin/canjes/:id` | Detalle |
| POST | `/admin/canjes/:id/validar` | `{ codigo }` |
| POST | `/admin/canjes/:id/cancelar` | `{ motivo }`; resultado con `puntos_devueltos` |

F3-09 autoriza actualmente `administrador` y `super_admin`. Para `admin_entidad`
se muestra una nota y no se consultan beneficios/canjes. El router restringe
operadores y ciudadanos. La autorización definitiva sigue siendo del backend.

## Verificación local

Ejecutar `npm run build` y `npm run lint`. Para la prueba de pantalla:

```powershell
$env:VITE_API_SIMULADA='true'
npm.cmd run dev -- --host 127.0.0.1
```

Usar `superadmin@rebin.cl` / `rebin1234`. Los datos del simulador se reinician
al recargar: 12 beneficios y 22 canjes. Los canjes 1 y 2 comienzan pendientes;
sus códigos son `C0000001` y `C0000002`. El cargo histórico de cada canje es
`100 + canjeo_id`, independiente del precio del catálogo.

Comprobado en navegador con MSW:

- Catálogo: diez filas en página 1 y dos en página 2.
- Crear con cupos ilimitados y fechas; rechazar fin anterior al inicio.
- Editar solo el costo: PATCH contiene solo `costo_puntos` y conserva fechas.
- Desactivar y reactivar.
- Listar 22 canjes y filtrar pendientes.
- Código erróneo: 422; código correcto en minúsculas: entrega confirmada.
- Cancelar el canje 2: muestra 102 puntos devueltos; repetir: 409.
- Detalle finalizado: muestra motivo y responsable, sin formulario de acciones.
- Cambiar a administrador de entidad: sin datos del usuario anterior ni
  consultas automáticas a beneficios/canjes; petición directa: 403.
- Operador: sin enlace de beneficios y redirigido al resumen al intentar entrar.
  Ciudadano: redirigido a su cuenta.
- Nombre con solo espacios: rechazado; URL de imagen inaccesible: muestra
  «Imagen no disponible».

## Integración pendiente

- Probar con API real y el esquema oficial en el entorno acordado. Requiere
  F3-09, la migración `0007` y el SQL oficial `17_beneficios_vigencia.sql`.
- Integrar permisos por entidad de F2-05 y generación de canjes de F3-07.
- La imagen se referencia por URL; la subida de archivos espera su API.
- El selector reutiliza el catálogo de entidades existente (primeras 100),
  conservando como opción la entidad actual cuando no está en esa página.
  La búsqueda/paginación completa del selector queda pendiente.

La verificación con MSW acredita el flujo del panel, no la integración completa
con la app y PostgreSQL compartido.
