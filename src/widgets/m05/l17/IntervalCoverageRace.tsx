import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useRef, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, rng, f2, pctf, PhiInv, Phi, RACE, accelFromJack, type RaceKey, type Tick } from './lib';

/*
  Interactivo 1 de m05-l17: carrera de coberturas.
  Repite R = 1000 veces el procedimiento completo (muestra, B = 400 remuestras, cinco intervalos del 95 %) y va
  acumulando, en directo, qué fracción de intervalos contiene al parámetro y por qué lado falla cada uno.
  Métodos: normal, percentil, básico, bootstrap-t (EE por fórmula en cada remuestra) y BCa (z0 por la proporción de
  réplicas por debajo de θ̂, a por jackknife). El panel derecho separa los fallos por cola: la virtud de los métodos
  de segundo orden no es solo acercarse al 95 %, sino repartir el 5 % entre las dos colas.
*/

const NS = [10, 20, 40, 80];
const R = 1000;
const B = 400;
const CHUNK = 20;
const ALPHA = 0.05;
const NAMES = ['normal', 'percentil', 'básico', 'bootstrap-t', 'BCa'];
const COLS = ['var(--viz-3)', 'var(--viz-5)', 'var(--viz-2)', 'var(--viz-7)', 'var(--viz-1)'];
const C_LO = 'var(--viz-4)';
const C_HI = 'var(--viz-8)';

interface Acc {
  key: string;
  done: number;
  lo: number[]; // el intervalo queda por encima de θ (θ < extremo inferior)
  hi: number[]; // el intervalo queda por debajo de θ (θ > extremo superior)
  width: number[];
}

const empty = (key: string): Acc => ({ key, done: 0, lo: [0, 0, 0, 0, 0], hi: [0, 0, 0, 0, 0], width: [0, 0, 0, 0, 0] });

function quant(s: Float64Array, p: number): number {
  const m = s.length;
  const h = (m - 1) * Math.min(1, Math.max(0, p));
  const lo = Math.floor(h);
  const hi = Math.min(m - 1, lo + 1);
  return s[lo] + (h - lo) * (s[hi] - s[lo]);
}

