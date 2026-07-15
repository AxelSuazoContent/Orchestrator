#!/usr/bin/env node
// ============================================================
// WORKBASE — ORCHESTRATOR
// Punto de entrada del sistema multiagente.
// Uso: npm start  (o node orchestrator.js)
//
// Flujo:
//   1. Preguntar datos de la empresa al usuario (CLI)
//   2. Validar inputs y rate limiting
//   3. Agente UX/UI  → genera HTML
//   4. Agente Dev    → genera JS
//   5. Agente Test   → revisa y corrige
//   6. Agente Seguridad → endurece el código
//   7. Agente Backend   → genera README, deploy config
//   8. Escribir archivos en output/<slug-empresa>/
//   9. Mostrar resumen final
// ============================================================

import 'dotenv/config';
import OpenAI        from 'openai';
import inquirer      from 'inquirer';
import chalk         from 'chalk';
import fs            from 'fs-extra';
import path          from 'path';
import { fileURLToPath } from 'url';

import { agenteUXUI }     from './agents/uxui.js';
import { agenteDev }      from './agents/dev.js';
import { agenteTest }     from './agents/test.js';
import { agenteSeguridad} from './agents/seguridad.js';
import { agenteBackend }  from './agents/backend.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ── Configuración ──────────────────────────────────────────
const API_KEY    = process.env.OPENAI_API_KEY;
const MODELO     = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const OUTPUT_DIR = path.resolve(__dirname, process.env.OUTPUT_DIR || './output');
const MAX_PH     = parseInt(process.env.MAX_PROJECTS_PER_HOUR || '5', 10);
const RATE_FILE  = path.join(__dirname, '.rate_log.json');

// ── Validaciones iniciales ──────────────────────────────────
if (!API_KEY || API_KEY.includes('XXXX')) {
  console.error(chalk.red('\n❌ ERROR: No se encontró OPENAI_API_KEY en el .env'));
  console.error(chalk.yellow('   Crea un archivo .env basado en .env.example y agrega tu API key.\n'));
  process.exit(1);
}

// ── Rate limiting del Orchestrator ──────────────────────────
function checkRateLimitOrchestrator() {
  const ahora = Date.now();
  let log = [];
  try {
    if (fs.existsSync(RATE_FILE)) {
      log = JSON.parse(fs.readFileSync(RATE_FILE, 'utf-8'));
    }
  } catch { log = []; }

  const recientes = log.filter(t => ahora - t < 3600000);
  if (recientes.length >= MAX_PH) {
    const resetEn = Math.ceil((3600000 - (ahora - recientes[0])) / 60000);
    console.error(chalk.red(`\n❌ Rate limit: máximo ${MAX_PH} proyectos por hora.`));
    console.error(chalk.yellow(`   Puedes crear otro proyecto en ${resetEn} minutos.\n`));
    process.exit(1);
  }

  recientes.push(ahora);
  fs.writeFileSync(RATE_FILE, JSON.stringify(recientes));
}

// ── Sanitizar input del usuario ─────────────────────────────
function sanitizarInput(str, maxLen = 200) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/[<>]/g, '')        // Sin HTML
    .replace(/['"]/g, '')        // Sin comillas que rompan prompts
    .trim()
    .substring(0, maxLen);
}

// ── Generar slug de carpeta ─────────────────────────────────
function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[áàä]/g, 'a').replace(/[éèë]/g, 'e')
    .replace(/[íìï]/g, 'i').replace(/[óòö]/g, 'o')
    .replace(/[úùü]/g, 'u').replace(/ñ/g, 'n')
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 40);
}

// ── Log con timestamp ───────────────────────────────────────
function log(icono, msg, color = 'white') {
  const ts = new Date().toLocaleTimeString('es-HN');
  console.log(chalk[color](`[${ts}] ${icono}  ${msg}`));
}

