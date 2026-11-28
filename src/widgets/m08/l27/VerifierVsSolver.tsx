import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, Callout, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import {
  px,
  SIZE_RANGE,
  CHART_MAX,
  candidateCount,
  verifyCost,
  subsetInstance,
  colorInstance,
  sudokuInstance,
  verifySubset,
  verifyColor,
  verifySudoku,
  solveSubset,
  solveColor,
  solveSudoku,
  humanTime,
  sci,
  type ProblemKind,
  type SubsetInstance,
  type ColorInstance,
  type SudokuInstance,
} from './lib';

/*
  Interactivo 1 de m08-l27: verificar frente a resolver.
  Pregunta: ¿por qué «comprobar una solución» parece tan distinto de «encontrarla»?
  El usuario propone un certificado (subconjunto, coloración, dígitos del sudoku) y el verificador lo juzga al instante
  con un número pequeño de pasos. Después lanza la fuerza bruta, que recorre de verdad todos los candidatos en orden y se
  detiene en el primero válido. La gráfica compara, en escala logarítmica, el coste de verificar (polinómico) con el peor
  caso de la fuerza bruta (exponencial) y marca las ejecuciones medidas.
*/

const NAME: Record<ProblemKind, string> = { subset: 'Suma de subconjuntos', color: '3-coloración', sudoku: 'Sudoku 4×4' };
const SIZE_LABEL: Record<ProblemKind, string> = { subset: 'Números $n$', color: 'Vértices $n$', sudoku: 'Casillas vacías' };
const COST_NOTE: Record<ProblemKind, string> = {
  subset: 'sumar los $n$ números marcados y comparar',
  color: 'comprobar cada una de las aristas',
  sudoku: 'leer las 12 filas, columnas y cajas, 48 casillas en total',
};
const DEFAULT_SIZE: Record<ProblemKind, number> = { subset: 12, color: 8, sudoku: 6 };

type Cert = boolean[] | number[];

const fmtInt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Certificado inicial: la solución plantada con un único error, para que el verificador ya diga algo. */
function nearMiss(kind: ProblemKind, inst: SubsetInstance | ColorInstance | SudokuInstance): Cert {
  if (kind === 'subset') {
    const i = inst as SubsetInstance;
    return i.planted.map((b, k) => (k === 0 ? !b : b));
  }
  if (kind === 'color') {
    const i = inst as ColorInstance;
    const c = i.planted.map((x) => x + 1);
    const [a, b] = i.edges[0];
    c[a] = c[b];
    return c;
  }
  const i = inst as SudokuInstance;
  const d = i.blanks.map((b) => i.solution[b]);
  const b0 = i.blanks[0];
  const r = Math.floor(b0 / 4);
  const neighbour = r * 4 + ((b0 % 4) + 1) % 4;
  d[0] = i.solution[neighbour];
  return d;
}

