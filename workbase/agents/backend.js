// ============================================================
// AGENTE 5: BACKEND / ENTREGA
// Responsabilidad:
//   - Generar README.md para el cliente (sin tecnicismos)
//   - Generar guía del Google Sheets (qué columnas, cómo subir fotos)
//   - Generar netlify.toml o instrucciones de deploy
//   - Generar headers de seguridad para el servidor
//   - Crear el archivo de estructura del Google Sheets (template CSV)
// Recibe: contexto + reporte de test + reporte de seguridad
// Devuelve: { readme, netlifyConfig, sheetTemplate, deployGuide }
// ============================================================

import { RUBROS_CATS } from './dev.js';

export async function agenteBackend(openai, modelo, contexto, reporteTest, reporteSeguridad) {
  const { nombre, rubro, whatsapp } = contexto;

  // Generar README para el cliente (en paralelo con las otras tareas)
  const [readme, deployGuide] = await Promise.all([
    generarReadme(openai, modelo, nombre, rubro, whatsapp),
    generarDeployGuide(openai, modelo, nombre),
  ]);

  const netlifyConfig = generarNetlifyConfig();
  const sheetTemplate = generarSheetTemplate(rubro);
  const productosCsv  = generarProductosCsv(rubro);
  const htaccess      = generarHtaccess();

  return { readme, netlifyConfig, sheetTemplate, productosCsv, deployGuide, htaccess };
}

// ── CSV de productos listo para importar en Google Sheets ──
// Usa las categorías reales del rubro del cliente (las mismas que RUBROS_CATS
// de dev.js) para que las filas de ejemplo ya tengan valores de "categoria"
// válidos — así el cliente solo reemplaza los datos, no adivina qué escribir.
// "tallas" se deja en 'Único' (el sitio oculta el paso de talla cuando no aplica)
// y "imagen" trae un enlace de ejemplo para que el cliente vea dónde pegar su foto real.
function generarProductosCsv(rubro) {
  const cats = RUBROS_CATS[rubro] || [['⭐','destacados'],['🆕','nuevos'],['🏷','ofertas'],['✨','especiales']];
  const headers = ['id','nombre','categoria','publico','precio','precio_anterior','etiqueta','tallas','descripcion','emoji','imagen','colores'];

  const filas = cats.slice(0, 3).map(([emoji, catSlug], i) => {
    const id = i + 1;
    const nombre = `Producto de ejemplo ${id}`;
    const precio = 250 + i * 150;
    const etiqueta = i === 0 ? 'Nuevo' : (i === 1 ? 'Oferta' : '');
    const precioAnterior = i === 1 ? precio + 100 : '';
    const desc = `Descripción corta de este producto (categoría: ${catSlug}).`;
    const imagen = i === 0 ? 'https://enlace-a-tu-foto.jpg' : '';
    return [id, nombre, catSlug, '', precio, precioAnterior, etiqueta, 'Único', `"${desc}"`, emoji, imagen, ''].join(',');
  });

  return [headers.join(','), ...filas].join('\n') + '\n';
}

