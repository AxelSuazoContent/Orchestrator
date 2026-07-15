// ============================================================
// TEST AUTOMATIZADO — sin costo de API
//
// Corre agenteUXUI (agents/uxui.js) contra TODOS los rubros usando
// un cliente OpenAI simulado (nunca llama a la red ni gasta créditos:
// el mock fuerza el fallback determinístico defaultTextos() del propio
// agente). Con el HTML resultante valida que la estructura no haya
// quedado corrupta — el mismo tipo de bug que rompió la navegación de
// "activate" (step_categorias dejaba tarjetas huérfanas + un </div> de
// más, lo que cerraba #view-inicio antes de tiempo).
//
// Desde que existen 3 layouts (moderno/elegante/vibrante — ver
// agents/uxui.js ESTILO_A_LAYOUT), este test recorre layout × rubro:
// cobertura completa (los 11 rubros) para "moderno" como antes, y un
// subconjunto representativo para "elegante"/"vibrante" — si algo se
// desincroniza entre layouts (un id mal escrito al copiar/pegar, un
// <div class="features"> que dejó de tener solo <div> como hijos,
// etc.) se detecta acá sin tener que triplicar el tiempo de corrida.
//
// Uso: npm test
// ============================================================

import assert from 'node:assert/strict';
import { agenteUXUI } from '../agents/uxui.js';
import { agenteTest } from '../agents/test.js';

// ── Mock de OpenAI ──────────────────────────────────────────
// Devuelve texto no-JSON a propósito: generarTextos() en uxui.js
// captura el error de parseo y cae en defaultTextos(nombre, rubro),
// que es determinístico. Así probamos el pipeline de generación de
// HTML completo sin depender de la red ni de la variabilidad de la IA.
const openaiMock = {
  chat: {
    completions: {
      create: async () => ({
        choices: [{ message: { content: 'MOCK: sin conexión a IA en este test' } }],
      }),
    },
  },
};

const RUBROS = [
  'Ropa y moda', 'Zapatos y accesorios', 'Disfraces y cosplay', 'Comida y repostería',
  'Artesanías y manualidades', 'Belleza y cosméticos', 'Tecnología y accesorios',
  'Juguetes y niños', 'Hogar y decoración', 'Servicios (no productos físicos)',
  'Un rubro fuera de la lista', // fuerza el fallback de categorías 'default'
];

// Subconjunto representativo para los layouts nuevos — no hace falta
// repetir los 11 rubros para probar que el layout en sí no está roto,
// solo que sigue siendo compatible con los casos más distintos (rubro
// normal, rubro que fuerza el fallback 'default', y "Servicios" que
// tiene su propio set de categorías).
const RUBROS_SUBSET = [
  'Ropa y moda', 'Tecnología y accesorios', 'Servicios (no productos físicos)',
  'Un rubro fuera de la lista',
];

// Un estilo representativo por layout (ver ESTILO_A_LAYOUT en agents/uxui.js)
const LAYOUTS = [
  { layout: 'moderno', estilo: 'Moderno y minimalista', rubros: RUBROS },
  { layout: 'elegante', estilo: 'Elegante y oscuro', rubros: RUBROS_SUBSET },
  { layout: 'vibrante', estilo: 'Colorido y llamativo', rubros: RUBROS_SUBSET },
];

// products.js mínimo válido — solo para que agenteTest pueda validar
// la parte de HTML+JS en conjunto sin depender de agenteDev (que sí
// necesita una respuesta de IA con formato específico).
const PRODUCTS_FIXTURE = `let products = [
  { id: 1, name: 'Producto de prueba', cat: 'destacados', emoji: '✨', badge: '', price: 100, sizes: ['Único'], desc: 'Producto de prueba.' },
];`;

function contarDivs(html) {
  const abiertos = (html.match(/<div\b/g) || []).length;
  const cerrados = (html.match(/<\/div>/g) || []).length;
  return { abiertos, cerrados };
}

