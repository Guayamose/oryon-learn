import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Widget, Segmented, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, f2, pctf, rng, nctCdf, partialShuffle, enumerateStat, twoSampleStat, mean, variance, DATASETS, STAT_LABEL, thousands, type StatKind } from './lib';

/*
  Interactivo 1 de m05-l14: barajar etiquetas.
  Pregunta: si la etiqueta «tratamiento» no significara nada, ¿qué diferencias produciría el azar, y dónde cae la observada?
  Datos: 8 tiempos de tarea con la interfaz antigua (control) y 8 con la nueva (tratamiento), fijos. Cada pulsación reparte
  al azar las 16 etiquetas (8 y 8), recalcula el estadístico elegido y lo añade al histograma. La línea discontinua negra es el
  estadístico observado; lo rojo son las barajadas tan extremas o más que él (en valor absoluto). La línea gris es la
  distribución de permutación EXACTA, enumerando las C(16, 8) = 12 870 asignaciones. El valor p de Monte Carlo es (b + 1)/(m + 1).
  Lecturas: estadístico observado, m barajados, b extremos, p de Monte Carlo, p exacto, error típico de Monte Carlo y p del t de Welch.
*/

const N1 = 8;
const NB = 41;
const MAX_M = 20000;
const C_A = 'var(--viz-1)';
const C_B = 'var(--viz-2)';
const C_EXT = 'var(--viz-8)';
const C_OTHER = 'var(--viz-1)';
const R_DOT = 6.2;

interface Store {
  m: number;
  b: number;
  ext: Float64Array;
  oth: Float64Array;
  idx: Int32Array;
  treated: boolean[];
  g: ReturnType<typeof rng>;
}

const trueLabels = () => Array.from({ length: 2 * N1 }, (_, i) => i >= N1);

function newStore(): Store {
  return { m: 0, b: 0, ext: new Float64Array(NB), oth: new Float64Array(NB), idx: Int32Array.from({ length: 2 * N1 }, (_, i) => i), treated: trueLabels(), g: rng(2024) };
}

/** Posición vertical de cada punto en su fila, evitando solapes (enjambre simple). */
function swarm(xs: number[], r: number): number[] {
  const order = xs.map((x, i) => i).sort((i, j) => xs[i] - xs[j]);
  const placed: { x: number; y: number }[] = [];
  const out = new Array<number>(xs.length).fill(0);
  for (const i of order) {
    let best = 0;
    for (let k = 0; k < 12; k++) {
      const cand = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * r * 1.85;
      if (placed.every((p) => Math.hypot(p.x - xs[i], p.y - cand) >= r * 2 - 0.2)) {
        best = cand;
        break;
      }
    }
    placed.push({ x: xs[i], y: best });
    out[i] = best;
  }
  return out;
}

