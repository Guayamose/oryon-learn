export const meta = {
  name: 'lesson-production',
  description: 'Escribe lecciones de Atlas (MDX + interactivos), las revisa con tres enfoques independientes y aplica las correcciones',
  phases: [
    { title: 'Autoría', detail: 'un agente por lección escribe MDX e interactivos y pasa el comprobador' },
    { title: 'Revisión', detail: 'matemáticas, pedagogía y calidad visual/interactiva, en paralelo' },
    { title: 'Corrección', detail: 'aplica los hallazgos válidos y vuelve a comprobar' },
  ],
}

const lessons = args.lessons // [{ id, module, file, title, order, slug }]

const ROOT = 'C:\\Users\\Rafa Pradillo\\Desktop\\proyecto_web'
const common = `Trabajas en el repositorio ${ROOT} (Atlas: plataforma web personal de aprendizaje, un único usuario técnico con base universitaria sólida en matemáticas que quiere llegar a nivel especialista y construir cosas como su propio GPT o AlphaZero).
Escribe en español correcto con tildes. Prohibido el guion largo y el semilargo (— –) en cualquier texto.
No ejecutes git. No modifiques ficheros fuera de los que te corresponden. El servidor de desarrollo ya está en marcha en http://localhost:4321: no lo pares ni arranques otro. El Python del laboratorio está en .venv\\Scripts\\python.exe (numpy, scipy, sympy, pandas, scikit-learn, matplotlib, torch con CUDA...): úsalo para verificar cálculos.`

const AUTHOR = {
  type: 'object',
  properties: {
    lesson: { type: 'string' },
    mdx: { type: 'string' },
    widgets: { type: 'array', items: { type: 'string' } },
    checkErrors: { type: 'number' },
    words: { type: 'number' },
    notes: { type: 'string' },
    kitIssues: { type: 'string' },
  },
  required: ['lesson', 'mdx', 'widgets', 'checkErrors', 'words', 'notes', 'kitIssues'],
}

const REVIEW = {
  type: 'object',
  properties: {
    verdict: { type: 'string' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: ['critico', 'importante', 'menor'] },
          where: { type: 'string' },
          problem: { type: 'string' },
          fix: { type: 'string' },
        },
        required: ['severity', 'where', 'problem', 'fix'],
      },
    },
  },
  required: ['verdict', 'findings'],
}

const FIX = {
  type: 'object',
  properties: {
    lesson: { type: 'string' },
    status: { type: 'string' },
    checkErrors: { type: 'number' },
    applied: { type: 'number' },
    rejected: { type: 'string' },
    notes: { type: 'string' },
  },
  required: ['lesson', 'status', 'checkErrors', 'applied', 'rejected', 'notes'],
}

const files = (l) => {
  const nn = String(l.order).padStart(2, '0')
  return { mdx: `src/content/lessons/${l.module}/l${nn}-${l.slug}.mdx`, widgets: `src/widgets/${l.module}/l${nn}/`, url: `/${l.moduleSlugPath}/${nn}-${l.slug}/` }
}

