# Orchestrator — Aprendizajes de la metodología de orquestación multiagente

Este repositorio no contiene código de producción. Es un documento de reflexión
sobre lo que aprendí construyendo **Workbase**, un sistema multiagente en
Node.js que genera sitios web para micro-empresas, usando una metodología de
**orquestación secuencial de agentes especializados** sobre la API de OpenAI.

El objetivo de este repo es dejar registrado el aprendizaje de la metodología
en sí — no el producto — para poder reutilizarlo en futuros proyectos que
también combinen IA generativa con lógica determinista.

## El patrón: pipeline de agentes especializados

El sistema no usa un solo prompt gigante que "haga todo". En su lugar, un
`orchestrator.js` central coordina 5 agentes que se ejecutan **en secuencia**,
donde la salida de uno es la entrada del siguiente:

```
Usuario (CLI) → Agente UX/UI → Agente Dev → Agente Test → Agente Seguridad → Agente Backend → archivos finales
```

| Agente | Responsabilidad única |
|---|---|
| **UX/UI** | Adapta una plantilla de layout ya existente (HTML) al negocio del cliente. La IA solo genera *textos* en JSON, nunca HTML. |
| **Dev** | Genera los datos de producto (`products.js`) siguiendo una estructura estricta. |
| **Test** | Valida la salida de los agentes anteriores contra reglas automáticas (sin IA). |
| **Seguridad** | Aplica parches de seguridad determinísticos y luego pide una revisión adicional a la IA. |
| **Backend** | Genera documentación y configuración de despliegue para el cliente final. |

Cada agente tiene **una sola responsabilidad y un contrato de entrada/salida
explícito** (qué recibe, qué devuelve). Ese contrato es lo que permite
razonar sobre el sistema agente por agente en vez de tener que sostener todo
el flujo en la cabeza a la vez.

## Aprendizajes clave

### 1. Separar "lo que genera la IA" de "lo que genera el código"
El agente de UX/UI nunca deja que el modelo escriba HTML: la IA solo produce
textos en JSON, y esos textos se insertan con reemplazos **literales** (no
regex permisivas) sobre una plantilla ya probada. Esto evita dos problemas
típicos de generar HTML completo con IA: estructura inconsistente entre
generaciones, y que un valor de texto del cliente rompa el markup.

**Aprendizaje:** cuanto más determinista puede ser una parte del sistema, más
conviene sacarla del prompt y resolverla con código. La IA se reserva para lo
que realmente requiere generación (copys, datos de producto realistas), no
para reconstruir estructura que ya es conocida.

### 2. Un agente de validación que deliberadamente NO usa IA
El agente de Test corre *checks* automáticos (DOCTYPE, viewport, media
queries, IDs y funciones JS requeridas, estructura del array de productos) en
código plano. El código incluye una nota explícita sobre por qué:

> No se envía a IA para "corrección" — con contexto truncado produce
> resultados más dañinos que los errores originales.

**Aprendizaje:** pedirle a un modelo que "arregle" una salida grande sin todo
el contexto original tiende a producir regresiones silenciosas. Un validador
determinista es más lento de escribir pero es predecible, rápido y no
introduce nuevos errores al intentar corregir los viejos.

### 3. Seguridad en capas: parches automáticos primero, revisión de IA después
El agente de Seguridad aplica primero parches instantáneos y deterministas
(CSP, `rel="noopener noreferrer"`, sanitización de URLs de imagen, protección
de datos externos) y **después** pide una revisión adicional al modelo. La IA
nunca es la única línea de defensa.

**Aprendizaje:** usar la IA como una capa de revisión adicional sobre una
base ya endurecida por código es mucho más confiable que pedirle a la IA que
"genere código seguro" desde cero.

### 4. Contratos de datos compartidos entre agentes
Los slugs de categoría que genera el agente Dev tienen que coincidir
exactamente con los que usa el agente UX/UI, y el agente Backend reutiliza
esas mismas categorías para generar la plantilla de importación de productos.
Esto se resuelve compartiendo una única fuente de verdad (`RUBROS_CATS`) en
vez de que cada agente "adivine" el formato del anterior.

**Aprendizaje:** en un pipeline de agentes, los puntos de fricción reales no
están dentro de cada agente sino en las **costuras entre ellos**. Vale la
pena invertir en contratos de datos explícitos y compartidos, no en prompts
más largos que intenten describir el formato en lenguaje natural.

### 5. Sanitización y rate limiting en los bordes del sistema
Antes de que cualquier input del usuario llegue a un prompt, se sanitiza
(sin `<`, `>`, comillas, con longitud máxima) y se aplica un rate limit por
hora sobre el propio orquestador. Estas protecciones viven en la capa de
entrada, no dispersas dentro de cada agente.

**Aprendizaje:** los agentes individuales no deberían tener que preocuparse
por validar el input del usuario final — esa responsabilidad pertenece al
punto de entrada del sistema, una sola vez.

### 6. Paralelismo donde no hay dependencia real
Dentro del agente de Backend, la generación del README para el cliente y de
la guía de despliegue se lanzan con `Promise.all` porque no dependen entre
sí, aunque el resto del pipeline sea estrictamente secuencial.

**Aprendizaje:** "orquestación secuencial" no significa que todo el sistema
sea secuencial — significa identificar qué pasos *sí* dependen del resultado
anterior y cuáles pueden correr en paralelo dentro de una misma etapa.

## Resumen

La lección más grande de este proyecto fue que **orquestar agentes de IA se
parece más a diseñar un pipeline de compilación que a escribir un prompt
elaborado**: cada etapa tiene una responsabilidad estrecha, un contrato de
entrada/salida, y se decide caso por caso si esa etapa necesita IA o si es
mejor resolverla con código determinista. La IA generativa funciona mejor
como un componente más del sistema, no como el sistema completo.

---

Este documento acompaña al proyecto original **Workbase / Orchestrator**,
un generador multiagente de sitios web para micro-empresas.
