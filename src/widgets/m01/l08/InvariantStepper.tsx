import { useEffect, useMemo, useRef, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Select, Slider, Button, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useNarrow, r2 } from '@/widgets/kit';
import { BS_ARRAY, traceLowerBound, bsInvariant, flagArray, traceFlag, flagInvariant, type BsBug, type FlagBug, type Status } from './lib';

/*
  Interactivo 1 de m01-l08: el invariante pintado sobre el array.
  Pregunta: ¿qué afirma exactamente un invariante de bucle y en qué paso deja de cumplirse cuando el código tiene un error?
  El lector ejecuta paso a paso la búsqueda binaria de cota inferior o la partición de la bandera holandesa. El array se
  colorea por las regiones que afirma el invariante (menores, desconocidos, iguales, mayores) y cada cláusula se evalúa
  en el estado actual; las celdas que contradicen su región se marcan. Puede inyectar un error (un «− 1» de más, un
  «+ 1» de menos, una guarda con ≤) y ver el paso exacto en que el invariante se rompe o la variante deja de bajar.
*/

type Algo = 'bs' | 'flag';
const LESS = 'var(--viz-1)';
const MORE = 'var(--viz-2)';
const EQ = 'var(--viz-3)';
const BAD = 'var(--viz-8)';

const BS_BUGS: { value: BsBug; label: string }[] = [
  { value: 'ok', label: 'Correcta' },
  { value: 'hi', label: 'Error: hi = mid − 1' },
  { value: 'lo', label: 'Error: lo = mid' },
  { value: 'guard', label: 'Error: guarda lo ≤ hi' },
];
const FLAG_BUGS: { value: FlagBug; label: string }[] = [
  { value: 'ok', label: 'Correcta' },
  { value: 'skip', label: 'Error: i += 1 de más' },
  { value: 'guard', label: 'Error: guarda i ≤ gt' },
];

const BS_CODE = ['lo, hi = 0, len(a)', 'while lo < hi:', '    mid = lo + (hi - lo) // 2', '    if a[mid] < x: lo = mid + 1', '    else:          hi = mid', 'return lo'];
const FLAG_CODE = [
  'lt, i, gt = 0, 0, len(a)',
  'while i < gt:',
  '    if a[i] < p:',
  '        a[lt], a[i] = a[i], a[lt]',
  '        lt += 1; i += 1',
  '    elif a[i] > p:',
  '        gt -= 1',
  '        a[i], a[gt] = a[gt], a[i]',
  '    else: i += 1',
];

function codeFor(algo: Algo, bug: string): string[] {
  if (algo === 'bs') {
    const c = [...BS_CODE];
    if (bug === 'hi') c[4] = '    else:          hi = mid - 1  # error';
    if (bug === 'lo') c[3] = '    if a[mid] < x: lo = mid      # error';
    if (bug === 'guard') c[1] = 'while lo <= hi:      # error';
    return c;
  }
  const c = [...FLAG_CODE];
  if (bug === 'skip') c.splice(8, 0, '        i += 1             # error');
  if (bug === 'guard') c[1] = 'while i <= gt:       # error';
  return c;
}

const Check = ({ ok }: { ok: boolean }) => (
  <span aria-hidden="true" style={{ display: 'inline-block', width: '1.1rem', fontWeight: 700, color: ok ? 'var(--success-ink)' : 'var(--danger-ink)' }}>
    {ok ? '✓' : '✗'}
  </span>
);