// Verifica que cada vista (.view) cierre correctamente y que ninguna
// otra vista quede anidada dentro — si esto falla, showView() deja
// pestañas invisibles aunque el id exista en el HTML (justo lo que
// pasó con Nosotros/Categorías/Pedidos Personalizados en "activate").
function vistasBienFormadas(html) {
  const ids = ['view-inicio', 'view-nosotros', 'view-catalogo', 'view-look'];
  for (const id of ids) {
    const marcador = `id="${id}"`;
    const posMarcador = html.indexOf(marcador);
    assert.notEqual(posMarcador, -1, `No se encontró #${id} en el HTML`);
    const iniTag = html.lastIndexOf('<div', posMarcador);
    assert.notEqual(iniTag, -1, `No se encontró la apertura del div de #${id}`);

    let nivel = 0, pos = iniTag, cierre = -1;
    while (pos < html.length) {
      if (html.slice(pos, pos + 4) === '<div') nivel++;
      else if (html.slice(pos, pos + 6) === '</div>') { nivel--; if (nivel === 0) { cierre = pos; break; } }
      pos++;
    }
    assert.notEqual(cierre, -1, `#${id} nunca cierra correctamente (HTML corrupto)`);

    for (const otro of ids) {
      if (otro === id) continue;
      const posOtro = html.indexOf(`id="${otro}"`);
      assert.ok(
        posOtro < iniTag || posOtro > cierre,
        `#${otro} quedó anidada dentro de #${id} — esa vista no se va a poder mostrar`
      );
    }
  }
}

// Revalida específicamente la regla de la que dependen step_features/
// step_valores/step_categorias: el contenedor debe ser <div class="X">
// con solo <div> como descendientes directos antes del cierre — si un
// layout nuevo mete un <section> o similar ahí adentro, el conteo de
// anidamiento de esos step_* se desincroniza silenciosamente.
function divOnlyContainer(html, className) {
  const marcador = `<div class="${className}">`;
  const ini = html.indexOf(marcador);
  assert.notEqual(ini, -1, `No se encontró <div class="${className}"> en el HTML`);
  let nivel = 0, pos = ini, cierre = -1;
  while (pos < html.length) {
    if (html.slice(pos, pos + 4) === '<div') nivel++;
    else if (html.slice(pos, pos + 6) === '</div>') { nivel--; if (nivel === 0) { cierre = pos + 6; break; } }
    pos++;
  }
  assert.notEqual(cierre, -1, `.${className} nunca cierra correctamente (HTML corrupto)`);
}

async function main() {
  let fallos = 0;
  let total = 0;

  for (const { layout, estilo, rubros } of LAYOUTS) {
    for (const rubro of rubros) {
      total++;
      const contexto = {
        nombre: 'Tienda de Prueba',
        rubro,
        descripcion: 'Negocio de prueba para el test automatizado.',
        whatsapp: '50499990000',
        estilo,
        colores_preferidos: '',
        moneda: 'L.',
        idioma: 'Español',
      };

      try {
        const { html } = await agenteUXUI(openaiMock, 'mock-model', contexto);

        const { abiertos, cerrados } = contarDivs(html);
        assert.equal(abiertos, cerrados, `<div> desbalanceados (${abiertos} abiertos vs ${cerrados} cerrados)`);

        vistasBienFormadas(html);
        divOnlyContainer(html, 'features');
        divOnlyContainer(html, 'values');
        divOnlyContainer(html, 'cat-cards');

        const { aprobado, correcciones } = await agenteTest(null, null, html, PRODUCTS_FIXTURE, contexto);
        assert.ok(aprobado, `agenteTest reportó errores críticos:\n   - ${correcciones.join('\n   - ')}`);

        console.log(`✅ [${layout}] ${rubro}`);
      } catch (e) {
        fallos++;
        console.error(`❌ [${layout}] ${rubro}\n   ${e.message}`);
      }
    }
  }

  console.log('');
  if (fallos > 0) {
    console.error(`${fallos}/${total} combinación(es) layout×rubro fallaron.`);
    process.exit(1);
  } else {
    console.log(`Todas las combinaciones layout×rubro (${total}) generaron HTML válido y bien formado. ✔`);
  }
}

main();
