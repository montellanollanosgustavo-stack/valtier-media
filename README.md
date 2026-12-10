# Valtier Catalog Studio

Editor visual de catálogos para la agencia. **Un solo archivo HTML, sin servidor, sin cuentas, sin dependencias.**
El cliente recibe únicamente el catálogo publicado (una landing); los cambios los hace la agencia.

## Usar

1. Abre `valtier-catalog-studio.html` con doble clic (Chrome o Edge).
2. Trabaja sobre la plantilla maestra o crea un proyecto por cliente: **Archivo → Proyectos y plantillas**.
3. **Vista cliente** muestra el catálogo exacto que se publicará (mismo código que el export), en 360/375/390/430/768/1280 px.
4. **Exportar para cliente** → HTML de un solo archivo, ZIP para publicar, o ZIP de demo + pasos para link en Vercel.

Todo se guarda solo en el navegador (IndexedDB). Para llevar un proyecto a otro equipo: **Archivo → Descargar respaldo**.

## Qué incluye

- Lienzo con capas (texto, rectángulo, imagen, botón, grupos, bloques de productos y categorías), arrastrar, redimensionar, guías con imán, alinear/distribuir, orden, ocultar, bloquear, agrupar, deshacer/rehacer (100 pasos), versiones, autosave y recuperación tras recargar.
- Dos diseños por proyecto: **móvil** (390 px, prioridad) y **escritorio** (1200 px). Tablets usan el móvil centrado.
- Los bloques de productos crecen con su contenido y empujan lo que hay debajo; la edición y el cliente ven lo mismo.
- Productos: alta/edición/duplicado/borrado, categorías, SKU único, fotos múltiples (optimizadas a WebP), destacados, orden, disponibilidad, nota interna privada. Importación CSV/XLSX con revisión previa de errores y SKU duplicados; fotos en lote por SKU.
- Cliente: héroe, destacados, tarjetas, categorías, barra inferior fija **Menú + Carrito**, carrito persistente, pedido por WhatsApp con SKU y cantidades (URL codificada), copiar pedido.
- Marca por cliente: colores, tipografías (incluye subir fuentes), moneda (CLP por defecto), WhatsApp, etiquetas, insignia de demo opcional.

## Paletas de colores (pestaña «Paletas», botón de la paleta en la barra izquierda o menú **Color**)

- **Biblioteca** de 130 paletas originales (verano, pastel, neón, lujo, corporativo, naturaleza…) con búsqueda por nombre, estilo o `#hex`. No es una copia de Adobe Color: su catálogo se carga desde sus servidores y no se puede incrustar. Para usar una paleta de Adobe Color (o Coolors, o una guía de marca), pégala como lista HEX en *Importar colores pegados*.
- **Crear:** parte de cualquier paleta de la biblioteca («Editar copia») y edítala con **rueda de color** (arrastra los puntos), reglas de armonía como Adobe (análogos, monocromático, tríada, complementario, compuesto, matices, personalizado), brillo, valores HEX/RGB/HSB/CMYK/LAB, cuentagotas (Chrome/Edge), añadir/quitar/ordenar colores y **Guardar en Mis paletas**.
- **Desde imagen:** sube una foto o logotipo (JPG, PNG, WebP, GIF, SVG) y extrae la paleta con ambiente *Automático, Colorido, Brillante, Apagado, Intenso u Oscuro*; ignora fondo blanco/transparente; clic en la imagen añade un color.
- **Aplicar colores** adapta la plantilla (móvil y escritorio) con una distribución coherente y legible (contraste WCAG ≥ 4.5 garantizado). El fondo de la página queda **blanco** por defecto; cámbialo a *Tinte* o *Color…* en la misma barra.
- **Remix** (también `Shift+R`): otra distribución de los mismos colores cada vez que lo pulsas, sin repetir; **◀ Anterior / Siguiente ▶** para volver a las que ya probaste. Cada paso se puede deshacer con `Ctrl+Z`.
- **Distribución de colores en la plantilla:** edita a mano cada color (fondo, tarjetas, texto, primario, acento, hero, banda final, botones) con un informe de legibilidad. Las capas que tú añadas nunca se recolorean solas; todas siguen editables en *Propiedades*.

## Privacidad del paquete

El export se arma desde `publicData()`: notas internas, nombres de capas/proyecto, capas ocultas, versiones y datos de otros proyectos no se copian. Un escáner revisa cada archivo antes de descargar y bloquea el export si encuentra datos internos o credenciales.

## Link de demo (Vercel)

El estudio no tiene servidor ni claves, así que **no crea links públicos por sí solo**. El ZIP trae `DEPLOY.md` y `vercel.json`:

```bash
npx vercel          # demo
npx vercel --prod   # URL pública estable
```

Revocar: eliminar el proyecto en Vercel. Vercel no caduca los links solo.

## Desarrollo

```bash
node build.js        # regenera valtier-catalog-studio.html desde src/
node --test          # 48 pruebas (carrito, WhatsApp, import, ZIP/XLSX, export, privacidad, paletas)
node serve.mjs 5173  # servidor local opcional
```

Estructura: `src/shared` (modelo, carrito, WhatsApp, dinero), `src/runtime` (catálogo del cliente: se incrusta tal cual en el export), `src/editor` (estudio).
