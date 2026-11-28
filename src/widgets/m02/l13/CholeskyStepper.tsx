import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Widget, Slider, Select, Player, useStepper, Readout, LiveTex, Callout, RichText, fmt } from '@/widgets/kit';
import { choleskyTrace, addDiag, eigvalsSym, matmul, transpose, fmtSci, texSci, tnc, useElementWidth, type Mat, type CholState } from './lib';

/*
  Cholesky columna a columna.
  Pregunta: ¿qué calcula exactamente cada paso de Cholesky y por qué su fallo demuestra que la matriz
  no es definida positiva?
  A la izquierda, la matriz A con el recuadro de la submatriz principal líder A_k que se ha usado hasta
  ahora. A la derecha, la matriz de trabajo: columnas de L ya calculadas y, en el bloque restante, el
  complemento de Schur que queda por factorizar. Debajo, los pivotes s_k = det A_k / det A_{k-1}.
  Si un pivote es <= 0 el algoritmo se detiene y señala A_k: su determinante s_1 ⋯ s_k es <= 0.
*/

const fromL = (L: Mat): Mat => matmul(L, transpose(L));
const INIT_STEP = 6;
const L_PD: Mat = [
  [2, 0, 0, 0, 0],
  [1, 2, 0, 0, 0],
  [-1, 1, 2, 0, 0],
  [0, 1, -1, 2, 0],
  [1, 0, 1, 1, 2],
];
const A_PD = fromL(L_PD);
const A_FAIL4 = A_PD.map((r, i) => r.map((v, j) => (i === 3 && j === 3 ? 1 : v)));
const A_SEMI = fromL(L_PD.map((r, i) => r.map((v, j) => (i === 2 && j === 2 ? 0 : v))));
const A_POS: Mat = [
  [2, 3, 1, 1, 2],
  [3, 4, 2, 1, 1],
  [1, 2, 3, 1, 1],
  [1, 1, 1, 2, 1],
  [2, 1, 1, 1, 3],
];
const A_HILB: Mat = Array.from({ length: 5 }, (_, i) => Array.from({ length: 5 }, (_, j) => 1 / (i + j + 1)));

const PRESETS: { id: string; name: string; A: Mat }[] = [
  { id: 'pd', name: 'Definida positiva', A: A_PD },
  { id: 'fail4', name: 'Diagonal positiva, indefinida', A: A_FAIL4 },
  { id: 'pos', name: 'Todas las entradas positivas', A: A_POS },
  { id: 'semi', name: 'Semidefinida (rango 4)', A: A_SEMI },
  { id: 'hilb', name: 'Hilbert 5×5 (casi singular)', A: A_HILB },
];

