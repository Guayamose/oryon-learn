import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, r2, Frame, SvgText, panelTitle, scaleOf, linearTicks, pathOf } from './lib';
import TUNE from './tune.json';

/*
  Interactivo 3 de m11-l20: ajuste por fases frente a búsqueda aleatoria.
  Datos: tune.json, generado en local con LightGBM 4.7.0 sobre Higgs (OpenML 23512, barajado con la semilla 0):
  entrenamiento con las primeras 2000 o 20 000 filas, validación (parada temprana y elección) con las 10 000 siguientes
  y prueba con otras 20 000. Rejilla completa de 6 × 4 × 3 × 3 × 4 = 864 configuraciones de num_leaves,
  min_data_in_leaf, feature_fraction, bagging_fraction y lambda_l2, todas con learning_rate 0.1, hasta 3000 árboles
  y parada temprana de 50 rondas. Cada número es la log-loss de una ejecución real con la semilla 0.
  La receta y la búsqueda aleatoria se simulan leyendo esa tabla: una evaluación es leer una casilla.
*/

type DS = '2000' | '20000';
type Order = 'receta' | 'reves';
interface Run3 {
  val: number;
  test: number;
  trees: number;
}
interface Final {
  cfg: Record<string, number>;
  lr01: [number, number, number];
  lr002: [number, number, number];
  seedsVal?: number[];
  seedsTest?: number[];
}
interface Data {
  val: number[];
  test: number[];
  trees: number[];
  default: Run3;
  final: { receta: Final; reves: Final; optimo: Final };
}
const G = TUNE.grid as { nl: number[]; md: number[]; ff: number[]; bf: number[]; l2: number[] };
const DATA = TUNE.datasets as unknown as Record<DS, Data>;
const NCFG = G.nl.length * G.md.length * G.ff.length * G.bf.length * G.l2.length;
const NREP = 2000;
const BMAX = 60;

/** Configuración como índices en (nl, md, ff, bf, l2); el orden de la rejilla es el de itertools.product. */
type Cfg = [number, number, number, number, number];
const idxOf = (c: Cfg) => (((c[0] * G.md.length + c[1]) * G.ff.length + c[2]) * G.bf.length + c[3]) * G.l2.length + c[4];
/** Punto de partida: los valores por defecto de LightGBM, con min_data_in_leaf = 10 (el 20 por defecto no está en la rejilla). */
const START: Cfg = [G.nl.indexOf(31), G.md.indexOf(10), G.ff.indexOf(1), G.bf.indexOf(1), G.l2.indexOf(0)];

interface Phase {
  key: 'comp' | 'mues' | 'reg';
  name: string;
  /** dimensiones que mueve la fase: [eje x, eje y] */
  dims: [number, number | null];
}
const PH: Record<Phase['key'], Phase> = {
  comp: { key: 'comp', name: 'complejidad: num_leaves × min_data_in_leaf', dims: [0, 1] },
  mues: { key: 'mues', name: 'muestreo: feature_fraction × bagging_fraction', dims: [2, 3] },
  reg: { key: 'reg', name: 'regularización: lambda_l2', dims: [4, null] },
};
const ORDERS: Record<Order, Phase['key'][]> = { receta: ['comp', 'mues', 'reg'], reves: ['reg', 'mues', 'comp'] };
const DIMVALS = [G.nl, G.md, G.ff, G.bf, G.l2];

/** Recorre las fases: en cada una evalúa todas las casillas de su corte (en orden de lectura) y se queda con la mejor. */
function recipe(val: number[], order: Order) {
  const cur: Cfg = [START[0], START[1], START[2], START[3], START[4]];
  const seen = new Set<number>();
  const evals: { i: number; phase: number }[] = [];
  const cuts: Cfg[][] = [];
  const chosen: Cfg[] = [];
  ORDERS[order].forEach((pk, pi) => {
    const [dx, dy] = PH[pk].dims;
    const cells: Cfg[] = [];
    const ny = dy === null ? 1 : DIMVALS[dy].length;
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < DIMVALS[dx].length; x++) {
        const c = cur.slice() as Cfg;
        c[dx] = x;
        if (dy !== null) c[dy] = y;
        cells.push(c);
      }
    cuts.push(cells);
    let best = cells[0];
    for (const c of cells) {
      const i = idxOf(c);
      if (!seen.has(i)) {
        seen.add(i);
        evals.push({ i, phase: pi });
      }
      if (val[i] < val[idxOf(best)]) best = c;
    }
    for (let k = 0; k < 5; k++) cur[k] = best[k];
    chosen.push(best.slice() as Cfg);
  });
  return { evals, cuts, chosen };
}