export default function ShuffleLabels({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [dsIdx, setDsIdx] = useState(0);
  const [kind, setKind] = useState<StatKind>('mean');
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(420, 260);

  const ds = DATASETS[dsIdx];
  const y = useMemo(() => [...ds.control, ...ds.treated], [ds]);
  const obs = twoSampleStat(kind, ds.control, ds.treated);

  const exact = useMemo(() => enumerateStat(y, N1, kind), [y, kind]);
  const exactP = useMemo(() => {
    let c = 0;
    for (let i = 0; i < exact.length; i++) if (Math.abs(exact[i]) >= Math.abs(obs) - 1e-9) c++;
    return { p: c / exact.length, c, total: exact.length };
  }, [exact, obs]);

  const R = useMemo(() => {
    let mx = 0;
    for (let i = 0; i < exact.length; i++) mx = Math.max(mx, Math.abs(exact[i]));
    return Math.max(mx * 1.04, Math.abs(obs) * 1.08, 1e-6);
  }, [exact, obs]);

  const store = useMemo(() => newStore(), [dsIdx, kind]);
  void tick;

  const add = (k: number) => {
    const s = store;
    const bw = (2 * R) / NB;
    const a: number[] = new Array(N1);
    const b: number[] = new Array(N1);
    for (let it = 0; it < k && s.m < MAX_M; it++) {
      partialShuffle(s.idx, N1, s.g);
      const flag = new Array<boolean>(2 * N1).fill(false);
      let ia = 0;
      let ib = 0;
      for (let i = 0; i < N1; i++) flag[s.idx[i]] = true;
      for (let i = 0; i < 2 * N1; i++) {
        if (flag[i]) b[ib++] = y[i];
        else a[ia++] = y[i];
      }
      const v = twoSampleStat(kind, a, b);
      const bin = Math.min(NB - 1, Math.max(0, Math.floor((v + R) / bw)));
      s.m++;
      if (Math.abs(v) >= Math.abs(obs) - 1e-9) {
        s.b++;
        s.ext[bin]++;
      } else s.oth[bin]++;
      s.treated = flag;
    }
    setTick((t) => t + 1);
  };

  const clearCount = useRef(0);
  const addRef = useRef(add);
  addRef.current = add;
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const m = store.m;
      if (m >= MAX_M) {
        setPlaying(false);
        return;
      }
      addRef.current(m < 12 ? 1 : m < 80 ? 4 : m < 500 ? 25 : 120);
    }, 90);
    return () => window.clearInterval(id);
  }, [playing, store]);

  const reset = () => {
    setDsIdx(0);
    setKind('mean');
    clear();
  };
  const clear = () => {
    setPlaying(false);
    store.m = 0;
    store.b = 0;
    store.ext.fill(0);
    store.oth.fill(0);
    store.treated = trueLabels();
    clearCount.current += 1;
    store.g = rng(2024 + 97 * clearCount.current);
    setTick((t) => t + 1);
  };

  /* ---------- panel de puntos ---------- */
  const lo = Math.min(...y) - 4;
  const hi = Math.max(...y) + 4;
  const hA = narrow ? 168 : 186;
  const mA = { l: 12, r: 12, t: 12, b: 34 };
  const sxA = scaleOf(lo, hi, mA.l, wA - mA.r);
  const rowY = [mA.t + (hA - mA.t - mA.b) * 0.27, mA.t + (hA - mA.t - mA.b) * 0.74];
  const lab = store.treated;
  const gA: number[] = [];
  const gB: number[] = [];
  y.forEach((v, i) => (lab[i] ? gB : gA).push(i));
  const offs = new Array<number>(y.length).fill(0);
  [gA, gB].forEach((grp) => {
    const o = swarm(grp.map((i) => sxA(y[i])), R_DOT);
    grp.forEach((i, k) => (offs[i] = Math.round(o[k] * 100) / 100));
  });
  const meanA = mean(gA.map((i) => y[i]));
  const meanB = mean(gB.map((i) => y[i]));
  const curStat = twoSampleStat(kind, gA.map((i) => y[i]), gB.map((i) => y[i]));
  const isTrue = store.m === 0;

  /* ---------- histograma ---------- */
  const hB = narrow ? 230 : 262;
  const mB = { l: 14, r: 12, t: 14, b: 38 };
  const sxB = scaleOf(-R, R, mB.l, wB - mB.r);
  const bw = (2 * R) / NB;
  const exactDens = useMemo(() => {
    const d = new Float64Array(NB);
    for (let i = 0; i < exact.length; i++) d[Math.min(NB - 1, Math.max(0, Math.floor((exact[i] + R) / bw)))] += 1 / exact.length / bw;
    return d;
  }, [exact, R, bw]);
  let ymax = 0;
  for (let k = 0; k < NB; k++) ymax = Math.max(ymax, exactDens[k], store.m ? (store.ext[k] + store.oth[k]) / store.m / bw : 0);
  const syB = scaleOf(0, ymax * 1.12, hB - mB.b, mB.t);
  const bars: ReactNode[] = [];
  for (let k = 0; k < NB; k++) {
    const c = -R + (k + 0.5) * bw;
    if (Math.abs(c) >= Math.abs(obs) - 1e-9 && exactDens[k] > 0) {
      bars.push(<rect key={`x${k}`} x={sxB(-R + k * bw)} y={syB(exactDens[k])} width={sxB(-R + (k + 1) * bw) - sxB(-R + k * bw)} height={syB(0) - syB(exactDens[k])} fill={C_EXT} fillOpacity={0.16} />);
    }
    const x0 = sxB(-R + k * bw);
    const x1 = sxB(-R + (k + 1) * bw);
    const dOth = store.m ? store.oth[k] / store.m / bw : 0;
    const dExt = store.m ? store.ext[k] / store.m / bw : 0;
    const yo = syB(dOth);
    const ye = syB(dOth + dExt);
    if (dOth > 0) bars.push(<rect key={`o${k}`} x={x0 + 0.6} y={yo} width={Math.max(0.5, x1 - x0 - 1.2)} height={syB(0) - yo} fill={C_OTHER} fillOpacity={0.55} />);
    if (dExt > 0) bars.push(<rect key={`e${k}`} x={x0 + 0.6} y={ye} width={Math.max(0.5, x1 - x0 - 1.2)} height={yo - ye} fill={C_EXT} fillOpacity={0.85} />);
  }
  let exactPath = '';
  for (let k = 0; k < NB; k++) {
    const x0 = sxB(-R + k * bw);
    const x1 = sxB(-R + (k + 1) * bw);
    exactPath += `${k === 0 ? 'M' : 'L'}${x0},${syB(exactDens[k])}L${x1},${syB(exactDens[k])}`;
  }

  const m = store.m;
  const bcount = store.b;
  const pMC = (bcount + 1) / (m + 1);
  const se = m > 0 ? Math.sqrt((exactP.p * (1 - exactP.p)) / m) : NaN;

  /* t de Welch clásico, para comparar */
  const welchP = useMemo(() => {
    const v1 = variance(ds.control) / N1;
    const v2 = variance(ds.treated) / N1;
    const t = (mean(ds.treated) - mean(ds.control)) / Math.sqrt(v1 + v2);
    const nu = (v1 + v2) ** 2 / ((v1 * v1) / (N1 - 1) + (v2 * v2) / (N1 - 1));
    return 2 * (1 - nctCdf(Math.abs(t), nu, 0));
  }, [ds]);

  const fmtStat = (v: number) => f2(v, kind === 't' ? 2 : 1);

  const message =
    m === 0
      ? (en ? "Labels are in their original places. Press “Shuffle” and watch points redistribute between the two groups." : 'Las etiquetas están en su sitio. Pulsa «Barajar» y mira cómo se redistribuyen los puntos entre los dos grupos.')
      : m < 30
        ? `Con ${m} barajados el valor p aún salta mucho: ${bcount} extremos de ${m}. Sigue.`
        : `Con ${thousands(m)} barajados, ${thousands(bcount)} fueron tan extremos como lo observado: $\\hat p = (${bcount} + 1)/(${m} + 1) = ${f2(pMC, 4)}$ frente al valor exacto ${f2(exactP.p, 4)}.`;

  const statLabel = en ? ({ mean: "Mean difference", median: "Median difference", t: "Welch t statistic" } as Record<StatKind, string>)[kind] : STAT_LABEL[kind];
  const messageEn = m === 0 ? "Labels are in their original places. Press Shuffle to see the groups redistribute." : m < 30 ? `With ${m} shuffles, the p-value still jumps: ${bcount} extreme out of ${m}. Keep going.` : `Of ${thousands(m)} shuffles, ${thousands(bcount)} were at least as extreme as observed: $\\hat p = (${bcount} + 1)/(${m} + 1) = ${f2(pMC, 4)}$ versus exact value ${f2(exactP.p, 4)}.`;
  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Shuffle ×1 several times to see each assignment. Then use ×1000: the histogram approaches the gray curve and $\\hat p$ approaches the exact value. Try “No effect” and “With an outlier”, and test the median." : "Barajar ×1 varias veces para ver cada reparto. Luego ×1000: el histograma tiende a la curva gris y $\\hat p$ se acerca al valor exacto. Cambia a «Sin efecto» y a «Con un atípico», y prueba la mediana."}
      controls={
        <>
          <Segmented label={en ? "Data" : "Datos"} value={String(dsIdx)} options={DATASETS.map((d, i) => ({ value: String(i), label: en ? ({ moderate: "Moderate effect", null: "No effect", outlier: "With an outlier" } as Record<string, string>)[d.key] : d.label }))} onChange={(v) => { setPlaying(false); setDsIdx(Number(v)); }} />
          <Segmented label={en ? "Statistic" : "Estadístico"} value={kind} options={(['mean', 'median', 't'] as StatKind[]).map((k) => ({ value: k, label: k === 'mean' ? (en ? "Mean difference" : 'Dif. de medias') : k === 'median' ? (en ? "Median difference" : 'Dif. de medianas') : (en ? "Welch t" : 't de Welch') }))} onChange={(v) => { setPlaying(false); setKind(v); }} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button variant="primary" onClick={() => add(1)}>{en ? "Shuffle ×1" : "Barajar ×1"}</Button>
            <Button onClick={() => add(10)}>×10</Button>
            <Button onClick={() => add(100)}>×100</Button>
            <Button onClick={() => add(1000)}>×1000</Button>
            <Button onClick={() => setPlaying((p) => !p)}>{playing ? (en ? "Pause" : 'Pausar') : (en ? "Play" : 'Reproducir')}</Button>
            <Button onClick={clear}>{en ? "Clear" : "Vaciar"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={`${statLabel} ${en ? "observed (treatment − control)" : "observada (trat. − control)"}`} value={fmtStat(obs)} color={C_B} />
          <Readout label={en ? "Shuffles $m$ | at least as extreme $b$" : "Barajados $m$ | tan extremos $b$"} value={`${thousands(m)} | ${thousands(bcount)}`} />
          <Readout label={en ? "Monte Carlo p-value $(b+1)/(m+1)$" : "Valor p de Monte Carlo $(b+1)/(m+1)$"} value={m === 0 ? (en ? "n/a" : 'n/d') : f2(pMC, m < 1000 ? 3 : 4)} emphasis color={C_EXT} />
          <Readout label={`${en ? "Exact p-value" : "Valor p exacto"} (${thousands(exactP.total)} ${en ? "assignments" : "asignaciones"})`} value={`${f2(exactP.p, 4)}  (${thousands(exactP.c)}/${thousands(exactP.total)})`} />
          <Readout label={en ? "Monte Carlo standard error" : "Error típico de Monte Carlo"} value={Number.isFinite(se) ? `±${f2(se, 4)}` : (en ? "n/a" : 'n/d')} />
          <Readout label={en ? "Welch $t$ p-value (reference)" : "Valor p del $t$ de Welch (referencia)"} value={f2(welchP, 4)} />
          <Callout tone={m === 0 ? 'info' : Math.abs(pMC - exactP.p) < 2.5 * (se || 1) ? 'good' : 'info'}>
            <RichText text={en ? messageEn : message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={isTrue ? (en ? "True labels: task time (s) by group" : 'Etiquetas reales: tiempo de tarea (s) por grupo') : en ? `Shuffle ${thousands(m)}: the same 16 values with randomly assigned labels` : `Barajado nº ${thousands(m)}: las mismas 16 cifras con etiquetas repartidas al azar`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={scaleOf(0, 1, hA - mA.b, mA.t)} xTicks={linearTicks(lo, hi, 6)} yTicks={[]} xLabel={en ? "task completion time (s)" : "tiempo hasta completar la tarea (s)"} ariaLabel={en ? "Dot plot of 16 times with current control and treatment labels" : "Diagrama de puntos de los 16 tiempos con las etiquetas actuales de control y tratamiento"}>
              <line x1={mA.l} x2={wA - mA.r} y1={rowY[0] + 22} y2={rowY[0] + 22} stroke="var(--viz-grid)" />
              {y.map((v, i) => {
                const g = lab[i] ? 1 : 0;
                return (
                  <g key={i} style={{ transform: `translate(${sxA(v)}px, ${rowY[g] + offs[i]}px)`, transition: 'transform 0.45s cubic-bezier(.3,.7,.3,1)' }}>
                    <circle r={R_DOT} fill={g ? C_B : C_A} fillOpacity={0.9} stroke="var(--viz-surface)" strokeWidth={1.2} style={{ transition: 'fill 0.3s' }} />
                  </g>
                );
              })}
              {[
                [meanA, rowY[0], C_A],
                [meanB, rowY[1], C_B],
              ].map(([mu, ry, col], k) => (
                <line key={k} x1={sxA(mu as number)} x2={sxA(mu as number)} y1={(ry as number) - 17} y2={(ry as number) + 17} stroke={col as string} strokeWidth={2.4} strokeLinecap="round" style={{ transition: 'all 0.45s' }} />
              ))}
              <SvgText x={mA.l + 2} y={rowY[0] - 20} color={C_A} size={11}>control (8)</SvgText>
              <SvgText x={mA.l + 2} y={rowY[1] - 20} color={C_B} size={11}>tratamiento (8)</SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend items={[{ label: 'control', color: C_A, kind: 'dot' }, { label: (en ? "treatment" : 'tratamiento'), color: C_B, kind: 'dot' }, { label: (en ? "group mean (line)" : 'media del grupo (trazo)'), color: 'var(--ink-2)', kind: 'line' }]} />
          </div>
          <div style={{ ...panelTitle, marginTop: '0.2rem' }}>
            <RichText text={`${statLabel} ${en ? "with these labels" : "con estas etiquetas"}: $${f2(curStat, kind === 't' ? 2 : 1)}$`} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Permutation distribution of the statistic" : "Distribución de permutación del estadístico"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(-R, R, 6)} yTicks={[]} xLabel={`${statLabel.toLowerCase()} ${en ? "with shuffled labels" : "con etiquetas barajadas"}`} ariaLabel={en ? "Histogram of the statistic across shuffled assignments, with exact distribution and observed value" : "Histograma de los valores del estadístico en las asignaciones barajadas, con la distribución exacta y el valor observado"}>
              {bars}
              <path d={exactPath} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} />
              <line x1={sxB(obs)} x2={sxB(obs)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={2} strokeDasharray="5 3" />
              <line x1={sxB(-obs)} x2={sxB(-obs)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="2 4" />
              <SvgText x={sxB(obs) + (obs > 0 ? -5 : 5)} y={mB.t + 12} anchor={obs > 0 ? 'end' : 'start'} color="var(--ink)" size={10.5}>observado</SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend items={[{ label: (en ? "shuffle at least as extreme" : 'barajado tan extremo'), color: C_EXT, kind: 'area' }, { label: (en ? "less extreme shuffle" : 'barajado menos extremo'), color: C_OTHER, kind: 'area' }, { label: (en ? "exact distribution" : 'distribución exacta'), color: 'var(--ink-2)', kind: 'line' }, { label: (en ? "observed (and its symmetric counterpart)" : 'observado (y su simétrico)'), color: 'var(--ink)', kind: 'dash' }]} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