export default function VerifierVsSolver({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const name = locale === 'en' ? { subset: 'Subset sum', color: '3-coloring', sudoku: '4×4 Sudoku' } : NAME;
  const sizeLabel = locale === 'en' ? { subset: 'Numbers $n$', color: 'Vertices $n$', sudoku: 'Empty cells' } : SIZE_LABEL;
  const costNote = locale === 'en' ? { subset: 'add the $n$ marked numbers and compare', color: 'check each edge', sudoku: 'read the 12 rows, columns and boxes, 48 cells in total' } : COST_NOTE;
  const [kind, setKind] = useState<ProblemKind>('subset');
  const [sizes, setSizes] = useState<Record<ProblemKind, number>>(DEFAULT_SIZE);
  const [seed, setSeed] = useState(1);
  const [certs, setCerts] = useState<Record<string, Cert>>({});
  const [solved, setSolved] = useState<Record<string, { tried: number; ms: number }>>({});
  const [runs, setRuns] = useState<{ kind: ProblemKind; size: number; steps: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 260);
  const narrow = useNarrow();

  const size = sizes[kind];
  const key = `${kind}-${size}-${seed}`;
  const inst = useMemo(() => (kind === 'subset' ? subsetInstance(size, seed) : kind === 'color' ? colorInstance(size, seed) : sudokuInstance(size, seed)), [kind, size, seed]);
  const cert: Cert = certs[key] ?? nearMiss(kind, inst);
  const setCert = (c: Cert) => setCerts((p) => ({ ...p, [key]: c }));

  const cost = verifyCost(kind, size);
  const count = candidateCount(kind, size);
  const sudokuGrid = (i: SudokuInstance, d: number[]) => {
    const g = i.solution.map((v, k) => (i.blanks.includes(k) ? 0 : v));
    i.blanks.forEach((b, k) => (g[b] = d[k]));
    return g;
  };

  const verdict = useMemo(() => {
    if (kind === 'subset') {
      const v = verifySubset(inst as SubsetInstance, cert as boolean[]);
      return { ok: v.ok, text: v.ok ? tr('válido', 'valid') : locale === 'en' ? `the sum is ${v.sum}, not ${(inst as SubsetInstance).target}` : `la suma es ${v.sum}, no ${(inst as SubsetInstance).target}`, sum: v.sum, bad: [] as number[], conflict: new Set<number>() };
    }
    if (kind === 'color') {
      const v = verifyColor(inst as ColorInstance, cert as number[]);
      const text = v.ok ? tr('válido', 'valid') : v.bad.length > 0 ? (locale === 'en' ? `${v.bad.length} ${v.bad.length === 1 ? 'edge has' : 'edges have'} the same color` : `${v.bad.length} ${v.bad.length === 1 ? 'arista' : 'aristas'} del mismo color`) : tr('faltan vértices por colorear', 'some vertices remain uncolored');
      return { ok: v.ok, text, sum: 0, bad: v.bad, conflict: new Set<number>() };
    }
    const v = verifySudoku(sudokuGrid(inst as SudokuInstance, cert as number[]));
    const text = v.ok ? tr('válido', 'valid') : v.conflict.size > 0 ? (locale === 'en' ? `${v.conflict.size} conflicting cells` : `${v.conflict.size} casillas en conflicto`) : tr('faltan casillas por rellenar', 'some cells remain empty');
    return { ok: v.ok, text, sum: 0, bad: [] as number[], conflict: v.conflict };
  }, [kind, inst, cert, locale]);

  const res = solved[key];
  const solve = () => {
    setBusy(true);
    // la fuerza bruta de verdad: recorre los candidatos en orden hasta dar con uno válido
    const t0 = performance.now();
    const r = kind === 'subset' ? solveSubset(inst as SubsetInstance) : kind === 'color' ? solveColor(inst as ColorInstance) : solveSudoku(inst as SudokuInstance);
    const ms = performance.now() - t0;
    if (r) {
      setCert(r.cert as Cert);
      setSolved((p) => ({ ...p, [key]: { tried: r.tried, ms } }));
      setRuns((p) => [...p.filter((x) => !(x.kind === kind && x.size === size)), { kind, size, steps: r.tried * cost }]);
    }
    setBusy(false);
  };
  const reset = () => {
    setKind('subset');
    setSizes(DEFAULT_SIZE);
    setSeed(1);
    setCerts({});
    setSolved({});
    setRuns([]);
  };
  const clearCert = () => setCert(kind === 'subset' ? (inst as SubsetInstance).nums.map(() => false) : kind === 'color' ? (inst as ColorInstance).planted.map(() => 0) : (inst as SudokuInstance).blanks.map(() => 0));

  const [lo, hi] = SIZE_RANGE[kind];

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Marca un certificado (pulsa chips, vértices o casillas) y mira cómo lo juzga el verificador. Después pulsa «Resolver por fuerza bruta» y sube el tamaño: los candidatos se multiplican.", "Mark a certificate (select chips, vertices, or cells) and see how the verifier judges it. Then select “Solve by brute force” and increase the size: the number of candidates multiplies.")}
      controls={
        <>
          <Segmented<ProblemKind>
            label={tr("Problema", "Problem")}
            value={kind}
            onChange={setKind}
            options={[
              { value: 'subset', label: tr("Subconjuntos", "Subsets") },
              { value: 'color', label: tr("3-coloración", "3-coloring") },
              { value: 'sudoku', label: 'Sudoku' },
            ]}
          />
          <Slider label={sizeLabel[kind]} value={size} min={lo} max={hi} step={1} onChange={(v) => setSizes((p) => ({ ...p, [kind]: v }))} format={(v) => String(v)} />
          <Button variant="primary" onClick={solve} disabled={busy}>
            {tr('Resolver por fuerza bruta', 'Solve by brute force')}
          </Button>
          <Button onClick={clearCert}>{tr("Vaciar certificado", "Clear certificate")}</Button>
          <Button onClick={() => setSeed(seed + 1)}>{tr("Otro caso", "Another instance")}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Tu certificado", "Your certificate")} value={verdict.ok ? tr('válido', 'valid') : tr('no válido', 'invalid')} emphasis color={verdict.ok ? VIZ(3) : VIZ(8)} />
          <Readout label={tr("Pasos para verificar", "Steps to verify")} value={fmtInt(cost)} color={VIZ(1)} />
          <Readout label={tr("Candidatos probados", "Candidates tried")} value={res ? `${fmtInt(res.tried)} ${tr('de', 'of')} ${fmtInt(count)}` : `0 ${tr('de', 'of')} ${fmtInt(count)}`} color={VIZ(8)} />
          <Readout label={tr("Pasos de la fuerza bruta", "Brute-force steps")} value={res ? fmtInt(res.tried * cost) : tr('sin ejecutar', 'not run')} emphasis />
          <Readout label={tr("Peor caso", "Worst case")} value={sci(count * cost) + tr(' pasos', ' steps')} />
          <Readout label={`${tr('A', 'At')} $10^9$ ${tr('pasos/s con tamaño', 'steps/s at size')} ${CHART_MAX[kind]}`} value={(locale === 'en' ? humanTime(candidateCount(kind, CHART_MAX[kind]) * verifyCost(kind, CHART_MAX[kind])).replace('menos de', 'less than').replace('días', 'days').replace('años', 'years') : humanTime(candidateCount(kind, CHART_MAX[kind]) * verifyCost(kind, CHART_MAX[kind])))} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
          <RichText text={`${name[kind]}: ${kind === 'subset' ? tr('elige números que sumen el objetivo', 'choose numbers that sum to the target') : kind === 'color' ? tr('colorea con 3 colores sin que dos vértices unidos coincidan', 'use 3 colors so connected vertices differ') : tr('rellena las casillas vacías', 'fill the empty cells')}`} />
        </div>
        {kind === 'subset' && <SubsetView locale={locale} W={W} inst={inst as SubsetInstance} cert={cert as boolean[]} onChange={setCert} sum={verdict.sum} />}
        {kind === 'color' && <ColorView locale={locale} W={W} narrow={narrow} inst={inst as ColorInstance} cert={cert as number[]} onChange={setCert} bad={verdict.bad} />}
        {kind === 'sudoku' && <SudokuView locale={locale} W={W} inst={inst as SudokuInstance} cert={cert as number[]} onChange={setCert} conflict={verdict.conflict} />}
        <div style={{ margin: '0.25rem 0.25rem 0', font: '500 0.78rem var(--font-sans)', color: verdict.ok ? 'var(--success-ink)' : 'var(--ink-2)' }}>
          {verdict.ok ? tr('✓ El verificador acepta el certificado.', '✓ The verifier accepts the certificate.') : `✗ ${verdict.text}.`} {tr('Verificar cuesta', 'Verification costs')} {fmtInt(cost)} {tr('pasos', 'steps')} (<RichText text={costNote[kind]} />).
        </div>
        {res && (
          <div style={{ marginTop: '0.4rem' }}>
            <Callout tone="info">
              <RichText
                text={locale === 'en' ? `Brute force tried **${fmtInt(res.tried)}** of ${fmtInt(count)} candidates (${fmtInt(res.tried * cost)} steps, about ${res.ms < 1 ? 'less than 1' : Math.round(res.ms)} ms in this browser) before finding a solution. The verifier needs ${fmtInt(cost)} steps per candidate.` : `La fuerza bruta probó **${fmtInt(res.tried)}** de los ${fmtInt(count)} candidatos (${fmtInt(res.tried * cost)} pasos, unos ${res.ms < 1 ? 'menos de 1' : Math.round(res.ms)} ms en este navegador) antes de dar con una solución. El verificador necesita ${fmtInt(cost)} pasos por candidato.`}
              />
            </Callout>
          </div>
        )}
        <GrowthChart locale={locale} kind={kind} size={size} W={W} narrow={narrow} runs={runs.filter((r) => r.kind === kind)} />
        <div style={{ marginTop: '0.2rem' }}>
          <Legend
            items={[
              { label: tr("verificar un certificado", "verify a certificate"), color: VIZ(1), kind: 'line' },
              { label: tr("fuerza bruta, peor caso", "brute force, worst case"), color: VIZ(8), kind: 'line' },
              { label: tr("tus ejecuciones medidas", "your measured runs"), color: VIZ(2), kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}

/* ------------------------------ vistas ------------------------------ */

function SubsetView({ locale, W, inst, cert, onChange, sum }: { locale: Locale; W: number; inst: SubsetInstance; cert: boolean[]; onChange: (c: boolean[]) => void; sum: number }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const { nums, target } = inst;
  const digits = String(Math.max(...nums)).length;
  const chipW = Math.round(digits * 8.4 + 16);
  const chipH = 32;
  const gap = 7;
  const perRow = Math.max(1, Math.floor((W + gap) / (chipW + gap)));
  const rows = Math.ceil(nums.length / perRow);
  const inRow0 = Math.min(perRow, nums.length);
  const x0 = px((W - (inRow0 * chipW + (inRow0 - 1) * gap)) / 2);
  const barY = rows * (chipH + gap) + 26;
  const scale = Math.max(target * 1.3, sum, 1);
  const H = barY + 26;
  const col = sum === target ? VIZ(3) : sum > target ? VIZ(8) : VIZ(1);
  const toggle = (k: number) => onChange(cert.map((b, i) => (i === k ? !b : b)));
  return (
    <svg width={W} height={H} role="group" aria-label={tr("Números disponibles y suma del subconjunto marcado", "Available numbers and sum of the marked subset")} style={{ display: 'block', maxWidth: '100%' }}>
      {nums.map((v, k) => {
        const r = Math.floor(k / perRow);
        const c = k % perRow;
        const x = px(x0 + c * (chipW + gap));
        const y = px(4 + r * (chipH + gap));
        const on = cert[k];
        return (
          <g
            key={k}
            role="switch"
            aria-checked={on}
            aria-label={`${tr('Número', 'Number')} ${v}`}
            tabIndex={0}
            style={{ cursor: 'pointer' }}
            onClick={() => toggle(k)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggle(k);
              }
            }}
          >
            <rect x={x} y={y} width={chipW} height={chipH} rx={7} fill={on ? `color-mix(in srgb, ${VIZ(1)} 38%, var(--viz-surface))` : 'var(--viz-surface)'} stroke={on ? VIZ(1) : 'var(--line-strong)'} strokeWidth={on ? 2 : 1.2} />
            <text x={px(x + chipW / 2)} y={px(y + chipH / 2)} textAnchor="middle" dominantBaseline="central" style={{ font: `${on ? 700 : 500} 13px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none', fontVariantNumeric: 'tabular-nums' }}>
              {v}
            </text>
          </g>
        );
      })}
      <rect x={0} y={barY} width={W} height={12} rx={6} fill="var(--surface-sunken)" stroke="var(--line)" />
      <rect x={0} y={barY} width={px(Math.max(0, Math.min(1, sum / scale)) * W)} height={12} rx={6} fill={col} opacity={0.85} />
      <line x1={px((target / scale) * W)} x2={px((target / scale) * W)} y1={barY - 6} y2={barY + 18} stroke="var(--ink)" strokeWidth={2} />
      <text x={2} y={barY - 8} style={{ font: '600 12px var(--font-sans)', fill: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
        {tr('suma marcada', 'marked sum')} = {sum}
      </text>
      <text x={px((target / scale) * W) + (target / scale > 0.7 ? -4 : 4)} y={barY + 26} textAnchor={target / scale > 0.7 ? 'end' : 'start'} style={{ font: '600 12px var(--font-sans)', fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
        {tr('objetivo', 'target')} = {target}
      </text>
    </svg>
  );
}

function ColorView({ locale, W, narrow, inst, cert, onChange, bad }: { locale: Locale; W: number; narrow: boolean; inst: ColorInstance; cert: number[]; onChange: (c: number[]) => void; bad: number[] }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const H = narrow ? 240 : 270;
  const R = Math.min(W / 2, H / 2) - 26;
  const cx = W / 2;
  const cy = H / 2;
  const pos = (i: number): [number, number] => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / inst.n;
    return [px(cx + R * Math.cos(a)), px(cy + R * Math.sin(a))];
  };
  const palette = [VIZ(1), VIZ(2), VIZ(3)];
  const badSet = new Set(bad);
  const cycle = (v: number) => onChange(cert.map((c, i) => (i === v ? (c + 1) % 4 : c)));
  return (
    <svg width={W} height={H} role="group" aria-label={tr("Grafo con la coloración propuesta", "Graph with the proposed coloring")} style={{ display: 'block', maxWidth: '100%' }}>
      {inst.edges.map(([a, b], e) => {
        const [x1, y1] = pos(a);
        const [x2, y2] = pos(b);
        const isBad = badSet.has(e);
        return <line key={e} x1={x1} y1={y1} x2={x2} y2={y2} stroke={isBad ? VIZ(8) : 'var(--ink-3)'} strokeWidth={isBad ? 3.2 : 1.4} opacity={isBad ? 1 : 0.7} />;
      })}
      {Array.from({ length: inst.n }, (_, v) => {
        const [x, y] = pos(v);
        const c = cert[v];
        return (
          <g
            key={v}
            role="button"
            tabIndex={0}
            aria-label={`${tr('Vértice', 'Vertex')} ${v + 1}, ${c === 0 ? tr('sin color', 'uncolored') : `color ${c}`}`}
            style={{ cursor: 'pointer' }}
            onClick={() => cycle(v)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                cycle(v);
              }
            }}
          >
            <circle cx={x} cy={y} r={16} fill={c === 0 ? 'var(--viz-surface)' : `color-mix(in srgb, ${palette[c - 1]} 70%, var(--viz-surface))`} stroke={c === 0 ? 'var(--ink-3)' : palette[c - 1]} strokeWidth={c === 0 ? 1.5 : 2.4} strokeDasharray={c === 0 ? '3 3' : undefined} />
            <text x={x} y={y} textAnchor="middle" dominantBaseline="central" style={{ font: '700 12px var(--font-sans)', fill: 'var(--ink)', pointerEvents: 'none' }}>
              {v + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function SudokuView({ locale, W, inst, cert, onChange, conflict }: { locale: Locale; W: number; inst: SudokuInstance; cert: number[]; onChange: (c: number[]) => void; conflict: Set<number> }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const cell = Math.floor(Math.min(58, (W - 8) / 4));
  const S = cell * 4 + 6;
  const blankIdx = new Map(inst.blanks.map((b, k) => [b, k]));
  const cycle = (k: number) => onChange(cert.map((d, i) => (i === k ? (d + 1) % 5 : d)));
  return (
    <svg width={S} height={S} role="group" aria-label={tr("Sudoku de 4 por 4", "4 by 4 Sudoku")} style={{ display: 'block', margin: '0 auto', maxWidth: '100%' }}>
      {Array.from({ length: 16 }, (_, c) => {
        const r = Math.floor(c / 4);
        const j = c % 4;
        const x = 3 + j * cell;
        const y = 3 + r * cell;
        const k = blankIdx.get(c);
        const v = k === undefined ? inst.solution[c] : cert[k];
        const bad = conflict.has(c);
        return (
          <g
            key={c}
            role={k === undefined ? undefined : 'button'}
            tabIndex={k === undefined ? undefined : 0}
            aria-label={k === undefined ? undefined : `${tr('Casilla vacía, fila', 'Empty cell, row')} ${r + 1}, ${tr('columna', 'column')} ${j + 1}, ${tr('valor', 'value')} ${v === 0 ? tr('vacío', 'empty') : v}`}
            style={{ cursor: k === undefined ? 'default' : 'pointer' }}
            onClick={() => k !== undefined && cycle(k)}
            onKeyDown={(e) => {
              if (k !== undefined && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                cycle(k);
              }
            }}
          >
            <rect x={x} y={y} width={cell} height={cell} fill={bad ? `color-mix(in srgb, ${VIZ(8)} 30%, var(--viz-surface))` : k === undefined ? 'var(--surface-sunken)' : 'var(--viz-surface)'} stroke="var(--line)" />
            {k !== undefined && v === 0 && <circle cx={px(x + cell / 2)} cy={px(y + cell / 2)} r={3} fill="var(--ink-3)" />}
            {v !== 0 && (
              <text x={px(x + cell / 2)} y={px(y + cell / 2)} textAnchor="middle" dominantBaseline="central" style={{ font: `${k === undefined ? 700 : 600} ${Math.round(cell * 0.46)}px var(--font-sans)`, fill: k === undefined ? 'var(--ink)' : VIZ(1), pointerEvents: 'none' }}>
                {v}
              </text>
            )}
          </g>
        );
      })}
      <rect x={3} y={3} width={cell * 4} height={cell * 4} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
      <line x1={3 + cell * 2} y1={3} x2={3 + cell * 2} y2={3 + cell * 4} stroke="var(--ink-2)" strokeWidth={2} />
      <line x1={3} y1={3 + cell * 2} x2={3 + cell * 4} y2={3 + cell * 2} stroke="var(--ink-2)" strokeWidth={2} />
    </svg>
  );
}

/* ------------------------------ gráfica ------------------------------ */

function GrowthChart({ locale, kind, size, W, narrow, runs }: { locale: Locale; kind: ProblemKind; size: number; W: number; narrow: boolean; runs: { size: number; steps: number }[] }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const H = narrow ? 170 : 190;
  const m = { l: 40, r: 12, t: 12, b: 34 };
  const x0 = SIZE_RANGE[kind][0];
  const x1 = CHART_MAX[kind];
  const worst = (s: number) => Math.log10(candidateCount(kind, s) * verifyCost(kind, s));
  const ver = (s: number) => Math.log10(verifyCost(kind, s));
  const yMax = Math.ceil(worst(x1));
  const tick = yMax > 12 ? 5 : 2;
  const sx = (s: number) => px(m.l + ((s - x0) / (x1 - x0)) * (W - m.l - m.r));
  const sy = (v: number) => px(H - m.b - (v / yMax) * (H - m.t - m.b));
  const path = (f: (s: number) => number) => {
    let d = '';
    for (let s = x0; s <= x1; s++) d += `${s === x0 ? 'M' : 'L'} ${sx(s)} ${sy(f(s))} `;
    return d;
  };
  const yTicks: number[] = [];
  for (let v = 0; v <= yMax; v += tick) yTicks.push(v);
  const xStep = x1 - x0 > 40 ? 10 : x1 - x0 > 20 ? 5 : 2;
  const xTicks: number[] = [];
  for (let s = Math.ceil(x0 / xStep) * xStep; s <= x1; s += xStep) xTicks.push(s);
  const axisText = { font: '500 11px var(--font-sans)', fill: 'var(--ink-3)' } as const;
  const inRange = size >= x0 && size <= x1;
  return (
    <svg width={W} height={H} role="img" aria-label={tr("Pasos de verificar y de resolver por fuerza bruta en función del tamaño, en escala logarítmica", "Verification and brute-force solving steps by size, on a logarithmic scale")} style={{ display: 'block', maxWidth: '100%', marginTop: '0.5rem' }}>
      {yTicks.map((v) => (
        <g key={v}>
          <line x1={m.l} x2={W - m.r} y1={sy(v)} y2={sy(v)} stroke="var(--viz-grid)" />
          <text x={m.l - 6} y={sy(v)} textAnchor="end" dominantBaseline="central" style={axisText}>
            10
            <tspan dy={-4} style={{ fontSize: 8 }}>
              {v}
            </tspan>
          </text>
        </g>
      ))}
      {xTicks.map((s) => (
        <text key={s} x={sx(s)} y={H - m.b + 14} textAnchor="middle" style={axisText}>
          {s}
        </text>
      ))}
      <line x1={m.l} x2={W - m.r} y1={H - m.b} y2={H - m.b} stroke="var(--viz-axis)" />
      <text x={px((m.l + W - m.r) / 2)} y={H - 4} textAnchor="middle" style={axisText}>
        {tr('tamaño', 'size')} ({kind === 'subset' ? tr('números', 'numbers') : kind === 'color' ? tr('vértices', 'vertices') : tr('casillas vacías', 'empty cells')}); {tr('zona gris: solo curva, sin ejecución', 'gray area: curve only, no run')}
      </text>
      {x1 > SIZE_RANGE[kind][1] && <rect x={sx(SIZE_RANGE[kind][1])} y={m.t} width={px(sx(x1) - sx(SIZE_RANGE[kind][1]))} height={H - m.t - m.b} fill="var(--ink-3)" opacity={0.06} />}
      <path d={path(worst)} fill="none" stroke={VIZ(8)} strokeWidth={2.4} />
      <path d={path(ver)} fill="none" stroke={VIZ(1)} strokeWidth={2.4} />
      {inRange && <line x1={sx(size)} x2={sx(size)} y1={m.t} y2={H - m.b} stroke="var(--ink-2)" strokeDasharray="4 4" />}
      {inRange && <circle cx={sx(size)} cy={sy(worst(size))} r={4.5} fill={VIZ(8)} />}
      {inRange && <circle cx={sx(size)} cy={sy(ver(size))} r={4.5} fill={VIZ(1)} />}
      {runs.map((r) => (
        <circle key={r.size} cx={sx(r.size)} cy={sy(Math.log10(r.steps))} r={5.5} fill={VIZ(2)} stroke="var(--viz-surface)" strokeWidth={1.5} />
      ))}
    </svg>
  );
}
