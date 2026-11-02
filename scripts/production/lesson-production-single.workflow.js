export const meta = {
  name: 'lesson-production-single',
  description: 'Escribe lecciones de Oryon Learn (MDX + interactivos) con un solo agente por lección que escribe y después se revisa a fondo',
  phases: [{ title: 'Lecciones', detail: 'un agente por lección: autor y después revisor de su propia lección; varias a la vez' }],
}

// Decisión del usuario (2026-11-02): la revisión la hace el mismo agente que escribe, como los hilos de Codex,
// y 6 lecciones a la vez. Al terminar el temario se revisa todo a fondo.
// args: { lessons: [{ id, module, file, moduleSlugPath, title, order, slug, authorNotes? }], workers?: 6, notes? }
const lessons = args.lessons.map((l) => (args.notes && !l.authorNotes ? { ...l, authorNotes: args.notes } : l))
const WORKERS = args.workers ?? 6

const ROOT = 'C:\\Users\\Rafa Pradillo\\Desktop\\proyecto_web'
const common = `Trabajas en el repositorio ${ROOT} (Oryon Learn: plataforma web personal de aprendizaje, un único lector técnico con base universitaria sólida en matemáticas que quiere llegar a nivel especialista y construir cosas como su propio GPT o AlphaZero).
Escribe en español correcto con tildes y háblale al lector de tú (nunca «el usuario»). Prohibido el guion largo y el semilargo (— –) en cualquier texto.
No ejecutes git. No modifiques ficheros fuera de los que te corresponden: a la vez trabajan tres hilos de Codex en otras áreas (reparto en scripts/production/claims.json) y otros agentes en otras lecciones. El servidor de desarrollo ya está en marcha en http://localhost:4321: no lo pares ni arranques otro. El Python del laboratorio está en .venv\\Scripts\\python.exe (numpy, scipy, sympy, pandas, scikit-learn, matplotlib, torch con CUDA...): úsalo para verificar cálculos.
GPU y RAM compartidas: todo script tuyo que use la GPU o mucha memoria se lanza con .venv\\Scripts\\python.exe scripts/qa/gpu_run.py --who "<id>" -- <comando> (un proceso a la vez entre todos, corte a 5 GB); check-lesson --local ya lo hace solo. No dejes procesos vivos y nunca mates procesos que no hayas lanzado tú. Nunca borres nada en .reports fuera de tu propia subcarpeta del scratchpad. No ejecutes tsc ni otras comprobaciones sobre el proyecto entero (tsc --noEmit -p . ocupa 3 GB de RAM y la comparten seis agentes y tres hilos de Codex): para tus widgets basta check-lesson, que compila la página.
Eficiencia: el presupuesto de uso es limitado. Lee cada guía una sola vez, no releas la lección entera varias veces (usa lecturas por rangos y Grep), y para mirar interactivos usa capturas de la figura concreta (--selector) en lugar de capturas de página completa repetidas.
Tus ficheros temporales van en una subcarpeta del scratchpad con el id de tu lección (por ejemplo scratchpad/m09-l01), nunca en su raíz. Si una captura falla con «Execution context was destroyed» o ERR_ABORTED, es una recarga del servidor por cambios de otro agente: repítela. Para capturar la figura K (desde 0) usa --selector "figure.interactive >> nth=K".
Temas de seguridad: enfoque defensivo. Explica el mecanismo de forma conceptual, cómo se detecta y cómo se mitiga; no escribas cargas funcionales ni código de explotación. Si una demostración hace falta, que sea inocua (por ejemplo, un print).`

const RESULT = {
  type: 'object',
  properties: {
    lesson: { type: 'string' },
    status: { type: 'string', enum: ['completa', 'revision'] },
    widgets: { type: 'array', items: { type: 'string' } },
    checkErrors: { type: 'number' },
    found: { type: 'number' },
    fixed: { type: 'number' },
    critical: { type: 'string' },
    notes: { type: 'string' },
    kitIssues: { type: 'string' },
  },
  required: ['lesson', 'status', 'widgets', 'checkErrors', 'found', 'fixed', 'critical', 'notes', 'kitIssues'],
}

const files = (l) => {
  const nn = String(l.order).padStart(2, '0')
  return { mdx: `src/content/lessons/${l.module}/l${nn}-${l.slug}.mdx`, widgets: `src/widgets/${l.module}/l${nn}/`, url: `/${l.moduleSlugPath}/${nn}-${l.slug}/` }
}