// ── Banner inicial ──────────────────────────────────────────
function mostrarBanner() {
  console.log(chalk.greenBright(`
╔══════════════════════════════════════════════════╗
║                                                  ║
║   🏗️   WORKBASE — Sistema Multiagente v1.0       ║
║        Generador de tiendas para micro-empresas  ║
║                                                  ║
║   Modelo IA: ${MODELO.padEnd(35)}║
╚══════════════════════════════════════════════════╝
`));
}

// ── Preguntas de la empresa ─────────────────────────────────
async function preguntarEmpresa() {
  console.log(chalk.cyan('\n📋 Cuéntame sobre la empresa del cliente:\n'));

  const respuestas = await inquirer.prompt([
    {
      type: 'input',
      name: 'nombre',
      message: '🏢 Nombre de la empresa:',
      validate: v => v.trim().length >= 2 || 'Mínimo 2 caracteres',
    },
    {
      type: 'list',
      name: 'rubro',
      message: '📦 Rubro / tipo de negocio:',
      choices: [
        'Ropa y moda',
        'Zapatos y accesorios',
        'Disfraces y cosplay',
        'Comida y repostería',
        'Artesanías y manualidades',
        'Belleza y cosméticos',
        'Tecnología y accesorios',
        'Juguetes y niños',
        'Hogar y decoración',
        'Servicios (no productos físicos)',
        'Otro (especificar abajo)',
      ],
    },
    {
      type: 'input',
      name: 'rubro_custom',
      message: '✏️  Especifica el rubro:',
      when: r => r.rubro === 'Otro (especificar abajo)',
      validate: v => v.trim().length >= 2 || 'Mínimo 2 caracteres',
    },
    {
      type: 'input',
      name: 'descripcion',
      message: '📝 Descripción corta del negocio (qué vende, dónde, para quién):',
      validate: v => v.trim().length >= 10 || 'Mínimo 10 caracteres',
    },
    {
      type: 'input',
      name: 'whatsapp',
      message: '📱 WhatsApp del negocio (con código de país, ej: 50499990000):',
      validate: v => /^\d{10,15}$/.test(v.trim()) || 'Solo números, 10-15 dígitos',
    },
    {
      type: 'list',
      name: 'estilo',
      message: '🎨 Estilo visual preferido:',
      choices: [
        'Moderno y minimalista',
        'Colorido y llamativo',
        'Elegante y oscuro',
        'Natural y cálido (tierras)',
        'Juvenil y divertido',
        'Profesional y corporativo',
      ],
    },
    {
      type: 'input',
      name: 'colores_preferidos',
      message: '🎨 Colores preferidos (ej: verde y dorado, o deja vacío para auto):',
    },
    {
      type: 'list',
      name: 'moneda',
      message: '💰 Moneda:',
      choices: ['L. (Lempiras)', 'Q. (Quetzales)', '$ (Dólares)', 'C$ (Córdobas)', 'Otro'],
    },
    {
      type: 'confirm',
      name: 'confirmar',
      message: ctx => `\n¿Crear proyecto para "${ctx.nombre}" (${ctx.rubro})?`,
      default: true,
    },
  ]);

  if (!respuestas.confirmar) {
    console.log(chalk.yellow('\n⚠️  Creación cancelada.\n'));
    process.exit(0);
  }

  // Sanitizar todos los inputs
  return {
    nombre:            sanitizarInput(respuestas.nombre),
    rubro:             respuestas.rubro_custom
                         ? sanitizarInput(respuestas.rubro_custom)
                         : respuestas.rubro,
    descripcion:       sanitizarInput(respuestas.descripcion, 500),
    whatsapp:          respuestas.whatsapp.trim().replace(/\D/g, ''),
    estilo:            respuestas.estilo,
    colores_preferidos:sanitizarInput(respuestas.colores_preferidos),
    moneda:            respuestas.moneda.split(' ')[0],
    idioma:            'Español',
  };
}

