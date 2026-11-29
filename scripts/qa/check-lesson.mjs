#!/usr/bin/env node
// Comprobador de una lección: validación del MDX, ejecución de celdas, ejercicios de código y capturas.
//
// Uso:
//   node scripts/qa/check-lesson.mjs m02-l09 [--local] [--no-shots] [--no-python] [--base http://localhost:4321]
//
//   --local      ejecuta también las celdas y ejercicios runtime=local (PyTorch/GPU) con el Python de .venv
//   --python     ruta a un Python alternativo para laboratorios con dependencias incompatibles
//   --wsl        distribución WSL para ejecutar las celdas locales (Windows; --python usa ruta Linux)
//   --no-shots   no hace capturas (no necesita el servidor de desarrollo)
//   --no-python  no ejecuta código
//   --show-output imprime la salida (print) de cada celda, para comparar las cifras del texto con lo que calcula
//
// Comprueba también, si el servidor responde, que el HTML renderizado está completo (un widget que lanza una
// excepción en SSR corta la página sin otro aviso). La salida de las celdas se guarda siempre en el informe.
//
// Escribe el informe en .reports/check/<id>.json y sale con código 1 si hay errores.

import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { get as httpGet } from 'node:http';
import { spawnSync } from 'node:child_process';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkMdx from 'remark-mdx';
import remarkMath from 'remark-math';
import { parse as parseYaml } from 'yaml';
import * as acorn from 'acorn';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const lessonId = args.find((a) => /^(m|p)\d{2}-l\d{2}$/.test(a));
const flag = (n) => args.includes(`--${n}`);
const opt = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
if (!lessonId) {
  console.error('Uso: node scripts/qa/check-lesson.mjs <mNN-lNN> [--local] [--no-shots] [--no-python]');
  process.exit(2);
}

const errors = [];
const warnings = [];
const info = [];
const E = (m) => errors.push(m);
const W = (m) => warnings.push(m);

/* ------------------------------------------------------------------ */
/* Temario                                                             */
/* ------------------------------------------------------------------ */

const modDir = join(ROOT, 'src', 'content', 'modules');
const modules = readdirSync(modDir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(modDir, f), 'utf8')));
const allConcepts = new Set(modules.flatMap((m) => m.concepts.map((c) => c.id)));
const allLessons = new Set(modules.flatMap((m) => m.lessons.map((l) => l.id)));
const mod = modules.find((m) => m.lessons.some((l) => l.id === lessonId));
if (!mod) {
  console.error(`No existe la lección ${lessonId} en el temario.`);
  process.exit(2);
}
const spec = mod.lessons.find((l) => l.id === lessonId);
const url = `/${mod.id}-${mod.slug}/${String(spec.order).padStart(2, '0')}-${spec.slug}/`;

/* ------------------------------------------------------------------ */
/* MDX                                                                 */
/* ------------------------------------------------------------------ */

const lessonDir = join(ROOT, 'src', 'content', 'lessons', mod.id);
let mdxPath = null;
let src = '';
if (existsSync(lessonDir)) {
  for (const f of readdirSync(lessonDir).filter((x) => x.endsWith('.mdx'))) {
    const s = readFileSync(join(lessonDir, f), 'utf8');
    if (new RegExp(`^---[\\s\\S]*?lesson:\\s*${lessonId}\\b`).test(s)) {
      mdxPath = join(lessonDir, f);
      src = s;
    }
  }
}
if (!mdxPath) {
  console.error(`No hay MDX para ${lessonId} en ${lessonDir}`);
  process.exit(1);
}
const expectedName = `l${String(spec.order).padStart(2, '0')}-${spec.slug}.mdx`;
if (!mdxPath.endsWith(expectedName)) W(`el fichero debería llamarse ${expectedName}`);

const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(src);
if (!fm) E('falta el frontmatter');
const front = fm ? parseYaml(fm[1]) : {};
if (front.lesson !== lessonId) E(`frontmatter.lesson = ${front.lesson}, esperado ${lessonId}`);
if (!['borrador', 'revision', 'completa'].includes(front.status)) E(`frontmatter.status inválido: ${front.status}`);
const body = fm ? src.slice(fm[0].length) : src;

// guion largo como separador de frases (fuera de bloques de código); el semilargo de rangos y compuestos está permitido
const bodyNoCode = body.replace(/```[\s\S]*?```/g, '');
const dashes = [...bodyNoCode.matchAll(/[^\n]*\u2014[^\n]*/g)].map((m) => m[0].trim().slice(0, 90));
for (const d of dashes.slice(0, 10)) E(`guion largo: «${d}»`);

