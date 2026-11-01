export const meta = {
  name: 'lesson-production-fast',
  description: 'Escribe lecciones de Atlas (MDX + interactivos) y las revisa y corrige con un único revisor independiente',
  phases: [
    { title: 'Autoría', detail: 'un agente por lección escribe MDX e interactivos y pasa el comprobador' },
    { title: 'Revisión y corrección', detail: 'un revisor independiente comprueba matemáticas, pedagogía y visual y corrige' },
  ],
}

// args: { lessons: [{ id, module, file, moduleSlugPath, title, order, slug }], notes? }
// notes: indicaciones comunes para todas las lecciones que no traigan authorNotes propias (por ejemplo, el modo ligero)
const lessons = args.lessons.map((l) => (args.notes && !l.authorNotes ? { ...l, authorNotes: args.notes } : l))

const ROOT = 'C:\\Users\\Rafa Pradillo\\Desktop\\proyecto_web'
const common = `Trabajas en el repositorio ${ROOT} (Oryon Learn: plataforma web personal de aprendizaje, un único lector técnico con base universitaria sólida en matemáticas que quiere llegar a nivel especialista y construir cosas como su propio GPT o AlphaZero).
Escribe en español correcto con tildes y háblale al lector de tú (nunca «el usuario»). Prohibido el guion largo y el semilargo (— –) en cualquier texto.
No ejecutes git. No modifiques ficheros fuera de los que te corresponden: a la vez trabajan tres hilos de Codex en otras áreas (reparto en scripts/production/claims.json). El servidor de desarrollo ya está en marcha en http://localhost:4321: no lo pares ni arranques otro. El Python del laboratorio está en .venv\\Scripts\\python.exe (numpy, scipy, sympy, pandas, scikit-learn, matplotlib, torch con CUDA...): úsalo para verificar cálculos.
GPU y RAM compartidas: todo script tuyo que use la GPU o mucha memoria se lanza con .venv\\Scripts\\python.exe scripts/qa/gpu_run.py --who "<id>" -- <comando> (un proceso a la vez entre todos, corte a 5 GB); check-lesson --local ya lo hace solo. No dejes procesos vivos y nunca mates procesos que no hayas lanzado tú. Al terminar, borra lo grande de tu carpeta temporal.
Eficiencia: el presupuesto de uso es limitado. Lee cada guía una sola vez, no releas la lección entera varias veces (usa lecturas por rangos y Grep), y para mirar interactivos usa capturas de la figura concreta (--selector) en lugar de capturas de página completa repetidas.
Trabajo en paralelo: otros agentes escriben otras lecciones a la vez. Tus ficheros temporales van en una subcarpeta del scratchpad con el id de tu lección (por ejemplo scratchpad/m00-l18), nunca en su raíz. Si una captura falla con «Execution context was destroyed» o ERR_ABORTED, es una recarga del servidor por cambios de otro agente: repítela. Para capturar la figura K (desde 0) usa --selector "figure.interactive >> nth=K".
Temas de seguridad (deserialización insegura, ataques adversarios, inyección de prompts, etc.): enfoque defensivo. Explica el mecanismo de forma conceptual, cómo se detecta y cómo se mitiga; no escribas cargas funcionales que ejecuten órdenes ni código de explotación. Si una demostración hace falta, que sea inocua (por ejemplo, un print) y centrada en la defensa.`

const AUTHOR = {
  type: 'object',
  properties: {
    lesson: { type: 'string' },
    widgets: { type: 'array', items: { type: 'string' } },
    checkErrors: { type: 'number' },
    notes: { type: 'string' },
    kitIssues: { type: 'string' },
  },
  required: ['lesson', 'widgets', 'checkErrors', 'notes', 'kitIssues'],
}

const REVIEW = {
  type: 'object',
  properties: {
    lesson: { type: 'string' },
    status: { type: 'string', enum: ['completa', 'revision'] },
    checkErrors: { type: 'number' },
    found: { type: 'number' },
    fixed: { type: 'number' },
    critical: { type: 'string' },
    notes: { type: 'string' },
    kitIssues: { type: 'string' },
  },
  required: ['lesson', 'status', 'checkErrors', 'found', 'fixed', 'critical', 'notes', 'kitIssues'],
}

const files = (l) => {
  const nn = String(l.order).padStart(2, '0')
  return { mdx: `src/content/lessons/${l.module}/l${nn}-${l.slug}.mdx`, widgets: `src/widgets/${l.module}/l${nn}/`, url: `/${l.moduleSlugPath}/${nn}-${l.slug}/` }
}

