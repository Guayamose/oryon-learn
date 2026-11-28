import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, Legend, Button, useWidth, useNarrow, r2, VIZ, num } from '@/widgets/kit';
import { TRANSFORMS, chanceValues, type TransformKey } from './lib';

/*
  Interactivo 4 de m10-l06: azar y escala de la evaluación.
  Pregunta: ¿por qué en un juego con azar importa la escala de la evaluación y no solo su orden?
  MAX elige entre dos jugadas, A y B; tras cada una se tira un dado equilibrado y se llega a una hoja con su
  evaluación (editable). Expectiminimax valora cada jugada por la media de sus seis hojas; minimax, tratando el dado
  como un adversario, por la peor. El lector aplica una transformación estrictamente creciente a todas las hojas y ve
  que la elección de expectiminimax puede cambiar (x², 2ˣ) o no (afín), mientras que la de minimax nunca cambia.
  Datos: las hojas son las que el lector edita; los valores se calculan en vivo (lib.ts, chanceValues).
*/

const DEFAULT: [number[], number[]] = [
  [3, 4, 4, 5, 4, 4],
  [1, 2, 0, 1, 9, 10],
];
const P = Array(6).fill(1 / 6);
const GC = [VIZ(1), VIZ(2)];
const KEYS: TransformKey[] = ['id', 'affine', 'square', 'sqrt', 'exp'];