let tree;
try {
  tree = unified().use(remarkParse).use(remarkMdx).use(remarkMath).parse(body);
} catch (e) {
  E(`el MDX no se puede analizar: ${e.message}`);
}

const items = []; // celdas y ejercicios en orden de documento
const conceptsFound = [];
const refs = [];
const exerciseIds = new Map();
let figures = 0;
let interactiveFigures = 0;
const imports = [];

function evalExpr(source, where) {
  // regla de String.raw: cadenas con barra invertida dentro de {...}
  try {
    const ast = acorn.parseExpressionAt(source, 0, { ecmaVersion: 'latest' });
    const walk = (node, parent) => {
      if (!node || typeof node.type !== 'string') return;
      if (node.type === 'Literal' && typeof node.value === 'string' && node.raw.includes('\\'))
        E(`${where}: cadena con «\\» dentro de {...}; usa String.raw\`...\` (${node.raw.slice(0, 50)})`);
      if (node.type === 'TemplateLiteral') {
        const tagged = parent?.type === 'TaggedTemplateExpression' && parent.tag?.type === 'MemberExpression' && parent.tag.object?.name === 'String' && parent.tag.property?.name === 'raw';
        if (!tagged && node.quasis.some((q) => q.value.raw.includes('\\')))
          E(`${where}: plantilla \`...\` con «\\» sin String.raw (las barras se pierden al compilar)`);
        if (node.expressions.length) E(`${where}: no uses \${...} dentro de plantillas de contenido`);
      }
      for (const [k, v] of Object.entries(node)) {
        if (k === 'loc' || k === 'start' || k === 'end') continue;
        if (Array.isArray(v)) v.forEach((c) => walk(c, node));
        else if (v && typeof v === 'object' && typeof v.type === 'string') walk(v, node);
      }
    };
    walk(ast, null);
  } catch (e) {
    E(`${where}: expresión JS no válida (${e.message})`);
    return undefined;
  }
  try {
    // Astro convierte los imports locales ?url en cadenas. Permite usarlas en
    // enlaces descargables sin ejecutar el módulo importado ni aceptar nombres
    // desconocidos. La existencia del fichero se valida también más abajo.
    const assets = imports.filter((imp) => imp.path.startsWith('@/') && imp.path.endsWith('?url'));
    return new Function(...assets.map((imp) => imp.name), `return (${source});`)(
      ...assets.map((imp) => '/src/' + imp.path.slice(2, -4)),
    );
  } catch (e) {
    E(`${where}: no se puede evaluar la expresión (${e.message})`);
    return undefined;
  }
}

function attrs(node) {
  const out = {};
  for (const a of node.attributes ?? []) {
    if (a.type !== 'mdxJsxAttribute') continue;
    if (a.value === null || a.value === undefined) out[a.name] = true;
    else if (typeof a.value === 'string') out[a.name] = a.value;
    else out[a.name] = evalExpr(a.value.value, `<${node.name} ${a.name}>`);
  }
  return out;
}

function visit(node, inFigure = false) {
  if (!node) return;
  if (node.type === 'mdxjsEsm') {
    for (const m of node.value.matchAll(/import\s+(\w+)\s+from\s+['"]([^'"]+)['"]/g)) imports.push({ name: m[1], path: m[2] });
  }
  if (node.type === 'code' && node.lang === 'python' && /(^|\s)run(\s|$)/.test(node.meta ?? '')) {
    const meta = node.meta ?? '';
    items.push({
      kind: 'cell',
      runtime: /runtime=local/.test(meta) ? 'local' : 'pyodide',
      noTest: /norun-test/.test(meta),
      hidden: /(^|\s)hidden(\s|$)/.test(meta),
      code: node.value,
      line: node.position?.start.line,
    });
  }
  if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
    const a = attrs(node);
    const name = node.name;
    if (name === 'Concept') conceptsFound.push(a.id);
    if (name === 'Ref') refs.push(a.to);
    if (name === 'Figure') {
      figures++;
      if (a.interactive) interactiveFigures++;
    }
    if (['Quiz', 'NumericExercise', 'CodeExercise', 'ProofExercise'].includes(name)) {
      if (!a.id) E(`<${name}> sin id`);
      else if (exerciseIds.has(a.id)) E(`id de ejercicio repetido: ${a.id}`);
      exerciseIds.set(a.id, name);
      checkExercise(name, a);
      if (name === 'CodeExercise') items.push({ kind: 'exercise', id: a.id, runtime: a.runtime === 'local' ? 'local' : 'pyodide', starter: a.starter, tests: a.tests, solution: a.solution });
    }
    if (name === 'Derivation' && (!Array.isArray(a.steps) || !a.steps.length)) E('<Derivation> sin steps');
    const firstChar = name?.[0];
    if (firstChar && firstChar === firstChar.toUpperCase() && !imports.some((i) => i.name === name) && !KNOWN.has(name))
      E(`componente desconocido <${name}> (no está importado ni es de la plataforma)`);
    if (imports.some((i) => i.name === name) && !inFigure) W(`el interactivo <${name}> no está dentro de una <Figure>`);
    if (imports.some((i) => i.name === name) && !(node.attributes ?? []).some((x) => x.name?.startsWith('client:')))
      E(`<${name}> necesita una directiva de hidratación (client:visible)`);
    for (const c of node.children ?? []) visit(c, inFigure || name === 'Figure');
    return;
  }
  for (const c of node.children ?? []) visit(c, inFigure);
}

