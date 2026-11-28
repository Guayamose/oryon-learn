import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Legend, RichText, Callout, ControlGroup } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  TXT,
  useNarrow,
  useWidth,
  num,
  sig,
  rng,
  panelTitle,
  twoCols,
  scaleOf,
  linearTicks,
  normalsOf,
  standardize,
  identityPerm,
  pickWithoutReplacement,
  densityOf,
  densityPaths,
  varOf,
  neymanAllocation,
  proportionalAllocation,
} from './lib';

/*
  Interactivo 2 de m05-l03: cuánto gana la estratificación.
  Pregunta: ¿cuándo compensa estratificar, y por qué la afijación óptima asigna más muestra a los estratos más variables?
  Tres estratos con tamaño N_h, media μ_h y desviación S_h ajustables y un presupuesto n. Se construye una población finita
  exacta (cada estrato con media y desviación típica exactas) y se comparan, con las fórmulas y con 2000 muestras
  simuladas, el MAS, la afijación proporcional y la de Neyman. Un panel descompone la varianza en lo que elimina cada paso.
*/

const H = 3;
const REPS = 2000;
const STRATA_COLORS = ['var(--viz-2)', 'var(--viz-5)', 'var(--viz-7)'];
const C_SRS = 'var(--ink-3)';
const C_PROP = 'var(--viz-1)';
const C_NEY = 'var(--viz-3)';
const C_EXTRA = 'var(--viz-4)';

type PresetKey = 'base' | 'iguales' | 'medias' | 'desv' | 'libre';
interface Cfg {
  Nh: number[];
  mu: number[];
  S: number[];
}
const PRESETS: Record<Exclude<PresetKey, 'libre'>, Cfg> = {
  base: { Nh: [1500, 1000, 500], mu: [8, 20, 55], S: [5, 12, 45] },
  iguales: { Nh: [1000, 1000, 1000], mu: [25, 25, 25], S: [20, 20, 20] },
  medias: { Nh: [1000, 1000, 1000], mu: [10, 30, 60], S: [8, 8, 8] },
  desv: { Nh: [1000, 1000, 1000], mu: [30, 30, 30], S: [3, 10, 40] },
};

const MAXN = 2200;
const BASE_Z: number[][] = [0, 1, 2].map((h) => normalsOf(rng(5000 + 31 * h), MAXN));

interface Pop {
  y: Float64Array; // estratos consecutivos
  off: number[];
}

function buildPop(c: Cfg): Pop {
  const total = c.Nh.reduce((a, b) => a + b, 0);
  const y = new Float64Array(total);
  const off: number[] = [0];
  let k = 0;
  for (let h = 0; h < H; h++) {
    const z = standardize(BASE_Z[h].slice(0, c.Nh[h]));
    for (let i = 0; i < c.Nh[h]; i++) y[k++] = c.mu[h] + c.S[h] * z[i];
    off.push(k);
  }
  return { y, off };
}

interface Theory {
  W: number[];
  Nt: number;
  ybar: number;
  S2: number;
  within: number;
  between: number;
  sbar2: number;
  nProp: number[];
  nNey: number[];
  vSrs: number;
  vProp: number;
  vNey: number;
}

function theory(c: Cfg, n: number): Theory {
  const Nt = c.Nh.reduce((a, b) => a + b, 0);
  const W = c.Nh.map((v) => v / Nt);
  const ybar = W.reduce((a, w, h) => a + w * c.mu[h], 0);
  let sst = 0;
  for (let h = 0; h < H; h++) sst += (c.Nh[h] - 1) * c.S[h] ** 2 + c.Nh[h] * (c.mu[h] - ybar) ** 2;
  const S2 = sst / (Nt - 1);
  const within = W.reduce((a, w, h) => a + w * c.S[h] ** 2, 0);
  const between = W.reduce((a, w, h) => a + w * (c.mu[h] - ybar) ** 2, 0);
  const sbar = W.reduce((a, w, h) => a + w * c.S[h], 0);
  const nProp = proportionalAllocation(c.Nh, n);
  const nNey = neymanAllocation(c.Nh, c.S, n, 2);
  const vst = (nh: number[]) => W.reduce((a, w, h) => a + (w * w * (1 - nh[h] / c.Nh[h]) * c.S[h] ** 2) / Math.max(1, nh[h]), 0);
  return { W, Nt, ybar, S2, within, between, sbar2: sbar * sbar, nProp, nNey, vSrs: ((1 - n / Nt) * S2) / n, vProp: vst(nProp), vNey: vst(nNey) };
}

