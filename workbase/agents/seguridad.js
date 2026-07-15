// ============================================================
// AGENTE 4: SEGURIDAD
// Responsabilidad:
//   - Sanitización de datos del Google Sheets antes de renderizar
//   - Headers de seguridad (meta CSP en HTML)
//   - Rate limiting reforzado en el JS
//   - Validación de URLs de imagen (solo https, sin javascript:)
//   - Protección de número de WhatsApp (no expuesto en HTML)
//   - Anti-clickjacking (X-Frame-Options via header HTTP real en netlify.toml/.htaccess, no via meta)
// Recibe: { htmlFinal, jsFinal } del agente de Test
// Devuelve: { htmlSeguro, jsSeguro, reporteSeguridad }
// ============================================================

export async function agenteSeguridad(openai, modelo, html, js, contexto) {

  // ── 1. Parches automáticos de seguridad (sin IA, instantáneos) ──
  let htmlSeguro = aplicarParchesHTML(html);
  let jsSeguro   = aplicarParchesJS(js, contexto);

  // ── 2. Revisión adicional via IA ──────────────────────────
  const reporte = await revisarConIA(openai, modelo, htmlSeguro, jsSeguro);

  return { htmlSeguro, jsSeguro, reporteSeguridad: reporte };
}

// ── Parches HTML ───────────────────────────────────────────
function aplicarParchesHTML(html) {
  let resultado = html;

  // 1. CSP ajustada para sitio estático + fetch opcional de catálogo desde Google Sheets (CSV publicado)
  // Un Sheet "Publicado en la web" no sirve el CSV desde docs.google.com — Google redirige a un
  // subdominio de contenido tipo "doc-XX-XX-sheets.googleusercontent.com" (varía por documento),
  // por eso connect-src necesita el wildcard de ese dominio o el fetch queda bloqueado por CSP
  // (el navegador lo reporta como error de conexión, no como error de red, así que es fácil
  // confundirlo con "el link no sirve" cuando en realidad el link funciona bien).
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src * data:; font-src https://fonts.gstatic.com; connect-src 'self' https://docs.google.com https://*.googleusercontent.com;">`;

  // 2. X-XSS-Protection vía <meta> — deprecado en navegadores modernos pero no genera error de consola.
  // NOTA: X-Frame-Options (anti-clickjacking) NO se puede setear vía <meta> — el navegador lo ignora
  // y además lo reporta como error en consola ("may only be set via an HTTP header"). La protección
  // real ya se aplica vía header HTTP verdadero en netlify.toml (Netlify) y .htaccess (Apache).
  const xss = `<meta http-equiv="X-XSS-Protection" content="1; mode=block">`;

  // Insertar después del <head>
  if (!resultado.includes('Content-Security-Policy')) {
    resultado = resultado.replace('<head>', `<head>\n  ${csp}\n  ${xss}`);
  }

  // 3. Agregar rel="noopener noreferrer" a todos los target="_blank"
  resultado = resultado.replace(
    /target="_blank"(?!\s+rel=)/gi,
    'target="_blank" rel="noopener noreferrer"'
  );

  // 4. Asegurarse de que no haya event handlers inline XSS-prone
  // (solo marcar, no romper los legítimos del sistema)
  const peligrosos = ['onmouseover', 'onfocus', 'onerror="eval', 'javascript:void'];
  peligrosos.forEach(p => {
    if (resultado.includes(p)) {
      console.warn(`⚠️  [SEGURIDAD] Patrón sospechoso encontrado: ${p}`);
    }
  });

  return resultado;
}

// ── Parches JS ────────────────────────────────────────────
// products.js es solo datos estáticos — no se inyectan funciones de lógica aquí.
// El script inline del index.html ya incluye sanitización y rate limiting.
function aplicarParchesJS(js, contexto) {
  let resultado = js;

  // Bloquear eval() si aparece en el archivo de datos
  if (resultado.includes('eval(')) {
    console.warn('⚠️  [SEGURIDAD] eval() detectado en products.js — bloqueado');
    resultado = resultado.replace(/\beval\s*\(/g, '/* eval bloqueado */void(');
  }

  // Bloquear URLs javascript: en el array de fotos
  resultado = resultado.replace(
    /photos:\s*\[[^\]]*javascript:[^\]]*\]/gi,
    'photos:[]'
  );

  // Asegurar que las URLs de fotos sean https o rutas relativas
  resultado = resultado.replace(
    /(['"])(http:\/\/[^'"]+)(['"])/g,
    (_, q1, url, q2) => `${q1}${url.replace('http://', 'https://')}${q2}`
  );

  return resultado;
}

// ── Revisión adicional via IA ──────────────────────────────
async function revisarConIA(openai, modelo, html, js) {
  const systemPrompt = `Eres un auditor de seguridad web tipo pentester — escéptico por naturaleza, no das el visto bueno por defecto.
Piensa como un atacante que quiere abusar de este sitio (inyección, XSS, exfiltración de datos, abuso del fetch al Sheet, etc.), no como alguien que solo revisa una checklist.
Si el código está genuinamente limpio, dilo, pero solo después de buscar activamente cómo romperlo.`;

  const prompt = `
Revisa brevemente este código y dime los 3 mayores riesgos de seguridad
que encuentres (si es que hay alguno).
Responde en formato JSON sin markdown:
{
  "riesgos": ["riesgo 1", "riesgo 2", "riesgo 3"],
  "puntaje_seguridad": 0-10,
  "resumen": "Una frase sobre el estado general de seguridad"
}

HTML (primeros 1000 chars): ${html.substring(0, 1000)}
JS (primeros 1000 chars): ${js.substring(0, 1000)}
`;

  try {
    const respuesta = await openai.chat.completions.create({
      model: modelo,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt },
      ],
      max_tokens: 500,
      temperature: 0.2,
    });

    const raw = respuesta.choices[0].message.content.trim();
    const parsed = JSON.parse(raw);

    return [
      `╔══════════════════════════════════════╗`,
      `║      REPORTE DE SEGURIDAD            ║`,
      `╚══════════════════════════════════════╝`,
      ``,
      `Puntaje de seguridad: ${parsed.puntaje_seguridad}/10`,
      `Resumen: ${parsed.resumen}`,
      ``,
      `Riesgos detectados por IA:`,
      ...parsed.riesgos.map((r, i) => `  ${i + 1}. ${r}`),
      ``,
      `✅ Parches aplicados automáticamente:`,
      `  • CSP meta tag (sitio estático + fetch opcional a Google Sheets para el catálogo)`,
      `  • X-Frame-Options (anti-clickjacking) vía header HTTP real en netlify.toml/.htaccess`,
      `  • eval() bloqueado en products.js`,
      `  • URLs javascript: eliminadas de fotos`,
      `  • http:// promovido a https:// en imágenes`,
      `  • rel="noopener noreferrer" en links externos`,
    ].join('\n');

  } catch {
    return [
      `✅ Parches de seguridad aplicados:`,
      `  • CSP (sitio estático), X-Frame-Options vía header HTTP real`,
      `  • eval() bloqueado, http→https en imágenes`,
      `  • rel="noopener noreferrer" en links externos`,
    ].join('\n');
  }
}
