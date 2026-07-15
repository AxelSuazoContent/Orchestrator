// ============================================================
// AGENTE 2: DEV (Frontend Developer)
// Responsabilidad: Generar products.js con datos de muestra
//   - Array "products" consumido por el script inline de index.html
//   - Productos realistas para el rubro del cliente
//   - Slugs de categoría que coinciden con los generados por uxui.js
// Recibe: contexto de empresa + paleta del agente UX/UI
// Devuelve: { js: string }
// ============================================================

// Slugs de categoría por rubro (deben coincidir con slug() de uxui.js)
export const RUBROS_CATS = {
  'Ropa y moda':               [['👗','ropa'],       ['👔','hombre'],      ['👒','accesorios'], ['🧥','abrigos']],
  'Zapatos y accesorios':      [['👠','tacones'],     ['👡','sandalias'],   ['🥿','flats'],      ['🥾','botas']],
  'Disfraces y cosplay':       [['🎃','disfraces'],   ['🎭','cosplay'],     ['👑','accesorios'], ['💇','pelucas']],
  'Comida y repostería':       [['🎂','pasteles'],    ['🍪','galletas'],    ['☕','bebidas'],    ['🍫','chocolates']],
  'Artesanías y manualidades': [['🧶','tejidos'],     ['🪡','bordados'],    ['🎁','regalos'],    ['🖼','cuadros']],
  'Belleza y cosméticos':      [['💄','maquillaje'],  ['🧴','skincare'],    ['💅','unas'],       ['🌸','perfumes']],
  'Tecnología y accesorios':   [['📱','celulares'],   ['💻','laptops'],     ['🎧','audio'],      ['🔌','accesorios']],
  'Juguetes y niños':          [['🧸','peluches'],    ['🎮','juegos'],      ['🚗','vehiculos'],  ['🎨','arte']],
  'Hogar y decoración':        [['🛋','muebles'],     ['🪴','plantas'],     ['🕯','velas'],      ['🖼','cuadros']],
  'Servicios (no productos físicos)': [['⭐','destacados'],  ['🆕','nuevos'],      ['🏷','ofertas'],    ['📋','servicios']],
};

export async function agenteDev(openai, modelo, contexto, palette) {
  const { nombre, rubro, descripcion, moneda } = contexto;

  const cats = RUBROS_CATS[rubro] || [['⭐','destacados'],['🆕','nuevos'],['🏷','ofertas'],['✨','especiales']];
  const catList = cats.map(([e, s]) => `  cat: '${s}'  → ${e}`).join('\n');

  const prompt = `Eres un desarrollador frontend. Genera el archivo products.js para la tienda "${nombre}" (${rubro}: ${descripcion}).

products.js define el array global "products" que el HTML de la tienda usa internamente para renderizar el catálogo.

ESTRUCTURA EXACTA de cada producto:
{
  id: 1,                         // número único incremental
  name: 'Nombre del producto',   // nombre visible en la tienda
  cat: 'slug-categoria',         // DEBE ser uno de los slugs de la lista abajo
  target: 'mujer',               // hombre | mujer | ninos | parejas  (omitir si no aplica)
  emoji: '🎭',                   // emoji de respaldo SOLO mientras no hay foto real — no es la imagen final
  photo: '',                     // OPCIONAL: URL de una foto real del producto (se deja vacío en la muestra, el cliente la agrega después)
  badge: 'Nuevo',                // 'Nuevo' | 'Oferta' | 'Exclusivo' | '' (cadena vacía si ninguno)
  price: 500,                    // precio numérico sin símbolo (en ${moneda || 'L.'})
  oldPrice: 650,                 // precio original tachado — SOLO incluir si es oferta (oldPrice > price)
  sizes: ['S','M','L','XL'],    // tallas o variantes reales — OMITIR el campo o usar ['Único'] si el producto no tiene tallas (ej. tecnología, equipos, servicios); el sitio oculta el paso de talla automáticamente cuando no aplica
  desc: 'Descripción del producto.',
  colors: [                      // OPCIONAL: incluir SOLO si el producto tiene variantes reales de color (ropa, etc.) — si no aplica, usar "photo" en su lugar
    { name: 'Nombre color', hex: '#hexcode', photos: [] }
  ]
}

CATEGORÍAS disponibles para este negocio (rubro: ${rubro}):
${catList}

INSTRUCCIONES:
- Genera entre 6 y 10 productos de muestra realistas y variados para este tipo de negocio
- Al menos 2 productos con badge ('Nuevo' o 'Oferta')
- Al menos 1 producto con oldPrice (precio tachado, oldPrice mayor que price)
- Precios realistas en ${moneda || 'L.'} para Honduras/Latinoamérica
- Distribuye los productos entre las categorías disponibles
- Los emojis deben representar visualmente el producto
- Usa el campo "sizes" solo si el tipo de negocio realmente vende variantes de talla (ropa, calzado); para negocios sin tallas (tecnología, equipos, servicios, comida, etc.) omite "sizes" o usa ['Único'] en todos los productos
- Responde SOLO con JavaScript puro, sin markdown ni backticks
- Empieza EXACTAMENTE con la línea: let products = [
- Termina EXACTAMENTE con la línea: ];`;

  const systemPrompt = `Eres un desarrollador frontend que también entiende de catálogo y merchandising real.
No generes productos genéricos o intercambiables entre rubros: piensa como alguien que conoce ese mercado específico (precios realistas, variantes que tendría ese negocio, nombres creíbles).
Si la descripción del negocio sugiere matices distintos al rubro genérico elegido, prioriza lo que describe el negocio real por encima de la plantilla del rubro.`;

  const respuesta = await openai.chat.completions.create({
    model: modelo,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: prompt },
    ],
    max_tokens: 3000,
    temperature: 0.5,
  });

  const raw = respuesta.choices[0].message.content.trim()
    .replace(/^```javascript\s*/i, '').replace(/^```js\s*/i, '')
    .replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();

  return { js: raw };
}
