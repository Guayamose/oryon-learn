import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Segmented, Button, Readout, Callout, RichText, rng, useWidth } from '@/widgets/kit';

/*
  Interactivo 3 de m01-l02: depurador de especificaciones contra un adversario.
  Pregunta: ¿cuándo una postcondición especifica de verdad lo que queremos?
  El lector elige las cláusulas de la postcondición (para ordenar o para la búsqueda binaria). Un adversario dispone de
  una colección de programas, unos correctos y otros absurdos o con fallos, y los prueba contra la especificación en
  una batería de entradas aleatorias. Si un programa incorrecto cumple la especificación en todas, el adversario gana:
  la especificación es débil. Si un programa correcto la incumple, es demasiado fuerte. El objetivo es la
  especificación que acepta exactamente los programas correctos.
*/

type Task = 'sort' | 'search';
type Arr = number[];

interface Clause<I, O> {
  id: string;
  name: string;
  tex: string;
  holds: (inp: I, out: O) => boolean;
  /** cláusula que no forma parte de la intención (demasiado fuerte) */
  extra?: boolean;
}

interface Impl<I, O> {
  id: string;
  name: string;
  code: string;
  run: (inp: I) => O;
}

const count = (v: number, xs: Arr) => xs.filter((y) => y === v).length;
const sortedCopy = (a: Arr) => [...a].sort((p, q) => p - q);
const eqArr = (p: Arr, q: Arr) => p.length === q.length && p.every((v, i) => v === q[i]);
const fmtArr = (a: Arr) => `[${a.join(', ')}]`;

/* ------------------------------ ordenar ------------------------------ */

const SORT_CLAUSES: Clause<Arr, Arr>[] = [
  { id: 'ord', name: 'b está ordenada', tex: String.raw`\forall i\,(0 \le i < \abs{b} - 1 \to b[i] \le b[i+1])`, holds: (_a, b) => b.every((v, i) => i === b.length - 1 || v <= b[i + 1]) },
  { id: 'len', name: 'misma longitud', tex: String.raw`\abs{b} = \abs{a}`, holds: (a, b) => a.length === b.length },
  { id: 'sub', name: 'todo valor de b está en a', tex: String.raw`\forall i\,(0 \le i < \abs{b} \to \exists j\,(0 \le j < \abs{a} \land b[i] = a[j]))`, holds: (a, b) => b.every((v) => a.includes(v)) },
  { id: 'sup', name: 'todo valor de a está en b', tex: String.raw`\forall j\,(0 \le j < \abs{a} \to \exists i\,(0 \le i < \abs{b} \land a[j] = b[i]))`, holds: (a, b) => a.every((v) => b.includes(v)) },
  { id: 'perm', name: 'mismas apariciones de cada valor', tex: String.raw`\forall v\,\big(\#(v, b) = \#(v, a)\big)`, holds: (a, b) => [...a, ...b].every((v) => count(v, a) === count(v, b)) },
  { id: 'strict', name: 'b es estrictamente creciente', tex: String.raw`\forall i\,(0 \le i < \abs{b} - 1 \to b[i] < b[i+1])`, holds: (_a, b) => b.every((v, i) => i === b.length - 1 || v < b[i + 1]), extra: true },
];

const SORT_IMPLS: Impl<Arr, Arr>[] = [
  { id: 'ref', name: 'Ordenación correcta', code: 'return sorted(a)', run: sortedCopy },
  { id: 'vacia', name: 'La lista vacía', code: 'return []', run: () => [] },
  { id: 'ceros', name: 'Ceros', code: 'return [0] * len(a)', run: (a) => a.map(() => 0) },
  { id: 'min', name: 'Repetir el mínimo', code: 'return [min(a)] * len(a) if a else []', run: (a) => (a.length ? a.map(() => Math.min(...a)) : []) },
  { id: 'set', name: 'Quitar duplicados', code: 'return sorted(set(a))', run: (a) => sortedCopy([...new Set(a)]) },
  {
    id: 'relleno',
    name: 'Quitar duplicados y rellenar',
    code: 's = sorted(set(a))\nreturn s + s[-1:] * (len(a) - len(s))',
    run: (a) => {
      const s = sortedCopy([...new Set(a)]);
      return s.length ? [...s, ...Array(a.length - s.length).fill(s[s.length - 1])] : [];
    },
  },
  { id: 'id', name: 'Devolver la entrada', code: 'return a', run: (a) => [...a] },
  {
    id: 'burbuja',
    name: 'Burbuja con una pasada de menos',
    code: 'b = list(a)\nfor k in range(len(b) - 2):\n    for i in range(len(b) - 1 - k):\n        if b[i] > b[i+1]: b[i], b[i+1] = b[i+1], b[i]\nreturn b',
    run: (a) => {
      const b = [...a];
      for (let k = 0; k < b.length - 2; k++)
        for (let i = 0; i < b.length - 1 - k; i++)
          if (b[i] > b[i + 1]) [b[i], b[i + 1]] = [b[i + 1], b[i]];
      return b;
    },
  },
];