const KNOWN = new Set([
  'CodeCell', 'Definition', 'Theorem', 'Proof', 'Intuition', 'Warning', 'Example', 'Connection', 'Note', 'MarginNote',
  'Figure', 'KeyIdea', 'Concept', 'Ref', 'Quiz', 'NumericExercise', 'CodeExercise', 'ProofExercise', 'Derivation',
]);

function checkExercise(name, a) {
  const w = `<${name} id="${a.id}">`;
  if (name === 'Quiz') {
    if (!a.question) E(`${w} sin question`);
    if (!Array.isArray(a.options) || a.options.length < 2) E(`${w} options debe tener 2 o más opciones`);
    const ans = Array.isArray(a.answer) ? a.answer : [a.answer];
    if (ans.some((i) => typeof i !== 'number' || i < 0 || i >= (a.options?.length ?? 0))) E(`${w} answer fuera de rango`);
    if (a.optionNotes && a.optionNotes.length !== a.options?.length) E(`${w} optionNotes debe tener tantas entradas como options`);
    if (!a.explanation) W(`${w} sin explanation`);
  }
  if (name === 'NumericExercise') {
    if (typeof a.answer !== 'number' || !Number.isFinite(a.answer)) E(`${w} answer debe ser un número`);
    if (!a.solution) W(`${w} sin solution`);
  }
  if (name === 'CodeExercise') {
    for (const k of ['prompt', 'starter', 'tests', 'solution']) if (typeof a[k] !== 'string' || !a[k].trim()) E(`${w} falta ${k}`);
    if (a.tests && !/def test_/.test(a.tests)) E(`${w} tests no define funciones test_*`);
  }
  if (name === 'ProofExercise') {
    if (!a.statement) E(`${w} sin statement`);
    if (!Array.isArray(a.steps) || !a.steps.length) E(`${w} sin steps`);
    else
      a.steps.forEach((s, i) => {
        if (!Array.isArray(s.options) || s.options.length < 2) E(`${w} paso ${i + 1}: menos de 2 opciones`);
        if (typeof s.answer !== 'number' || s.answer < 0 || s.answer >= (s.options?.length ?? 0)) E(`${w} paso ${i + 1}: answer fuera de rango`);
        if (s.optionNotes && s.optionNotes.length !== s.options.length) E(`${w} paso ${i + 1}: optionNotes de longitud distinta`);
      });
  }
}

if (tree) visit(tree);

// imports de widgets
for (const imp of imports) {
  if (!imp.path.startsWith('@/')) continue;
  const importPath = imp.path.replace(/\?(url|raw)$/, '');
  const base = join(ROOT, 'src', importPath.slice(2));
  if (!['.tsx', '.ts', '.astro', '.jsx', ''].some((ext) => existsSync(base + ext))) E(`import inexistente: ${imp.path}`);
}

// conceptos
for (const c of spec.concepts) {
  const n = conceptsFound.filter((x) => x === c).length;
  if (n === 0) E(`falta <Concept id="${c}"> (concepto del diseño de la lección)`);
  if (n > 1) E(`<Concept id="${c}"> aparece ${n} veces (debe ser una)`);
}
for (const c of conceptsFound) if (!spec.concepts.includes(c)) (allConcepts.has(c) ? W : E)(`<Concept id="${c}"> no pertenece a esta lección`);
for (const r of refs) if (!allConcepts.has(r) && !allLessons.has(r)) E(`<Ref to="${r}"> apunta a un id inexistente`);