interface Sim {
  srs: Float64Array;
  prop: Float64Array;
  ney: Float64Array;
  se: [number, number, number];
}

function simulate(c: Cfg, pop: Pop, th: Theory, n: number, seed: number): Sim {
  const g = rng(seed * 7919 + n);
  const total = pop.y.length;
  const bufAll = identityPerm(total);
  const bufH = identityPerm(total);
  const srs = new Float64Array(REPS);
  const prop = new Float64Array(REPS);
  const ney = new Float64Array(REPS);
  const est = (alloc: number[]) => {
    let s = 0;
    for (let h = 0; h < H; h++) {
      const lo = pop.off[h];
      const hi = pop.off[h + 1];
      pickWithoutReplacement(g, bufH, alloc[h], lo, hi);
      let m = 0;
      for (let i = 0; i < alloc[h]; i++) m += pop.y[bufH[lo + i]];
      s += th.W[h] * (m / alloc[h]);
    }
    return s;
  };
  for (let r = 0; r < REPS; r++) {
    pickWithoutReplacement(g, bufAll, n);
    let s = 0;
    for (let i = 0; i < n; i++) s += pop.y[bufAll[i]];
    srs[r] = s / n;
    prop[r] = est(th.nProp);
    ney[r] = est(th.nNey);
  }
  return { srs, prop, ney, se: [Math.sqrt(varOf(srs)), Math.sqrt(varOf(prop)), Math.sqrt(varOf(ney))] };
}