const sortCorrect = (a: Arr, b: Arr) => eqArr(b, sortedCopy(a));

/* --------------------------- búsqueda binaria --------------------------- */

type SIn = { a: Arr; x: number };
/** a[r] con la semántica de Python: índices negativos desde el final; fuera de rango, error (la cláusula no se cumple) */
const pyGet = (a: Arr, r: number): number | undefined => (r >= 0 ? (r < a.length ? a[r] : undefined) : r >= -a.length ? a[a.length + r] : undefined);

const SEARCH_CLAUSES: Clause<SIn, number>[] = [
  { id: 'found', name: 'si r ≠ −1, a[r] es x', tex: String.raw`r \neq -1 \to a[r] = x`, holds: ({ a, x }, r) => r === -1 || pyGet(a, r) === x },
  { id: 'absent', name: 'si r = −1, x no está', tex: String.raw`r = -1 \to \forall i\,(0 \le i < n \to a[i] \neq x)`, holds: ({ a, x }, r) => r !== -1 || !a.includes(x) },
  { id: 'range', name: 'r es −1 o un índice válido', tex: String.raw`r = -1 \lor 0 \le r < n`, holds: ({ a }, r) => r === -1 || (r >= 0 && r < a.length) },
  { id: 'always', name: 'a[r] es x, sin condición', tex: String.raw`a[r] = x`, holds: ({ a, x }, r) => pyGet(a, r) === x, extra: true },
  { id: 'first', name: 'r es la primera aparición', tex: String.raw`r \neq -1 \to \forall i\,(0 \le i < r \to a[i] \neq x)`, holds: ({ a, x }, r) => r === -1 || a.slice(0, Math.max(0, r)).every((v) => v !== x), extra: true },
];

const binary = ({ a, x }: SIn) => {
  let lo = 0;
  let hi = a.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] === x) return mid;
    if (a[mid] < x) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
};

const SEARCH_IMPLS: Impl<SIn, number>[] = [
  { id: 'bin', name: 'Búsqueda binaria correcta', code: 'lo, hi = 0, len(a) - 1\nwhile lo <= hi:\n    mid = (lo + hi) // 2\n    if a[mid] == x: return mid\n    if a[mid] < x: lo = mid + 1\n    else: hi = mid - 1\nreturn -1', run: binary },
  { id: 'lineal', name: 'Búsqueda lineal (correcta, pero O(n))', code: 'for i, v in enumerate(a):\n    if v == x: return i\nreturn -1', run: ({ a, x }) => a.indexOf(x) },
  { id: 'menos1', name: 'Rendirse siempre', code: 'return -1', run: () => -1 },
  { id: 'cero', name: 'Devolver 0', code: 'return 0', run: () => 0 },
  {
    id: 'negativo',
    name: 'Índice negativo equivalente',
    code: 'i = busqueda_binaria(a, x)\nreturn i - len(a) if 0 <= i < len(a) - 1 else i',
    run: (inp) => {
      const i = binary(inp);
      return i >= 0 && i < inp.a.length - 1 ? i - inp.a.length : i;
    },
  },
  { id: 'n', name: 'Devolver len(a) si no está', code: 'i = busqueda_binaria(a, x)\nreturn len(a) if i == -1 else i', run: (inp) => { const i = binary(inp); return i === -1 ? inp.a.length : i; } },
  {
    id: 'lt',
    name: 'Binaria con while lo < hi',
    code: 'lo, hi = 0, len(a) - 1\nwhile lo < hi:\n    mid = (lo + hi) // 2\n    if a[mid] == x: return mid\n    if a[mid] < x: lo = mid + 1\n    else: hi = mid - 1\nreturn -1',
    run: ({ a, x }) => {
      let lo = 0;
      let hi = a.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (a[mid] === x) return mid;
        if (a[mid] < x) lo = mid + 1;
        else hi = mid - 1;
      }
      return -1;
    },
  },
];