// cobertura del diseño
if (interactiveFigures < spec.interactives.length) W(`${interactiveFigures} figuras interactivas para ${spec.interactives.length} interactivos diseñados`);
const exCount = exerciseIds.size;
if (exCount < spec.exercises.length) W(`${exCount} ejercicios para ${spec.exercises.length} diseñados`);
// primero fórmulas y código en línea (pueden contener «<»), después las etiquetas
const words = bodyNoCode
  .replace(/\$\$[\s\S]*?\$\$/g, ' x ')
  .replace(/\$[^$\n]*\$/g, ' x ')
  .replace(/`[^`\n]*`/g, ' x ')
  .replace(/<\/?[A-Za-z][^>]*>/g, ' ')
  .split(/\s+/)
  .filter(Boolean).length;
if (words < 2500) W(`texto corto: ~${words} palabras (orientativo: 3000 a 6000)`);
info.push(`~${words} palabras, ${figures} figuras (${interactiveFigures} interactivas), ${items.filter((i) => i.kind === 'cell').length} celdas, ${exCount} ejercicios, ${conceptsFound.length} conceptos marcados`);

/* ------------------------------------------------------------------ */
/* Python                                                              */
/* ------------------------------------------------------------------ */

const outDir = join(ROOT, '.reports', 'check', lessonId);
mkdirSync(outDir, { recursive: true });
let python = null;
if (!flag('no-python')) {
  const wslDistro = opt('wsl', null);
  const py = opt('python', wslDistro ? 'python3' : process.platform === 'win32' ? join(ROOT, '.venv', 'Scripts', 'python.exe') : join(ROOT, '.venv', 'bin', 'python'));
  const runLocal = flag('local');
  // Cada runtime tiene su propia sesión, como en el navegador: lo de Pyodide se ejecuta en Pyodide real
  // (sin BLAS, un hilo, reloj grueso) y lo local en el Python del laboratorio.
  const base = items.filter((it) => (it.kind === 'cell' ? !it.noTest : true));
  const planPyodide = base.map((it) => ({ ...it, skip: it.runtime !== 'pyodide' }));
  const plan = base.map((it) => ({ ...it, skip: it.runtime !== 'local' || !runLocal }));
  writeFileSync(join(outDir, 'plan.json'), JSON.stringify(plan));
  writeFileSync(join(outDir, 'plan-pyodide.json'), JSON.stringify(planPyodide));
  const runner = `
import json, sys, time, traceback, os, io, contextlib, linecache, types
os.environ["MPLBACKEND"] = "Agg"
plan = json.load(open(sys.argv[1], encoding="utf-8"))
# como en Jupyter: las celdas viven en un módulo __main__ registrado (pickle) y su fuente en linecache (inspect)
main = types.ModuleType("__main__")
runner_main = sys.modules["__main__"]
sys.modules["__main__"] = main
ns = main.__dict__
ns["display"] = lambda *a, **k: None
counter = [0]
def register(src, base):
    counter[0] += 1
    fn = f"{base[:-1]}-{counter[0]}>"
    linecache.cache[fn] = (len(src), None, src.splitlines(True), fn)
    return fn
def exercise_env():
    m = types.ModuleType("__main__")
    m.__dict__.update(ns)
    sys.modules["__main__"] = m
    return m.__dict__
