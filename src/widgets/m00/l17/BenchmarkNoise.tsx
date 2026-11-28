import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Toggle, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { session, estimate, replicate, quantile, num, pct, spct, px, useNarrow, useWidth, WARM_N, type NoiseCfg, type Stat } from './lib';

/*
  Interactivo 2 de m00-l17: el benchmark ruidoso.
  Pregunta: ¿cuándo dos versiones parecen distintas sin serlo y cuántas repeticiones hacen falta para ver una mejora del 5 %?
  Cada sesión mide n veces A y n veces B (τ_B = τ_A (1 − δ)) con ruido gaussiano relativo, calentamiento (las primeras
  medidas de cada versión son más lentas), atípicos (interrupciones: con probabilidad 6 % se suma un retraso exponencial)
  y deriva térmica (la máquina se ralentiza un 8 % a lo largo de la sesión). Arriba, una sesión; abajo, la distribución
  de la mejora estimada 1 − S(B)/S(A) sobre 400 sesiones, con el estadístico S elegido. La lectura «n necesario» repite
  la simulación para varios n y busca el menor que mide una mejora real del 5 % con error menor que 2.5 puntos en el
  95 % de las sesiones.
*/

const N_OPTS = [3, 5, 7, 10, 15, 20, 30, 50, 75, 100, 150, 200];
const GRID = [3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 300, 500];
const R = 400;
const TAU = 10;
const STAT_LABEL: Record<Stat, string> = { mean: 'media', median: 'mediana', min: 'mínimo' };

const INIT = { delta: 0, nIdx: 1, cv: 0.02, warm: true, outliers: true, drift: true, order: 'seq' as const, dropWarm: false, stat: 'mean' as Stat };