/** Búsqueda aleatoria sin reemplazo: cuantiles del mejor valor de validación tras b evaluaciones, y la configuración final elegida. */
function randomSearch(val: number[], seed: number) {
  const r = rng(seed);
  const best: Float64Array[] = Array.from({ length: BMAX }, () => new Float64Array(NREP));
  const pick: Int32Array[] = Array.from({ length: BMAX }, () => new Int32Array(NREP));
  for (let k = 0; k < NREP; k++) {
    const used = new Set<number>();
    let b = Infinity;
    let bi = -1;
    for (let t = 0; t < BMAX; t++) {
      let i = Math.floor(r.uniform() * NCFG);
      while (used.has(i)) i = Math.floor(r.uniform() * NCFG);
      used.add(i);
      if (val[i] < b) {
        b = val[i];
        bi = i;
      }
      best[t][k] = b;
      pick[t][k] = bi;
    }
  }
  const q = (a: Float64Array, p: number) => {
    const s = Float64Array.from(a).sort();
    return s[Math.min(s.length - 1, Math.floor(p * s.length))];
  };
  return {
    med: best.map((a) => q(a, 0.5)),
    lo: best.map((a) => q(a, 0.1)),
    hi: best.map((a) => q(a, 0.9)),
    raw: best,
    pick,
  };
}

const cfgLabel = (c: Cfg) => `num_leaves ${G.nl[c[0]]}, min_data ${G.md[c[1]]}, ff ${G.ff[c[2]]}, bf ${G.bf[c[3]]}, λ ${G.l2[c[4]]}`;
const cfgOfIdx = (i: number): Cfg => {
  const c: number[] = [];
  let r = i;
  for (let k = 4; k >= 0; k--) {
    c[k] = r % DIMVALS[k].length;
    r = Math.floor(r / DIMVALS[k].length);
  }
  return c as Cfg;
};

function Heat({
  cells,
  dims,
  val,
  done,
  chosen,
  vmin,
  vmax,
  width,
  title,
  active,
  english,
}: {
  cells: Cfg[];
  dims: [number, number | null];
  val: number[];
  done: Set<number>;
  chosen: Cfg | null;
  vmin: number;
  vmax: number;
  width: number;
  title: string;
  active: boolean;
  english: boolean;
}) {
  const [dx, dy] = dims;
  const nx = DIMVALS[dx].length;
  const ny = dy === null ? 1 : DIMVALS[dy].length;
  const lab = dy === null ? 8 : 34;
  const top = 6;
  const bottom = 30;
  const cw = Math.max(26, Math.min(64, (width - lab - 4) / nx));
  const ch = Math.min(30, cw * 0.62);
  const W = r2(lab + nx * cw + 4);
  const H = r2(top + ny * ch + bottom);
  const names = ['num_leaves', 'min_data_in_leaf', 'feature_fraction', 'bagging_fraction', 'lambda_l2'];
  return (
    <div style={{ minWidth: 0, opacity: active ? 1 : 0.92 }}>
      <div style={{ ...panelTitle, color: active ? 'var(--ink-1)' : 'var(--ink-2)' }}>{title}</div>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={title}>
        {cells.map((c, k) => {
          const x = c[dx];
          const y = dy === null ? 0 : c[dy];
          const i = idxOf(c);
          const on = done.has(i);
          const t = Math.max(0, Math.min(1, (vmax - val[i]) / (vmax - vmin)));
          const px = r2(lab + x * cw);
          const py = r2(top + (ny - 1 - y) * ch);
          const sel = chosen && idxOf(chosen) === i;
          return (
            <g key={k}>
              <rect
                x={px + 1}
                y={py + 1}
                width={r2(cw - 2)}
                height={r2(ch - 2)}
                rx={3}
                fill={on ? `color-mix(in srgb, var(--viz-1) ${Math.round(8 + 72 * t)}%, var(--viz-surface))` : 'var(--viz-surface)'}
                stroke={sel ? 'var(--viz-2)' : 'var(--viz-grid)'}
                strokeWidth={sel ? 2.4 : 1}
                strokeDasharray={on ? undefined : '3 3'}
              />
              {on && cw >= 34 ? (
                <SvgText x={px + cw / 2} y={py + ch / 2 + 3.6} anchor="middle" size={cw >= 50 ? 10 : 9} weight={sel ? 700 : 500} color="var(--ink-1)">
                  {num(val[i], cw >= 50 ? 4 : 3)}
                </SvgText>
              ) : null}
            </g>
          );
        })}
        {DIMVALS[dx].map((v, x) => (
          <text key={`x${x}`} x={r2(lab + x * cw + cw / 2)} y={r2(top + ny * ch + 12)} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, fill: 'var(--viz-text)' }}>
            {v}
          </text>
        ))}
        <text x={r2(lab + (nx * cw) / 2)} y={H - 3} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, fill: 'var(--ink-2)' }}>
          {names[dx]}
        </text>
        {dy !== null &&
          DIMVALS[dy].map((v, y) => (
            <text key={`y${y}`} x={lab - 4} y={r2(top + (ny - 1 - y) * ch + ch / 2 + 3.5)} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, fill: 'var(--viz-text)' }}>
              {v}
            </text>
          ))}
      </svg>
      {dy !== null && <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.68rem', color: 'var(--ink-2)', margin: '0 0 0 0.25rem' }}>{english ? 'rows' : 'filas'}: {names[dy]}</div>}
    </div>
  );
}