const searchCorrect = ({ a, x }: SIn, r: number) => (a.includes(x) ? r >= 0 && r < a.length && a[r] === x : r === -1);

/* ------------------------------ entradas ------------------------------ */

function sortInputs(seed: number): Arr[] {
  const R = rng(seed);
  const out: Arr[] = [[], [2], [1, 1], [2, 1], [3, 1, 3], [0, 0, 0], [1, 2, 3]];
  for (let k = 0; k < 400; k++) {
    const n = R.int(0, 7);
    out.push(Array.from({ length: n }, () => R.int(0, 4)));
  }
  return out;
}

function searchInputs(seed: number): SIn[] {
  const R = rng(seed + 1);
  const out: SIn[] = [{ a: [], x: 1 }, { a: [3], x: 3 }, { a: [3], x: 1 }, { a: [1, 2, 2, 2, 5], x: 2 }, { a: [1, 3], x: 3 }];
  for (let k = 0; k < 400; k++) {
    const n = R.int(0, 8);
    const a = sortedCopy(Array.from({ length: n }, () => R.int(0, 6)));
    out.push({ a, x: R.int(-1, 7) });
  }
  return out;
}

/* ------------------------------ evaluación ------------------------------ */

interface Verdict {
  id: string;
  name: string;
  code: string;
  correct: boolean;
  accepted: boolean;
  /** primera entrada que incumple la especificación */
  violation?: { inp: string; out: string; clause: string };
  /** primera entrada en la que el programa es incorrecto */
  wrongOn?: { inp: string; out: string; expected: string };
}

function judge<I, O>(impls: Impl<I, O>[], clauses: Clause<I, O>[], chosen: Set<string>, inputs: I[], isCorrect: (i: I, o: O) => boolean, showIn: (i: I) => string, showOut: (o: O) => string, expected: (i: I) => string): Verdict[] {
  const active = clauses.filter((c) => chosen.has(c.id));
  return impls.map((im) => {
    const v: Verdict = { id: im.id, name: im.name, code: im.code, correct: true, accepted: true };
    for (const inp of inputs) {
      const out = im.run(inp);
      if (v.correct && !isCorrect(inp, out)) {
        v.correct = false;
        v.wrongOn = { inp: showIn(inp), out: showOut(out), expected: expected(inp) };
      }
      if (v.accepted) {
        const bad = active.find((c) => !c.holds(inp, out));
        if (bad) {
          v.accepted = false;
          v.violation = { inp: showIn(inp), out: showOut(out), clause: bad.name };
        }
      }
    }
    return v;
  });
}

const card = (on: boolean, extra?: boolean): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: '22px minmax(0, 1fr)',
  gap: '0.1rem 0.5rem',
  alignItems: 'start',
  textAlign: 'left',
  padding: '0.45rem 0.6rem',
  borderRadius: 8,
  border: `1.5px solid ${on ? 'var(--accent)' : 'var(--line)'}`,
  background: on ? 'var(--accent-softer)' : 'var(--surface)',
  color: 'var(--ink)',
  cursor: 'pointer',
  minWidth: 0,
  borderStyle: extra && !on ? 'dashed' : 'solid',
});

const DEFAULTS: Record<Task, string[]> = { sort: ['ord'], search: ['found'] };