const authorPrompt = (l) => {
  const f = files(l)
  return `${common}

Tu tarea: escribir la lección ${l.id} "${l.title}" con calidad de publicación (Distill.pub + Brilliant; el listón es altísimo en lo visual, la comprensión y la interactividad).

Lee primero, una vez: docs/AUTHOR_BRIEF.md (la ficha operativa: contiene todo lo necesario) y docs/NOTATION.md. Después lee entera UNA de las lecciones de referencia que indica la ficha y dos de sus widgets, e imita su estructura, densidad y patrones. Consulta docs/CONTENT_GUIDE.md o docs/WIDGET_KIT.md solo si necesitas un detalle concreto. Lee el diseño de tu lección en src/content/modules/${l.file} (la entrada con id ${l.id}) y, como contexto, los títulos y conceptos del resto de lecciones del módulo.

Entregables (solo estos ficheros):
1. ${f.mdx} con frontmatter lesson: ${l.id} y status: revision.
2. Todos los interactivos del diseño en ${f.widgets} (un .tsx por interactivo; utilidades en ${f.widgets}lib.ts si hacen falta).

Si ya existen el MDX o widgets de una ejecución anterior que se interrumpió, continúa desde ellos: complétalos y corrígelos en lugar de empezar de cero.
${l.authorNotes ? `Indicaciones para esta lección: ${l.authorNotes}\n` : ''}Si el kit (src/widgets/kit) tiene un fallo o le falta algo, no lo modifiques: impleméntalo dentro de tu carpeta y descríbelo en kitIssues.

Proceso:
a) Planifica el arco completo y cada interactivo: qué pregunta responde, qué manipula el lector, qué descubre, qué lecturas en vivo muestra.
b) Escribe widgets y MDX. Profundidad de especialista, rigor total, intuición visual primero, código desde cero y luego librerías, ejercicios exigentes con feedback por opción.
c) Ejecuta node scripts/qa/check-lesson.mjs ${l.id} (añade --local si hay celdas runtime=local) y corrige hasta 0 errores.
d) Revisa las capturas de cada figura (node scripts/qa/shot.mjs ${f.url.slice(1)} --selector "figure:nth-of-type(N)", en claro y con --theme dark) y la de móvil que genera el comprobador. Corrige solapes, textos cortados y proporciones.
e) Verifica numéricamente con Python las respuestas de los ejercicios y los resultados que afirma el texto.

Devuelve el resumen estructurado (notes: decisiones relevantes, en 3 a 6 frases).`
}

const reviewPrompt = (l, author) => {
  const f = files(l)
  return `${common}

Eres el revisor independiente y responsable final de la lección ${l.id} ("${l.title}"): ${f.mdx} y sus widgets en ${f.widgets}. No la has escrito tú. Notas del autor: ${author?.notes ?? '(sin notas)'}.${l.authorNotes && !l.skipAuthor ? ` Indicaciones para esta lección: ${l.authorNotes}` : ''}
Las reglas del proyecto están resumidas en docs/AUTHOR_BRIEF.md (léela) y el listón de calidad lo fijan las lecciones de referencia que cita; las guías completas (docs/CONTENT_GUIDE.md, docs/WIDGET_KIT.md, docs/NOTATION.md) consúltalas solo si lo necesitas. El diseño de la lección está en src/content/modules/${l.file} (entrada ${l.id}).

Revisa con tres miradas, en este orden, y CORRIGE TÚ MISMO cada problema real que encuentres (solo puedes modificar ${f.mdx} y los ficheros de ${f.widgets}):
1. Matemáticas (implacable, nivel catedrático): definiciones, hipótesis de los teoremas, cada paso de demostraciones y derivaciones, signos, índices, dimensiones, afirmaciones factuales e históricas, respuestas de los ejercicios numéricos (recalcúlalas con Python), opciones y notas de los tests, pasos de las demostraciones guiadas, soluciones y tests de los ejercicios de código, y que lo que dibujan los widgets sea correcto (lee su código).
2. Pedagogía: cobertura completa del diseño (objetivos, conceptos, recorrido, interactivos, laboratorios, ejercicios, errores típicos), profundidad de especialista, claridad, intuición antes del formalismo, ejercicios exigentes con feedback por opción, sin relleno, estilo (sin guiones largos, términos en inglés la primera vez).
3. Visual e interacción: capturas de cada figura en claro y oscuro (node scripts/qa/shot.mjs ${f.url.slice(1)} --selector "figure:nth-of-type(N)" y con --theme dark) y la de móvil a 390 px (--width 390 --height 844 --full); busca solapes, textos cortados, colores incoherentes con el texto, leyendas que faltan, estados iniciales poco instructivos y desbordes.

Después de corregir, ejecuta node scripts/qa/check-lesson.mjs ${l.id} (con --local si hay celdas runtime=local) hasta 0 errores. Si la lección queda a la altura de una publicación de referencia, cambia el frontmatter a status: completa; si queda algo pendiente que no puedas resolver, deja status: revision y explícalo.

Devuelve el resumen estructurado: found (problemas reales encontrados), fixed (corregidos), critical (los más graves que encontraste, en una o dos frases), notes y kitIssues (fallos del kit o de la plataforma fuera de tu alcance).`
}

const results = await pipeline(
  lessons,
  // l.authorModel permite elegir el modelo del autor por lección (por ejemplo 'sonnet' en pruebas A/B);
  // el revisor usa siempre el modelo principal de la sesión
  // l.skipAuthor: el autor ya terminó en una ejecución anterior (por ejemplo antes de una pausa): pasa directo al revisor
  (l) =>
    l.skipAuthor
      ? Promise.resolve({ lesson: l.id, widgets: [], checkErrors: -1, notes: l.authorNotes ?? 'El autor terminó la lección en una ejecución anterior (antes de una pausa); revísala tal como está en disco.', kitIssues: '' })
      : agent(authorPrompt(l), {
      label: `autor${l.authorModel ? `-${l.authorModel}` : ''}:${l.id}`,
      phase: 'Autoría',
      schema: AUTHOR,
      effort: 'high',
      ...(l.authorModel ? { model: l.authorModel } : {}),
    }),
  (author, l) =>
    agent(reviewPrompt(l, author), { label: `revisión:${l.id}`, phase: 'Revisión y corrección', schema: REVIEW, effort: 'high' }).then((review) => ({
      lesson: l.id,
      author,
      review,
    })),
)
return results