res = []
def run_tests(env):
    out = []
    for name, fn in list(env.items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn(); out.append((name, True, ""))
            except BaseException as e:
                out.append((name, False, f"{type(e).__name__}: {e}"))
    return out
for i, it in enumerate(plan):
    if it.get("skip"):
        res.append({"i": i, "kind": it["kind"], "skipped": True}); continue
    t0 = time.time()
    if it["kind"] == "cell":
        buf = io.StringIO()
        try:
            with contextlib.redirect_stdout(buf):
                exec(compile(it["code"], register(it["code"], f"<celda {i} línea {it.get('line')}>"), "exec"), ns)
            res.append({"i": i, "kind": "cell", "ok": True, "secs": round(time.time() - t0, 2), "line": it.get("line"), "out": buf.getvalue()[-3000:]})
        except BaseException:
            res.append({"i": i, "kind": "cell", "ok": False, "line": it.get("line"), "out": buf.getvalue()[-3000:], "error": traceback.format_exc(limit=3)[-1500:]})
        try:
            import matplotlib.pyplot as plt; plt.close("all")
        except Exception:
            pass
    else:
        r = {"i": i, "kind": "exercise", "id": it["id"]}
        for label, code in (("solution", it.get("solution") or ""), ("starter", it.get("starter") or "")):
            env = exercise_env()
            try:
                with contextlib.redirect_stdout(io.StringIO()):
                    exec(compile(code, register(code, f"<{label}>"), "exec"), env)
                    t_src = it.get("tests") or ""
                    exec(compile(t_src, register(t_src, "<tests>"), "exec"), env)
                    tests = run_tests(env)
            except BaseException as e:
                tests = [("ejecución", False, f"{type(e).__name__}: {e}")]
            finally:
                sys.modules["__main__"] = main
            r[label] = {"passed": sum(1 for t in tests if t[1]), "total": len(tests), "fails": [t for t in tests if not t[1]][:4]}
        r["secs"] = round(time.time() - t0, 2)
        res.append(r)
sys.modules["__main__"] = runner_main
print(json.dumps(res))
`;
  writeFileSync(join(outDir, 'runner.py'), runner);
  const parseOut = (r, who) => {
    if (r.status !== 0) {
      E(`el ejecutor de ${who} falló: ${(r.stderr || r.stdout || '').slice(-800)}`);
      return [];
    }
    try {
      return JSON.parse(r.stdout.trim().split('\n').pop());
    } catch {
      E(`salida del ejecutor de ${who} no válida: ${r.stdout.slice(-400)}`);
      return [];
    }
  };
  const merged = base.map((_, i) => ({ i, skipped: true }));
  if (planPyodide.some((x) => !x.skip)) {
    const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'qa', 'pyodide-runner.mjs'), join(outDir, 'plan-pyodide.json')], { cwd: ROOT, encoding: 'utf8', maxBuffer: Infinity });
    for (const x of parseOut(r, 'Pyodide')) if (!x.skipped) merged[x.i] = { ...x, runtime: 'Pyodide' };
  }
  if (plan.some((x) => !x.skip)) {
    if (!wslDistro && !existsSync(py)) W('no existe .venv: no se ejecutan las celdas runtime=local');
    else {
      const wslPath = (path) => path.replace(/^([A-Za-z]):[\\/]/, (_, drive) => `/mnt/${drive.toLowerCase()}/`).replaceAll('\\', '/');
      const executable = wslDistro ? 'wsl.exe' : py;
      const localArgs = wslDistro
        ? ['--distribution', wslDistro, '--cd', wslPath(outDir), '--', py, wslPath(join(outDir, 'runner.py')), wslPath(join(outDir, 'plan.json'))]
        : [join(outDir, 'runner.py'), join(outDir, 'plan.json')];
      if (wslDistro) info.push(`Python local mediante WSL ${wslDistro}: ${py}`);
      const r = spawnSync(executable, localArgs, { cwd: outDir, encoding: 'utf8', maxBuffer: Infinity });
      for (const x of parseOut(r, 'Python local')) if (!x.skipped) merged[x.i] = { ...x, runtime: 'local' };
    }
  }
  python = merged;
  {
    for (const x of python ?? []) {
      if (x.skipped) continue;
      if (x.kind === 'cell' && !x.ok) E(`celda ${x.i} (línea ${x.line}, ${x.runtime}) falla:\n${x.error}`);
      if (x.kind === 'cell' && x.ok && x.runtime === 'Pyodide' && x.secs > 5) W(`celda ${x.i} (línea ${x.line}) tarda ${x.secs}s en Pyodide (objetivo: menos de 5 s)`);
      if (x.kind === 'exercise') {
        if (x.solution.total === 0) E(`ejercicio ${x.id}: los tests no definen ninguna función test_*`);
        else if (x.solution.passed !== x.solution.total) E(`ejercicio ${x.id}: la solución no pasa los tests: ${JSON.stringify(x.solution.fails)}`);
        if (x.starter.total > 0 && x.starter.passed === x.starter.total) E(`ejercicio ${x.id}: el código inicial ya pasa todos los tests`);
      }
    }
    const skipped = (python ?? []).filter((x) => x.skipped).length;
    if (skipped) info.push(`${skipped} elementos runtime=local no ejecutados (usa --local)`);
    if (flag('show-output'))
      for (const x of python ?? []) if (x.kind === 'cell' && x.out?.trim()) info.push(`salida de la celda ${x.i} (línea ${x.line}, ${x.runtime}):\n${x.out.trimEnd()}`);
  }
}

/* ------------------------------------------------------------------ */
/* Renderizado: un widget que lanza en SSR corta el HTML en silencio   */
/* ------------------------------------------------------------------ */

{
  const base = opt('base', 'http://localhost:4321');
  let html = null;
  try {
    // http.get sin keep-alive: con fetch, process.exit con un socket abierto aborta Node en Windows (libuv)
    const res = await new Promise((resolve, reject) => {
      const req = httpGet(base + url, { agent: false, timeout: 180_000 }, (r) => {
        let body = '';
        r.setEncoding('utf8');
        r.on('data', (d) => (body += d));
        r.on('end', () => resolve({ status: r.statusCode, body }));
      });
      req.on('timeout', () => req.destroy(new Error('timeout')));
      req.on('error', reject);
    });
    html = res.status === 200 ? res.body : null;
    if (res.status !== 200) E(`la página respondió ${res.status} al pedir el HTML`);
  } catch {
    (flag('no-shots') ? (m) => info.push(m) : E)(`no se pudo pedir el HTML a ${base} (¿está el servidor en marcha?): sin comprobación de renderizado`);
  }
  if (html) {
    const rendered = (html.match(/<figure[\s>]/g) ?? []).length;
    if (!/<\/html>\s*$/.test(html)) E('el HTML está cortado (no termina en </html>): probablemente un widget lanza una excepción en SSR; mira .reports/dev.log');
    if (!html.includes('lesson-prose')) E('la página no tiene el cuerpo de la lección (.lesson-prose)');
    if (rendered < figures) E(`el HTML tiene ${rendered} <figure> para ${figures} <Figure> del MDX: algún widget falla al renderizar; mira .reports/dev.log`);
  }
}

/* ------------------------------------------------------------------ */
/* Capturas                                                            */
/* ------------------------------------------------------------------ */

let shots = null;
if (!flag('no-shots')) {
  const base = opt('base', 'http://localhost:4321');
  const shotArgs = (extra) => ['scripts/qa/shot.mjs', url.slice(1), '--full', '--base', base, '--out', '.reports/shots', ...extra];
  const runs = [
    ['--theme', 'both', '--width', '1440'],
    ['--theme', 'dark', '--width', '390', '--height', '844'],
  ];
  shots = [];
  for (const extra of runs) {
    const r = spawnSync(process.execPath, shotArgs(extra), { cwd: ROOT, encoding: 'utf8', timeout: 5 * 60 * 1000, maxBuffer: Infinity });
    try {
      shots.push(...JSON.parse(r.stdout));
    } catch {
      E(`la captura falló (¿está el servidor en marcha en ${base}?): ${(r.stderr || r.stdout || '').slice(-400)}`);
    }
  }
  for (const s of shots) {
    const tag = `${s.theme} ${s.file}`;
    if (s.status !== 200) E(`la página respondió ${s.status} (${tag})`);
    for (const k of s.katexErrors) E(`KaTeX: ${k} (${tag})`);
    for (const b of s.brokenRefs) E(`${b} (${tag})`);
    for (const c of s.consoleErrors) if (/^error/.test(c)) E(`consola: ${c} (${tag})`);
    for (const p of s.pageErrors) E(`error de página: ${p} (${tag})`);
    for (const f of s.failedRequests) if (!/pyodide-lock\.json/.test(f)) W(`petición fallida: ${f}`);
    if (s.overflowX) E(`desbordamiento horizontal (${tag})`);
    if (s.viteOverlay) W(`aviso de compilación de Vite durante la captura (puede ser de otra lección en edición): ${s.viteOverlay} (${tag})`);
  }
  info.push(`capturas: ${shots.map((s) => s.file).join(', ')}`);
}

/* ------------------------------------------------------------------ */

const report = { lesson: lessonId, url, mdx: mdxPath, errors, warnings, info, python, shots };
writeFileSync(join(ROOT, '.reports', 'check', `${lessonId}.json`), JSON.stringify(report, null, 2));
for (const i of info) console.log(`INFO   ${i}`);
for (const w of warnings) console.log(`AVISO  ${w}`);
for (const e of errors) console.log(`ERROR  ${e}`);
console.log(`\n${lessonId} (${url}): ${errors.length} errores, ${warnings.length} avisos.`);
process.exit(errors.length ? 1 : 0);