// ── README para el cliente ─────────────────────────────────
async function generarReadme(openai, modelo, nombre, rubro, whatsapp) {
  const prompt = `
Escribe un README.md amigable y SIN tecnicismos para el dueño de "${nombre}" (${rubro}).
La persona NO sabe de programación. Usa emojis y lenguaje muy simple.

Incluye estas secciones:
1. ¿Qué es esta carpeta? (explicación super simple: "aquí vive tu tienda web")
2. ¿Cómo ver mi tienda? (abrir index.html en el navegador, o subir a Netlify)
3. ¿Cómo agregar o editar productos?
   - Explicar que el archivo products.js tiene la lista de productos
   - Abrir con Bloc de Notas o VS Code
   - Cada producto es un bloque con campos: name, price, desc, emoji, photo
   - Mencionar que "sizes" (tallas) es opcional — solo se usa si el negocio realmente vende por talla
   - Guardar y recargar el navegador para ver los cambios
4. ¿Cómo subir fotos de mis productos?
   - Subir a Google Drive o Imgur y copiar el enlace de la imagen
   - Pegar el enlace en el campo "photo" del producto en products.js (o dentro de "colors" si el producto tiene variantes de color)
5. ¿Cómo cambiar el número de WhatsApp?
   - Buscar "WA_NUM" en el archivo index.html y reemplazar el número
6. Preguntas frecuentes (3 preguntas simples)
7. ¿Necesitas ayuda? (espacio para que el desarrollador ponga su contacto)

IMPORTANTE:
- Los productos se editan directamente en products.js (no hay base de datos ni Sheets)
- Las imágenes son enlaces de internet (URL), no archivos locales
- El número de WhatsApp está en index.html (buscar WA_NUM)
- Escribe como si le hablaras a alguien de 50+ años sin experiencia tecnológica
`;

  const systemPrompt = `Eres especialista en onboarding de clientes no técnicos que reciben su primera tienda web.
Tu trabajo no es documentar todo lo que técnicamente se puede hacer, es asegurarte de que alguien sin experiencia con computadoras pueda seguir los pasos sin quedar perdido.
Ante la duda entre completitud y claridad, elige claridad — simplifica más, no menos.`;

  const respuesta = await openai.chat.completions.create({
    model: modelo,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: prompt },
    ],
    max_tokens: 1500,
    temperature: 0.6,
  });

  return respuesta.choices[0].message.content.trim();
}

// ── Guía de deploy ─────────────────────────────────────────
async function generarDeployGuide(openai, modelo, nombre) {
  const prompt = `
Escribe una guía CORTA y CLARA de cómo publicar el sitio de "${nombre}" en internet GRATIS.
Cubre estas 2 opciones solamente:

OPCIÓN A: Netlify (recomendada, gratis)
OPCIÓN B: GitHub Pages (también gratis)

Para cada opción: máximo 5 pasos muy concretos.
Incluye nota sobre cuándo conviene comprar dominio propio.
Sin tecnicismos excesivos. Formato Markdown.
`;

  const systemPrompt = `Eres especialista en onboarding de clientes no técnicos que reciben su primera tienda web.
Tu trabajo no es documentar todo lo que técnicamente se puede hacer, es asegurarte de que alguien sin experiencia con computadoras pueda seguir los pasos sin quedar perdido.
Ante la duda entre completitud y claridad, elige claridad — simplifica más, no menos.`;

  const respuesta = await openai.chat.completions.create({
    model: modelo,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: prompt },
    ],
    max_tokens: 800,
    temperature: 0.5,
  });

  return respuesta.choices[0].message.content.trim();
}

// ── netlify.toml ───────────────────────────────────────────
function generarNetlifyConfig() {
  return `# Configuración de Netlify para el sitio
# Sube toda la carpeta del proyecto a Netlify → Deploy automático

[build]
  publish = "."

# Headers de seguridad HTTP
[[headers]]
  for = "/*"
  [headers.values]
    X-Frame-Options = "SAMEORIGIN"
    X-XSS-Protection = "1; mode=block"
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
    Permissions-Policy = "camera=(), microphone=(), geolocation=()"
    Cache-Control = "public, max-age=3600"

# Cache largo para assets estáticos
[[headers]]
  for = "/assets/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"

# Redirigir 404 al index
[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
`;
}

