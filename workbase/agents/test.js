// ============================================================
// AGENTE 3: QA / TESTER
// Responsabilidad: Validar HTML y products.js generados
//   - IDs requeridos en el HTML (base.html real)
//   - Estructura del array products en products.js
//   - Responsive, DOCTYPE, viewport
//   - Ausencia de código malicioso en products.js
// Recibe: { html, js } de los agentes anteriores
// Devuelve: { aprobado, correcciones, advertencias, htmlFinal, jsFinal, reporteTest }
//
// NOTA: No se envía a IA para "corrección" — con contexto truncado produce
//       resultados más dañinos que los errores originales.
// ============================================================

export async function agenteTest(openai, modelo, html, js, contexto) {
  const checks = checkAutomaticos(html, js);

  return {
    aprobado: checks.erroresCriticos.length === 0,
    correcciones: checks.erroresCriticos,
    advertencias: checks.advertencias,
    htmlFinal: html,
    jsFinal: js,
    reporteTest: generarReporte(checks),
  };
}

// ── Checks automáticos ─────────────────────────────────────
function checkAutomaticos(html, js) {
  const erroresCriticos = [];
  const advertencias = [];

  // ── HTML ────────────────────────────────────────────────
  if (!html.includes('<!DOCTYPE html>') && !html.includes('<!doctype html>')) {
    erroresCriticos.push('Falta DOCTYPE en el HTML');
  }
  if (!html.includes('viewport')) {
    erroresCriticos.push('Falta meta viewport — el sitio no será responsive en móvil');
  }
  if (!html.includes('@media')) {
    erroresCriticos.push('No hay media queries en el HTML');
  }

  // IDs que DEBEN existir en el HTML generado por uxui.js + base.html
  const idsRequeridos = [
    'products-grid', 'cart-count', 'cart-overlay', 'cart-total', 'cp-body',
    'toast', 'sz-modal', 'pd-modal',
    'view-inicio', 'view-nosotros', 'view-catalogo', 'view-look',
  ];
  idsRequeridos.forEach(id => {
    if (!html.includes(`id="${id}"`)) {
      erroresCriticos.push(`ID faltante en HTML: #${id}`);
    }
  });

  // Funciones JS que DEBEN existir en el script inline del HTML
  const funcionesRequeridas = ['renderProds', 'openCart', 'addToCart', 'showToast', 'sendWA'];
  funcionesRequeridas.forEach(fn => {
    if (!html.includes(`function ${fn}(`)) {
      erroresCriticos.push(`Función faltante en HTML inline: ${fn}()`);
    }
  });

  // La inicialización del catálogo debe estar presente
  if (!html.includes('renderProds(products)')) {
    erroresCriticos.push('Falta llamada de inicio renderProds(products) en el HTML');
  }

  // WA_NUM debe haberse reemplazado con el número real del cliente
  if (!html.includes("const WA_NUM = '")) {
    advertencias.push("WA_NUM no encontrado en el HTML — revisar step_js en uxui.js");
  }

  // Fallback de imágenes rotas
  if (!html.includes('onerror')) {
    advertencias.push('No hay fallback onerror en imágenes — fotos rotas quedarán en blanco');
  }

  // ── products.js ─────────────────────────────────────────
  const tieneArray = js.includes('const products') || js.includes('let products') || js.includes('var products');
  if (!tieneArray) {
    erroresCriticos.push('products.js no define el array "products"');
  } else {
    // Verificar que el array tiene la estructura esperada
    // "sizes" NO es obligatorio: dev.js le indica a la IA que lo omita cuando el negocio
    // no maneja tallas (tecnología, servicios, comida, etc.) — exigirlo aquí generaría una
    // advertencia falsa en cada negocio que correctamente no lo usa.
    const camposRequeridos = { 'id:': 'id', 'name:': 'name', 'cat:': 'cat', 'price:': 'price' };
    const faltantes = Object.entries(camposRequeridos)
      .filter(([key]) => !js.includes(key))
      .map(([, nombre]) => nombre);
    if (faltantes.length > 0) {
      advertencias.push(`products.js: campos faltantes → ${faltantes.join(', ')}`);
    }
  }

  // Seguridad básica en products.js
  if (js.includes('eval(')) {
    erroresCriticos.push('products.js contiene eval() — vulnerabilidad de seguridad');
  }
  if (js.includes('document.write(')) {
    advertencias.push('products.js contiene document.write() — evitar en producción');
  }

  return { erroresCriticos, advertencias };
}

// ── Reporte de testing ─────────────────────────────────────
function generarReporte(checks) {
  const lines = [
    `╔══════════════════════════════════════╗`,
    `║         REPORTE QA / TEST            ║`,
    `╚══════════════════════════════════════╝`,
    ``,
    `Errores críticos: ${checks.erroresCriticos.length}`,
    `Advertencias:     ${checks.advertencias.length}`,
    ``,
  ];

  if (checks.erroresCriticos.length > 0) {
    lines.push('❌ ERRORES CRÍTICOS:');
    checks.erroresCriticos.forEach(e => lines.push(`   • ${e}`));
    lines.push('');
  }

  if (checks.advertencias.length > 0) {
    lines.push('⚠️  ADVERTENCIAS:');
    checks.advertencias.forEach(w => lines.push(`   • ${w}`));
    lines.push('');
  }

  if (checks.erroresCriticos.length === 0) {
    lines.push('✅ HTML y products.js pasan todos los checks automáticos');
  }

  return lines.join('\n');
}