export default function TuningPhaseExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(680, 260);
  const [ds, setDs] = useState<DS>('2000');
  const [order, setOrder] = useState<Order>('receta');
  const [budget, setBudget] = useState(35);
  const d = DATA[ds];

  const rec = useMemo(() => recipe(d.val, order), [d, order]);
  const rs = useMemo(() => randomSearch(d.val, ds === '2000' ? 7 : 8), [d, ds]);
  const stats = useMemo(() => {
    let gmin = Infinity;
    let gi = 0;
    d.val.forEach((v, i) => {
      if (v < gmin) {
        gmin = v;
        gi = i;
      }
    });
    const sorted = d.val.slice().sort((a, b) => a - b);
    return { gmin, gi, q90: sorted[Math.floor(0.9 * sorted.length)], vmax: sorted[sorted.length - 1] };
  }, [d]);

  const nRec = rec.evals.length;
  const b = Math.min(budget, BMAX);
  // estado de la receta tras b evaluaciones
  const done = new Set(rec.evals.slice(0, b).map((e) => e.i));
  const recBest: number[] = [];
  let bb = Infinity;
  let bIdx = -1;
  rec.evals.forEach((e, k) => {
    if (d.val[e.i] < bb) {
      bb = d.val[e.i];
      bIdx = e.i;
    }
    recBest[k] = bb;
  });
  let curBest = Infinity;
  let curIdx = -1;
  for (const e of rec.evals.slice(0, b))
    if (d.val[e.i] < curBest) {
      curBest = d.val[e.i];
      curIdx = e.i;
    }
  const phaseNow = b >= nRec ? 3 : rec.evals[b - 1]?.phase ?? 0;
  const randMed = rs.med[b - 1];
  const beat = Array.from(rs.raw[b - 1]).filter((v) => v <= curBest + 1e-12).length / NREP;
  const def = d.default;
  const fin = d.final[order];
  const range = (a?: number[]) => (a ? `${num(Math.min(...a), 4)} ${english ? "to" : "a"} ${num(Math.max(...a), 4)}` : '');
  // prueba de lo elegido por la búsqueda aleatoria (mediana entre repeticiones) y por la receta
  const randTest = (() => {
    const s = Array.from(rs.pick[b - 1], (i) => d.test[i]).sort((x, y) => x - y);
    return s[Math.floor(s.length / 2)];
  })();

  const W = Math.max(260, w);
  const FR: Record<Phase['key'], number> = { comp: 1.25, mues: 1, reg: 0.9 };
  const frSum = FR.comp + FR.mues + FR.reg;
  const H2 = narrow ? 220 : 240;
  const mg = { l: 50, r: 12, t: 12, b: 34 };
  const yLo = stats.gmin - 0.002;
  const yHi = Math.min(stats.vmax, def.val + 0.006);
  const sx = scaleOf(1, BMAX, mg.l, W - mg.r);
  const sy = scaleOf(yLo, yHi, H2 - mg.b, mg.t);
  const cy = (v: number) => sy(Math.min(yHi, Math.max(yLo, v)));
  const xs = Array.from({ length: BMAX }, (_, i) => i + 1);
  const band = `${pathOf(xs.map((x) => [sx(x), cy(rs.hi[x - 1])]))}${pathOf(xs.slice().reverse().map((x) => [sx(x), cy(rs.lo[x - 1])])).replace(/^M/, 'L')}Z`;
  const recPts: [number, number][] = [];
  recBest.slice(0, BMAX).forEach((v, k) => {
    if (k > 0) recPts.push([sx(k + 1), cy(recBest[k - 1])]);
    recPts.push([sx(k + 1), cy(v)]);
  });
  const phaseStarts = ORDERS[order].map((_, pi) => rec.evals.findIndex((e) => e.phase === pi) + 1).filter((x) => x > 0);

  const curCfg = curIdx >= 0 ? cfgOfIdx(curIdx) : START;
  const chosenPerPhase = rec.chosen;
  const msg = english ? (b < nRec ? `With ${b} evaluations the recipe is at phase ${phaseNow + 1} of 3. Its best validation score is ${num(curBest, 4)}; the median of 2,000 random searches at the same budget is ${num(randMed, 4)}.` : `The recipe finishes in ${nRec} evaluations with ${num(bb, 4)} validation loss, ${num(bb - stats.gmin, 4)} from the optimum of ${NCFG} configurations. With ${b} evaluations, ${num(100 * beat, 0)}% of random searches match or beat it.`) :
    b < nRec
      ? `Con ${b} evaluaciones la receta va por la fase ${phaseNow + 1} de 3. Su mejor validación es ${num(curBest, 4)}; la mediana de 2000 búsquedas aleatorias con el mismo presupuesto, ${num(randMed, 4)}.`
      : `La receta termina en ${nRec} evaluaciones con ${num(bb, 4)} en validación, a ${num(bb - stats.gmin, 4)} del óptimo de las ${NCFG} configuraciones. Con ${b} evaluaciones, ${num(100 * beat, 0)} % de las búsquedas aleatorias la igualan o mejoran.`;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setDs('2000');
        setOrder('receta');
        setBudget(35);
      }}
      hint={english ? "Move the budget: cells are revealed in recipe order. Switch to 20,000 rows and see where the complexity optimum falls; reverse the phase order." : "Mueve el presupuesto: las casillas se descubren en el orden de la receta. Cambia a 20 000 filas y mira dónde cae el óptimo de complejidad; invierte el orden de las fases."}
      controls={
        <>
          <Segmented label={english ? "Training rows" : "Filas de entrenamiento"} value={ds} onChange={setDs} options={[{ value: '2000', label: '2000' }, { value: '20000', label: '20 000' }]} />
          <Segmented label={english ? "Phase order" : "Orden de las fases"} value={order} onChange={setOrder} options={[{ value: 'receta', label: english ? 'complexity first' : 'complejidad primero' }, { value: 'reves', label: english ? 'regularization first' : 'regularización primero' }]} />
          <Slider label={english ? "Budget (evaluations)" : "Presupuesto (evaluaciones)"} value={budget} min={1} max={BMAX} step={1} onChange={setBudget} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? "Recipe: best validation log-loss" : "Receta: mejor log-loss de validación"} value={num(curBest, 4)} color="var(--viz-1)" emphasis />
          <Readout label={english ? "Random: median [10%, 90%]" : "Aleatoria: mediana [10 %, 90 %]"} value={`${num(randMed, 4)} [${num(rs.lo[b - 1], 4)}, ${num(rs.hi[b - 1], 4)}]`} color="var(--viz-8)" />
          <Readout label={english ? "LightGBM defaults (31 leaves, 20 per leaf)" : "Por defecto de LightGBM (31 hojas, 20 por hoja)"} value={num(def.val, 4)} color="var(--ink-3)" />
          <Readout label={english ? `Optimum of ${NCFG} configurations` : `Óptimo de las ${NCFG} configuraciones`} value={num(stats.gmin, 4)} color="var(--ink-2)" />
          <Readout label={english ? "Test: recipe / random median / default" : "Prueba: receta / mediana aleatoria / por defecto"} value={`${num(d.test[curIdx], 4)} / ${num(randTest, 4)} / ${num(def.test, 4)}`} />
          <Readout label={english ? "Trees for the recipe configuration (η = 0.1)" : "Árboles de la configuración de la receta (η = 0.1)"} value={String(d.trees[curIdx])} />
          {b >= nRec && (
            <>
              <Readout label={english ? "Final phase, same configuration with η = 0.02: validation / test / trees" : "Última fase, misma configuración con η = 0.02: validación / prueba / árboles"} value={`${num(fin.lr002[0], 4)} / ${num(fin.lr002[1], 4)} / ${fin.lr002[2]}`} color="var(--viz-1)" />
              {fin.seedsVal && (fin.cfg.ff < 1 || fin.cfg.bf < 1) ? (
                <Readout label={english ? "Same configuration, seeds 1 to 5: validation; test" : "Misma configuración, semillas 1 a 5: validación; prueba"} value={`${range(fin.seedsVal)}; ${range(fin.seedsTest)}`} />
              ) : (
                <Readout label={english ? "Seeds 1 to 5" : "Semillas 1 a 5"} value={english ? 'no sampling: identical' : 'sin muestreo: idénticas'} />
              )}
            </>
          )}
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : ORDERS[order].map((pk) => `minmax(0, ${FR[pk]}fr)`).join(' '), gap: '0.75rem', alignItems: 'start' }}>
          {ORDERS[order].map((pk, pi) => {
            const startedPhase = rec.evals.slice(0, b).some((e) => e.phase === pi) || pi === 0;
            return (
              <Heat
                key={pk}
                cells={rec.cuts[pi]}
                dims={PH[pk].dims}
                val={d.val}
                done={done}
                chosen={b >= nRec || (startedPhase && phaseNow > pi) ? chosenPerPhase[pi] : null}
                vmin={stats.gmin}
                vmax={stats.q90}
                width={narrow ? W : Math.floor(((W - 24) * FR[pk]) / frSum)}
                title={english ? `Phase ${pi + 1}, ${pk === "comp" ? "complexity" : pk === "mues" ? "sampling" : "regularization: lambda_l2"}` : `Fase ${pi + 1}, ${PH[pk].name}`}
                english={english}
                active={phaseNow === pi}
              />
            );
          })}
        </div>
        <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
          <RichText text={english ? `Best validation log-loss found versus evaluations (${ds === "2000" ? "2000" : "20 000"} rows). Current recipe configuration: ${cfgLabel(curCfg)}.` : `Mejor log-loss de validación encontrada frente al número de evaluaciones (${ds === '2000' ? '2000' : '20 000'} filas). Configuración actual de la receta: ${cfgLabel(curCfg)}.`} />
        </div>
        <Frame width={W} height={H2} m={mg} sx={sx} sy={sy} xTicks={linearTicks(0, BMAX, narrow ? 4 : 6).filter((t) => t.v >= 1)} yTicks={linearTicks(yLo, yHi, 4)} xLabel={english ? "evaluations" : "evaluaciones"} ariaLabel={english ? "Best value found versus budget" : "Mejor valor encontrado frente al presupuesto"}>
          <path d={band} fill="var(--viz-8)" opacity={0.14} />
          <path d={pathOf(xs.map((x) => [sx(x), cy(rs.med[x - 1])]))} fill="none" stroke="var(--viz-8)" strokeWidth={2} />
          <line x1={mg.l} x2={W - mg.r} y1={cy(def.val)} y2={cy(def.val)} stroke="var(--ink-3)" strokeDasharray="5 4" />
          <line x1={mg.l} x2={W - mg.r} y1={cy(stats.gmin)} y2={cy(stats.gmin)} stroke="var(--ink-2)" strokeDasharray="2 3" />
          {phaseStarts.slice(1).map((x, k) => (
            <line key={k} x1={sx(x - 0.5)} x2={sx(x - 0.5)} y1={mg.t} y2={H2 - mg.b} stroke="var(--viz-grid)" strokeWidth={1.4} />
          ))}
          <path d={pathOf(recPts)} fill="none" stroke="var(--viz-1)" strokeWidth={2.6} />
          <line x1={sx(b)} x2={sx(b)} y1={mg.t} y2={H2 - mg.b} stroke="var(--viz-2)" strokeWidth={1.6} />
          <circle cx={sx(Math.min(b, nRec))} cy={cy(curBest)} r={4.5} fill="var(--viz-surface)" stroke="var(--viz-1)" strokeWidth={2.2} />
          <SvgText x={W - mg.r - 4} y={cy(def.val) - 5} anchor="end" size={10} color="var(--ink-3)">
            {english ? 'default' : 'por defecto'}
          </SvgText>
          <SvgText x={W - mg.r - 4} y={cy(stats.gmin) + 13} anchor="end" size={10} color="var(--ink-2)">
            {english ? 'grid optimum' : 'óptimo de la rejilla'}
          </SvgText>
        </Frame>
      </div>
      <Legend
        items={[
          { label: english ? 'phased recipe' : 'receta por fases', color: 'var(--viz-1)', kind: 'line' },
          { label: english ? 'random search: median and 10%–90% band' : 'búsqueda aleatoria: mediana y banda 10 % a 90 %', color: 'var(--viz-8)', kind: 'area' },
          { label: english ? 'selected budget' : 'presupuesto elegido', color: 'var(--viz-2)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