const authorPrompt = (l) => {
  const f = files(l)
  return `${common}

Tu tarea: escribir la lección ${l.id} "${l.title}" con calidad de publicación (Distill.pub + Brilliant; el usuario exige una calidad absurdamente alta en lo visual, la comprensión y la interactividad).

Lee primero, enteros: docs/CONTENT_GUIDE.md, docs/WIDGET_KIT.md, docs/NOTATION.md, docs/DESIGN_SYSTEM.md y la sección 1 de docs/CURRICULUM_GUIDE.md. Lee el diseño de tu lección en src/content/modules/${l.file} (la entrada con id ${l.id}) y, como contexto, los títulos, resúmenes y conceptos del resto de lecciones del módulo (qué sabe ya el lector y qué viene después). Estudia los ejemplos src/widgets/demo/*.tsx, src/content/guide/componentes.mdx y src/content/guide/kit.mdx.

Entregables (solo estos ficheros):
1. ${f.mdx} con frontmatter lesson: ${l.id} y status: revision.
2. Todos los interactivos del diseño en ${f.widgets} (un .tsx por interactivo; utilidades en ${f.widgets}lib.ts si hacen falta).

Si el kit (src/widgets/kit) tiene un fallo o le falta algo, no lo modifiques: impleméntalo dentro de tu carpeta y descríbelo en kitIssues.

Si ya existen el MDX o widgets de una ejecución anterior que se interrumpió, continúa desde ellos: léelos, complétalos y corrígelos en lugar de empezar de cero (no los descartes salvo que estén mal).

Proceso:
a) Planifica el arco completo y cada interactivo: qué pregunta responde, qué manipula el usuario, qué descubre, qué lecturas en vivo muestra.
b) Escribe widgets y MDX. Profundidad de especialista, rigor total, intuición visual primero, código desde cero y luego librerías, ejercicios exigentes con feedback por opción.
c) Ejecuta node scripts/qa/check-lesson.mjs ${l.id} (añade --local si la lección tiene celdas runtime=local) y corrige hasta 0 errores; revisa los avisos uno a uno.
d) Abre con la herramienta de lectura de imágenes las capturas que indica el comprobador (.reports/shots/*.png: claro, oscuro y móvil) y revísalas con ojo crítico: solapes, textos cortados, proporciones, legibilidad, coherencia de colores con el texto. Mira cada interactivo de cerca con node scripts/qa/shot.mjs ${f.url.slice(1)} --selector "figure:nth-of-type(N)" (y --theme dark). Corrige y repite hasta que sea impecable.
e) Repasa todas las matemáticas una última vez (cada signo, índice y dimensión) y verifica numéricamente con Python todo lo verificable, incluidas las respuestas de los ejercicios numéricos.

Devuelve el resumen estructurado (notes: decisiones relevantes y cualquier duda, en 3 a 6 frases).`
}

const LENSES = [
  {
    key: 'matematicas',
    effort: 'high',
    prompt: (l, f) => `Eres un revisor matemático implacable, catedrático del área. Revisa la lección ${l.id} (${f.mdx}) y sus widgets (${f.widgets}).
Comprueba una a una: definiciones, enunciados de teoremas (hipótesis completas), demostraciones y derivaciones (cada paso), fórmulas (signos, índices, dimensiones, transposiciones), afirmaciones factuales o históricas, respuestas de los ejercicios numéricos (recalcúlalas con Python), opciones y notas de los tests, pasos de las demostraciones guiadas, soluciones y tests de los ejercicios de código, y que lo que dibujan los widgets sea matemáticamente correcto (lee su código). Comprueba también la coherencia con docs/NOTATION.md.
No edites ningún fichero. Devuelve solo hallazgos reales y concretos, con ubicación precisa y la corrección exacta. Si algo está bien, no lo menciones.`,
  },
  {
    key: 'pedagogia',
    effort: 'high',
    prompt: (l, f) => `Eres un profesor excepcional y diseñador de experiencias de aprendizaje (nivel Brilliant y Distill.pub). Revisa la lección ${l.id} (${f.mdx}, widgets en ${f.widgets}) frente a su diseño en src/content/modules/${l.file} y las guías docs/CONTENT_GUIDE.md y docs/CURRICULUM_GUIDE.md.
Evalúa: cobertura completa del diseño (objetivos, conceptos, recorrido, interactivos, laboratorios, ejercicios, errores típicos), profundidad de especialista (no introductoria), claridad y orden de la explicación, motivación, intuición antes del formalismo, calidad y exigencia de los ejercicios (feedback por opción, distractores plausibles), código desde cero y luego librerías, conexiones con otros módulos, ausencia de relleno, estilo (español correcto, sin guiones largos, tuteo, terminología inglesa la primera vez).
No edites ningún fichero. Devuelve hallazgos concretos con la corrección propuesta (qué añadir, quitar o reescribir y dónde).`,
  },
  {
    key: 'visual',
    effort: 'high',
    prompt: (l, f) => `Eres un diseñador de interacción y visualización muy exigente (Brilliant, Distill.pub, 3Blue1Brown). Revisa la lección ${l.id} en http://localhost:4321${f.url} y sus widgets (${f.widgets}).
Haz capturas: node scripts/qa/shot.mjs ${f.url.slice(1)} --theme both --full y --theme dark --width 390 --full, y de cerca cada figura con --selector "figure:nth-of-type(N)" (claro y oscuro). Ábrelas con la herramienta de lectura de imágenes. Si hace falta, escribe un script temporal en .reports/tmp/ con @playwright/test para arrastrar puntos, mover deslizadores y capturar el resultado (bórralo al terminar).
Busca: solapes, textos cortados o ilegibles, proporciones pobres, colores incoherentes con el texto o fuera de los tokens, falta de leyenda, estado inicial poco instructivo, controles confusos, lecturas que faltan, interacciones lentas, errores de consola, accesibilidad por teclado, problemas en tema oscuro o a 390px, y cualquier cosa que no esté a la altura de una publicación de referencia.
No edites ficheros del proyecto. Devuelve hallazgos concretos con la corrección exacta.`,
  },
]