export default function InvariantStepper({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const translateNote = (s: string) => !en ? s : s
    .replace('Inicio:', 'Start:').replace('Todo el array es desconocido y el invariante se cumple trivialmente.', 'The entire array is unknown and the invariant holds trivially.')
    .replace('Todo está por clasificar.', 'Everything remains to be classified.')
    .replace('y la guarda', 'and the guard').replace('sigue siendo cierta', 'still holds').replace('está fuera del array', 'is outside the array')
    .replace('todo lo que hay hasta mid es menor que x, así que', 'everything up to mid is less than x, so')
    .replace('desde mid todo es ≥ x, así que', 'everything from mid onward is ≥ x, so')
    .replace('Pero lo y hi no han cambiado: la variante', 'But lo and hi have not changed: the variant')
    .replace('no decrece y el bucle no termina', 'does not decrease and the loop does not terminate')
    .replace('La guarda es falsa: el bucle termina y devuelve', 'The guard is false: the loop terminates and returns')
    .replace('La guarda es falsa: el bucle termina', 'The guard is false: the loop terminates')
    .replace('y se intercambia con', 'and is swapped with').replace('se intercambia con', 'is swapped with').replace('y avanzan lt e i', 'and lt and i advance')
    .replace('gt baja a', 'gt decreases to')
    .replace('además, por error, i avanza sin mirar lo que ha llegado', 'in addition, i incorrectly advances without inspecting the incoming value')
    .replace('i no avanza, porque lo que llega no se ha mirado', 'i does not advance, because the incoming value has not been inspected')
    .replace('ya está en su sitio, i avanza', 'is already in place, so i advances');
  const [algo, setAlgo] = useState<Algo>('bs');
  const [bsBug, setBsBug] = useState<BsBug>('ok');
  const [flagBug, setFlagBug] = useState<FlagBug>('ok');
  const [x, setX] = useState(5);
  const [p, setP] = useState(5);
  const [seed, setSeed] = useState(2);
  const [ref, width] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const flagA = useMemo(() => flagArray(seed), [seed]);
  const bsFrames = useMemo(() => traceLowerBound(BS_ARRAY, x, bsBug), [x, bsBug]);
  const flagFrames = useMemo(() => traceFlag(flagA, p, flagBug), [flagA, p, flagBug]);
  const total = algo === 'bs' ? bsFrames.length : flagFrames.length;
  const stepper = useStepper(total, { interval: 1100 });
  const { setStep, setPlaying } = stepper;
  // al montar se muestra el paso 2, con las tres regiones ya visibles; al cambiar la configuración, el paso 0
  const mounted = useRef(false);
  useEffect(() => {
    setStep(mounted.current ? 0 : 2);
    mounted.current = true;
    setPlaying(false);
  }, [algo, bsBug, flagBug, x, p, seed, setStep, setPlaying]);
  const step = Math.min(stepper.step, total - 1);

  // estado actual y evaluación del invariante
  const n = 12;
  let arr: number[];
  let status: Status;
  let note: string;
  let clauses: { tex: string; ok: boolean }[];
  let bad = new Set<number>();
  let regionOf: (j: number) => 'less' | 'more' | 'eq' | 'unknown';
  let pointers: { name: string; at: number; boundary: boolean }[];
  let probe: number | null;
  let swap: [number, number] | null = null;
  let variant: number;
  let variantHist: number[];
  let variantTex: string;

  if (algo === 'bs') {
    const f = bsFrames[step];
    arr = BS_ARRAY;
    status = f.status;
    note = f.note;
    const inv = bsInvariant(arr, x, f.lo, f.hi);
    clauses = [
      { tex: String.raw`0 \le \mathit{lo} \le \mathit{hi} \le n`, ok: inv.range },
      { tex: String.raw`a_j < x \text{ para todo } j < \mathit{lo}`, ok: !inv.badLeft.length },
      { tex: String.raw`a_j \ge x \text{ para todo } j \ge \mathit{hi}`, ok: !inv.badRight.length },
    ];
    bad = new Set([...inv.badLeft, ...inv.badRight]);
    regionOf = (j) => (j < f.lo ? 'less' : j >= f.hi ? 'more' : 'unknown');
    pointers = [
      { name: 'lo', at: f.lo, boundary: true },
      { name: 'hi', at: f.hi, boundary: true },
    ];
    probe = f.mid;
    variant = f.hi - f.lo;
    variantHist = bsFrames.slice(0, step + 1).map((g) => g.hi - g.lo);
    variantTex = String.raw`\mathit{hi} - \mathit{lo}`;
  } else {
    const f = flagFrames[step];
    arr = f.a;
    status = f.status;
    note = f.note;
    const inv = flagInvariant(arr, p, f.lt, f.i, f.gt);
    clauses = [
      { tex: String.raw`0 \le \mathit{lt} \le i \le \mathit{gt} \le n`, ok: inv.range },
      { tex: String.raw`a_j < p \text{ para } j < \mathit{lt}`, ok: !inv.badLess.length },
      { tex: String.raw`a_j = p \text{ para } \mathit{lt} \le j < i`, ok: !inv.badEq.length },
      { tex: String.raw`a_j > p \text{ para } j \ge \mathit{gt}`, ok: !inv.badGreater.length },
    ];
    bad = new Set([...inv.badLess, ...inv.badEq, ...inv.badGreater]);
    regionOf = (j) => (j < f.lt ? 'less' : j < f.i ? 'eq' : j >= f.gt ? 'more' : 'unknown');
    pointers = [
      { name: 'lt', at: f.lt, boundary: true },
      { name: 'i', at: f.i, boundary: true },
      { name: 'gt', at: f.gt, boundary: true },
    ];
    probe = f.probe;
    swap = f.swap && f.swap[0] !== f.swap[1] ? f.swap : null;
    variant = f.gt - f.i;
    variantHist = flagFrames.slice(0, step + 1).map((g) => g.gt - g.i);
    variantTex = String.raw`\mathit{gt} - i`;
  }
  const invOk = clauses.every((c) => c.ok);
  // primer paso en que el invariante falla (para la lectura)
  const firstBreak = useMemo(() => {
    if (algo === 'bs') {
      const k = bsFrames.findIndex((f) => !bsInvariant(BS_ARRAY, x, f.lo, f.hi).ok);
      return k;
    }
    return flagFrames.findIndex((f) => !flagInvariant(f.a, p, f.lt, f.i, f.gt).ok);
  }, [algo, bsFrames, flagFrames, x, p]);

  // geometría
  const W = Math.max(280, width);
  const pad = 12;
  const cw = r2((W - 2 * pad) / n);
  const cellTop = 46;
  const ch = narrow ? 34 : 40;
  const cx = (j: number) => r2(pad + j * cw);
  const regionColor = (r: string) => (r === 'less' ? LESS : r === 'more' ? MORE : r === 'eq' ? EQ : 'var(--line-strong)');
  const ptrTop = cellTop + ch + 22;
  const H = ptrTop + 46;

  // tramos de región para las llaves superiores
  const spans: { from: number; to: number; r: string }[] = [];
  for (let j = 0; j < n; j++) {
    const r = regionOf(j);
    if (spans.length && spans[spans.length - 1].r === r && spans[spans.length - 1].to === j) spans[spans.length - 1].to = j + 1;
    else spans.push({ from: j, to: j + 1, r });
  }
  const spanLabel = (r: string) => {
    if (algo === 'bs') return r === 'less' ? '< x' : r === 'more' ? '≥ x' : '?';
    return r === 'less' ? '< p' : r === 'more' ? '> p' : r === 'eq' ? '= p' : '?';
  };

  // punteros: si coinciden en la misma frontera, se apilan
  const stacks = new Map<number, string[]>();
  for (const ptr of pointers) stacks.set(ptr.at, [...(stacks.get(ptr.at) ?? []), ptr.name]);

  const expected = algo === 'bs' ? BS_ARRAY.findIndex((v) => v >= x) : -1;
  const lowerBound = expected === -1 ? n : expected;

  let verdict: { tone: 'good' | 'warn' | 'info'; text: string } | null = null;
  if (status === 'stuck')
    verdict = { tone: 'warn', text: `El invariante sigue en pie, pero la variante $${variantTex}$ no ha bajado: el estado se repite y el bucle no termina. Corrección parcial sin corrección total.` };
  else if (status === 'oob') verdict = { tone: 'warn', text: 'La guarda deja entrar al cuerpo con la región desconocida vacía y el código lee fuera del array.' };
  else if (status === 'done') {
    if (invOk && algo === 'bs')
      verdict = { tone: 'good', text: `Sale con $\\mathit{lo} = \\mathit{hi} = ${bsFrames[step].lo}$: el invariante y la guarda falsa dan $a_j < x$ antes y $a_j \\ge x$ desde ahí. Es la cota inferior.` };
    else if (invOk) verdict = { tone: 'good', text: 'Sale con $i = \\mathit{gt}$: la región desconocida está vacía y el invariante dice que el array queda partido en menores, iguales y mayores.' };
    else
      verdict = {
        tone: 'warn',
        text:
          algo === 'bs'
            ? `Termina, pero con el invariante roto desde el paso ${firstBreak}: devuelve ${bsFrames[step].lo} y la respuesta correcta es ${lowerBound}.`
            : `Termina, pero el invariante se rompió en el paso ${firstBreak}: el array no queda bien partido.`,
      };
  } else if (!invOk)
    verdict = {
      tone: 'warn',
      text:
        firstBreak === step
          ? 'Este paso ha roto el invariante: las celdas marcadas contradicen la región que se les atribuye.'
          : `El invariante está roto desde el paso ${firstBreak}: a partir de ahí la demostración ya no garantiza nada sobre el resultado.`,
    };

  if (en) {
    if (status === 'stuck') verdict = { tone: 'warn', text: `The invariant still holds, but the variant $${variantTex}$ has not decreased: the state repeats and the loop does not terminate. Partial correctness without total correctness.` };
    else if (status === 'oob') verdict = { tone: 'warn', text: 'The guard admits the loop body with an empty unknown region, and the code reads outside the array.' };
    else if (status === 'done') {
      if (invOk && algo === 'bs') verdict = { tone: 'good', text: `It exits with $\\mathit{lo} = \\mathit{hi} = ${bsFrames[step].lo}$: the invariant and false guard give $a_j < x$ before that point and $a_j \\ge x$ from there on. This is the lower bound.` };
      else if (invOk) verdict = { tone: 'good', text: 'It exits with $i = \\mathit{gt}$: the unknown region is empty and the invariant says the array is partitioned into smaller, equal and larger values.' };
      else verdict = { tone: 'warn', text: algo === 'bs' ? `It terminates, but the invariant has been broken since step ${firstBreak}: it returns ${bsFrames[step].lo} and the correct answer is ${lowerBound}.` : `It terminates, but the invariant broke at step ${firstBreak}: the array is not correctly partitioned.` };
    } else if (!invOk) verdict = { tone: 'warn', text: firstBreak === step ? 'This step broke the invariant: marked cells contradict their assigned region.' : `The invariant has been broken since step ${firstBreak}: the proof no longer guarantees anything about the result.` };
  }
  const code = codeFor(algo, algo === 'bs' ? bsBug : flagBug);

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setAlgo('bs');
        setBsBug('ok');
        setFlagBug('ok');
        setX(5);
        setP(5);
        setSeed(2);
        stepper.reset();
      }}
      hint={en ? 'Advance step by step. Then choose a faulty version and find the step where a clause breaks or the variant stops decreasing.' : 'Avanza paso a paso. Después elige una versión con error y busca el paso en que se rompe una cláusula o la variante deja de bajar.'}
      controls={
        <>
          <Segmented
            label={en ? 'Algorithm' : 'Algoritmo'}
            value={algo}
            options={[
              { value: 'bs', label: en ? 'Lower bound' : 'Cota inferior' },
              { value: 'flag', label: en ? 'Flag' : 'Bandera' },
            ]}
            onChange={(v) => setAlgo(v as Algo)}
          />
          {algo === 'bs' ? (
            <>
              <Select label={en ? 'Version' : 'Versión'} value={bsBug} options={BS_BUGS.map(o => ({ ...o, label: en ? o.label.replace('Correcta', 'Correct').replace('guarda', 'guard') : o.label }))} onChange={(v) => setBsBug(v)} />
              <Slider label={en ? 'Target value $x$' : 'Valor buscado $x$'} value={x} min={0} max={10} step={1} onChange={setX} format={(v) => String(v)} />
            </>
          ) : (
            <>
              <Select label={en ? 'Version' : 'Versión'} value={flagBug} options={FLAG_BUGS.map(o => ({ ...o, label: en ? o.label.replace('Correcta', 'Correct').replace('guarda', 'guard').replace('de más', 'extra') : o.label }))} onChange={(v) => setFlagBug(v)} />
              <Slider label={en ? 'Pivot $p$' : 'Pivote $p$'} value={p} min={1} max={9} step={1} onChange={setP} format={(v) => String(v)} />
              <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another array' : 'Otro array'}</Button>
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Invariant at this step' : 'Invariante en este paso'} value={invOk ? (en ? 'holds' : 'se cumple') : en ? 'broken' : 'roto'} color={invOk ? 'var(--success-ink)' : 'var(--danger-ink)'} emphasis />
          <Readout label={`$${variantTex}$`} value={(variantHist.length > 5 ? ['…', ...variantHist.slice(-4)] : variantHist).join(' → ')} />
          {algo === 'bs' && <Readout label={en ? 'Correct lower bound' : 'Cota inferior correcta'} value={String(lowerBound)} />}
          {verdict && (
            <Callout tone={verdict.tone}>
              <RichText text={verdict.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Array colored by invariant regions, with loop indices' : 'Array coloreado por las regiones del invariante, con los índices del bucle'} style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
          {/* llaves de región */}
          {spans.map((s, k) => {
            const x0 = cx(s.from) + 2;
            const x1 = cx(s.to) - 2;
            const col = s.r === 'unknown' ? 'var(--ink-3)' : regionColor(s.r);
            return (
              <g key={k}>
                <path d={`M${x0},${cellTop - 8} L${x0},${cellTop - 14} L${x1},${cellTop - 14} L${x1},${cellTop - 8}`} fill="none" stroke={col} strokeWidth={1.5} />
                {x1 - x0 > 22 && (
                  <text x={r2((x0 + x1) / 2)} y={cellTop - 20} textAnchor="middle" fontSize={11} fill="var(--ink-2)" fontWeight={600}>
                    {spanLabel(s.r)}
                  </text>
                )}
              </g>
            );
          })}
          {/* arco del intercambio */}
          {swap && (
            <path
              d={`M${r2(cx(swap[0]) + cw / 2)},${cellTop + ch + 4} Q${r2((cx(swap[0]) + cx(swap[1])) / 2 + cw / 2)},${cellTop + ch + 20} ${r2(cx(swap[1]) + cw / 2)},${cellTop + ch + 4}`}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={1.75}
              strokeDasharray="4 3"
            />
          )}
          {/* celdas */}
          {arr.map((v, j) => {
            const r = regionOf(j);
            const isBad = bad.has(j);
            const col = regionColor(r);
            return (
              <g key={j}>
                <rect
                  x={r2(cx(j) + 1.5)}
                  y={cellTop}
                  width={r2(cw - 3)}
                  height={ch}
                  rx={5}
                  fill={r === 'unknown' ? 'var(--surface-sunken)' : col}
                  fillOpacity={r === 'unknown' ? 1 : 0.22}
                  stroke={isBad ? BAD : j === probe ? 'var(--ink)' : r === 'unknown' ? 'var(--line-strong)' : col}
                  strokeWidth={isBad ? 3 : j === probe ? 2.25 : 1.25}
                />
                <text x={r2(cx(j) + cw / 2)} y={r2(cellTop + ch / 2)} textAnchor="middle" dominantBaseline="central" fontSize={narrow ? 13 : 15} fontWeight={j === probe ? 700 : 500} fill="var(--ink)">
                  {v}
                </text>
                {isBad && (
                  <text x={r2(cx(j) + cw - 5)} y={cellTop + 9} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--danger-ink)">
                    ✗
                  </text>
                )}
                <text x={r2(cx(j) + cw / 2)} y={cellTop + ch + 13} textAnchor="middle" fontSize={10} fill="var(--ink-3)">
                  {j}
                </text>
              </g>
            );
          })}
          {/* punteros en las fronteras */}
          {[...stacks.entries()].map(([at, names]) => {
            const px = cx(Math.min(Math.max(at, 0), n));
            const out = at < 0 || at > n;
            return (
              <g key={at}>
                <line x1={px} x2={px} y1={cellTop - 4} y2={ptrTop} stroke="var(--ink)" strokeWidth={1.5} opacity={0.75} />
                <path d={`M${r2(px - 5)},${ptrTop + 7} L${px},${ptrTop} L${r2(px + 5)},${ptrTop + 7} Z`} fill="var(--ink)" />
                <text x={px} y={ptrTop + 20} textAnchor="middle" fontSize={12} fontWeight={650} fill={out ? 'var(--danger-ink)' : 'var(--ink)'} fontFamily="var(--font-mono)">
                  {names.join(' = ')}
                </text>
              </g>
            );
          })}
          {probe !== null && probe < n && (
            <text x={r2(cx(probe) + cw / 2)} y={ptrTop + 38} textAnchor="middle" fontSize={11} fill="var(--ink-2)" fontFamily="var(--font-mono)">
              {algo === 'bs' ? 'mid' : en ? 'inspected' : 'mirado'}
            </text>
          )}
        </svg>
      </div>
      <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'step' : 'paso'} ${Math.min(s, total - 1)} ${en ? 'of' : 'de'} ${total - 1}`} />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.05fr) minmax(0, 1fr)',
          gap: '0.6rem',
          marginTop: '0.6rem',
        }}
      >
        <pre
          style={{
            margin: 0,
            minWidth: 0,
            overflowX: 'auto',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.74rem',
            lineHeight: 1.5,
            backgroundColor: 'var(--surface-sunken)',
            color: 'var(--ink)',
            borderRadius: 8,
            padding: '0.5rem 0.6rem',
          }}
        >
          {code.map((l, k) => (
            <div key={k} style={{ color: l.includes('# error') ? 'var(--danger-ink)' : 'var(--ink)' }}>
              {l}
            </div>
          ))}
        </pre>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', fontWeight: 650, color: 'var(--ink-2)', marginBottom: '0.2rem' }}>{en ? 'Invariant, clause by clause' : 'Invariante, cláusula a cláusula'}</div>
          {clauses.map((c, k) => (
            <div key={k} style={{ display: 'flex', alignItems: 'baseline', gap: '0.25rem', fontSize: '0.86rem', lineHeight: 1.6 }}>
              <Check ok={c.ok} />
              <RichText text={`$${en ? c.tex.replace(/\\text\{ para \}/g, '\\text{ for }') : c.tex}$`} />
            </div>
          ))}
          <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)', marginTop: '0.35rem', lineHeight: 1.45 }}>{translateNote(note)}</div>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={
            algo === 'bs'
              ? [
                  { label: en ? 'less than $x$' : 'menores que $x$', color: LESS, kind: 'area' },
                  { label: en ? 'greater than or equal to $x$' : 'mayores o iguales que $x$', color: MORE, kind: 'area' },
                  { label: en ? 'contradicts its region' : 'contradice su región', color: BAD, kind: 'line' },
                ]
              : [
                  { label: en ? 'less than $p$' : 'menores que $p$', color: LESS, kind: 'area' },
                  { label: en ? 'equal to $p$' : 'iguales a $p$', color: EQ, kind: 'area' },
                  { label: en ? 'greater than $p$' : 'mayores que $p$', color: MORE, kind: 'area' },
                  { label: en ? 'contradicts its region' : 'contradice su región', color: BAD, kind: 'line' },
                ]
          }
        />
      </div>
    </Widget>
  );
}
