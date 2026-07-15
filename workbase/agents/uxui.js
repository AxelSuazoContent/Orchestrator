// ============================================================
// AGENTE 1: UX/UI
// Adapta una PLANTILLA DE LAYOUT (templates/layouts/*.html) al cliente.
// La IA solo genera textos en JSON — nunca HTML.
// Los reemplazos son literales (no regex con [\s\S]) para
// evitar que valores del JSON rompan la estructura.
//
// Hay 3 layouts (moderno/elegante/vibrante) elegidos según el "estilo" del
// negocio — mismos ids/clases/funciones JS en los tres, así que el resto de
// este archivo (los step_*) no necesita saber cuál está activo.
// ============================================================

import fs   from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LAYOUTS_DIR = path.join(__dirname, '..', 'templates', 'layouts');
const layoutPath = (layout) => path.join(LAYOUTS_DIR, `${layout}.html`);

// El layout "moderno" es la fuente canónica del <script> compartido (carrito,
// filtros, WhatsApp, import de Google Sheets) — es lógica sin personalidad
// visual, así que en vez de mantener 3 copias que puedan desincronizarse,
// elegante.html y vibrante.html traen marcadores que se rellenan con este
// mismo script en tiempo de generación.
const ESTILO_A_LAYOUT = {
  'Moderno y minimalista':      'moderno',
  'Colorido y llamativo':       'vibrante',
  'Elegante y oscuro':          'elegante',
  'Natural y cálido (tierras)': 'elegante',
  'Juvenil y divertido':        'vibrante',
  'Profesional y corporativo':  'moderno',
};

// ── Paletas predefinidas ──────────────────────────────────
// Cada paleta trae también su propio par de tipografías (heading/accent/ui)
// y la URL de Google Fonts que las carga, para que el look tipográfico
// cambie junto con el color en vez de quedar fijo en Playfair/Cormorant/Inter.
const PALETAS = {
  elegante_oscuro:   { mag:'#1a1a2e',fus:'#16213e',rose:'#e94560',blush:'#c8b8d0',papery:'#f0eaf4',cream:'#faf7fc',dark:'#0a0a15',muted:'#7a6a8a',border:'#d8c8e8',
    heading:"'Playfair Display',serif", accent:"'Cormorant Garamond',serif", ui:"'Inter',sans-serif",
    google:'family=Playfair+Display:ital,wght@0,400;0,700;1,400&family=Cormorant+Garamond:ital,wght@0,300;0,400;0,600;1,400&family=Inter:wght@300;400;500;600' },
  moderno_verde:     { mag:'#1f7a32',fus:'#2e9b46',rose:'#e6b800',blush:'#bfe3c8',papery:'#eaf6ec',cream:'#fbfdf7',dark:'#101a12',muted:'#6c8a72',border:'#cfe9d4',
    heading:"'Poppins',sans-serif", accent:"'Inter',sans-serif", ui:"'Inter',sans-serif",
    google:'family=Poppins:wght@400;600;700&family=Inter:wght@300;400;500;600' },
  calido_tierra:     { mag:'#8b4513',fus:'#a0522d',rose:'#daa520',blush:'#f4d5b0',papery:'#fdf5e6',cream:'#fffaf0',dark:'#2c1a0e',muted:'#9a7a5a',border:'#e8d5b0',
    heading:"'Lora',serif", accent:"'Lora',serif", ui:"'Karla',sans-serif",
    google:'family=Lora:ital,wght@0,400;0,600;1,400&family=Karla:wght@300;400;500;600' },
  vibrante_magenta:  { mag:'#a02060',fus:'#d83080',rose:'#f05090',blush:'#f898b8',papery:'#fddde8',cream:'#fef6f9',dark:'#1c0a12',muted:'#9a6878',border:'#f0c8d8',
    heading:"'Baloo 2',cursive", accent:"'Quicksand',sans-serif", ui:"'Quicksand',sans-serif",
    google:'family=Baloo+2:wght@500;600;700&family=Quicksand:wght@400;500;600' },
  profesional_azul:  { mag:'#1a3c6e',fus:'#2456a4',rose:'#f0a500',blush:'#b8cce8',papery:'#eaf0f8',cream:'#f5f8fd',dark:'#0d1f3c',muted:'#6a7a9a',border:'#c8d8f0',
    heading:"'Merriweather',serif", accent:"'Inter',sans-serif", ui:"'Inter',sans-serif",
    google:'family=Merriweather:wght@400;700&family=Inter:wght@300;400;500;600' },
  juvenil_naranja:   { mag:'#e05a00',fus:'#ff7c2a',rose:'#ffd700',blush:'#ffd5b0',papery:'#fff4ea',cream:'#fffaf5',dark:'#1a0e00',muted:'#9a7060',border:'#ffd0a0',
    heading:"'Fredoka',sans-serif", accent:"'Nunito',sans-serif", ui:"'Nunito',sans-serif",
    google:'family=Fredoka:wght@500;600;700&family=Nunito:wght@400;600;700' },
  natural_lila:      { mag:'#6b3fa0',fus:'#8b5fc0',rose:'#f0c040',blush:'#ddc8f0',papery:'#f4eef8',cream:'#faf7fd',dark:'#1e0a30',muted:'#8a6a9a',border:'#e0c8f0',
    heading:"'Comfortaa',cursive", accent:"'Karla',sans-serif", ui:"'Karla',sans-serif",
    google:'family=Comfortaa:wght@500;600;700&family=Karla:wght@300;400;500;600' },
};