export default function StratificationGain({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [preset, setPreset] = useState<PresetKey>('base');
  const [cfg, setCfg] = useState<Cfg>(PRESETS.base);
  const [n, setN] = useState(150);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refC, wC] = useWidth<HTMLDivElement>(420, 240);

  const th = useMemo(() => theory(cfg, n), [cfg, n]);
  const pop = useMemo(() => buildPop(cfg), [cfg]);
  const sim = useMemo(() => simulate(cfg, pop, th, n, seed), [cfg, pop, th, n, seed]);

  const setField = (key: keyof Cfg, h: number, v: number) => {
    setPreset('libre');
    setCfg((c) => ({ ...c, [key]: c[key].map((x, i) => (i === h ? v : x)) }));
  };
  const choose = (p: PresetKey) => {
    setPreset(p);
    if (p !== 'libre') setCfg(PRESETS[p]);
  };
  const reset = () => {
    choose('base');
    setN(150);
    setSeed(1);
  };

  const seT: [number, number, number] = [Math.sqrt(th.vSrs), Math.sqrt(th.vProp), Math.sqrt(th.vNey)];
  const gainProp = th.vSrs / th.vProp;
  const gainNey = th.vSrs / th.vNey;

  /* ---------- panel A: los estratos ---------- */
  let ymin = Infinity;
  let ymaxP = -Infinity;
  for (let i = 0; i < pop.y.length; i++) {
    ymin = Math.min(ymin, pop.y[i]);
    ymaxP = Math.max(ymaxP, pop.y[i]);
  }
  const rowA = 48;
  const mA = { l: 12, r: 12, t: 4, b: 30 };
  const hA = mA.t + H * rowA + mA.b;
  const padA = 0.04 * (ymaxP - ymin || 1);
  const sxA = scaleOf(ymin - padA, ymaxP + padA, mA.l, wA - mA.r);

  /* ---------- panel B: afijación (barras apiladas) ---------- */
  const barW = wA - mA.l - mA.r;
  const allocRows: { label: string; alloc: number[] }[] = [
    { label: en ? 'Proportional' : 'Proporcional', alloc: th.nProp },
    { label: 'Neyman', alloc: th.nNey },
  ];

  /* ---------- panel C: distribuciones ---------- */
  const hC = narrow ? 230 : 250;
  const mC = { l: 12, r: 12, t: 10, b: 36 };
  const half = 3.4 * seT[0];
  const lo = th.ybar - half;
  const hi = th.ybar + half;
  const dens = [densityOf(sim.srs, lo, hi, 56), densityOf(sim.prop, lo, hi, 56), densityOf(sim.ney, lo, hi, 56)];
  const ymax = 1.12 * Math.max(...dens.map((d) => Math.max(...d.ys)));
  const sxC = scaleOf(lo, hi, mC.l, wC - mC.r);
  const syC = scaleOf(0, ymax, hC - mC.b, mC.t);
  const paths = dens.map((d) => densityPaths(d.xs, d.ys, sxC, syC));
  const dCol = [C_SRS, C_PROP, C_NEY];

  /* ---------- panel D: descomposición de la varianza ---------- */
  const T = th.within + th.between;
  const segs = [
    { label: en ? 'remains with Neyman' : 'queda con Neyman', v: th.sbar2, color: C_NEY },
    { label: en ? 'Neyman over proportional' : 'Neyman sobre proporcional', v: Math.max(0, th.within - th.sbar2), color: C_EXTRA },
    { label: en ? 'between strata' : 'entre estratos', v: th.between, color: C_PROP },
  ];
  let acc = 0;

  const callout =
    gainNey < 1.15
      ? (en ? 'Strata are nearly identical: stratification gains nothing. The design is correct but unhelpful.' : 'Los estratos son casi idénticos: estratificar no gana nada. Es un diseño correcto pero inútil.')
      : th.between > 3 * Math.max(0, th.within - th.sbar2) && th.between > 0.3 * T
        ? (en ? 'Almost all the gain comes from differing stratum means: proportional allocation already captures it and Neyman adds little.' : 'Casi toda la ganancia viene de que las medias difieren entre estratos: la afijación proporcional ya la captura y Neyman añade poco.')
        : th.within - th.sbar2 > th.between
          ? (en ? 'Means barely differ but deviations do: proportional allocation gains little and Neyman supplies the gain.' : 'Las medias apenas difieren, pero las desviaciones sí: la proporcional no gana casi nada y toda la ganancia es de la afijación de Neyman.')
          : (en ? 'Both sources contribute: differing means (captured by proportional allocation) and differing deviations (only Neyman).' : 'Hay ganancia por las dos vías: medias distintas (la recoge cualquier afijación proporcional) y desviaciones distintas (solo Neyman).');

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Compare the four starting populations. With only deviations, proportional allocation gains nothing but Neyman does. Then move $S_3$ in the base preset and watch the budget allocation.' : 'Compara las cuatro poblaciones de partida. En «Solo desviaciones» la proporcional no gana nada y Neyman sí. Luego mueve $S_3$ en el preset base: observa cómo se reparte el presupuesto.'}
      controls={
        <>
          <Segmented
            label={en ? 'Starting population' : 'Población de partida'}
            value={preset}
            options={[
              { value: 'base', label: 'Base' },
              { value: 'iguales', label: en ? 'Equal strata' : 'Estratos iguales' },
              { value: 'medias', label: en ? 'Means only' : 'Solo medias' },
              { value: 'desv', label: en ? 'Deviations only' : 'Solo desviaciones' },
            ]}
            onChange={choose}
          />
          <Slider label={en ? 'Budget $n$' : 'Presupuesto $n$'} value={n} min={20} max={600} step={5} onChange={setN} format={(v) => String(v)} />
          {[0, 1, 2].map((h) => (
            <ControlGroup key={h} title={`${en ? 'Stratum' : 'Estrato'} ${h + 1}`}>
              <Slider label={`$N_${h + 1}$`} value={cfg.Nh[h]} min={100} max={2000} step={50} onChange={(v) => setField('Nh', h, v)} format={(v) => String(v)} color={STRATA_COLORS[h]} />
              <Slider label={`$\\mu_${h + 1}$`} value={cfg.mu[h]} min={0} max={100} step={1} onChange={(v) => setField('mu', h, v)} format={(v) => String(v)} color={STRATA_COLORS[h]} />
              <Slider label={`$S_${h + 1}$`} value={cfg.S[h]} min={1} max={60} step={1} onChange={(v) => setField('S', h, v)} format={(v) => String(v)} color={STRATA_COLORS[h]} />
            </ControlGroup>
          ))}
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another 2000 samples' : 'Otras 2000 muestras'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'SRS standard error (theory and simulation)' : 'Error típico MAS (teoría y simulación)'} value={`${sig(seT[0])} ${en ? 'and' : 'y'} ${sig(sim.se[0])}`} color={C_SRS} />
          <Readout label={en ? 'Proportional standard error (theory and simulation)' : 'Error típico proporcional (teoría y simulación)'} value={`${sig(seT[1])} ${en ? 'and' : 'y'} ${sig(sim.se[1])}`} color={C_PROP} />
          <Readout label={en ? 'Neyman standard error (theory and simulation)' : 'Error típico Neyman (teoría y simulación)'} value={`${sig(seT[2])} ${en ? 'and' : 'y'} ${sig(sim.se[2])}`} color={C_NEY} emphasis />
          <Readout label={en ? 'Variance gain: proportional and Neyman' : 'Ganancia en varianza: proporcional y Neyman'} value={`${num(gainProp, 2)}× ${en ? 'and' : 'y'} ${num(gainNey, 2)}×`} />
          <Callout tone="info">
            <RichText text={callout} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'The three strata: mean, $\\pm S_h$ and a sample of units' : 'Los tres estratos: media, $\\pm S_h$ y una muestra de sus unidades'} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={(v) => v} xTicks={linearTicks(ymin - padA, ymaxP + padA, narrow ? 4 : 6)} yTicks={[]} xLabel={en ? 'value of y' : 'valor de y'} ariaLabel={en ? 'Distribution of the variable in each stratum' : 'Distribución de la variable en cada estrato'}>
              {[0, 1, 2].map((h) => {
                const yc = mA.t + h * rowA + 31;
                const lo2 = cfg.mu[h] - cfg.S[h];
                const hi2 = cfg.mu[h] + cfg.S[h];
                const pts = Array.from({ length: Math.min(70, cfg.Nh[h]) }, (_, i) => i);
                return (
                  <g key={h}>
                    <rect x={sxA(lo2)} y={Math.round((yc - 10) * 100) / 100} width={Math.max(2, sxA(hi2) - sxA(lo2))} height={20} rx={4} fill={STRATA_COLORS[h]} opacity={0.18} />
                    {pts.map((i) => (
                      <circle key={i} cx={sxA(pop.y[pop.off[h] + i])} cy={Math.round((yc + (((i * 37) % 17) - 8) * 1.05) * 100) / 100} r={2.1} fill={STRATA_COLORS[h]} opacity={0.6} />
                    ))}
                    <line x1={sxA(cfg.mu[h])} x2={sxA(cfg.mu[h])} y1={yc - 12} y2={yc + 12} stroke={STRATA_COLORS[h]} strokeWidth={2.4} />
                    <SvgText x={mA.l + 2} y={yc - 17} size={10} color="var(--ink-2)">
                      {`${en ? 'stratum' : 'estrato'} ${h + 1}: ${num(100 * th.W[h], 0)} % ${en ? 'of population' : 'de la población'}`}
                    </SvgText>
                  </g>
                );
              })}
            </Frame>
          </div>
          <div style={panelTitle}>
            <RichText text={en ? 'Budget allocation $n_h$' : 'Reparto del presupuesto $n_h$'} />
          </div>
          <svg viewBox={`0 0 ${wA} ${2 * 42 + 4}`} width={wA} height={2 * 42 + 4} role="img" aria-label={en ? 'Sample allocation among strata for each method' : 'Reparto de la muestra entre estratos con cada afijación'} style={{ display: 'block', maxWidth: '100%' }}>
            {allocRows.map((r, i) => {
              let x = mA.l;
              const y = 15 + i * 42;
              const tot = r.alloc.reduce((a, b) => a + b, 0) || 1;
              return (
                <g key={r.label}>
                  {r.alloc.map((a, h) => {
                    const w = (a / tot) * barW;
                    const x0 = x;
                    x += w;
                    return (
                      <g key={h}>
                        <rect x={Math.round(x0 * 100) / 100} y={y} width={Math.max(0, Math.round(w * 100) / 100)} height={26} fill={STRATA_COLORS[h]} opacity={0.85} stroke="var(--viz-surface)" strokeWidth={1.5} />
                        {w > 22 && (
                          <text x={Math.round((x0 + w / 2) * 100) / 100} y={y + 17} textAnchor="middle" style={{ ...TXT, fill: '#fff', fontWeight: 700, fontSize: 11.5 }}>
                            {a}
                          </text>
                        )}
                      </g>
                    );
                  })}
                  <SvgText x={mA.l + 2} y={y - 4} size={10} color="var(--ink-2)">
                    {r.label}
                  </SvgText>
                </g>
              );
            })}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Distribution of estimated mean in 2000 samples' : 'Distribución de la media estimada en 2000 muestras'} />
          </div>
          <div ref={refC} style={{ minWidth: 0 }}>
            <Frame width={wC} height={hC} m={mC} sx={sxC} sy={syC} xTicks={linearTicks(lo, hi, narrow ? 4 : 5)} yTicks={[]} xLabel={en ? 'estimated population mean' : 'estimación de la media poblacional'} ariaLabel={en ? 'Estimator distribution under each design' : 'Distribución del estimador con cada diseño'}>
              {[0, 1, 2].map((d) => (
                <g key={d}>
                  <path d={paths[d].area} fill={dCol[d]} opacity={d === 0 ? 0.12 : 0.2} />
                  <path d={paths[d].line} fill="none" stroke={dCol[d]} strokeWidth={d === 2 ? 2.4 : 1.8} />
                </g>
              ))}
              <line x1={sxC(th.ybar)} x2={sxC(th.ybar)} y1={mC.t} y2={hC - mC.b} stroke="var(--ink)" strokeWidth={1.4} />
            </Frame>
          </div>
          <Legend
            items={[
              { label: en ? 'SRS' : 'MAS', color: C_SRS, kind: 'line' },
              { label: en ? 'proportional stratified' : 'estratificado proporcional', color: C_PROP, kind: 'line' },
              { label: en ? 'Neyman stratified' : 'estratificado de Neyman', color: C_NEY, kind: 'line' },
              { label: en ? 'population mean' : 'media poblacional', color: 'var(--ink)', kind: 'line' },
            ]}
          />
          <div style={panelTitle}>
            <RichText text={en ? `SRS variance (per unit of $n$), sources of gain: $S^2 \\approx ${num(T, 0)}$` : `Varianza del MAS (por unidad de $n$), de dónde se gana: $S^2 \\approx ${num(T, 0)}$`} />
          </div>
          <svg viewBox={`0 0 ${wC} 32`} width={wC} height={32} role="img" aria-label={en ? 'SRS variance decomposition' : 'Descomposición de la varianza del MAS'} style={{ display: 'block', maxWidth: '100%' }}>
            {segs.map((s, i) => {
              const w = (s.v / T) * (wC - 24);
              const x0 = 12 + (acc / T) * (wC - 24);
              acc += s.v;
              return (
                <g key={i}>
                  <rect x={Math.round(x0 * 100) / 100} y={4} width={Math.max(0, Math.round(w * 100) / 100)} height={24} fill={s.color} opacity={0.85} stroke="var(--viz-surface)" strokeWidth={1.5} />
                  {w > 30 && (
                    <text x={Math.round((x0 + w / 2) * 100) / 100} y={20} textAnchor="middle" style={{ ...TXT, fill: '#fff', fontWeight: 700, fontSize: 11 }}>
                      {num(s.v, 0)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          <Legend
            items={[
              { label: en ? 'remaining with Neyman' : 'lo que queda con Neyman', color: C_NEY, kind: 'area' },
              { label: en ? 'additional gain from Neyman' : 'lo que gana además Neyman', color: C_EXTRA, kind: 'area' },
              { label: en ? 'between strata: already gained by proportional allocation' : 'entre estratos: lo gana ya la proporcional', color: C_PROP, kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