export default function ExpectiminimaxDice({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const showPick = (p: string) => en && p === 'empate' ? 'tie' : p;
  const [leaves, setLeaves] = useState<[number[], number[]]>(DEFAULT);
  const [tk, setTk] = useState<TransformKey>('square');
  const [sel, setSel] = useState<[number, number] | null>([1, 5]);
  const [ref, width] = useWidth<HTMLDivElement>(640, 280);
  const narrow = useNarrow();

  const T = TRANSFORMS[tk];
  const vals = useMemo(() => leaves.map((l) => chanceValues(l, P, T.f)), [leaves, T]);
  const base = useMemo(() => leaves.map((l) => chanceValues(l, P, (x) => x)), [leaves]);
  const pick = (a: number, b: number) => (a > b ? 'A' : b > a ? 'B' : 'empate');
  const emm = pick(vals[0].mean, vals[1].mean);
  const mm = pick(vals[0].worst, vals[1].worst);
  const emm0 = pick(base[0].mean, base[1].mean);
  const mm0 = pick(base[0].worst, base[1].worst);

  // geometría
  const W = Math.max(280, width);
  const pad = 10;
  const gGap = narrow ? 16 : 30;
  const gw = (W - 2 * pad - gGap) / 2;
  const cw = gw / 6;
  const yRoot = 22;
  const yChance = 78;
  const yLeaf = 132;
  const barTop = 184;
  const barH = narrow ? 120 : 140;
  const H = barTop + barH + 30;
  const fmax = Math.max(1e-9, ...leaves.flat().map(T.f));
  const gx = (g: number) => pad + g * (gw + gGap);
  const lx = (g: number, j: number) => r2(gx(g) + (j + 0.5) * cw);
  const cx = (g: number) => r2(gx(g) + gw / 2);
  const by = (y: number) => r2(barTop + barH - (barH * y) / fmax);

  const els: ReactElement[] = [];
  const rootX = r2(W / 2);
  els.push(
    <polygon key="root" points={`${rootX},${yRoot - 11} ${r2(rootX - 13)},${yRoot + 9} ${r2(rootX + 13)},${yRoot + 9}`} fill={`color-mix(in srgb, ${VIZ(1)} 40%, var(--viz-surface))`} stroke={VIZ(1)} strokeWidth={1.4} />,
  );
  [0, 1].forEach((g) => {
    const chosen = (emm === 'A' && g === 0) || (emm === 'B' && g === 1);
    els.push(<line key={`er${g}`} x1={rootX} y1={yRoot + 9} x2={cx(g)} y2={yChance - 14} stroke={chosen ? 'var(--accent)' : 'var(--ink-2)'} strokeWidth={chosen ? 3 : 1.3} />);
    els.push(
      <text key={`mv${g}`} x={r2((rootX + cx(g)) / 2 + (g === 0 ? -10 : 10))} y={r2((yRoot + yChance) / 2)} textAnchor="middle" style={{ font: '700 12px var(--font-sans)', fill: GC[g] }}>
        {g === 0 ? 'A' : 'B'}
      </text>,
    );
    els.push(<circle key={`c${g}`} cx={cx(g)} cy={yChance} r={14} fill="var(--viz-surface)" stroke={GC[g]} strokeWidth={1.6} />);
    // un dado dibujado: cuadrado con cinco puntos
    els.push(<rect key={`d${g}`} x={r2(cx(g) - 7)} y={yChance - 7} width={14} height={14} rx={3} fill="none" stroke={GC[g]} strokeWidth={1.3} />);
    [
      [-3.5, -3.5],
      [3.5, -3.5],
      [0, 0],
      [-3.5, 3.5],
      [3.5, 3.5],
    ].forEach(([dx, dy], q) => els.push(<circle key={`p${g}${q}`} cx={r2(cx(g) + dx)} cy={yChance + dy} r={1.3} fill={GC[g]} />));
    leaves[g].forEach((v, j) => {
      const x = lx(g, j);
      const isSel = sel && sel[0] === g && sel[1] === j;
      els.push(<line key={`el${g}${j}`} x1={cx(g)} y1={yChance + 14} x2={x} y2={yLeaf - 10} stroke="var(--ink-3)" strokeWidth={1} />);
      els.push(
        <g key={`lf${g}${j}`} onClick={() => setSel([g, j])} style={{ cursor: 'pointer' }} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel([g, j]); } }} aria-label={en ? `leaf ${j + 1} of move ${g === 0 ? 'A' : 'B'}, value ${v}` : `hoja ${j + 1} de la jugada ${g === 0 ? 'A' : 'B'}, valor ${v}`}>
          <rect x={r2(x - Math.min(13, cw / 2 - 1))} y={yLeaf - 10} width={r2(Math.min(26, cw - 2))} height={20} rx={4} fill={`color-mix(in srgb, ${GC[g]} 18%, var(--viz-surface))`} stroke={isSel ? 'var(--accent)' : 'var(--ink-3)'} strokeWidth={isSel ? 2.4 : 1} />
          <text x={x} y={yLeaf + 4} textAnchor="middle" style={{ font: '650 11px var(--font-sans)', fill: 'var(--ink)' }}>
            {v}
          </text>
          <text x={x} y={yLeaf + 22} textAnchor="middle" style={{ font: '500 9px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {j + 1}
          </text>
          <rect x={r2(x - cw * 0.3)} y={by(T.f(v))} width={r2(cw * 0.6)} height={r2(Math.max(0, barTop + barH - by(T.f(v))))} fill={`color-mix(in srgb, ${GC[g]} 55%, var(--viz-surface))`} />
        </g>,
      );
    });
    // media y peor caso
    const ym = by(vals[g].mean);
    const yw = by(vals[g].worst);
    els.push(<line key={`m${g}`} x1={r2(gx(g))} x2={r2(gx(g) + gw)} y1={ym} y2={ym} stroke={GC[g]} strokeWidth={2.2} strokeDasharray="6 3" />);
    els.push(<line key={`w${g}`} x1={r2(gx(g))} x2={r2(gx(g) + gw)} y1={yw} y2={yw} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="2 3" />);
    els.push(
      <text key={`mt${g}`} x={r2(gx(g) + 2)} y={r2(ym - 4)} style={{ font: '650 10px var(--font-sans)', fill: GC[g], paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
        {`${en ? 'mean' : 'media'} ${num(vals[g].mean, 2)}`}
      </text>,
    );
  });
  els.push(<line key="axis" x1={pad} x2={W - pad} y1={barTop + barH} y2={barTop + barH} stroke="var(--viz-axis)" strokeWidth={1} />);
  els.push(
    <text key="ft" x={pad} y={barTop - 8} style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
      {`${en ? 'transformed leaves' : 'hojas transformadas'}, f(x) = ${T.label}`}
    </text>,
  );

  const setLeaf = (v: number) => {
    if (!sel) return;
    const next: [number[], number[]] = [leaves[0].slice(), leaves[1].slice()];
    next[sel[0]][sel[1]] = Math.round(v);
    setLeaves(next);
  };

  const changed = emm !== emm0;
  const note = en ? (changed
    ? `With $${T.tex}$ expectiminimax changes from ${showPick(emm0)} to ${showPick(emm)}: the transformation preserves leaf order but not mean order. Minimax still chooses ${showPick(mm)}.`
    : T.affine
      ? `A positive affine transformation, $${T.tex}$, multiplies all means by the same factor and adds the same amount: their order cannot change.`
      : `For these leaves, $${T.tex}$ does not change expectiminimax's choice (${showPick(emm)}), but it could: try $x^2$ or $2^x$, or edit the leaves.`) : changed
    ? `Con $${T.tex}$ expectiminimax pasa de elegir ${emm0} a elegir ${emm}: la transformación conserva el orden de las hojas, pero no el de las medias. Minimax sigue eligiendo ${mm}.`
    : T.affine
      ? `Una transformación afín positiva, $${T.tex}$, multiplica todas las medias por el mismo factor y les suma lo mismo: el orden de las medias no puede cambiar.`
      : `Con estas hojas, $${T.tex}$ no cambia la elección de expectiminimax (${emm}), pero podría: prueba $x^2$ o $2^x$, o edita las hojas.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setLeaves(DEFAULT);
        setTk('square');
        setSel([1, 5]);
      }}
      hint={en ? 'Choose an increasing evaluation transformation and select a leaf to change its value. Compare choice by mean with choice by worst case.' : 'Elige una transformación creciente de la evaluación y pulsa una hoja para cambiar su valor. Compara la elección por la media con la elección por el peor caso.'}
      controls={
        <>
          <Segmented<TransformKey> label={en ? 'Evaluation transformation' : 'Transformación de la evaluación'} value={tk} onChange={setTk} options={KEYS.map((k) => ({ value: k, label: TRANSFORMS[k].label }))} />
          <Slider
            label={sel ? `${en ? 'Leaf' : 'Hoja'} ${sel[1] + 1} ${en ? 'of' : 'de'} ${sel[0] === 0 ? 'A' : 'B'} (${en ? 'untransformed value' : 'valor sin transformar'})` : (en ? 'Select a leaf' : 'Pulsa una hoja')}
            value={sel ? leaves[sel[0]][sel[1]] : 0}
            min={0}
            max={10}
            step={1}
            disabled={!sel}
            onChange={setLeaf}
            format={(v) => String(Math.round(v))}
          />
          <Button onClick={() => setLeaves(DEFAULT)}>{en ? 'Initial leaves' : 'Hojas de partida'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Expectiminimax: mean of A · mean of B' : 'Expectiminimax: media de A · media de B'} value={`${num(vals[0].mean, 2)} · ${num(vals[1].mean, 2)}`} />
          <Readout label={en ? 'Choice (expectiminimax)' : 'Elige (expectiminimax)'} value={showPick(emm)} emphasis />
          <Readout label={en ? 'Minimax with die as adversary: worst of A · worst of B' : 'Minimax con el dado como rival: peor de A · peor de B'} value={`${num(vals[0].worst, 2)} · ${num(vals[1].worst, 2)}`} />
          <Readout label={en ? 'Choice (minimax)' : 'Elige (minimax)'} value={showPick(mm)} />
          <Readout label={en ? 'Without transformation' : 'Sin transformar elegirían'} value={`expectiminimax ${showPick(emm0)}, minimax ${showPick(mm0)}`} />
          <Callout tone={changed ? 'warn' : 'info'}>
            <RichText text={note} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }} role="img" aria-label={en ? 'Tree with a MAX decision, two chance nodes with a die, and twelve leaves; transformed leaves as bars below' : 'Árbol con una decisión de MAX, dos nodos de azar con un dado y doce hojas; debajo, las hojas transformadas como barras'}>
          {els}
        </svg>
        <Legend
          items={[
            { label: en ? 'mean transformed leaf, colored by move (expectiminimax value)' : 'media de las hojas transformadas, del color de cada jugada (valor de expectiminimax)', color: 'var(--ink)', kind: 'dash' },
            { label: en ? 'worst leaf (minimax value)' : 'peor hoja (valor de minimax)', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'move chosen by expectiminimax' : 'jugada elegida por expectiminimax', color: 'var(--accent)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