function cellText(v: number) {
  if (v === 0) return '0';
  const av = Math.abs(v);
  if (av < 0.005) return v.toExponential(0).replace('e+', 'e').replace(/-/g, '−');
  const s = tnc(v, 2);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

type CellKind = 'plain' | 'muted' | 'L' | 'Lnew' | 'pivot' | 'bad' | 'zero' | 'schur' | 'schurNew' | 'box';

const KIND_STYLE: Record<CellKind, CSSProperties> = {
  plain: { color: 'var(--ink)' },
  muted: { color: 'var(--ink-muted)' },
  L: { color: 'var(--ink)', background: 'color-mix(in oklab, var(--viz-1) 12%, transparent)' },
  Lnew: { color: 'var(--ink)', background: 'color-mix(in oklab, var(--viz-1) 30%, transparent)', fontWeight: 700 },
  pivot: { color: 'var(--ink)', background: 'color-mix(in oklab, var(--viz-1) 30%, transparent)', fontWeight: 700, outline: '2px solid var(--viz-1)', outlineOffset: -2 },
  bad: { color: 'var(--ink)', background: 'color-mix(in oklab, var(--status-critical) 22%, transparent)', fontWeight: 700, outline: '2px solid var(--status-critical)', outlineOffset: -2 },
  zero: { color: 'var(--ink)', background: 'color-mix(in oklab, var(--status-warning) 25%, transparent)', fontWeight: 700, outline: '2px solid var(--status-warning)', outlineOffset: -2 },
  schur: { color: 'var(--ink)' },
  schurNew: { color: 'var(--ink)', background: 'color-mix(in oklab, var(--viz-2) 16%, transparent)' },
  box: { color: 'var(--ink)' },
};

function MatGrid({ M, kind, box, boxTone, title, cell }: { M: Mat; kind: (i: number, j: number) => CellKind; box: number; boxTone: 'info' | 'bad' | 'warn'; title: string; cell: number }) {
  const n = M.length;
  const boxColor = boxTone === 'bad' ? 'var(--status-critical)' : boxTone === 'warn' ? 'var(--status-warning)' : 'var(--accent)';
  const br: CSSProperties = { position: 'absolute', top: 0, bottom: 0, width: 6, borderTop: '1.5px solid var(--ink-2)', borderBottom: '1.5px solid var(--ink-2)' };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)' }}>
        <RichText text={title} />
      </div>
      <div style={{ position: 'relative', padding: '4px 9px' }}>
        <span style={{ ...br, left: 0, borderLeft: '1.5px solid var(--ink-2)' }} />
        <span style={{ ...br, right: 0, borderRight: '1.5px solid var(--ink-2)' }} />
        <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: `repeat(${n}, ${cell}px)`, gridAutoRows: `${Math.round(cell * 0.72)}px` }}>
          {M.map((row, i) =>
            row.map((v, j) => {
              const k = kind(i, j);
              return (
                <div
                  key={`${i}-${j}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: cell < 44 ? 'var(--text-xs)' : 'var(--text-sm)',
                    fontVariantNumeric: 'tabular-nums',
                    fontFamily: 'var(--font-sans)',
                    borderRadius: 4,
                    transition: 'background var(--dur-2) var(--ease-out)',
                    ...KIND_STYLE[k],
                  }}
                >
                  {k === 'muted' ? '·' : cellText(v)}
                </div>
              );
            }),
          )}
          {box > 0 && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: -2,
                top: -2,
                width: box * cell + 4,
                height: box * Math.round(cell * 0.72) + 4,
                border: `2px solid ${boxColor}`,
                borderRadius: 6,
                pointerEvents: 'none',
                transition: 'width var(--dur-3) var(--ease-out), height var(--dur-3) var(--ease-out)',
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function PivotBars({ pivots, upto, failAt, status, locale }: { locale: 'es' | 'en'; pivots: number[]; upto: number; failAt: number; status: string }) {
  const n = 5;
  const W = 300;
  const Hh = 92;
  const mid = 56;
  const vals = pivots.slice(0, upto);
  const mx = Math.max(1e-9, ...pivots.map((p) => Math.abs(p)));
  const scale = (v: number) => (Math.sign(v) * Math.sqrt(Math.abs(v) / mx)) * 38; // escala raíz: se ven también los pivotes pequeños
  const bw = 22;
  const gap = W / n;
  return (
    <svg viewBox={`0 0 ${W} ${Hh}`} width="100%" style={{ maxWidth: 360, display: 'block', margin: '0 auto' }} role="img" aria-label={locale === 'en' ? 'Cholesky pivots' : 'Pivotes de Cholesky'}>
      <line x1={8} x2={W - 8} y1={mid} y2={mid} stroke="var(--viz-axis)" strokeWidth={1} />
      {Array.from({ length: n }, (_, k) => {
        const x = gap * k + gap / 2;
        const has = k < vals.length;
        const v = has ? vals[k] : 0;
        const h = has ? scale(v) : 0;
        const bad = has && k === failAt && status !== 'ok';
        const col = bad ? (status === 'fail' ? 'var(--status-critical)' : 'var(--status-warning)') : 'var(--viz-1)';
        return (
          <g key={k}>
            {has && Math.abs(h) > 0.5 && <rect x={x - bw / 2} y={h > 0 ? mid - h : mid} width={bw} height={Math.abs(h)} rx={3} fill={col} />}
            {has && Math.abs(h) <= 0.5 && <rect x={x - bw / 2} y={mid - 1} width={bw} height={2} fill={col} />}
            {!has && <rect x={x - bw / 2} y={mid - 1} width={bw} height={2} fill="var(--line)" />}
            <text x={x} y={Hh - 4} textAnchor="middle" fontSize={11} fill="var(--ink-2)" fontFamily="var(--font-sans)">
              {`s${'₁₂₃₄₅'[k]}`}
            </text>
            {has && (
              <text x={x} y={h > 0 ? mid - h - 4 : mid - 5} textAnchor="middle" fontSize={10.5} fill="var(--ink)" fontFamily="var(--font-sans)" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {fmtSci(v, 2, [0.01, 1e4]).replace(' × 10', '·10')}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

const PHASE_TITLE = (s: CholState, locale: 'es' | 'en') => {
  const en = locale === 'en';
  const k = s.k + 1;
  switch (s.phase) {
    case 'start':
      return (en ? 'Starting matrix' : 'Matriz de partida');
    case 'pivot':
      return (en ? `Column ${k}: pivot and square root` : `Columna ${k}: pivote y raíz`);
    case 'column':
      return (en ? `Column ${k}: divide by $\\ell_{${k}${k}}$` : `Columna ${k}: dividir por $\\ell_{${k}${k}}$`);
    case 'update':
      return (en ? `Column ${k}: update the remainder` : `Columna ${k}: actualizar lo que queda`);
    case 'fail':
      return (en ? `Column ${k}: negative pivot, stop` : `Columna ${k}: pivote negativo, se detiene`);
    case 'zero':
      return (en ? `Column ${k}: zero pivot, stop` : `Columna ${k}: pivote nulo, se detiene`);
    default:
      return (en ? 'Factorization complete' : 'Factorización completa');
  }
};

/** Interactivo de m02-l13: Cholesky por la derecha, paso a paso, sobre una matriz 5x5. */
export default function CholeskyStepper({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [presetId, setPresetId] = useState('pd');
  const [tau, setTau] = useState(0);
  const [wrapRef, w] = useElementWidth<HTMLDivElement>();
  const preset = PRESETS.find((p) => p.id === presetId)!;
  const A = useMemo(() => addDiag(preset.A, tau), [preset, tau]);
  const tr = useMemo(() => choleskyTrace(A, 1e-10), [A]);
  const lams = useMemo(() => eigvalsSym(preset.A), [preset]);
  const stepper = useStepper(tr.states.length, { interval: 1100 });
  const atEndRef = useRef(false);
  atEndRef.current = stepper.step >= stepper.total - 1;
  // al cambiar la matriz, si estábamos al final, seguimos al final (veredicto inmediato)
  useEffect(() => {
    if (atEndRef.current) stepper.setStep(tr.states.length - 1);
  }, [tr]); // eslint-disable-line react-hooks/exhaustive-deps
  // estado inicial: a mitad de camino (dos columnas de L hechas y un complemento de Schur 3x3 por factorizar)
  useEffect(() => stepper.setStep(INIT_STEP), []); // eslint-disable-line react-hooks/exhaustive-deps

  const s = tr.states[Math.min(stepper.step, tr.states.length - 1)];
  const n = A.length;
  const k = s.k;
  const cell = w < 560 ? 40 : 48;
  const stacked = w < 560;

  // recuadro de A_k: columnas que ya ha mirado el algoritmo
  const boxSize = s.phase === 'start' ? 0 : s.phase === 'done' ? n : k + 1;
  const boxTone = s.phase === 'fail' ? 'bad' : s.phase === 'zero' ? 'warn' : 'info';

  const kindA = (): CellKind => 'plain';

  // matriz de trabajo: L en las columnas hechas, complemento de Schur en el resto
  const work: Mat = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      const done = s.doneCols;
      if (j < done || (s.phase === 'pivot' && j === k && i === k)) return i >= j ? s.L[i][j] : 0;
      if (i < done) return 0;
      return s.S[i][j];
    }),
  );
  const kindW = (i: number, j: number): CellKind => {
    const done = s.doneCols;
    if (s.phase === 'fail' && i === k && j === k) return 'bad';
    if (s.phase === 'zero' && i === k && j === k) return 'zero';
    if (s.phase === 'pivot' && i === k && j === k) return 'pivot';
    if (s.phase === 'column' && j === k && i >= k) return i === k ? 'L' : 'Lnew';
    if (j < done || (s.phase === 'pivot' && j === k && i === k)) return i >= j ? 'L' : 'muted';
    if (i < done) return 'muted';
    if (s.phase === 'update' && i > k && j > k) return 'schurNew';
    if (s.phase === 'pivot' && j === k && i > k) return 'plain';
    return 'schur';
  };

  const kk = k + 1;
  const pv = s.pivot ?? 0;
  const formula = (() => {
    switch (s.phase) {
      case 'start':
        return (en ? String.raw`\mat{A} = \mat{L}\mat{L}\T,\quad \mat{L}\ \text{lower triangular},\ \ell_{kk} > 0` : String.raw`\mat{A} = \mat{L}\mat{L}\T,\quad \mat{L}\ \text{triangular inferior},\ \ell_{kk} > 0`);
      case 'pivot':
        return `\\ell_{${kk}${kk}} = \\sqrt{s_{${kk}}} = \\sqrt{${tnc(pv, 3)}} = ${tnc(Math.sqrt(pv), 3)}`;
      case 'column':
        return k < n - 1 ? `\\ell_{i${kk}} = s_{i${kk}} / \\ell_{${kk}${kk}}, \\quad i = ${kk + 1}, \\dots, ${n}` : '';
      case 'update':
        return `\\mat{S} \\leftarrow \\mat{S}_{22} - \\boldsymbol{\\ell}\\boldsymbol{\\ell}\\T \\quad (\\text{${en ? "block" : "bloque"} } ${kk + 1}{:}${n})`;
      case 'fail':
        return `s_{${kk}} = ${tnc(pv, 3)} < 0 \\;\\Rightarrow\\; \\det\\mat{A}_{${kk}} = s_1 \\cdots s_{${kk}} < 0`;
      case 'zero':
        return `s_{${kk}} = 0 \\;\\Rightarrow\\; \\det\\mat{A}_{${kk}} = 0`;
      default: {
        const d = s.L.reduce((acc, r, i) => acc * r[i], 1);
        return `\\det\\mat{A} = \\Big(\\prod_k \\ell_{kk}\\Big)^2 = ${texSci(d * d, 2, [1e-2, 1e6])}`;
      }
    }
  })();

  const note = (() => {
    switch (s.phase) {
      case 'start':
        return (en ? 'Each column takes three steps: square root of the pivot, division of the column, and update of the remaining block.' : 'Cada columna da tres pasos: raíz del pivote, división de la columna y actualización del bloque restante.');
      case 'pivot':
        return (en ? `$s_{${kk}}$ is the corner of the remaining block (in column 1, $a_{11}$). It equals $\\det\\mat{A}_{${kk}} / \\det\\mat{A}_{${kk - 1}}$, so it is positive if $\\mat{A}$ is positive definite.` : `$s_{${kk}}$ es la esquina del bloque que queda por factorizar (en la columna 1, $a_{11}$). Vale $\\det\\mat{A}_{${kk}} / \\det\\mat{A}_{${kk - 1}}$, y por eso es positivo si $\\mat{A}$ es definida positiva.`);
      case 'column':
        return (en ? `Thus $\\ell_{i${kk}}\\ell_{${kk}${kk}}$ reproduces entry $(i, ${kk})$ of the block. Column ${kk} of $\\mat{L}$ is complete.` : `Así $\\ell_{i${kk}}\\ell_{${kk}${kk}}$ reproduce la entrada $(i, ${kk})$ del bloque. La columna ${kk} de $\\mat{L}$ queda terminada.`);
      case 'update':
        return (en ? 'Subtract the outer product of the newly calculated column. The remainder is the Schur complement, which is positive definite if $\\mat{A}$ is.' : 'Se resta el producto exterior de la columna recién calculada. Lo que queda es el complemento de Schur, que vuelve a ser definido positivo si $\\mat{A}$ lo es.');
      case 'fail':
        return (en ? `The square root $\\sqrt{s_{${kk}}}$ does not exist. The box marks $\\mat{A}_{${kk}}$: its determinant is negative, so it has a negative eigenvalue and $\\mat{A}$ is not positive definite.` : `No existe $\\sqrt{s_{${kk}}}$. El recuadro marca $\\mat{A}_{${kk}}$: su determinante es negativo, luego tiene un autovalor negativo y $\\mat{A}$ no es definida positiva.`);
      case 'zero':
        return (en ? `$\\mat{A}_{${kk}}$ is singular. If $\\mat{A}$ is semidefinite, the column to divide is also zero ($0/0$): strict Cholesky stops.` : `$\\mat{A}_{${kk}}$ es singular. Si $\\mat{A}$ es semidefinida, la columna que habría que dividir también es nula ($0/0$): Cholesky estricto se detiene.`);
      default:
        return (en ? 'Five positive pivots: $\\mat{A}$ is positive definite and $\\mat{A} = \\mat{L}\\mat{L}\\T$.' : 'Cinco pivotes positivos: $\\mat{A}$ es definida positiva y $\\mat{A} = \\mat{L}\\mat{L}\\T$.');
    }
  })();

  const verdict =
    tr.status === 'ok'
      ? { tone: 'good' as const, text: (en ? `Cholesky completes: positive definite. $\\lambda_{\\min}(\\mat{A} + \\tau\\mat{I}) = ${tnc(lams[0] + tau, 3)}$.` : `Cholesky termina: definida positiva. $\\lambda_{\\min}(\\mat{A} + \\tau\\mat{I}) = ${tnc(lams[0] + tau, 3)}$.`) }
      : tr.status === 'fail'
        ? { tone: 'warn' as const, text: (en ? `Fails at column ${tr.failAt + 1}: not positive definite. It needs $\\tau > ${tnc(-lams[0], 3)} = -\\lambda_{\\min}(\\mat{A})$.` : `Falla en la columna ${tr.failAt + 1}: no es definida positiva. Hace falta $\\tau > ${tnc(-lams[0], 3)} = -\\lambda_{\\min}(\\mat{A})$.`) }
        : lams[0] + tau > -1e-9
          ? { tone: 'warn' as const, text: (en ? `Zero pivot at column ${tr.failAt + 1}: singular semidefinite, not positive definite. Any further positive shift makes it positive definite.` : `Pivote nulo en la columna ${tr.failAt + 1}: semidefinida singular, no definida positiva. Cualquier desplazamiento adicional positivo la hace definida positiva.`) }
          : { tone: 'warn' as const, text: (en ? `Zero pivot at column ${tr.failAt + 1}: not positive definite. It needs $\\tau > ${tnc(-lams[0], 3)} = -\\lambda_{\\min}(\\mat{A})$.` : `Pivote nulo en la columna ${tr.failAt + 1}: no es definida positiva. Hace falta $\\tau > ${tnc(-lams[0], 3)} = -\\lambda_{\\min}(\\mat{A})$.`) };

  return (
    <Widget
      locale={locale}
      hint={en ? "Play or advance step by step. Change the matrix or shift its diagonal by $\\tau$ until Cholesky succeeds or fails." : "Reproduce o avanza paso a paso. Cambia de matriz o desplaza la diagonal con $\\tau$ hasta que Cholesky pase o falle."}
      onReset={() => {
        setPresetId('pd');
        setTau(0);
        stepper.reset();
        stepper.setStep(INIT_STEP);
      }}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(st) => `${en ? "step" : "paso"} ${st}/${tr.states.length - 1}`} />
          <Select label={en ? "Matrix" : "Matriz"} value={presetId} onChange={(v) => { setPresetId(v); stepper.setStep(0); }} options={PRESETS.map((p) => ({ value: p.id, label: en ? ({ pd: 'Positive definite', fail4: 'Positive diagonal, indefinite', pos: 'All entries positive', semi: 'Semidefinite (rank 4)', hilb: 'Hilbert 5×5 (nearly singular)' } as Record<string, string>)[p.id] : p.name }))} />
          <Slider label={en ? "Shift $\\tau$ in $\\mat{A} + \\tau\\mat{I}$" : "Desplazamiento $\\tau$ en $\\mat{A} + \\tau\\mat{I}$"} value={tau} min={-2} max={2} step={0.01} format={(x) => fmt(x, 2)} onChange={setTau} />
        </>
      }
      readouts={
        <>
          <Readout label="$\lambda_{\min}(\mat{A} + \tau\mat{I})$" value={fmtSci(lams[0] + tau, 3, [1e-3, 1e4])} emphasis={lams[0] + tau <= 0} />
          <Readout
            label={boxSize > 0 ? `$\\det\\mat{A}_{${boxSize}} = ${boxSize === 1 ? 's_1' : boxSize === 2 ? 's_1 s_2' : `s_1 \\cdots s_{${boxSize}}`}$` : '$\\det\\mat{A}_k = s_1 \\cdots s_k$'}
            value={boxSize === 0 ? '·' : fmtSci(tr.pivots.slice(0, Math.min(boxSize, tr.pivots.length)).reduce((x, y) => x * y, 1), 2, [1e-2, 1e5])}
            emphasis={s.phase === 'fail' || s.phase === 'zero'}
          />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef}>
        <div style={{ display: 'flex', flexDirection: stacked ? 'column' : 'row', justifyContent: 'center', alignItems: 'center', gap: stacked ? 'var(--s-3)' : 'var(--s-6)', padding: 'var(--s-2) 0' }}>
          <MatGrid M={A} kind={kindA} box={boxSize} boxTone={boxTone} cell={cell} title={boxSize > 0 && boxSize < n ? `$\\mat{A}$, ${en ? "box" : "recuadro"}: $\\mat{A}_{${boxSize}}$` : '$\\mat{A} + \\tau\\mat{I}$'} />
          <MatGrid M={work} kind={kindW} box={0} boxTone="info" cell={cell} title={en ? "Work: $\\mat{L}$ (blue) and remaining block $\\mat{S}$" : "Trabajo: $\\mat{L}$ (azul) y bloque restante $\\mat{S}$"} />
        </div>
        <div style={{ borderTop: '1px solid var(--line)', marginTop: 'var(--s-2)', paddingTop: 'var(--s-2)', display: 'flex', flexWrap: 'wrap', gap: 'var(--s-3)', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ flex: '1 1 16rem', minWidth: 0 }}>
            <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--ink)' }}>
              <RichText text={`${en ? "Step" : "Paso"} ${stepper.step}. ${PHASE_TITLE(s, locale)}`} />
            </div>
            {formula && (
              <div style={{ overflowX: 'auto', overflowY: 'hidden' }}>
                <LiveTex tex={formula} />
              </div>
            )}
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginTop: 2 }}>
              <RichText text={note} />
            </div>
          </div>
          <div style={{ flex: '1 1 14rem', minWidth: 0 }}>
            <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)', textAlign: 'center' }}>
              <RichText text={en ? "Pivots $s_k = \\det\\mat{A}_k / \\det\\mat{A}_{k-1}$ (square-root scale)" : "Pivotes $s_k = \\det\\mat{A}_k / \\det\\mat{A}_{k-1}$ (escala raíz)"} />
            </div>
            <PivotBars locale={locale} pivots={tr.pivots} upto={s.phase === 'start' ? 0 : s.phase === 'done' ? n : k + 1} failAt={tr.failAt} status={tr.status} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
