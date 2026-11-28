import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Slider, Select, Readout, Legend, Callout, RichText, usePlot, ROLE, clamp, num, r2, useWidth, useNarrow, type Vec2 } from '@/widgets/kit';
import { vennRegions, bonferroni3, radiusFor, fp, type Disc } from './lib';

/*
  Interactivo 2 de m04-l01: inclusión-exclusión frente a la cota de la unión.
  Pregunta: ¿cuándo es buena la cota de la unión y cuándo no dice nada?
  Ω = [0,1]² con probabilidad uniforme (el área). Tres sucesos A, B, C son discos cuya área es su probabilidad; se
  arrastran los centros y se ajustan las áreas. Se mide el área de las 8 regiones con una rejilla de 240×240 y de ahí
  salen P(A∪B∪C) exacta, S₁ (cota de la unión), S₁−S₂ (Bonferroni inferior) y S₁−S₂+S₃ (la fórmula completa).
  Descubrimiento: S₁ − P(∪) ≤ S₂; con discos casi disjuntos la cota es casi exacta; con discos casi iguales, S₁ > 1.
*/

const COLS = [ROLE.u, ROLE.e1, ROLE.e2]; // azul, naranja, aguamarina
const NAMES = ['A', 'B', 'C'];
const C_S1 = 'var(--viz-7)'; // violeta: cota superior S₁
const C_S12 = 'var(--viz-4)'; // amarillo: cota inferior S₁ − S₂

interface Config {
  p: [number, number, number];
  c: [Vec2, Vec2, Vec2];
}

const CONFIGS: Record<string, { label: string; cfg: Config }> = {
  genérico: { label: 'Tres solapes moderados', cfg: { p: [0.2, 0.2, 0.2], c: [[0.35, 0.35], [0.65, 0.35], [0.5, 0.62]] } },
  disjuntos: { label: 'Casi disjuntos', cfg: { p: [0.14, 0.14, 0.14], c: [[0.3, 0.3], [0.7, 0.3], [0.5, 0.65]] } },
  nido: { label: 'Anidados (C ⊂ B ⊂ A)', cfg: { p: [0.5, 0.25, 0.1], c: [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5]] } },
  iguales: { label: 'Casi iguales (cota vacía)', cfg: { p: [0.4, 0.4, 0.4], c: [[0.48, 0.5], [0.52, 0.5], [0.5, 0.53]] } },
  triple: { label: 'Grandes, solape triple', cfg: { p: [0.45, 0.45, 0.45], c: [[0.4, 0.42], [0.6, 0.42], [0.5, 0.62]] } },
};
const ORDER = ['genérico', 'disjuntos', 'nido', 'iguales', 'triple'];

const clampCenter = (c: Vec2, r: number): Vec2 => [clamp(c[0], r, 1 - r), clamp(c[1], r, 1 - r)];

function Discs({ discs, hidden }: { discs: Disc[]; hidden?: boolean }) {
  const en = useWidgetLocale() === 'en';
  const { sx, sy, unit } = usePlot();
  return (
    <g>
      <rect x={r2(sx(0))} y={r2(sy(1))} width={r2(sx(1) - sx(0))} height={r2(sy(0) - sy(1))} fill="var(--surface-2)" stroke="var(--ink-3)" strokeWidth={1.5} rx={2} />
      {!hidden &&
        discs.map((d, k) => (
          <circle key={k} cx={r2(sx(d.x))} cy={r2(sy(d.y))} r={r2(d.r * unit)} fill={COLS[k]} fillOpacity={0.3} stroke={COLS[k]} strokeWidth={2} />
        ))}
      <text x={r2(sx(1) - 6)} y={r2(sy(0) - 8)} textAnchor="end" fontSize={12} fill="var(--viz-text)">
        {en?'Ω, area 1':'Ω, área 1'}
      </text>
    </g>
  );
}