export default function SpecDebugger({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [task, setTask] = useState<Task>('sort');
  const [chosen, setChosen] = useState<Record<Task, Set<string>>>({ sort: new Set(DEFAULTS.sort), search: new Set(DEFAULTS.search) });
  const [seed, setSeed] = useState(11);
  const [ref, width] = useWidth<HTMLDivElement>(700);
  const narrow = width < 560;

  const sIn = useMemo(() => sortInputs(seed), [seed]);
  const qIn = useMemo(() => searchInputs(seed), [seed]);
  const cur = chosen[task];
  const clauses = task === 'sort' ? SORT_CLAUSES : SEARCH_CLAUSES;

  const verdicts = useMemo(
    () =>
      task === 'sort'
        ? judge(SORT_IMPLS, SORT_CLAUSES, cur, sIn, sortCorrect, (a) => `a = ${fmtArr(a)}`, fmtArr, (a) => fmtArr(sortedCopy(a)))
        : judge(SEARCH_IMPLS, SEARCH_CLAUSES, cur, qIn, searchCorrect, ({ a, x }) => `a = ${fmtArr(a)}, x = ${x}`, (r) => String(r), ({ a, x }) => (a.includes(x) ? `${en ? "an index of" : "un índice de"} ${x}` : '−1')),
    [task, cur, sIn, qIn, locale],
  );

  const wrongAccepted = verdicts.filter((v) => !v.correct && v.accepted);
  const rightRejected = verdicts.filter((v) => v.correct && !v.accepted);
  const nWrong = verdicts.filter((v) => !v.correct).length;
  const nInputs = task === 'sort' ? sIn.length : qIn.length;

  const toggle = (id: string) =>
    setChosen((c) => {
      const s = new Set(c[task]);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return { ...c, [task]: s };
    });

  const reset = () => {
    setTask('sort');
    setChosen({ sort: new Set(DEFAULTS.sort), search: new Set(DEFAULTS.search) });
    setSeed(11);
  };

  const status = (() => {
    if (cur.size === 0) return { tone: 'warn' as const, text: tr("Sin cláusulas, la postcondición es $\\top$: cualquier programa la cumple.") };
    if (rightRejected.length)
      return { tone: 'warn' as const, text: en ? `Too strong: rejects ${rightRejected.length} correct program${rightRejected.length === 1 ? '' : 's'} (${rightRejected.map((v) => `“${tr(v.name)}”`).join(', ')}). It requires something outside the intention.` : `Demasiado fuerte: rechaza ${rightRejected.length === 1 ? 'un programa correcto' : `${rightRejected.length} programas correctos`} (${rightRejected.map((v) => `«${v.name}»`).join(', ')}). Exige algo que la intención no pide.` };
    if (wrongAccepted.length)
      return { tone: 'warn' as const, text: en ? `The adversary wins: ${wrongAccepted.length} of ${nWrong} incorrect programs satisfy your specification on all ${nInputs} inputs. Strengthen it.` : `El adversario gana: ${wrongAccepted.length} de ${nWrong} programas incorrectos cumplen tu especificación en las ${nInputs} entradas. Refuérzala.` };
    return { tone: 'good' as const, text: en ? `Complete for this suite: rejects all ${nWrong} incorrect programs and accepts the correct ones. ${task === 'sort' && cur.size > 2 ? 'Try removing clauses: which are redundant?' : ''}` : `Especificación completa para esta batería: rechaza los ${nWrong} programas incorrectos y acepta los correctos. ${task === 'sort' && cur.size > 2 ? 'Prueba a quitar cláusulas: ¿cuáles sobran?' : ''}` };
  })();

  const cols = narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)';

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Marca cláusulas de la postcondición hasta que ningún programa incorrecto las cumpla y todos los correctos sí. Las de borde discontinuo no forman parte de la intención.")}
      controls={
        <>
          <Segmented label={tr("Algoritmo")} value={task} options={[{ value: 'sort', label: tr("Ordenar: b = ordenar(a)") }, { value: 'search', label: tr("Buscar: r = buscar(a, x)") }]} onChange={setTask} />
          <Button onClick={() => setSeed((s) => s + 1)}>{""}{tr("Otra batería de entradas")}{""}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Cláusulas activas")} value={String(cur.size)} />
          <Readout label={tr("Entradas probadas")} value={String(nInputs)} />
          <Readout label={tr("Incorrectos aceptados")} value={`${wrongAccepted.length} ${en ? "of" : "de"} ${nWrong}`} emphasis={wrongAccepted.length > 0} />
          <Readout label={tr("Correctos rechazados")} value={String(rightRejected.length)} emphasis={rightRejected.length > 0} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.75rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.35rem' }}>
          <RichText
            text={
              task === 'sort'
                ? tr("Postcondición de $b = \\operatorname{ordenar}(a)$: conjunción de las cláusulas marcadas. Índices desde 0; $\\#(v, b)$ es el número de apariciones de $v$ en $b$.")
                : tr("Precondición: $a$ ordenada, $n = \\abs{a}$. Postcondición de $r = \\operatorname{buscar}(a, x)$: conjunción de las cláusulas marcadas, evaluadas con la indexación de Python ($a[-1]$ es el último elemento).")
            }
          />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: cols, gap: '0.4rem', marginBottom: '0.8rem' }}>
          {clauses.map((c) => {
            const on = cur.has(c.id);
            return (
              <button key={c.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(c.id)} style={card(on, c.extra)}>
                <span aria-hidden="true" style={{ width: 18, height: 18, marginTop: 1, borderRadius: 4, border: `1.5px solid ${on ? 'var(--accent)' : 'var(--line-strong)'}`, background: on ? 'var(--accent)' : 'transparent', color: 'var(--on-accent)', font: '700 12px/16px var(--font-sans)', textAlign: 'center' }}>
                  {on ? '✓' : ''}
                </span>
                <span style={{ font: '600 0.82rem var(--font-sans)', minWidth: 0 }}>{tr(c.name)}</span>
                <span />
                <span style={{ fontSize: '0.86rem', overflowX: 'auto', minWidth: 0, paddingBottom: 2 }}>
                  <RichText text={`$${c.tex}$`} />
                </span>
              </button>
            );
          })}
        </div>
        <div style={{ font: '600 0.75rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.35rem' }}>{""}{tr("Programas del adversario")}{""}</div>
        <div style={{ display: 'grid', gridTemplateColumns: cols, gap: '0.4rem' }}>
          {verdicts.map((v) => {
            const bad = !v.correct && v.accepted;
            const tooStrong = v.correct && !v.accepted;
            const tone = bad || tooStrong ? 'var(--danger-ink)' : 'var(--success-ink)';
            const badge = v.correct ? (v.accepted ? tr("correcto · aceptado") : tr("correcto · rechazado")) : v.accepted ? tr("incorrecto · ACEPTADO") : tr("incorrecto · rechazado");
            return (
              <div key={v.id} style={{ minWidth: 0, padding: '0.5rem 0.6rem', borderRadius: 8, border: `1.5px solid ${bad || tooStrong ? 'var(--danger-ink)' : 'var(--line)'}`, background: bad || tooStrong ? 'color-mix(in srgb, var(--viz-8) 8%, var(--surface))' : 'var(--surface)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'baseline' }}>
                  <span style={{ font: '650 0.84rem var(--font-sans)', color: 'var(--ink)' }}>{tr(v.name)}</span>
                  <span style={{ font: '650 0.72rem var(--font-sans)', color: tone, textTransform: 'uppercase', letterSpacing: '0.03em' }}>{badge}</span>
                </div>
                <pre style={{ margin: '0.3rem 0', padding: '0.3rem 0.45rem', borderRadius: 6, background: 'var(--surface-2)', font: '0.74rem/1.35 var(--font-mono)', color: 'var(--ink)', whiteSpace: 'pre', overflowX: 'auto', minWidth: 0, maxWidth: '100%', fontVariantLigatures: 'none' }}>{v.code}</pre>
                <div style={{ font: '0.78rem/1.4 var(--font-sans)', color: 'var(--ink-2)' }}>
                  {v.accepted ? (
                    v.correct ? (
                      <span>{""}{tr("Cumple la especificación en todas las entradas.")}{""}</span>
                    ) : (
                      <span>
                        {""}{tr("Cumple la especificación, pero con")}{" "}<code>{v.wrongOn!.inp}</code> {""}{tr("devuelve")}{" "}<code>{v.wrongOn!.out}</code> {""}{tr("en lugar de")}{" "}<code>{v.wrongOn!.expected}</code>.
                      </span>
                    )
                  ) : (
                    <span>
                      {""}{tr("Con")}{" "}<code>{v.violation!.inp}</code> {""}{tr("devuelve")}{" "}<code>{v.violation!.out}</code>{""}{tr(": falla «")}{""}{tr(v.violation!.clause)}».
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Widget>
  );
}