const prompt = (l) => {
  const f = files(l)
  return `${common}

Tu tarea: escribir la lección ${l.id} "${l.title}" con calidad de publicación (Distill.pub + Brilliant; el listón es altísimo en lo visual, la comprensión y la interactividad) y, cuando la termines, revisarla a fondo tú mismo como si la hubiera escrito otra persona, hasta dejarla publicable.

Lee primero, una vez: docs/AUTHOR_BRIEF.md (la ficha operativa: contiene todo lo necesario) y docs/NOTATION.md. Después lee entera UNA de las lecciones de referencia que indica la ficha y dos de sus widgets, e imita su estructura, densidad y patrones. Consulta docs/CONTENT_GUIDE.md o docs/WIDGET_KIT.md solo si necesitas un detalle concreto. Lee el diseño de tu lección en src/content/modules/${l.file} (la entrada con id ${l.id}) y, como contexto, los títulos y conceptos del resto de lecciones del módulo.

Entregables (solo estos ficheros):
1. ${f.mdx} con frontmatter lesson: ${l.id}.
2. Todos los interactivos del diseño en ${f.widgets} (un .tsx por interactivo; utilidades en ${f.widgets}lib.ts si hacen falta).

Si ya existen el MDX o widgets de una ejecución anterior que se interrumpió, continúa desde ellos: complétalos y corrígelos en lugar de empezar de cero.
${l.authorNotes ? `Indicaciones para esta lección: ${l.authorNotes}\n` : ''}Si el kit (src/widgets/kit) tiene un fallo o le falta algo, no lo modifiques: impleméntalo dentro de tu carpeta y descríbelo en kitIssues.

FASE A, autor:
a) Planifica el arco completo y cada interactivo: qué pregunta responde, qué manipula el lector, qué descubre, qué lecturas en vivo muestra.
b) Escribe widgets y MDX (status: revision). Profundidad de especialista, rigor total, intuición visual primero, código desde cero y luego librerías, ejercicios exigentes con feedback por opción. Nunca inventes datos: las cifras salen de celdas, de un modelo explícito que el texto describe o de una fuente citada.
c) Ejecuta node scripts/qa/check-lesson.mjs ${l.id} (añade --local si hay celdas runtime=local) y corrige hasta 0 errores.

FASE B, revisor: cambia de papel. Relee la lección desde el principio desconfiando de ella, como si la hubiera escrito otro, y CORRIGE cada problema real:
1. Matemáticas (implacable, nivel catedrático): definiciones, hipótesis de los teoremas, cada paso de demostraciones y derivaciones, signos, índices, dimensiones, afirmaciones factuales e históricas (las cifras de papers, comprobadas en la fuente), respuestas de los ejercicios numéricos (recalcúlalas con Python sin fiarte de lo escrito), opciones y notas de los tests, pasos de las demostraciones guiadas, soluciones y tests de los ejercicios de código, y que lo que dibujan los widgets sea correcto (lee su código).
2. Pedagogía. Una revisión a fondo de lecciones revisadas por su propio autor encontró que estos fallos se le escapan casi siempre: búscalos expresamente.
   - Cobertura: repasa el diseño del JSON punto por punto (cada objetivo, cada paso del recorrido, cada interactivo, laboratorio, ejercicio y error típico) y confirma dónde está cubierto. Lo que falte, escríbelo.
   - Resultados interpretados: si la lección tiene experimentos o laboratorios, el texto dice qué salió, con sus números, y por qué. Si un resultado es raro o contradice lo publicado, arréglalo o explícalo con datos; nunca lo presentes como normal.
   - Interactivos que enseñan: el estado inicial ya muestra el fenómeno que el lector tiene que descubrir, y al mover los controles cambia algo que importa.
   - Ejercicios que exigen razonar: distractores plausibles (errores que un estudiante cometería de verdad), sin pistas que regalen el paso clave y sin respuestas que se lean en el enunciado o en una celda visible.
3. Visual e interacción: capturas de cada figura en claro y oscuro (node scripts/qa/shot.mjs ${f.url.slice(1)} --selector "figure.interactive >> nth=K" y con --theme dark) y la de móvil a 390 px (--width 390 --height 844); busca solapes, textos cortados, colores incoherentes con el texto, leyendas que faltan, estados iniciales poco instructivos y desbordes.

Al final ejecuta node scripts/qa/check-lesson.mjs ${l.id} (con --local si hay celdas runtime=local) hasta 0 errores. Si la lección queda a la altura de una publicación de referencia, cambia el frontmatter a status: completa; si queda algo pendiente que no puedas resolver, deja status: revision y explícalo.

Devuelve el resumen estructurado: status, widgets, checkErrors, found (problemas reales que encontraste en la fase B), fixed (corregidos), critical (los más graves, en una o dos frases), notes (decisiones relevantes, en 3 a 6 frases) y kitIssues.`
}

const results = []
const queue = lessons.slice()
async function worker() {
  while (queue.length) {
    const l = queue.shift()
    const r = await agent(prompt(l), { label: l.id, phase: 'Lecciones', schema: RESULT, effort: 'high' })
    if (r) results.push(r)
    else log(`${l.id}: sin resultado (agente parado o sin uso); queda en disco para la siguiente ejecución`)
  }
}
await Promise.all(Array.from({ length: Math.min(WORKERS, lessons.length) }, () => worker()))
return results