function BoundLadder({ b }: { b: ReturnType<typeof bonferroni3> }) {
  const en = useWidgetLocale() === 'en';
  const [ref, W] = useWidth<HTMLDivElement>(420, 240);
  const rows = [
    { name: en?'S₁ (union bound)':'S₁ (cota de la unión)', v: b.S1, color: C_S1, kind: 'sup' },
    { name: en?'S₁ − S₂ (Bonferroni lower)':'S₁ − S₂ (Bonferroni inferior)', v: b.S1 - b.S2, color: C_S12, kind: 'inf' },
    { name: en?'S₁ − S₂ + S₃ (exact)':'S₁ − S₂ + S₃ (exacta)', v: b.S1 - b.S2 + b.S3, color: ROLE.w, kind: 'ex' },
  ];
  const xmax = Math.max(1.05, b.S1 * 1.04);
  const m = { l: 10, r: 10 };
  const X = (v: number) => r2(m.l + (v / xmax) * (W - m.l - m.r));
  const rh = 38;
  const top = 22;
  const H = top + rows.length * rh + 8;
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', overflow: 'visible' }} role="img" aria-label={en?'Bonferroni bounds of order 1, 2 and 3 versus exact union probability':'Cotas de Bonferroni de orden 1, 2 y 3 frente a la probabilidad exacta de la unión'}>
        <line x1={X(1)} x2={X(1)} y1={6} y2={H - 4} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 4" />
        <text x={X(1) + 4} y={14} fontSize={11} fill="var(--viz-text)">
          1
        </text>
        <line x1={X(b.union)} x2={X(b.union)} y1={top - 2} y2={H - 6} stroke={ROLE.w} strokeWidth={2} />
        {rows.map((r, i) => {
          const y = top + i * rh + 24;
          const labelRight = X(r.v) > W * 0.6;
          return (
            <g key={r.name}>
              <text x={m.l} y={y - 12} fontSize={11.5} fill="var(--viz-text)" stroke="var(--viz-surface)" strokeWidth={3} paintOrder="stroke">
                {r.name}
              </text>
              <line x1={X(0)} x2={X(r.v)} y1={y} y2={y} stroke={r.color} strokeWidth={5} strokeLinecap="round" opacity={0.55} />
              <circle cx={X(r.v)} cy={y} r={5.5} fill={r.color} stroke="var(--viz-surface)" strokeWidth={2} />
              <text x={labelRight ? X(r.v) - 10 : X(r.v) + 10} y={y + 4} textAnchor={labelRight ? 'end' : 'start'} fontSize={12} fontWeight={600} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={4} paintOrder="stroke" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {fp(r.v)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function VennUnionBound({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [p, setP] = useState<[number, number, number]>([...CONFIGS.genérico.cfg.p]);
  const [c, setC] = useState<[Vec2, Vec2, Vec2]>([...CONFIGS.genérico.cfg.c]);
  const [preset, setPreset] = useState('genérico');
  const [showRegions, setShowRegions] = useState(false);
  const narrow = useNarrow();

  const discs: Disc[] = p.map((pk, k) => ({ x: c[k][0], y: c[k][1], r: radiusFor(pk) }));
  const regions = useMemo(() => vennRegions(discs), [p, c]); // eslint-disable-line react-hooks/exhaustive-deps
  const b = bonferroni3(regions);
  const gap = b.S1 - b.union;

  const setPk = (k: number, v: number) => {
    const np = p.slice() as [number, number, number];
    np[k] = v;
    const nc = c.slice() as [Vec2, Vec2, Vec2];
    nc[k] = clampCenter(c[k], radiusFor(v));
    setP(np);
    setC(nc);
    setPreset('custom');
  };
  const moveC = (k: number, pos: Vec2) => {
    const nc = c.slice() as [Vec2, Vec2, Vec2];
    nc[k] = pos;
    setC(nc);
    setPreset('custom');
  };
  const choose = (key: string) => {
    if (key === 'custom') return;
    const cfg = CONFIGS[key].cfg;
    setP([...cfg.p]);
    setC([...cfg.c]);
    setPreset(key);
  };

  const options = ORDER.map((k) => ({ value: k, label: en?({genérico:'Three moderate overlaps',disjuntos:'Almost disjoint',nido:'Nested (C ⊂ B ⊂ A)',iguales:'Almost equal (vacuous bound)',triple:'Large, triple overlap'} as Record<string,string>)[k]:CONFIGS[k].label }));
  const status =
    b.S1 > 1
      ? { tone: 'warn' as const, text: en?`$S_1 = ${num(b.S1, 3)} > 1$: the union bound is true but **vacuous**, since we already knew $\\Pr \\le 1$.`:`$S_1 = ${num(b.S1, 3)} > 1$: la cota de la unión es cierta pero **vacía**, porque ya sabíamos que $\\Pr \\le 1$.` }
      : gap < 0.015 * Math.max(b.union, 1e-9) + 0.002
        ? { tone: 'good' as const, text: en?'The union bound is nearly exact: events hardly overlap.':'La cota de la unión es casi exacta: los sucesos apenas se solapan.' }
        : null;

  const regionChips: { k: string; v: number; mask: number }[] = [
    { k: en?'only A':'solo A', v: regions[1], mask: 1 },
    { k: en?'only B':'solo B', v: regions[2], mask: 2 },
    { k: en?'only C':'solo C', v: regions[4], mask: 4 },
    { k: en?'A∩B without C':'A∩B sin C', v: regions[3], mask: 3 },
    { k: en?'A∩C without B':'A∩C sin B', v: regions[5], mask: 5 },
    { k: en?'B∩C without A':'B∩C sin A', v: regions[6], mask: 6 },
    { k: 'A∩B∩C', v: regions[7], mask: 7 },
  ];

  return (
    <Widget locale={localeOverride}
      layout="side"
      onReset={() => {
        choose('genérico');
        setShowRegions(false);
      }}
      hint={en?'Drag centers and change areas. The magenta line is $\\Pr(A \\cup B \\cup C)$: no low-order bound crosses it on the wrong side.':'Arrastra los centros y cambia las áreas. La raya magenta es $\\Pr(A \\cup B \\cup C)$: ninguna cota de orden bajo la sobrepasa por el lado equivocado.'}
      controls={
        <>
          <Select label={en?'Configuration':'Configuración'} value={preset} options={preset === 'custom' ? [{ value: 'custom', label: en?'Adjusted manually':'Ajustada a mano' }, ...options] : options} onChange={choose} />
          {[0, 1, 2].map((k) => (
            <Slider key={k} label={`$\\Pr(${NAMES[k]})$`} value={p[k]} min={0.02} max={0.7} step={0.01} color={COLS[k]} onChange={(v) => setPk(k, v)} format={(v) => num(v, 2)} />
          ))}
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.85rem', color: 'var(--ink-2)' }}>
            <input type="checkbox" checked={showRegions} onChange={(e) => setShowRegions(e.target.checked)} /> {en?'Show each region’s probability':'Ver probabilidad de cada región'}
          </label>
        </>
      }
      readouts={
        <>
          <Readout label={en?'Exact $\\Pr(A \\cup B \\cup C)$':'$\\Pr(A \\cup B \\cup C)$ exacta'} value={fp(b.union)} emphasis color={ROLE.w} />
          <Readout label={en?'$S_1 = \\sum \\Pr(A_i)$, union bound':'$S_1 = \\sum \\Pr(A_i)$, cota de la unión'} value={fp(b.S1)} color={C_S1} />
          <Readout label={en?'Bound error, $S_1 - \\Pr(\\cup)$':'Error de la cota, $S_1 - \\Pr(\\cup)$'} value={fp(gap)} />
          <Readout label={en?'$S_2 = \\sum_{i<j} \\Pr(A_i \\cap A_j)$, its ceiling':'$S_2 = \\sum_{i<j} \\Pr(A_i \\cap A_j)$, su techo'} value={fp(b.S2)} />
          <Readout label="$S_3 = \Pr(A \cap B \cap C)$" value={fp(b.S3)} />
          <Readout label={en?'$S_1 - S_2$, lower bound':'$S_1 - S_2$, cota inferior'} value={fp(b.S1 - b.S2)} color={C_S12} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot x={[-0.03, 1.03]} y={[-0.03, 1.03]} height={narrow ? 300 : 360} grid={false} axes={false} ticks={false} ariaLabel={en?'Three events as disks inside the unit square':'Tres sucesos como discos dentro del cuadrado unidad'}>
          <Discs discs={discs} />
          {[0, 1, 2].map((k) => (
            <Draggable
              key={k}
              value={c[k]}
              onChange={(pos) => moveC(k, clampCenter(pos, discs[k].r))}
              color={COLS[k]}
              r={6.5}
              label={NAMES[k]}
              labelOffset={[10, -22]}
              name={`${en?'center of':'centro de'} ${NAMES[k]}`}
            />
          ))}
        </Plot>
        <Legend
          items={[
            { label: '$A$', color: COLS[0], kind: 'area' },
            { label: '$B$', color: COLS[1], kind: 'area' },
            { label: '$C$', color: COLS[2], kind: 'area' },
          ]}
        />
        {showRegions && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(5.6rem, 1fr))', gap: 4, margin: '0.35rem 0 0.2rem' }}>
            {regionChips.map((r) => (
              <div key={r.k} style={{ background: 'var(--surface-2)', borderRadius: 6, padding: '3px 6px', fontSize: '0.74rem', color: 'var(--ink-2)', minWidth: 0 }}>
                {r.k}
                <div style={{ fontWeight: 600, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{fp(r.v)}</div>
              </div>
            ))}
          </div>
        )}
        <div style={{ marginTop: '0.5rem' }}>
          <BoundLadder b={b} />
        </div>
      </div>
    </Widget>
  );
}