// ── Guía de edición de products.js ────────────────────────
function generarSheetTemplate(rubro) {
  const cats = RUBROS_CATS[rubro] || [['⭐','destacados'],['🆕','nuevos'],['🏷','ofertas'],['✨','especiales']];
  const slugsCategoria = cats.map(([, slug]) => slug).join(', ');

  const productos = `# Guía para editar tu catálogo de productos

## ¿Cómo agrego o edito productos?

Abre el archivo **products.js** con Bloc de Notas, VS Code o cualquier editor de texto.
Dentro verás el array "products" — cada bloque \`{ ... }\` es un producto.

### Campos de cada producto:
- **id**: número único (no repetir)
- **name**: nombre visible en la tienda
- **cat**: categoría (debe coincidir con las del sitio)
- **emoji**: solo se usa mientras el producto no tiene foto real — no reemplaza la foto
- **photo**: enlace a la foto real del producto — úsalo si tu producto NO tiene variantes de color
- **badge**: 'Nuevo', 'Oferta', 'Exclusivo' — o '' para ninguno
- **price**: precio numérico sin símbolo (ej: 500)
- **oldPrice**: precio original si está en oferta — opcional (omitir si no aplica)
- **sizes**: tallas o variantes reales — opcional. Si tu negocio no maneja tallas (tecnología, equipos, servicios, comida, etc.) omite este campo o usa ['Único']: el sitio detecta esto solo y no muestra el paso de talla al cliente
- **desc**: descripción corta visible en el catálogo
- **colors**: variantes de color con fotos — opcional, solo si tu producto sí viene en distintos colores (usa esto en vez de "photo")

### Ejemplo de producto sin variantes (ej. tecnología, equipos, servicios):
\`\`\`js
{
  id: 5,
  name: 'Mi Nuevo Producto',
  cat: 'accesorios',
  emoji: '🎧',
  photo: 'https://enlace-a-tu-foto.jpg',
  badge: 'Nuevo',
  price: 350,
  desc: 'Descripción corta del producto.',
}
\`\`\`

### Ejemplo de producto con variantes de color (ej. ropa, calzado):
\`\`\`js
{
  id: 6,
  name: 'Otro Producto',
  cat: 'ropa',
  emoji: '👗',
  badge: '',
  price: 350,
  sizes: ['S', 'M', 'L'],
  desc: 'Descripción corta del producto.',
  colors: [{ name: 'Rojo', hex: '#e94560', photos: ['https://enlace-de-tu-foto.jpg'] }]
}
\`\`\`

Después de editar: **guarda el archivo** y **recarga el navegador** para ver los cambios.

## ¿Cómo subir fotos?

1. Sube tu foto a **Google Drive** o **Imgur** (ambos gratuitos)
2. Copia el enlace directo a la imagen (debe terminar en .jpg, .png, etc.)
3. Si tu producto **no tiene variantes de color**, pégalo en el campo \`photo\`:
   \`\`\`js
   photo: 'https://enlace-de-tu-foto.jpg'
   \`\`\`
   Si tu producto **sí tiene variantes de color**, agrégalo dentro de \`colors\`:
   \`\`\`js
   colors: [{ name: 'Rojo', hex: '#e94560', photos: ['https://enlace-de-tu-foto.jpg'] }]
   \`\`\`

## ¿Cómo cambiar el número de WhatsApp?

Abre **index.html**, busca \`WA_NUM\` y reemplaza el número:
\`\`\`js
const WA_NUM = '50499990000'; // ← pon aquí tu número con código de país
\`\`\`

## Opción avanzada: editar tu catálogo desde Google Sheets (sin tocar código)

Si no quieres editar **products.js** cada vez, puedes manejar tus productos desde una hoja de cálculo de Google — ideal si quien va a mantener el catálogo al día no es la persona técnica. El sitio la lee automáticamente. Si no configuras esto, tu tienda sigue funcionando normal con los productos de products.js — es 100% opcional.

### Paso 1: Importa la plantilla ya lista
Ya te dejamos un archivo listo para esto: **sheets-template/productos.csv**. Ya trae las columnas correctas y productos de ejemplo con las categorías reales de tu negocio — no tienes que crear columnas a mano.

1. Entra a [Google Sheets](https://sheets.google.com) y crea una hoja nueva
2. **Archivo → Importar → Subir** y selecciona el archivo \`sheets-template/productos.csv\`
3. Elige "Reemplazar hoja de cálculo" al importar
4. Reemplaza las filas de ejemplo con tus productos reales (mantén los encabezados de la primera fila)

Columnas del archivo: \`id, nombre, categoria, publico, precio, precio_anterior, etiqueta, tallas, descripcion, emoji, imagen, colores\`

- **categoria**: debe ser una de estas para tu negocio: \`${slugsCategoria}\`
- **publico** (opcional): hombre, mujer, ninos o parejas — déjalo vacío si no aplica a tu negocio
- **precio_anterior** (opcional): solo si el producto está en oferta
- **etiqueta** (opcional): Nuevo, Oferta o Exclusivo
- **tallas** (opcional): separadas por coma, ej: \`S,M,L,XL\` — si tu negocio no maneja tallas (tecnología, equipos, servicios, comida, etc.) déjalo como \`Único\` o vacío: el sitio no le mostrará ese paso al cliente
- **emoji**: solo se usa mientras el producto no tiene foto real
- **imagen** (opcional): enlace a la foto real del producto — úsalo si el producto NO tiene variantes de color
- **colores** (opcional, variantes con fotos): formato \`Nombre:código de color:foto1|foto2; Nombre2:código:foto3\` — úsalo en vez de "imagen" solo si el producto sí viene en distintos colores
  - Ejemplo: \`Negro:#000000:https://foto1.jpg|https://foto2.jpg; Blanco:#ffffff:https://foto3.jpg\`
- Si dejas **id** vacío, se numera solo por fila

### Paso 2: Publica la hoja como CSV
1. En el Sheet: **Archivo → Compartir → Publicar en la web**
2. Elige la hoja correspondiente y el formato **Valores separados por comas (.csv)**
3. Clic en **Publicar** y copia el enlace que te da

### Paso 3: Pega el enlace en tu sitio
Abre **index.html**, busca \`SHEET_CSV_URL\` y pega ahí el enlace:
\`\`\`js
const SHEET_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/TU-ENLACE/pub?output=csv';
\`\`\`

Guarda, recarga el navegador y tu catálogo se cargará desde el Sheet. Si en algún momento el Sheet no está disponible (sin internet, enlace roto), el sitio muestra los productos de \`products.js\` en su lugar — nunca se queda sin catálogo.`;

  const config = `# Configuración del sitio

Los textos, colores e información del negocio están integrados en **index.html**.
Busca los comentarios que dicen **#EDITAR** para encontrar qué puedes cambiar.

Ejemplos de cosas editables marcadas con #EDITAR en index.html:
- Título de la pestaña del navegador
- Colores de marca (variables CSS --mag, --fus, --rose, etc.)
- Texto del banner de anuncio
- Título y subtítulo principal del hero
- Información del footer (horarios, envíos, pagos)
- Número de WhatsApp (busca WA_NUM)
- Enlace de Instagram`;

  return { productos, config };
}

// ── .htaccess para Apache (hosting pagado) ─────────────────
function generarHtaccess() {
  return `# Seguridad para hosting Apache (Hostinger, GoDaddy, etc.)
Options -Indexes
ServerSignature Off

# Headers de seguridad
<IfModule mod_headers.c>
    Header always set X-Frame-Options "SAMEORIGIN"
    Header always set X-XSS-Protection "1; mode=block"
    Header always set X-Content-Type-Options "nosniff"
    Header always set Referrer-Policy "strict-origin-when-cross-origin"
    Header always set Permissions-Policy "camera=(), microphone=(), geolocation=()"
</IfModule>

# Cache de assets
<IfModule mod_expires.c>
    ExpiresActive On
    ExpiresByType text/html "access plus 1 hour"
    ExpiresByType text/css "access plus 1 month"
    ExpiresByType application/javascript "access plus 1 month"
    ExpiresByType image/jpeg "access plus 1 year"
    ExpiresByType image/png "access plus 1 year"
</IfModule>

# Bloquear archivos sensibles
<FilesMatch "\.(env|log|json|md|toml|gitignore)$">
    Order allow,deny
    Deny from all
</FilesMatch>
`;
}
