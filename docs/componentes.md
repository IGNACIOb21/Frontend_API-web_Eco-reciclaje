# Componentes compartidos del panel

Guía visual de la tarjeta **F4-03**, disponible en `/componentes` desde el menú
**Guía de componentes** (requiere sesión de administrador del panel).
Los estilos comunes se encuentran
en `src/index.css`; los colores están definidos como variables en `:root`.

## Abrir y probar

En PowerShell, desde la carpeta del frontend:

```powershell
$env:VITE_API_SIMULADA = 'true'
npm.cmd run dev -- --host 127.0.0.1
```

Abrir `http://127.0.0.1:5173/componentes`. En modo simulado usar
`superadmin@rebin.cl` y `rebin1234`. La guía contiene ejemplos locales de
botones, estados deshabilitados, avisos, insignias, tabla con búsqueda, filtro
y paginación, estado vacío, modal, campos de coordenadas, mapa e imágenes.
La barra lateral es la del panel real. El formulario completo de puntos sigue
disponible en **Puntos de reciclaje → Agregar punto**.

## Comprobaciones realizadas

- `npm.cmd run build`: correcto.
- `npm.cmd run lint`: sin errores; quedan advertencias existentes del login
  y del formulario de puntos.
- Navegador, con API simulada: apertura y confirmación del modal; segunda página
  y búsqueda sin resultados; carga de mosaicos del mapa; rechazo de coordenadas
  fuera de rango; rechazo de archivo no imagen y de tamaño mayor al límite;
  selección, vista previa y retirada de una imagen PNG.

## Modal

`src/components/Modal.tsx` usa el elemento nativo `dialog`. La pantalla controla
su apertura y cierre; al pulsar Escape se llama a `alCerrar`.

```tsx
<Modal abierto={abierto} alCerrar={() => setAbierto(false)} tituloId="titulo">
  <div className="modal">
    <h2 id="titulo">Título</h2>
    <p>Contenido de la ventana.</p>
    <div className="acciones">
      <button type="button" className="boton boton-secundario" onClick={() => setAbierto(false)}>
        Cerrar
      </button>
    </div>
  </div>
</Modal>
```

Cada título debe tener un `id` único que coincida con `tituloId`. Proporciona
siempre un botón visible para cerrar; usa `type="button"` dentro de formularios.
Un ejemplo integrado está en `FormularioPunto`.

## Selector de imagen

`SelectorImagen` recibe `etiqueta`, `archivo` y `alCambiar`, y opcionalmente
`maxBytes` (1 MiB por defecto). Comprueba tipo y tamaño en el navegador y
muestra una vista previa local. La API debe validar también el contenido real.
El componente **no sube archivos**: la pantalla debe llamar a la API cuando se
defina el contrato de almacenamiento.

## Selector de mapa

`SelectorMapa` recibe `valor` (`{ latitud, longitud }` o `null`) y `alCambiar`.
Al hacer clic devuelve coordenadas. Usar junto a campos de coordenadas accesibles
por teclado; el mapa no sustituye esa alternativa. Se usa en `FormularioPunto`.
Los mosaicos se cargan desde OpenStreetMap y requieren conexión; se mantiene la
atribución visible. Para producción hay que revisar la política de uso y la
capacidad del proveedor de mapas.

## Estilos existentes

- Botones: `boton`, `boton-secundario`, `boton-enlace`.
- Mensajes: `mensaje` con `mensaje-exito` o `mensaje-error`.
- Insignias: `insignia` con una clase `estado-*`.
- Tablas: `tabla-envoltura` y `tabla`.

## Pendiente de la tarjeta completa

La guía visual está implementada; falta la carga real de imágenes y una revisión
completa de accesibilidad. La carga real requiere acordar el
contrato de almacenamiento con la API; seleccionar una imagen no equivale a
subirla.

Este trabajo se conserva en la rama local `tarea/f4-03-componentes-compartidos`.
No incluye los cambios de catálogos de F3-02.