const ESTILO_A_PALETA = {
  'Moderno y minimalista':      'profesional_azul',
  'Colorido y llamativo':       'juvenil_naranja',
  'Elegante y oscuro':          'elegante_oscuro',
  'Natural y cálido (tierras)': 'calido_tierra',
  'Juvenil y divertido':        'juvenil_naranja',
  'Profesional y corporativo':  'profesional_azul',
};

// ── Categorías por rubro ──────────────────────────────────
const RUBROS_CATEGORIAS = {
  'Ropa y moda':               [['👗','Ropa'],['👔','Hombre'],['👒','Accesorios'],['🧥','Abrigos']],
  'Zapatos y accesorios':      [['👠','Tacones'],['👡','Sandalias'],['🥿','Flats'],['🥾','Botas']],
  'Disfraces y cosplay':       [['🎃','Disfraces'],['🎭','Cosplay'],['👑','Accesorios'],['💇‍♀️','Pelucas']],
  'Comida y repostería':       [['🎂','Pasteles'],['🍪','Galletas'],['☕','Bebidas'],['🍫','Chocolates']],
  'Artesanías y manualidades': [['🧶','Tejidos'],['🪡','Bordados'],['🎁','Regalos'],['🖼️','Cuadros']],
  'Belleza y cosméticos':      [['💄','Maquillaje'],['🧴','Skincare'],['💅','Uñas'],['🌸','Perfumes']],
  'Tecnología y accesorios':   [['📱','Celulares'],['💻','Laptops'],['🎧','Audio'],['🔌','Accesorios']],
  'Juguetes y niños':          [['🧸','Peluches'],['🎮','Juegos'],['🚗','Vehículos'],['🎨','Arte']],
  'Hogar y decoración':        [['🛋️','Muebles'],['🪴','Plantas'],['🕯️','Velas'],['🖼️','Cuadros']],
  'Servicios (no productos físicos)': [['⭐','Destacados'],['🆕','Nuevos'],['🏷️','Ofertas'],['📋','Servicios']],
  'default':                   [['⭐','Destacados'],['🆕','Nuevos'],['🏷️','Ofertas'],['✨','Especiales']],
};

// ── Script compartido ──────────────────────────────────────
// moderno.html es la única fuente del <script> (carrito/filtros/WhatsApp/CSV) —
// elegante.html y vibrante.html traen marcadores en su lugar para no mantener
// 3 copias que puedan desincronizarse con el tiempo.
function extraerScriptsCompartidos(htmlModerno) {
  const iniHead = htmlModerno.indexOf('<script>');
  const finHead = htmlModerno.indexOf('</script>', iniHead) + '</script>'.length;
  const head = htmlModerno.slice(iniHead, finHead);

  const iniMain = htmlModerno.indexOf('<script>', finHead);
  const finMain = htmlModerno.indexOf('</script>', iniMain) + '</script>'.length;
  const main = htmlModerno.slice(iniMain, finMain);

  return { head, main };
}

// ── Función principal ─────────────────────────────────────
export async function agenteUXUI(openai, modelo, contexto) {
  const { nombre, rubro, descripcion, colores_preferidos, estilo, whatsapp, moneda } = contexto;

  const layout = ESTILO_A_LAYOUT[estilo] || 'moderno';
  const plantilla = layoutPath(layout);
  if (!await fs.pathExists(plantilla)) {
    throw new Error(`Plantilla de layout no encontrada: ${plantilla}\nColoca los layouts en templates/layouts/`);
  }

  let html = await fs.readFile(plantilla, 'utf-8');

  // Layouts distintos de "moderno" traen marcadores en vez del <script> real
  if (layout !== 'moderno') {
    const htmlModerno = await fs.readFile(layoutPath('moderno'), 'utf-8');
    const { head, main } = extraerScriptsCompartidos(htmlModerno);
    html = html.replace('<!-- #SCRIPT_HEAD -->', head).replace('<!-- #SCRIPT_MAIN -->', main);
  }

  const palette   = elegirPaleta(estilo, colores_preferidos);
  const categorias = RUBROS_CATEGORIAS[rubro] || RUBROS_CATEGORIAS['default'];
  const monedaSimbolo = moneda && moneda !== 'Otro' ? moneda : 'L.';

  // Negocios "Elegante y oscuro" / "Profesional y corporativo" van sin emojis
  // decorativos (nav, footer, iconos de features/valores/categorías, hero) —
  // pedido explícito del cliente para que esos dos estilos se vean más serios.
  const sobrio = estilo === 'Elegante y oscuro' || estilo === 'Profesional y corporativo';

  // Textos generados por IA
  const textos = await generarTextos(openai, modelo, { nombre, rubro, descripcion, whatsapp, estilo, categorias, moneda: monedaSimbolo, sobrio });

  // Emojis decorativos del hero derivados del rubro (evita que queden 🧵/🎭 en negocios distintos)
  const emojiA = categorias[0]?.[0] || '✨';
  const emojiB = categorias[1]?.[0] || '🌟';

  // Aplicar cambios en orden, cada uno con reemplazos seguros
  html = step_paleta(html, palette);
  html = step_meta(html, textos, nombre);
  html = step_hero(html, textos, emojiA, emojiB, sobrio);
  html = step_strip(html, textos);
  html = step_features(html, textos, sobrio);
  html = step_ig(html, textos);
  html = step_footer(html, textos, nombre, whatsapp, sobrio);
  html = step_nosotros(html, textos);
  html = step_valores(html, textos, sobrio);
  html = step_personalizado(html, textos, sobrio);
  html = step_categorias(html, categorias, textos.seccion_categorias_titulo, sobrio);
  html = step_js(html, textos, whatsapp, nombre, categorias, monedaSimbolo);
  html = step_residual(html, nombre);
  html = step_sobrio(html, sobrio);

  return { html, palette };
}