export default function BenchmarkNoise({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const statLabel = english ? { mean: 'mean', median: 'median', min: 'minimum' } : STAT_LABEL;
  const [delta, setDelta] = useState(INIT.delta);
  const [nIdx, setNIdx] = useState(INIT.nIdx);
  const [cv, setCv] = useState(INIT.cv);
  const [warm, setWarm] = useState(INIT.warm);
  const [outliers, setOutliers] = useState(INIT.outliers);
  const [drift, setDrift] = useState(INIT.drift);
  const [order, setOrder] = useState<'seq' | 'inter'>(INIT.order);
  const [dropWarm, setDropWarm] = useState(INIT.dropWarm);
  const [stat, setStat] = useState<Stat>(INIT.stat);
  const [seed, setSeed] = useState(3);
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(640);

  const n = N_OPTS[nIdx];
  const cfg: NoiseCfg = { tau: TAU, delta, n, cv, warm, outliers, drift, order, dropWarm };
  const key = JSON.stringify(cfg) + stat;
  const ms = useMemo(() => session(cfg, seed), [key, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const est = estimate(ms, cfg, stat);
  const ds = useMemo(() => replicate(cfg, stat, R, 11).sort((a, b) => a - b), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const med = quantile(ds, 0.5);
  const q05 = quantile(ds, 0.05);
  const q95 = quantile(ds, 0.95);
  const okSign = ds.filter((d) => d > 0).length / R;
  const okErr = ds.filter((d) => Math.abs(d - delta) < 0.025).length / R;
  const spurious = ds.filter((d) => Math.abs(d) > 0.02).length / R;

  // n necesario para medir una mejora real del 5 % con error < 2.5 puntos en el 95 % de las sesiones
  const needKey = JSON.stringify({ ...cfg, delta: 0, n: 0 }) + stat;
  const needed = useMemo(() => {
    for (const m of GRID) {
      const c: NoiseCfg = { ...cfg, delta: 0.05, n: m };
      if (dropWarm && m <= WARM_N) continue;
      const d = replicate(c, stat, 300, 5);
      const ok = d.filter((x) => Math.abs(x - 0.05) < 0.025).length / d.length;
      if (ok >= 0.95) return m;
    }
    return null;
  }, [needKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const ideal = !warm && !outliers && !drift;
  const gauss = stat === 'min' ? null : Math.ceil(((1.96 * Math.SQRT2 * (stat === 'median' ? Math.sqrt(Math.PI / 2) : 1) * cv) / 0.025) ** 2);

  // --- gráfico de la sesión ---
  const H1 = narrow ? 160 : 200;
  const M = { l: 40, r: 10, t: 10, b: 22 };
  const yMax = TAU * (warm ? 2.9 : outliers ? 1.9 : 1.25);
  const yMin = TAU * Math.max(0, 1 - delta - 4 * cv - 0.04);
  const sx = (k: number) => px(M.l + ((W - M.l - M.r) * (k + 0.5)) / (2 * n));
  const sy = (t: number) => px(M.t + ((H1 - M.t - M.b) * (yMax - Math.min(t, yMax))) / (yMax - yMin));
  const yTicks = niceTicks(yMin, yMax, 4);
  const r = n > 60 ? 2 : n > 20 ? 2.6 : 3.4;

  // --- histograma de la mejora estimada ---
  const H2 = narrow ? 130 : 170;
  const lo = -0.2;
  const hi = 0.2;
  const bw = 0.01;
  const nb = Math.round((hi - lo) / bw);
  const counts = Array(nb).fill(0);
  let outL = 0;
  let outR = 0;
  for (const d of ds) {
    if (d < lo) outL++;
    else if (d >= hi) outR++;
    else counts[Math.floor((d - lo) / bw)]++;
  }
  const cMax = Math.max(1, ...counts);
  const hx = (d: number) => px(M.l + ((W - M.l - M.r) * (d - lo)) / (hi - lo));
  const hy = (c: number) => px(H2 - M.b - ((H2 - M.t - M.b) * c) / cMax);

  const status = (() => {
    if (english) {
      if (delta === 0) return spurious > 0.2
        ? { tone: 'warn' as const, text: `The two versions are identical, yet ${pct(spurious, 0)} of sessions “see” a difference over 2%${Math.abs(med) > 0.01 ? `, and the typical difference is ${spct(med)}: bias rather than noise` : ''}.` }
        : { tone: 'good' as const, text: `With this method only ${pct(spurious, 0)} of sessions see an apparent difference over 2% between identical versions.` };
      if (Math.abs(med - delta) > 0.015) return { tone: 'warn' as const, text: `Bias: the actual improvement is ${spct(delta)}, but the typical estimate is ${spct(med)}. More repetitions do not fix it.` };
      return okErr >= 0.95 ? { tone: 'good' as const, text: `${pct(okErr, 0)} of sessions measure improvement within 2.5 percentage points.` } : { tone: 'info' as const, text: `Only ${pct(okErr, 0)} of sessions measure improvement within 2.5 percentage points: there are too few repetitions or too much noise.` };
    }
    if (delta === 0)
      return spurious > 0.2
        ? { tone: 'warn' as const, text: `Las dos versiones son idénticas, pero el ${pct(spurious, 0)} de las sesiones «ve» una diferencia de más del 2 %${Math.abs(med) > 0.01 ? `, y la típica es de ${spct(med)}: un sesgo, no ruido` : ''}.` }
        : { tone: 'good' as const, text: `Con esta metodología, solo el ${pct(spurious, 0)} de las sesiones ve una diferencia aparente de más del 2 % entre versiones idénticas.` };
    if (Math.abs(med - delta) > 0.015) return { tone: 'warn' as const, text: `Sesgo: la mejora real es ${spct(delta)}, pero la estimación típica es ${spct(med)}. Más repeticiones no lo arreglan.` };
    return okErr >= 0.95
      ? { tone: 'good' as const, text: `El ${pct(okErr, 0)} de las sesiones mide la mejora con un error menor que 2.5 puntos.` }
      : { tone: 'info' as const, text: `Solo el ${pct(okErr, 0)} de las sesiones mide la mejora con un error menor que 2.5 puntos: faltan repeticiones o sobra ruido.` };
  })();

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setDelta(INIT.delta);
        setNIdx(INIT.nIdx);
        setCv(INIT.cv);
        setWarm(INIT.warm);
        setOutliers(INIT.outliers);
        setDrift(INIT.drift);
        setOrder(INIT.order);
        setDropWarm(INIT.dropWarm);
        setStat(INIT.stat);
        setSeed(3);
      }}
      hint={english ? 'Start with two identical versions. Change the statistic, order and repetition count until the apparent difference disappears.' : 'Empiezas con dos versiones idénticas. Cambia el estadístico, el orden y el número de repeticiones hasta que la diferencia aparente desaparezca.'}
      controls={
        <>
          <Slider label={english ? String.raw`Actual improvement of B, $\delta$` : String.raw`Mejora real de B, $\delta$`} value={delta} min={0} max={0.1} step={0.005} onChange={setDelta} format={(v) => pct(v, 1)} color="var(--viz-2)" />
          <Slider label={english ? 'Repetitions per version, $n$' : 'Repeticiones por versión, $n$'} value={nIdx} min={0} max={N_OPTS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(N_OPTS[Math.round(v)])} />
          <Slider label={english ? 'Noise (coefficient of variation)' : 'Ruido (coef. de variación)'} value={cv} min={0.005} max={0.1} step={0.005} onChange={setCv} format={(v) => pct(v, 1)} />
          <Segmented label={english ? 'Statistic' : 'Estadístico'} value={stat} options={(['mean', 'median', 'min'] as Stat[]).map((s) => ({ value: s, label: statLabel[s] }))} onChange={setStat} />
          <Segmented
            label={english ? 'Measurement order' : 'Orden de las medidas'}
            value={order}
            options={[
              { value: 'seq', label: 'A…A B…B' },
              { value: 'inter', label: 'ABAB…' },
            ]}
            onChange={setOrder}
          />
          <Toggle label={english ? 'Warm-up' : 'Calentamiento'} checked={warm} onChange={setWarm} color="var(--viz-7)" />
          <Toggle label={english ? `Discard first ${WARM_N}` : `Descartar las ${WARM_N} primeras`} checked={dropWarm} onChange={setDropWarm} color="var(--viz-7)" />
          <Toggle label={english ? 'Outliers (interruptions)' : 'Atípicos (interrupciones)'} checked={outliers} onChange={setOutliers} color="var(--viz-8)" />
          <Toggle label={english ? 'Thermal drift' : 'Deriva térmica'} checked={drift} onChange={setDrift} color="var(--viz-5)" />
          <Button onClick={() => setSeed((s) => s + 1)}>{english ? 'Another session' : 'Otra sesión'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={english ? `This session: ${statLabel[stat]} of A and B` : `Esta sesión: ${statLabel[stat]} de A y de B`} value={`${num(est.a, 2)} ${english ? 'and' : 'y'} ${num(est.b, 2)} ms`} />
          <Readout label={english ? 'This session: estimated improvement' : 'Esta sesión: mejora estimada'} value={spct(est.d)} emphasis />
          <Readout label={english ? '400 sessions: typical improvement (median)' : '400 sesiones: mejora típica (mediana)'} value={spct(med)} />
          <Readout label={english ? '400 sessions: central 90%' : '400 sesiones: el 90 % central'} value={`${spct(q05)} ${english ? 'to' : 'a'} ${spct(q95)}`} />
          {delta === 0 ? (
            <Readout label={english ? 'Sessions with apparent difference > 2%' : 'Sesiones con diferencia aparente > 2 %'} value={pct(spurious, 0)} emphasis />
          ) : (
            <Readout label={english ? 'Sessions selecting the faster version correctly' : 'Sesiones que eligen bien la más rápida'} value={pct(okSign, 0)} emphasis />
          )}
          <Readout label={english ? '$n$ needed to measure 5% within 2.5 points (95%)' : '$n$ necesario para medir un 5 % con error < 2.5 puntos (95 %)'} value={needed === null ? (english ? 'more than 500' : 'más de 500') : String(needed)} />
          {ideal && gauss !== null && <Readout label={english ? 'Gaussian prediction for $n$' : 'Predicción gaussiana de ese $n$'} value={String(gauss)} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.2rem' }}>{english ? 'One session: each point is a measurement in chronological order (▲: off scale)' : 'Una sesión: cada punto es una medida, en el orden en que se tomó (▲: fuera de escala)'}</div>
        <svg width={W} height={H1} viewBox={`0 0 ${W} ${H1}`} role="img" aria-label={english ? 'A and B measurements in order' : 'Medidas de A y B en orden'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={M.l} x2={W - M.r} y1={sy(t)} y2={sy(t)} stroke="var(--viz-grid)" />
              <text x={M.l - 5} y={sy(t)} fontSize={10.5} textAnchor="end" dominantBaseline="middle" fill="var(--viz-text)">
                {num(t, 0)}
              </text>
            </g>
          ))}
          <text x={6} y={M.t + 2} fontSize={10.5} fill="var(--viz-text)" dominantBaseline="hanging">
            ms
          </text>
          <line x1={M.l} x2={W - M.r} y1={H1 - M.b} y2={H1 - M.b} stroke="var(--viz-axis)" />
          <text x={(M.l + W - M.r) / 2} y={H1 - 5} fontSize={10.5} textAnchor="middle" fill="var(--viz-text)">
            {english ? 'measurement order' : 'orden de medida'} (0 {english ? 'to' : 'a'} {2 * n - 1})
          </text>
          {/* estadísticos */}
          {[
            { v: est.a, c: 'var(--viz-1)', side: 'A' as const },
            { v: est.b, c: 'var(--viz-2)', side: 'B' as const },
          ].map(({ v, c, side }) => {
            const ks = ms.filter((m) => m.v === side).map((m) => m.k);
            const a = order === 'seq' ? sx(Math.min(...ks)) - 4 : M.l;
            const b = order === 'seq' ? sx(Math.max(...ks)) + 4 : W - M.r;
            return <line key={side} x1={a} x2={b} y1={sy(v)} y2={sy(v)} stroke={c} strokeWidth={2} strokeDasharray="6 3" />;
          })}
          {ms.map((m) => {
            const faded = dropWarm && m.i < WARM_N;
            const c = m.v === 'A' ? 'var(--viz-1)' : 'var(--viz-2)';
            const clipped = m.t > yMax;
            return clipped ? (
              <path key={m.k} d={`M ${sx(m.k)} ${px(M.t)} l -4 7 l 8 0 z`} fill={c} opacity={faded ? 0.3 : 0.9} />
            ) : (
              <circle key={m.k} cx={sx(m.k)} cy={sy(m.t)} r={r} fill={faded ? 'none' : c} stroke={c} strokeWidth={1.2} opacity={faded ? 0.5 : 0.85} />
            );
          })}
        </svg>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0.15rem 0.2rem' }}>
          <RichText text={english ? `Estimated improvement $1 - S(B)/S(A)$ over 400 sessions, with $S$ = ${statLabel[stat]}` : `Mejora estimada $1 - S(B)/S(A)$ en 400 sesiones, con $S$ = ${statLabel[stat]}`} />
        </div>
        <svg width={W} height={H2} viewBox={`0 0 ${W} ${H2}`} role="img" aria-label={english ? 'Histogram of estimated improvement' : 'Histograma de la mejora estimada'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          <rect x={hx(Math.max(lo, delta - 0.025))} y={M.t} width={px(hx(Math.min(hi, delta + 0.025)) - hx(Math.max(lo, delta - 0.025)))} height={H2 - M.t - M.b} fill="var(--viz-6)" opacity={0.12} />
          {counts.map((c, i) =>
            c > 0 ? <rect key={i} x={hx(lo + i * bw) + 0.5} y={hy(c)} width={Math.max(0.5, px(hx(lo + (i + 1) * bw) - hx(lo + i * bw) - 1))} height={px(H2 - M.b - hy(c))} fill="var(--viz-5)" opacity={0.75} /> : null,
          )}
          <line x1={M.l} x2={W - M.r} y1={H2 - M.b} y2={H2 - M.b} stroke="var(--viz-axis)" />
          {[-0.2, -0.1, 0, 0.1, 0.2].map((t) => (
            <text key={t} x={hx(t)} y={H2 - 7} fontSize={10.5} textAnchor={t === lo ? 'start' : t === hi ? 'end' : 'middle'} fill="var(--viz-text)">
              {t === 0 ? '0' : spct(t, 0)}
            </text>
          ))}
          <line x1={hx(0)} x2={hx(0)} y1={M.t} y2={H2 - M.b} stroke="var(--viz-axis)" strokeDasharray="2 2" />
          <line x1={hx(delta)} x2={hx(delta)} y1={M.t - 2} y2={H2 - M.b} stroke="var(--ink-2)" strokeWidth={2} />
          <text x={px(hx(delta) + 4)} y={M.t + 6} fontSize={10.5} fill="var(--ink-2)">
            {`real ${spct(delta)}`}
          </text>
          {outL > 0 && (
            <text x={M.l} y={M.t + 6} fontSize={10} fill="var(--ink-3)">
              {`← ${outL}`}
            </text>
          )}
          {outR > 0 && (
            <text x={W - M.r} y={M.t + 6} fontSize={10} textAnchor="end" fill="var(--ink-3)">
              {`${outR} →`}
            </text>
          )}
        </svg>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'version A' : 'versión A', color: 'var(--viz-1)', kind: 'dot' },
            { label: english ? 'version B' : 'versión B', color: 'var(--viz-2)', kind: 'dot' },
            { label: english ? `${statLabel[stat]} of each version` : `${statLabel[stat]} de cada versión`, color: 'var(--ink-2)', kind: 'dash' },
            { label: english ? 'error < 2.5 points' : 'error < 2.5 puntos', color: 'var(--viz-6)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}

function niceTicks(lo: number, hi: number, count: number): number[] {
  const raw = (hi - lo) / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  const step = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  const out: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) out.push(Number(t.toFixed(6)));
  return out;
}