const reviewPrompt = (lens, l) => `${common}\n\n${lens.prompt(l, files(l))}`

const fixPrompt = (l, author, reviews) => {
  const f = files(l)
  const findings = reviews
    .filter(Boolean)
    .map((r, i) => `### Revisión ${LENSES[i].key}\nVeredicto: ${r.verdict}\n${r.findings.map((x, j) => `${j + 1}. [${x.severity}] ${x.where}: ${x.problem}\n   Corrección: ${x.fix}`).join('\n')}`)
    .join('\n\n')
  return `${common}

Eres el autor responsable de la lección ${l.id} ("${l.title}"): ${f.mdx} y widgets en ${f.widgets}. Lee las guías docs/CONTENT_GUIDE.md y docs/WIDGET_KIT.md si no las conoces. Notas del primer autor: ${author?.notes ?? '(sin notas)'}.

Tres revisores independientes han revisado la lección. Sus hallazgos:

${findings}

Tu tarea:
1. Evalúa cada hallazgo con criterio: aplica los válidos (todos los críticos e importantes que sean correctos, y los menores que mejoren la lección). Si alguno es incorrecto, no lo apliques y explica por qué en rejected.
2. Solo puedes modificar ${f.mdx} y los ficheros de ${f.widgets}.
3. Ejecuta node scripts/qa/check-lesson.mjs ${l.id} (con --local si hay celdas runtime=local) hasta 0 errores y revisa de nuevo las capturas de lo que hayas cambiado.
4. Si queda impecable, cambia el frontmatter a status: completa; si queda algo pendiente, deja status: revision y explícalo en notes.

Devuelve el resumen estructurado.`
}

const results = await pipeline(
  lessons,
  (l) => agent(authorPrompt(l), { label: `autor:${l.id}`, phase: 'Autoría', schema: AUTHOR }),
  (author, l) =>
    parallel(LENSES.map((lens) => () => agent(reviewPrompt(lens, l), { label: `rev-${lens.key}:${l.id}`, phase: 'Revisión', schema: REVIEW, effort: lens.effort }))).then((reviews) => ({ author, reviews })),
  ({ author, reviews }, l) =>
    agent(fixPrompt(l, author, reviews), { label: `fix:${l.id}`, phase: 'Corrección', schema: FIX }).then((fix) => ({
      lesson: l.id,
      author,
      reviewCounts: reviews.map((r, i) => ({ lens: LENSES[i].key, n: r?.findings?.length ?? null, critical: r?.findings?.filter((x) => x.severity === 'critico').length ?? null })),
      fix,
    })),
)
return results