// ── Función auxiliar: paso con spinner ─────────────────────
async function paso(numero, total, nombre, fn) {
  process.stdout.write(chalk.cyan(`\n  [${numero}/${total}] 🔄 ${nombre}...`));
  const inicio = Date.now();
  const resultado = await fn();
  const ms = ((Date.now() - inicio) / 1000).toFixed(1);
  process.stdout.write(chalk.green(` ✅ (${ms}s)\n`));
  return resultado;
}

// ── FLUJO PRINCIPAL ─────────────────────────────────────────
async function main() {
  mostrarBanner();

  // Rate limiting
  checkRateLimitOrchestrator();

  // Preguntar datos
  const contexto = await preguntarEmpresa();
  const slug     = slugify(contexto.nombre);
  const proyDir  = path.join(OUTPUT_DIR, slug);

  // Verificar si ya existe
  if (await fs.pathExists(proyDir)) {
    const { sobreescribir } = await inquirer.prompt([{
      type: 'confirm',
      name: 'sobreescribir',
      message: `⚠️  Ya existe un proyecto "${slug}". ¿Sobreescribir?`,
      default: false,
    }]);
    if (!sobreescribir) {
      console.log(chalk.yellow('\n⚠️  Operación cancelada.\n'));
      process.exit(0);
    }
  }

  await fs.ensureDir(proyDir);

  // Inicializar cliente OpenAI
  // maxRetries: el SDK ya reintenta automáticamente (con backoff exponencial) ante
  // errores de conexión/red o 429/5xx — se sube de 2 a 5 para tolerar cortes breves
  // de internet sin perder el trabajo (y el gasto) ya hecho en los agentes anteriores.
  const openai = new OpenAI({ apiKey: API_KEY, maxRetries: 5 });

  console.log(chalk.greenBright(`\n🚀 Iniciando generación del proyecto para "${contexto.nombre}"...\n`));
  console.log(chalk.gray('─'.repeat(52)));

  // ── AGENTES en secuencia ────────────────────────────────
  const { html: htmlBruto, palette } = await paso(1, 5, 'Agente UX/UI — Diseñando la interfaz',
    () => agenteUXUI(openai, MODELO, contexto)
  );

  const { js: jsBruto } = await paso(2, 5, 'Agente Dev — Programando la lógica',
    () => agenteDev(openai, MODELO, contexto, palette)
  );

  const { htmlFinal, jsFinal, reporteTest, advertencias } = await paso(3, 5, 'Agente Test — Revisando calidad',
    () => agenteTest(openai, MODELO, htmlBruto, jsBruto, contexto)
  );

  const { htmlSeguro, jsSeguro, reporteSeguridad } = await paso(4, 5, 'Agente Seguridad — Endureciendo el código',
    () => agenteSeguridad(openai, MODELO, htmlFinal, jsFinal, contexto)
  );

  const { readme, netlifyConfig, sheetTemplate, productosCsv, deployGuide, htaccess } = await paso(5, 5, 'Agente Backend — Generando documentación y deploy',
    () => agenteBackend(openai, MODELO, contexto, reporteTest, reporteSeguridad)
  );

  // ── INYECTAR el JS en el HTML ───────────────────────────
  // Reemplazar el tag <script src="products.js"> si existe, o agregar al final del body
  let htmlConJs = htmlSeguro;
  if (htmlConJs.includes('products.js')) {
    // El agente UX/UI ya puso el tag, solo necesitamos el archivo separado
  } else {
    // Insertar referencia antes del </body>
    htmlConJs = htmlConJs.replace('</body>', '  <script src="products.js"></script>\n</body>');
  }

  // ── ESCRIBIR ARCHIVOS ───────────────────────────────────
  console.log(chalk.gray('\n─'.repeat(52)));
  log('💾', 'Escribiendo archivos del proyecto...');

  await fs.writeFile(path.join(proyDir, 'index.html'),    htmlConJs,      'utf-8');
  await fs.writeFile(path.join(proyDir, 'products.js'),   jsSeguro,       'utf-8');
  await fs.writeFile(path.join(proyDir, 'README.md'),     readme,         'utf-8');
  await fs.writeFile(path.join(proyDir, 'DEPLOY.md'),     deployGuide,    'utf-8');
  await fs.writeFile(path.join(proyDir, 'netlify.toml'),  netlifyConfig,  'utf-8');
  await fs.writeFile(path.join(proyDir, '.htaccess'),     htaccess,       'utf-8');

  // Guía de edición para el cliente
  const guiaDir = path.join(proyDir, 'guia');
  await fs.ensureDir(guiaDir);
  await fs.writeFile(path.join(guiaDir, 'como-editar-productos.md'), sheetTemplate.productos, 'utf-8');
  await fs.writeFile(path.join(guiaDir, 'configuracion.md'),         sheetTemplate.config,    'utf-8');

  // Plantilla de Google Sheets lista para importar (con las categorías reales del negocio)
  const sheetsDir = path.join(proyDir, 'sheets-template');
  await fs.ensureDir(sheetsDir);
  await fs.writeFile(path.join(sheetsDir, 'productos.csv'), productosCsv, 'utf-8');

  // Reportes de calidad
  const reportesDir = path.join(proyDir, '_reportes');
  await fs.ensureDir(reportesDir);
  await fs.writeFile(path.join(reportesDir, 'test.txt'),      reporteTest,      'utf-8');
  await fs.writeFile(path.join(reportesDir, 'seguridad.txt'), reporteSeguridad, 'utf-8');

  // ── RESUMEN FINAL ───────────────────────────────────────
  console.log(chalk.greenBright(`
╔══════════════════════════════════════════════════╗
║   ✅  PROYECTO GENERADO EXITOSAMENTE             ║
╚══════════════════════════════════════════════════╝`));

  console.log(chalk.white(`
  📁 Carpeta:    output/${slug}/
  🌐 Sitio web:  index.html
  🛒 Catálogo:   products.js  ← editar aquí para agregar productos
  📊 Sheets:     sheets-template/productos.csv  ← o impórtalo en Google Sheets (opcional)
  📖 Manual:     README.md    (para el cliente, sin tecnicismos)
  🚀 Deploy:     DEPLOY.md + netlify.toml
  🔒 Servidor:   .htaccess
  📚 Guías:      guia/como-editar-productos.md
                 guia/configuracion.md
  🧪 Reportes:   _reportes/test.txt
                 _reportes/seguridad.txt
`));

  if (advertencias && advertencias.length > 0) {
    console.log(chalk.yellow('  ⚠️  Advertencias del Test:'));
    advertencias.forEach(a => console.log(chalk.yellow(`     • ${a}`)));
    console.log('');
  }

  console.log(chalk.cyan('  📋 PRÓXIMOS PASOS PARA EL CLIENTE:'));
  console.log(chalk.white(`
  1. Abrir index.html en el navegador para ver el sitio
  2. Elegir cómo manejar el catálogo:
     a) Editar products.js directamente, o
     b) Importar sheets-template/productos.csv en Google Sheets y que el
        cliente lo mantenga sin tocar código (ver guia/como-editar-productos.md)
  3. Agregar fotos reales: subir a Imgur/Drive y pegar el enlace
  4. Reemplazar WA_NUM en index.html con el número definitivo
  5. Seguir DEPLOY.md para publicar en Netlify (gratis)
`));

  console.log(chalk.gray('─'.repeat(52)));
  console.log(chalk.greenBright(`  ¡Listo! 🎉  Proyecto "${contexto.nombre}" en output/${slug}/\n`));
}

// ── Ejecutar con manejo de errores ──────────────────────────
main().catch(err => {
  console.error(chalk.red('\n❌ Error inesperado:'), err.message);
  if (err.message?.includes('API key')) {
    console.error(chalk.yellow('   Verifica tu OPENAI_API_KEY en el archivo .env'));
  }
  if (err.message?.includes('quota') || err.message?.includes('429')) {
    console.error(chalk.yellow('   Límite de API alcanzado. Espera un momento e intenta de nuevo.'));
  }
  process.exit(1);
});