export default function IntervalCoverageRace({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const scenarioLabels: Record<RaceKey, string> = { meanLn: 'mean, lognormal', varN: 'variance, normal', corrN: 'correlation, normal' };
  const names = en ? ['normal', 'percentile', 'basic', 'bootstrap-t', 'BCa'] : NAMES;
  const narrow = useNarrow();
  const [sc, setSc] = useState<RaceKey>('meanLn');
  const [nIdx, setNIdx] = useState(1);
  const [seed, setSeed] = useState(1);
  const [acc, setAcc] = useState<Acc>(() => empty('meanLn-20-1'));
  const [refA, wA] = useWidth<HTMLDivElement>(360, 250);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 250);
  const job = useRef(0);

  const n = NS[nIdx];
  const key = `${sc}-${n}-${seed}`;

  useEffect(() => {
    const S = RACE[sc];
    const id = ++job.current;
    const g = rng(9173 * seed + 31 * n + sc.length * 1009);
    const z = PhiInv(1 - ALPHA / 2);
    const x = new Float64Array(n * S.dim);
    const all = new Int32Array(n);
    for (let i = 0; i < n; i++) all[i] = i;
    const idx = new Int32Array(n);
    const th = new Float64Array(B);
    const tt = new Float64Array(B);
    const jack = new Float64Array(n);
    const a: Acc = empty(key);
    let timer = 0;

    const one = () => {
      S.draw(x, n, g);
      const [t, se] = S.stat(x, all, n);
      let below = 0;
      let s1 = 0;
      let s2 = 0;
      for (let b = 0; b < B; b++) {
        for (let k = 0; k < n; k++) idx[k] = Math.floor(g.uniform() * n);
        const [tb, seb] = S.stat(x, idx, n);
        th[b] = tb;
        tt[b] = seb > 0 && Number.isFinite(tb) ? (tb - t) / seb : tb > t ? Infinity : -Infinity;
        if (tb < t) below++;
        else if (tb === t) below += 0.5;
        s1 += tb;
        s2 += tb * tb;
      }
      const sdB = Math.sqrt(Math.max(0, (s2 - (s1 * s1) / B) / (B - 1)));
      th.sort();
      tt.sort();
      for (let i = 0; i < n; i++) {
        let m = 0;
        for (let k = 0; k < n; k++) if (k !== i) idx[m++] = k;
        jack[i] = S.stat(x, idx, n - 1)[0];
      }
      const acc0 = accelFromJack(jack);
      const p0 = Math.min(1 - 0.5 / B, Math.max(0.5 / B, below / B));
      const z0 = PhiInv(p0);
      const lev = (al: number) => {
        const w = z0 + PhiInv(al);
        const den = 1 - acc0 * w;
        return den > 0 ? Phi(z0 + w / den) : al < 0.5 ? 0 : 1;
      };
      const ql = quant(th, ALPHA / 2);
      const qh = quant(th, 1 - ALPHA / 2);
      const ivs: [number, number][] = [
        [t - z * sdB, t + z * sdB],
        [ql, qh],
        [2 * t - qh, 2 * t - ql],
        [t - quant(tt, 1 - ALPHA / 2) * se, t - quant(tt, ALPHA / 2) * se],
        [quant(th, lev(ALPHA / 2)), quant(th, lev(1 - ALPHA / 2))],
      ];
      for (let j = 0; j < 5; j++) {
        const [lo, hi] = ivs[j];
        if (S.truth < lo) a.lo[j]++;
        else if (S.truth > hi) a.hi[j]++;
        a.width[j] += Number.isFinite(hi - lo) ? hi - lo : 0;
      }
      a.done++;
    };

    const step = () => {
      if (id !== job.current) return;
      const t0 = performance.now();
      for (let r = 0; r < CHUNK && a.done < R && performance.now() - t0 < 24; r++) one();
      setAcc({ ...a, lo: [...a.lo], hi: [...a.hi], width: [...a.width] });
      if (a.done < R) timer = window.setTimeout(step, 16);
    };
    setAcc(empty(key));
    timer = window.setTimeout(step, 30);
    return () => window.clearTimeout(timer);
  }, [sc, n, seed, key]);

  const cur = acc.key === key ? acc : empty(key);
  const done = cur.done;
  const cov = (j: number) => (done ? 1 - (cur.lo[j] + cur.hi[j]) / done : NaN);
  const mcse = done ? Math.sqrt((0.95 * 0.05) / done) : NaN;

  /* panel A: cobertura */
  const rowH = 30;
  const mA = { l: 84, r: 44, t: 10, b: 36 };
  const hA = mA.t + mA.b + rowH * 5;
  const lo0 = 0.6;
  const sxA = scaleOf(lo0, 1, mA.l, wA - mA.r);
  const syA = scaleOf(0, 5, mA.t, hA - mA.b);
  const xTicksA: Tick[] = [0.6, 0.7, 0.8, 0.9, 1].map((v) => ({ v, label: `${Math.round(v * 100)}` }));

  /* panel B: fallos por cola */
  const mB = { l: narrow ? 80 : 12, r: 12, t: 10, b: 36 };
  const hB = hA;
  const maxMiss = 0.3;
  const sxB = scaleOf(-maxMiss, maxMiss, mB.l, wB - mB.r);
  const syB = syA;
  const xTicksB: Tick[] = [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3].map((v) => ({ v, label: `${Math.round(Math.abs(v) * 100)}` }));

  const best = done >= R ? [0, 1, 2, 3, 4].reduce((bi, j) => (Math.abs(cov(j) - 0.95) < Math.abs(cov(bi) - 0.95) ? j : bi), 0) : -1;
  const S = RACE[sc];
  const message =
    done < R
      ? `Simulando: ${done} de ${R} muestras, cada una con ${B} remuestras y cinco intervalos.`
      : `Con ${R} muestras, el error de Monte Carlo de cada cobertura es de unos ${f2(100 * mcse, 1)} puntos. El más cercano al 95 % aquí es ${NAMES[best]}. Mira también la derecha: un intervalo «del 95 %» que falla un ${pctf(Math.max(cur.lo[1], cur.hi[1]) / R, 0)} por un solo lado no es un 95 % con errores repartidos.`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setSc('meanLn');
        setNIdx(1);
        setSeed(1);
      }}
      hint={en ? "Each race repeats the full procedure a thousand times. Compare coverage (left) and the distribution of misses across both tails (right): the nominal value is 2.5% on each side." : "Cada carrera repite mil veces el procedimiento completo. Compara la cobertura (izquierda) y el reparto de los fallos entre las dos colas (derecha): lo nominal es un 2.5 % por cada lado."}
      controls={
        <>
          <Segmented label={en ? "Statistic and population" : "Estadístico y población"} value={sc} options={(Object.keys(RACE) as RaceKey[]).map((k) => ({ value: k, label: en ? scenarioLabels[k] : RACE[k].label }))} onChange={(v) => setSc(v)} />
          <Slider label={en ? "Sample size $n$" : "Tamaño de la muestra $n$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "Repeat the race" : "Repetir la carrera"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "True parameter $\\theta$ | simulated samples" : "Parámetro verdadero $\\theta$ | muestras simuladas"} value={en ? `${f2(S.truth, 3)} | ${done} of ${R}` : `${f2(S.truth, 3)} | ${done} de ${R}`} />
          <Readout label={en ? "Mean width: normal | percentile | basic" : "Anchura media: normal | percentil | básico"} value={done ? `${f2(cur.width[0] / done, 3)} | ${f2(cur.width[1] / done, 3)} | ${f2(cur.width[2] / done, 3)}` : '…'} />
          <Readout label={en ? "Mean width: bootstrap-t | BCa" : "Anchura media: bootstrap-t | BCa"} value={done ? `${f2(cur.width[3] / done, 3)} | ${f2(cur.width[4] / done, 3)}` : '…'} />
          <Callout tone={done >= R ? 'warn' : 'info'}>
            <RichText text={en ? (done < R ? `Simulating: ${done} of ${R} samples, each with ${B} resamples and five intervals.` : `With ${R} samples, the Monte Carlo error of each coverage is about ${f2(100 * mcse, 1)} percentage points. The closest to 95% here is ${names[best]}. Look also at the right: a “95%” interval that misses ${pctf(Math.max(cur.lo[1], cur.hi[1]) / R, 0)} on one side alone does not have errors evenly split across both tails.`) : message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? "Actual coverage (%) of the 95% intervals" : "Cobertura real (%) de los intervalos del 95 %"}</div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={xTicksA} yTicks={[]} xLabel={en ? "coverage (%)" : "cobertura (%)"} ariaLabel={en ? "Simulated coverage of five bootstrap intervals" : "Cobertura simulada de cinco intervalos bootstrap"} overlay={
              <>
                {names.map((nm, j) => (
                  <SvgText key={nm} x={mA.l - 6} y={syA(j + 0.5) + 4} anchor="end" color={COLS[j]} size={11.5}>
                    {nm}
                  </SvgText>
                ))}
                {names.map((nm, j) =>
                  done ? (
                    <SvgText key={`v${nm}`} x={wA - mA.r + 4} y={syA(j + 0.5) + 4} color="var(--ink)" size={11}>
                      {f2(100 * cov(j), 1)}
                    </SvgText>
                  ) : null,
                )}
              </>
            }>
              {done > 0 && (
                <rect x={sxA(0.95 - 2 * mcse)} y={mA.t} width={Math.max(0, sxA(0.95 + 2 * mcse) - sxA(0.95 - 2 * mcse))} height={hA - mA.t - mA.b} fill="var(--ink-3)" fillOpacity={0.12} />
              )}
              {names.map((nm, j) => {
                const c = cov(j);
                if (!Number.isFinite(c)) return null;
                return <rect key={nm} x={sxA(lo0)} y={syA(j + 0.5) - 9} width={Math.max(0, sxA(Math.max(lo0, c)) - sxA(lo0))} height={18} rx={2} fill={COLS[j]} fillOpacity={0.9} />;
              })}
              <line x1={sxA(0.95)} x2={sxA(0.95)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.8} strokeDasharray="5 3" />
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? "Misses by tail (%): θ below | θ above the interval" : "Fallos por cola (%): θ por debajo | θ por encima del intervalo"}</div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicksB} yTicks={[]} xLabel={en ? "← interval lies too high | lies too low →" : "← el intervalo se queda alto | se queda bajo →"} ariaLabel={en ? "Misses on the left and right of each interval" : "Fallos de cada intervalo por la izquierda y por la derecha"} overlay={narrow ? <>{names.map((nm, j) => (<SvgText key={nm} x={mB.l - 6} y={syB(j + 0.5) + 4} anchor="end" color={COLS[j]} size={11}>{nm}</SvgText>))}</> : undefined}>
              {names.map((nm, j) => {
                if (!done) return null;
                const l = Math.min(maxMiss, cur.lo[j] / done);
                const r = Math.min(maxMiss, cur.hi[j] / done);
                return (
                  <g key={nm}>
                    <rect x={sxB(-l)} y={syB(j + 0.5) - 9} width={Math.max(0, sxB(0) - sxB(-l))} height={18} rx={2} fill={C_LO} fillOpacity={0.85} />
                    <rect x={sxB(0)} y={syB(j + 0.5) - 9} width={Math.max(0, sxB(r) - sxB(0))} height={18} rx={2} fill={C_HI} fillOpacity={0.85} />
                    {/* las cifras quedan siempre fuera de las líneas discontinuas del 2.5 % para no cruzarse con ellas */}
                    <SvgText x={Math.min(Math.max(sxB(r), sxB(0.025)) + 4, wB - mB.r - 26)} y={syB(j + 0.5) + 4} color="var(--ink)" size={10.5}>
                      {f2((100 * cur.hi[j]) / done, 1)}
                    </SvgText>
                    <SvgText x={Math.max(Math.min(sxB(-l), sxB(-0.025)) - 4, mB.l + 26)} y={syB(j + 0.5) + 4} anchor="end" color="var(--ink)" size={10.5}>
                      {f2((100 * cur.lo[j]) / done, 1)}
                    </SvgText>
                  </g>
                );
              })}
              <line x1={sxB(-0.025)} x2={sxB(-0.025)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="4 3" />
              <line x1={sxB(0.025)} x2={sxB(0.025)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="4 3" />
              <line x1={sxB(0)} x2={sxB(0)} y1={mB.t} y2={hB - mB.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: (en ? "nominal: 95% and 2.5% per tail" : 'nominal: 95 % y 2.5 % por cola'), color: 'var(--ink)', kind: 'dash' },
            { label: (en ? "±2 Monte Carlo errors" : '±2 errores de Monte Carlo'), color: 'var(--ink-3)', kind: 'area' },
            { label: (en ? "θ < lower endpoint" : 'θ < extremo inferior'), color: C_LO, kind: 'area' },
            { label: (en ? "θ > upper endpoint" : 'θ > extremo superior'), color: C_HI, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