// ══════════════════════════════════════════════════════════
// STEPS — cada uno toca solo su sección, con reemplazos
// literales o regex mínimos sin [\s\S] cruzando vistas
// ══════════════════════════════════════════════════════════

function step_paleta(html, p) {
  // Reemplazar solo el bloque :root{} (colores + tipografías de la paleta elegida)
  html = html.replace(
    /:root\{\s*--mag:[^}]+\}/,
    `:root{\n  --mag:${p.mag};--fus:${p.fus};--rose:${p.rose};--blush:${p.blush};\n  --papery:${p.papery};--cream:${p.cream};--white:#fff;\n  --dark:${p.dark};--muted:${p.muted};--border:${p.border};\n  --font-heading:${p.heading};--font-accent:${p.accent};--font-ui:${p.ui};\n}`
  );
  // Reemplazar el <link> de Google Fonts para que cargue las tipografías de esta paleta
  html = html.replace(
    /<link href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]*" rel="stylesheet">/,
    `<link href="https://fonts.googleapis.com/css2?${p.google}&display=swap" rel="stylesheet">`
  );
  return html;
}

function step_meta(html, t, nombre) {
  // Título de pestaña
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${s(t.titulo_pagina || nombre)}</title>`);
  // Logo en nav (todas las ocurrencias)
  html = html.replace(/Mi <em>Tienda<\/em>/g, logoPartido(nombre));
  // Alt de la imagen del logo
  html = html.replace(/alt="Mi Tienda"/g, `alt="${s(nombre)}"`);
  return html;
}

function step_hero(html, t, emojiA, emojiB, sobrio) {
  // Announcement bar — el div.ann tiene el texto directo
  html = html.replace(
    /(<!-- #EDITAR — Texto de la barra de anuncio[^>]*-->\s*<div class="ann">)[^<]*/,
    `$1${s(t.anuncio || '')}`
  );
  // Emojis decorativos del hero en el CSS (::before y ::after) — en "sobrio" se quitan del todo
  if (sobrio) {
    html = html.replace(/\.hero::before\{content:'[^']*'/, `.hero::before{content:''`);
    html = html.replace(/\.hero::after\{content:'[^']*'/, `.hero::after{content:''`);
  } else {
    if (emojiA) html = html.replace(/\.hero::before\{content:'[^']*'/, `.hero::before{content:'${emojiA}'`);
    if (emojiB) html = html.replace(/\.hero::after\{content:'[^']*'/, `.hero::after{content:'${emojiB}'`);
  }
  // Hero eye — la pequeña línea de categorías encima del título principal
  if (t.hero_eye) {
    html = html.replace(
      /(<p class="hero-eye">)[^<]*/,
      `$1${s(t.hero_eye)}`
    );
  }
  // Hero title — reemplazar línea por línea dentro del h1
  if (t.hero_titulo_linea1 && t.hero_titulo_em && t.hero_titulo_linea2) {
    html = html.replace(
      /<h1 class="hero-title">[\s\S]*?<\/h1>/,
      `<h1 class="hero-title">${s(t.hero_titulo_linea1)}<br>una <em>${s(t.hero_titulo_em)}</em><br>${s(t.hero_titulo_linea2)}</h1>`
    );
  }
  // Hero sub
  if (t.hero_subtitulo) {
    html = html.replace(
      /(<p class="hero-sub">)[^<]*/,
      `$1${s(t.hero_subtitulo)}`
    );
  }
  // Botones hero
  if (t.hero_boton_catalogo) {
    html = html.replace(
      /(<button class="btn btn-primary" onclick="showView\('catalogo'\)">)[^<]*/,
      `$1${s(t.hero_boton_catalogo)}`
    );
  }
  if (t.hero_boton_personalizado) {
    html = html.replace(
      /(<button class="btn btn-ghost" onclick="showView\('look'\)">)[^<]*/,
      `$1${s(t.hero_boton_personalizado)}`
    );
  }
  return html;
}

function step_strip(html, t) {
  if (!t.strip_frases || t.strip_frases.length < 4) return html;
  // Construir los spans nuevos (duplicados para el loop infinito)
  const frases = [...t.strip_frases, ...t.strip_frases];
  const nuevosSpans = frases.map(f => `      <span class="strip-item">${s(f)}</span>`).join('\n');
  // Buscar el bloque strip-track usando indexOf (no regex) para mayor seguridad
  const ini = html.indexOf('<div class="strip-track">');
  const fin = html.indexOf('</div>', ini) + 6;
  if (ini === -1 || fin === 5) return html;
  return html.slice(0, ini) +
    `<div class="strip-track">\n${nuevosSpans}\n    </div>` +
    html.slice(fin);
}

function step_features(html, t, sobrio) {
  if (!t.features || t.features.length !== 5) return html;
  const nuevas = t.features.map(f => {
    const icono = sobrio ? '' : `<div class="feat-icon">${f.icono || '⭐'}</div>`;
    return `    <div class="feat">${icono}<p class="feat-title">${s(f.titulo)}</p><p class="feat-desc">${s(f.desc)}</p></div>`;
  }).join('\n');
  // Usar indexOf para encontrar el bloque .features sin cruzar con .ig-section
  const ini = html.indexOf('<div class="features">');
  const fin = html.indexOf('</div>', html.indexOf('<div class="ig-section">') - 10);
  if (ini === -1) return html;
  // Buscar el cierre correcto del div.features (primer </div> tras ini + contenido)
  // Contamos niveles de anidamiento
  let nivel = 0, pos = ini;
  while (pos < html.length) {
    if (html.slice(pos, pos+4) === '<div') nivel++;
    else if (html.slice(pos, pos+6) === '</div>') { nivel--; if (nivel === 0) { pos += 6; break; } }
    pos++;
  }
  return html.slice(0, ini) +
    `<div class="features">\n${nuevas}\n  </div>` +
    html.slice(pos);
}

function step_ig(html, t) {
  if (t.ig_texto) {
    // El p justo después del h2 en .ig-section
    html = html.replace(
      /(<div class="ig-section">[\s\S]{0,200}?<p>)[^<]*/,
      `$1${s(t.ig_texto)}`
    );
  }
  if (t.ig_handle) {
    const igUser = escDolar(t.ig_handle.replace(/^@/, ''));
    html = html.replace(
      /(<a href="https:\/\/www\.instagram\.com\/)[^"]*(" target="_blank" class="ig-handle">)[^<]*/,
      `$1${igUser}$2${s(t.ig_handle)}`
    );
    // Links de instagram en footer
    html = html.replace(/https:\/\/www\.instagram\.com\/mitienda/g, `https://www.instagram.com/${igUser}`);
    html = html.replace(/@mitienda/g, escDolar(t.ig_handle));
  }
  return html;
}

function step_footer(html, t, nombre, whatsapp, sobrio) {
  // Descripción del footer (anclada por id, no por el h4 con emoji + texto literal)
  if (t.footer_desc) {
    html = html.replace(
      /(<p id="footer-brand-desc">)[^<]*/,
      `$1${s(t.footer_desc)}`
    );
  }
  // "Sobrio": quitar emojis decorativos del footer (marca e íconos de contacto)
  if (sobrio) {
    html = html.replace(/<h4>🏪 /g, '<h4>');
    html = html.replace(/💬 WhatsApp/g, 'WhatsApp');
    html = html.replace(/📸 Instagram/g, 'Instagram');
    html = html.replace(/📘 Facebook/g, 'Facebook');
  }
  // Info (4 líneas) — buscar el bloque de Info por contenido literal
  if (t.footer_info && t.footer_info.length >= 2) {
    const nuevaInfo = t.footer_info.map(d => `        <p>${s(d)}</p>`).join('\n');
    html = html.replace(
      /(<h4>Info<\/h4>)\s*(<p>[^<]*<\/p>\s*){2,6}/,
      `$1\n${nuevaInfo}\n      `
    );
  }
  // WhatsApp en todos los href
  if (whatsapp) {
    html = html.replace(/https:\/\/wa\.me\/[0-9\s\-]+/g, `https://wa.me/${whatsapp}`);
  }
  // Copyright
  html = html.replace(/© \d{4} Mi Tienda/g, `© ${new Date().getFullYear()} ${s(nombre)}`);
  return html;
}

function step_nosotros(html, t) {
  // Anclado por id (no por texto literal) para que cualquier layout — con su propia
  // composición visual de la página "Nosotros" — siga funcionando sin importar cómo
  // esté redactado el texto de base en ese layout.
  if (t.nosotros_titulo)
    html = html.replace(/(<h1 id="nosotros-titulo">)[^<]*/, `$1${s(t.nosotros_titulo)}`);
  if (t.nosotros_subtitulo)
    html = html.replace(/(<p id="nosotros-subtitulo">)[^<]*/, `$1${s(t.nosotros_subtitulo)}`);
  // Bloque 1
  if (t.nosotros_bloque1_tag)
    html = html.replace(/(<p class="tag" id="nosotros-b1-tag">)[^<]*/, `$1${s(t.nosotros_bloque1_tag)}`);
  if (t.nosotros_bloque1_h2)
    html = html.replace(/(<h2 id="nosotros-b1-h2">)[^<]*/, `$1${s(t.nosotros_bloque1_h2)}`);
  if (t.nosotros_bloque1_p1)
    html = html.replace(/(<p id="nosotros-b1-p1">)[^<]*/, `$1${s(t.nosotros_bloque1_p1)}`);
  if (t.nosotros_bloque1_p2)
    html = html.replace(/(<p id="nosotros-b1-p2">)[^<]*/, `$1${s(t.nosotros_bloque1_p2)}`);
  // Bloque 2
  if (t.nosotros_bloque2_tag)
    html = html.replace(/(<p class="tag" id="nosotros-b2-tag">)[^<]*/, `$1${s(t.nosotros_bloque2_tag)}`);
  if (t.nosotros_bloque2_h2)
    html = html.replace(/(<h2 id="nosotros-b2-h2">)[^<]*/, `$1${s(t.nosotros_bloque2_h2)}`);
  if (t.nosotros_bloque2_p1)
    html = html.replace(/(<p id="nosotros-b2-p1">)[^<]*/, `$1${s(t.nosotros_bloque2_p1)}`);
  if (t.nosotros_bloque2_p2)
    html = html.replace(/(<p id="nosotros-b2-p2">)[^<]*/, `$1${s(t.nosotros_bloque2_p2)}`);
  return html;
}

function step_valores(html, t, sobrio) {
  if (!t.valores || t.valores.length !== 3) return html;
  const nuevos = t.valores.map(v => `
      <div class="val-item">
        ${sobrio ? '' : `<div class="val-icon">${v.icono || '✨'}</div>`}
        <p class="val-title">${s(v.titulo)}</p>
        <p class="val-desc">${s(v.desc)}</p>
      </div>`).join('');
  const ini = html.indexOf('<div class="values">');
  if (ini === -1) return html;
  // Contar anidamiento para encontrar el cierre correcto (igual que step_features)
  let nivel = 0, pos = ini;
  while (pos < html.length) {
    if (html.slice(pos, pos + 4) === '<div') nivel++;
    else if (html.slice(pos, pos + 6) === '</div>') { nivel--; if (nivel === 0) { pos += 6; break; } }
    pos++;
  }
  return html.slice(0, ini) + `<div class="values">${nuevos}\n    </div>` + html.slice(pos);
}

function step_personalizado(html, t, sobrio) {
  // Título de la pestaña
  if (t.personalizado_titulo) {
    const titulo = s(t.personalizado_titulo);
    html = html.replace(/Pedido Personalizado 🎁/g, sobrio ? titulo : `${titulo} 🎁`);
    html = html.replace(/id="nav-look">🎁 Pedido Personalizado/g, `id="nav-look">${sobrio ? titulo : `🎁 ${titulo}`}`);
    html = html.replace(/>🎁 Pedido Personalizado</g, `>${sobrio ? titulo : `🎁 ${titulo}`}<`);
  }
  // "Sobrio": quitar el emoji del botón "Pedir versión personalizada" en el modal de producto
  if (sobrio) {
    html = html.replace('🎁 Pedir versión personalizada', 'Pedir versión personalizada');
  }
  // Descripción del formulario (anclada por id, no por el texto literal)
  if (t.personalizado_desc) {
    html = html.replace(
      /(<p id="personalizado-desc">)[^<]*/,
      `$1${s(t.personalizado_desc)}`
    );
  }
  // Select de tipos — reemplazar con indexOf
  if (t.personalizado_tipos && t.personalizado_tipos.length >= 2) {
    const ini = html.indexOf('<select id="sp-category">');
    const fin = html.indexOf('</select>', ini) + 9;
    if (ini !== -1) {
      const opts = t.personalizado_tipos
        .map(o => `              <option value="${s(o)}">${s(o)}</option>`).join('\n');
      html = html.slice(0, ini) +
        `<select id="sp-category">\n${opts}\n            </select>` +
        html.slice(fin);
    }
  }
  // Budget chips — reemplazar con indexOf
  if (t.presupuestos && t.presupuestos.length >= 2) {
    const ini = html.indexOf('<div class="budget-chips" id="budget-chips">');
    const fin = html.indexOf('</div>', ini) + 6;
    if (ini !== -1) {
      const chips = t.presupuestos
        .map(p => `            <button type="button" class="bchip" onclick="pickBudget(this,'${s(p)}')">${s(p)}</button>`)
        .join('\n');
      html = html.slice(0, ini) +
        `<div class="budget-chips" id="budget-chips">\n${chips}\n          </div>` +
        html.slice(fin);
    }
  }
  return html;
}

function step_categorias(html, categorias, seccionTitulo, sobrio) {
  // --- Título de la sección de categorías (por defecto "Encuentra tu producto") ---
  if (seccionTitulo) {
    html = html.replace(
      /(<h2 class="sec-title">)[^<]*/,
      `$1${s(seccionTitulo)}`
    );
  }

  // --- Tarjetas portada ---
  const catCards = categorias.map(([emoji, label]) => `
      <div class="cat-card" onclick="showView('catalogo');filterFromHome('${slug(label)}')">
        ${sobrio ? '' : `<div class="cat-card-icon">${emoji}</div>`}
        <p class="cat-card-label">${s(label)}</p>
        <p class="cat-card-sub"></p>
      </div>`).join('');
  const ini1 = html.indexOf('<div class="cat-cards">');
  let fin1 = -1;
  if (ini1 !== -1) {
    // Contar anidamiento para encontrar el cierre correcto (igual que step_features/step_valores)
    let nivel = 0, pos = ini1;
    while (pos < html.length) {
      if (html.slice(pos, pos + 4) === '<div') nivel++;
      else if (html.slice(pos, pos + 6) === '</div>') { nivel--; if (nivel === 0) { pos += 6; break; } }
      pos++;
    }
    fin1 = pos;
  }
  if (ini1 !== -1) {
    html = html.slice(0, ini1) +
      `<div class="cat-cards">${catCards}\n    </div>` +
      html.slice(fin1);
  }

  // --- Pills del catálogo (Tipo:) ---
  // Reemplazar las pills de categorías genéricas (destacados/nuevos/ofertas/especiales) con las nuevas
  const nuevasPills = categorias
    .map(([, label]) => `<button class="pill" id="pill-${slug(label)}" onclick="filterPill('${slug(label)}',this)">${s(label)}</button>`)
    .join('\n    ');
  // Buscar desde pill-destacados hasta pill-oferta (inclusive) y reemplazar el bloque de tipo
  const marcaIni = html.indexOf('id="pill-destacados"');
  const marcaFin = html.indexOf('id="pill-oferta"');
  if (marcaIni !== -1 && marcaFin !== -1) {
    const aIni = html.lastIndexOf('<button', marcaIni);
    const aFin = html.indexOf('</button>', marcaFin) + 9;
    html = html.slice(0, aIni) +
      `${nuevasPills}\n    <button class="pill" id="pill-oferta" onclick="filterPill('oferta',this)">Oferta</button>` +
      html.slice(aFin);
  }

  return html;
}

function step_js(html, t, whatsapp, nombre, categorias, moneda) {
  // WA_NUM
  if (whatsapp) {
    html = html.replace(
      /const WA_NUM = '[^']*';/,
      `const WA_NUM = '${whatsapp}';`
    );
  }
  // MONEDA — símbolo que se muestra en todos los precios del sitio (antes quedaba fijo en "L.")
  if (moneda) {
    html = html.replace(
      /const MONEDA = '[^']*';/,
      `const MONEDA = '${escDolar(moneda.replace(/'/g, "\\'"))}';`
    );
  }
  // categoryLabels
  const labelsObj = categorias.map(([, label]) => `  ${slug(label)}:'${s(label)}'`).join(',\n');
  html = html.replace(
    /const categoryLabels = \{[\s\S]*?\};/,
    `const categoryLabels = {\n${labelsObj}\n};`
  );
  // Mensajes de WhatsApp en el JS
  if (t.wa_mensaje_carrito)
    html = html.replace(
      /¡Hola! 🛍️ Quiero hacer un pedido de \*Mi Tienda\*:/,
      t.wa_mensaje_carrito.replace(/'/g, "\\'")
    );
  if (t.wa_mensaje_personalizado)
    html = html.replace(
      /¡Hola! 🎁 Quiero hacer un \*pedido especial\* en \*Mi Tienda\*:/,
      t.wa_mensaje_personalizado.replace(/'/g, "\\'")
    );
  if (t.wa_mensaje_consulta)
    html = html.replace(
      /¡Hola! 🛍️ Me interesa este producto de \*Mi Tienda\*:/,
      t.wa_mensaje_consulta.replace(/'/g, "\\'")
    );
  return html;
}

function step_residual(html, nombre) {
  // Limpiar cualquier "Mi Tienda" (placeholder de marca) que haya quedado
  html = html.replace(/<h4>🏪 Mi Tienda<\/h4>/g, `<h4>🏪 ${s(nombre)}</h4>`);
  html = html.replace(/Mi Tienda/g, s(nombre));
  return html;
}

// Quita los emojis decorativos que viven dentro del <script> compartido (no
// tocan íconos funcionales como el respaldo "📦" cuando un producto no tiene
// foto/emoji propio — esos se quedan igual en todos los estilos).
function step_sobrio(html, sobrio) {
  if (!sobrio) return html;
  html = html.replace('cart.forEach(i=>{msg+=`📦 ${i.name}', 'cart.forEach(i=>{msg+=`${i.name}');
  html = html.replace('msg+=`📦 *${pdProd.name}*\\n`;', 'msg+=`*${pdProd.name}*\\n`;');
  html = html.replace(/ Gracias 🙏/g, ' Gracias');
  html = html.replace(/¿Cuáles tallas tienen\? 🙏/g, '¿Cuáles tallas tienen?');
  return html;
}

// ── Generar textos via IA ─────────────────────────────────
async function generarTextos(openai, modelo, { nombre, rubro, descripcion, whatsapp, estilo, categorias, moneda, sobrio }) {
  const catNombres = categorias.map(c => c[1]).join(', ');
  const monedaSimbolo = moneda || 'L.';

  const prompt = `Eres copywriter para micro-empresas latinoamericanas.
Genera textos para el sitio de "${nombre}" (${rubro}: ${descripcion}).
Estilo: ${estilo}. Categorías: ${catNombres}. Moneda del negocio: ${monedaSimbolo} (usa este símbolo en cualquier texto que mencione precios o montos, ej. en "presupuestos").

REGLAS CRÍTICAS:
- Responde SOLO con JSON válido, sin markdown ni backticks
- Ningún valor puede contener comillas dobles sin escapar
- Ningún valor puede contener HTML
- Textos en español natural, sin caracteres raros${sobrio ? '\n- Este negocio es "' + estilo + '" — NO uses emojis en ningún valor (ni en el texto, ni en "icono" de features/valores, deja "icono" como cadena vacía "")' : ''}

JSON (respeta EXACTAMENTE estas claves):
{
  "titulo_pagina": "${nombre} — slogan corto",
  "anuncio": "FRASE PROMOCIONAL EN MAYÚSCULAS (máx 80 chars)",
  "hero_eye": "categorías del negocio separadas por · (ej: Ropa · Accesorios · Mujer), máx 60 chars",
  "hero_titulo_linea1": "3-4 palabras",
  "hero_titulo_em": "1-2 palabras clave",
  "hero_titulo_linea2": "3-4 palabras",
  "hero_subtitulo": "Subtítulo emotivo (máx 120 chars)",
  "hero_boton_catalogo": "Texto botón (máx 20 chars)",
  "hero_boton_personalizado": "Texto botón 2 (máx 25 chars)",
  "strip_frases": ["frase 1","frase 2","frase 3","frase 4","frase 5"],
  "seccion_categorias_titulo": "Título de sección",
  "features": [
    {"icono":"🧵","titulo":"Título 1","desc":"Descripción (máx 80 chars)"},
    {"icono":"🎨","titulo":"Título 2","desc":"Descripción (máx 80 chars)"},
    {"icono":"💬","titulo":"Título 3","desc":"Descripción (máx 80 chars)"},
    {"icono":"🚚","titulo":"Título 4","desc":"Descripción (máx 80 chars)"},
    {"icono":"🏧","titulo":"Título 5","desc":"Descripción (máx 80 chars)"}
  ],
  "ig_texto": "Invitación a seguir en Instagram",
  "ig_handle": "@${nombre.toLowerCase().replace(/\s+/g,'')}",
  "footer_desc": "Descripción footer (máx 80 chars)",
  "footer_info": ["Dato envíos","Dato pago","Dato horario","Dato extra"],
  "nosotros_titulo": "Título Nosotros",
  "nosotros_subtitulo": "Subtítulo emotivo",
  "nosotros_bloque1_tag": "Etiqueta corta",
  "nosotros_bloque1_h2": "Título bloque 1",
  "nosotros_bloque1_p1": "Párrafo 1 (2-3 oraciones)",
  "nosotros_bloque1_p2": "Párrafo 2 (2-3 oraciones)",
  "nosotros_bloque2_tag": "Etiqueta corta",
  "nosotros_bloque2_h2": "Título bloque 2",
  "nosotros_bloque2_p1": "Párrafo 3 (2-3 oraciones)",
  "nosotros_bloque2_p2": "Párrafo 4 (2-3 oraciones)",
  "valores": [
    {"icono":"✨","titulo":"Valor 1","desc":"Descripción corta"},
    {"icono":"🤝","titulo":"Valor 2","desc":"Descripción corta"},
    {"icono":"💖","titulo":"Valor 3","desc":"Descripción corta"}
  ],
  "personalizado_titulo": "Nombre de la pestaña (máx 25 chars)",
  "personalizado_desc": "Descripción del formulario (2 oraciones)",
  "personalizado_tipos": ["Tipo 1","Tipo 2","Tipo 3","No estoy seguro/a"],
  "presupuestos": ["Menos de ${monedaSimbolo} 500","${monedaSimbolo} 500-1000","${monedaSimbolo} 1000-2000","Más de ${monedaSimbolo} 2000","No estoy seguro/a"],
  "wa_mensaje_carrito": "Hola, quiero hacer un pedido de ${nombre}:",
  "wa_mensaje_consulta": "Hola, me interesa este producto de ${nombre}:",
  "wa_mensaje_personalizado": "Hola, quiero un pedido especial en ${nombre}:"
}`;

  const systemPrompt = `Eres una copywriter y diseñadora UX/UI senior, con 10 años lanzando tiendas online para micro-empresas latinoamericanas.
Tu trabajo no es transcribir literalmente lo que dice el cliente: es aplicar tu criterio profesional de marketing y branding.
Si la descripción del negocio es vaga, ambigua o no encaja del todo con el rubro elegido, igual debes producir el mejor resultado posible usando tu buen juicio y experiencia en ese tipo de negocio — no te limites a rellenar con genéricos.
Nunca inventes ni cambies datos de contacto que ya te dieron (nombre del negocio, WhatsApp) — esos son ground truth, no se tocan.
Prioriza siempre: coherencia de marca, claridad y textos que realmente vendan.`;

  const respuesta = await openai.chat.completions.create({
    model: modelo,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: prompt },
    ],
    max_tokens: 2000,
    temperature: 0.6,
  });

  const raw = respuesta.choices[0].message.content.trim()
    .replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();

  try {
    return JSON.parse(raw);
  } catch {
    console.warn('⚠️  JSON de textos inválido, usando valores por defecto');
    return defaultTextos(nombre, rubro, monedaSimbolo, sobrio);
  }
}

// ── Elegir paleta ─────────────────────────────────────────
function elegirPaleta(estilo, colores_preferidos) {
  if (colores_preferidos) {
    const cp = colores_preferidos.toLowerCase();
    if (cp.includes('rojo')||cp.includes('rosa')||cp.includes('fucsia')) return PALETAS.vibrante_magenta;
    if (cp.includes('verde'))   return PALETAS.moderno_verde;
    if (cp.includes('azul'))    return PALETAS.profesional_azul;
    if (cp.includes('naranja')) return PALETAS.juvenil_naranja;
    if (cp.includes('café')||cp.includes('tierra')||cp.includes('marron')) return PALETAS.calido_tierra;
    if (cp.includes('morado')||cp.includes('lila')) return PALETAS.natural_lila;
    if (cp.includes('negro')||cp.includes('oscuro')) return PALETAS.elegante_oscuro;
  }
  return PALETAS[ESTILO_A_PALETA[estilo] || 'moderno_verde'];
}

// ── Helpers ───────────────────────────────────────────────
// s() — sanitiza texto para insertar en HTML (sin romper atributos ni JS)
function s(str) {
  if (!str) return '';
  return escDolar(String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\\/g, '&#92;')
    .trim()
    .substring(0, 300));
}

// Escapa "$" para que sobreviva intacto cuando este texto se usa luego como el
// string de reemplazo de otro html.replace(regex, texto) — en ese 2º argumento
// "$" tiene significado especial ($&, $1, $', $$, etc.) y sin esto, cualquier
// texto generado por la IA que mencione un precio en dólares ("$50") corrompe
// silenciosamente el HTML resultante en vez de insertarse tal cual.
function escDolar(str) {
  return String(str).replace(/\$/g, '$$$$');
}

function slug(label) {
  return String(label).toLowerCase()
    .replace(/[áàä]/g,'a').replace(/[éèë]/g,'e').replace(/[íìï]/g,'i')
    .replace(/[óòö]/g,'o').replace(/[úùü]/g,'u').replace(/ñ/g,'n')
    .replace(/[^a-z0-9]/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');
}

function logoPartido(nombre) {
  const palabras = nombre.trim().split(/\s+/);
  if (palabras.length === 1) return `<em>${s(palabras[0])}</em>`;
  return `${s(palabras[0])} <em>${s(palabras.slice(1).join(' '))}</em>`;
}

function defaultTextos(nombre, rubro, moneda) {
  const m = moneda || 'L.';
  return {
    titulo_pagina: `${nombre} — Tienda Online`,
    anuncio: `BIENVENIDOS A ${nombre.toUpperCase()}`,
    hero_eye: rubro || 'Productos · Calidad · Honduras',
    hero_titulo_linea1: 'Calidad', hero_titulo_em: 'única', hero_titulo_linea2: 'en cada producto.',
    hero_subtitulo: `Los mejores productos de ${rubro}.`,
    hero_boton_catalogo: 'Ver catálogo', hero_boton_personalizado: 'Pedir personalizado',
    strip_frases: ['Envíos disponibles','Calidad garantizada','Pago contra entrega','Atención personalizada','WhatsApp directo'],
    seccion_categorias_titulo: 'Encuentra tu producto',
    features: [
      {icono:'⭐',titulo:'Calidad',desc:'Productos seleccionados.'},
      {icono:'💬',titulo:'WhatsApp',desc:'Atención personalizada.'},
      {icono:'🚚',titulo:'Envíos',desc:'A todo el país.'},
      {icono:'↩️',titulo:'Cambios',desc:'Sin complicaciones.'},
      {icono:'🏧',titulo:'Contra entrega',desc:'Paga al recibir.'},
    ],
    ig_texto: 'Síguenos para ver nuestras novedades',
    ig_handle: `@${nombre.toLowerCase().replace(/\s+/g,'')}`,
    footer_desc: `${rubro}. Honduras.`,
    footer_info: ['Envíos a todo el país','Pago contra entrega','Lun-Sáb'],
    nosotros_titulo: 'Nuestra Historia', nosotros_subtitulo: 'Una empresa comprometida con la calidad.',
    nosotros_bloque1_tag: 'Nuestros orígenes', nosotros_bloque1_h2: 'Comenzamos con dedicación',
    nosotros_bloque1_p1: `${nombre} nació de la pasión por ofrecer lo mejor.`,
    nosotros_bloque1_p2: 'Cada producto pasa por una selección cuidadosa.',
    nosotros_bloque2_tag: 'Lo que nos mueve', nosotros_bloque2_h2: 'Calidad para todos',
    nosotros_bloque2_p1: 'Creemos que todos merecen productos de calidad.',
    nosotros_bloque2_p2: 'Trabajamos contigo desde el inicio hasta la entrega.',
    valores: [
      {icono:'💖',titulo:'Pasión',desc:'Amamos lo que hacemos.'},
      {icono:'🤝',titulo:'Confianza',desc:'Atención honesta.'},
      {icono:'✨',titulo:'Calidad',desc:'Siempre lo mejor.'},
    ],
    personalizado_titulo: 'Pedido Personalizado',
    personalizado_desc: 'Cuéntanos lo que necesitas. Te contactamos por WhatsApp.',
    personalizado_tipos: ['Estándar','Personalizado','Accesorio','No estoy seguro/a'],
    presupuestos: [`Menos de ${m} 500`,`${m} 500-1000`,`${m} 1000-2000`,`Más de ${m} 2000`,'No estoy seguro/a'],
    wa_mensaje_carrito: `Hola, quiero hacer un pedido de ${nombre}:`,
    wa_mensaje_consulta: `Hola, me interesa este producto de ${nombre}:`,
    wa_mensaje_personalizado: `Hola, quiero un pedido especial en ${nombre}:`,
  };
}
