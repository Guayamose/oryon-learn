import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, num, intFmt, rng, panelTitle, twoCols, scaleOf, linearTicks, linePath, normalsOf, normCdf } from './lib';

/*
  Interactivo 5 de m05-l03: sesgo de supervivencia en fondos.
  Pregunta: si estudias solo los fondos que siguen existiendo, ¿qué rentabilidad media «descubres» cuando ninguno tiene habilidad?
  1000 fondos con rentabilidades anuales independientes N(μ, 15²) en %. Al final de cada año se cierra el fondo si su
  rentabilidad de ese año cae por debajo del umbral θ. Se compara la media de los supervivientes (la base de datos que
  verías hoy) con la media de toda la cohorte, cerrados incluidos, y se calcula el estadístico t de los supervivientes.
*/

const F = 1000;
const TMAX = 10;
const SIGMA = 15;
const SHOWN = 45;
const C_SURV = 'var(--viz-2)';
const C_ALL = 'var(--viz-1)';

interface Data {
  r: Float64Array; // F x TMAX
  death: Int32Array; // primer año (1..TMAX) en que se cierra, o TMAX + 1
}

function generate(mu: number, theta: number, seed: number): Data {
  const z = normalsOf(rng(seed * 4177 + 3), F * TMAX);
  const r = new Float64Array(F * TMAX);
  const death = new Int32Array(F);
  for (let i = 0; i < F; i++) {
    death[i] = TMAX + 1;
    for (let t = 0; t < TMAX; t++) {
      r[i * TMAX + t] = mu + SIGMA * z[i * TMAX + t];
      if (death[i] > TMAX && r[i * TMAX + t] < theta) death[i] = t + 1;
    }
  }
  return { r, death };
}

interface Stats {
  nSurv: number;
  meanSurv: number;
  t: number;
  p: number;
  meanAll: number;
}

function statsAt(d: Data, T: number): Stats {
  let n = 0;
  let s = 0;
  let s2 = 0;
  let tot = 0;
  let cnt = 0;
  for (let i = 0; i < F; i++) {
    const life = Math.min(d.death[i], T);
    for (let t = 0; t < life; t++) {
      tot += d.r[i * TMAX + t];
      cnt++;
    }
    if (d.death[i] > T) {
      let a = 0;
      for (let t = 0; t < T; t++) a += d.r[i * TMAX + t];
      a /= T;
      n++;
      s += a;
      s2 += a * a;
    }
  }
  const mean = n ? s / n : NaN;
  const sd = n > 1 ? Math.sqrt(Math.max(0, (s2 - n * mean * mean) / (n - 1))) : NaN;
  const t = sd > 0 ? mean / (sd / Math.sqrt(n)) : NaN;
  return { nSurv: n, meanSurv: mean, t, p: Number.isFinite(t) ? 2 * (1 - normCdf(Math.abs(t))) : NaN, meanAll: cnt ? tot / cnt : NaN };
}

export default function SurvivorshipFunds({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [theta, setTheta] = useState(-10);
  const [T, setT] = useState(5);
  const [mu, setMu] = useState(0);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(420, 240);

  const data = useMemo(() => generate(mu, theta, seed), [mu, theta, seed]);
  const st = useMemo(() => statsAt(data, T), [data, T]);
  const series = useMemo(() => Array.from({ length: TMAX }, (_, i) => statsAt(data, i + 1)), [data]);

  /* ---------- panel A: trayectorias acumuladas ---------- */
  const hA = narrow ? 260 : 290;
  const mA = { l: 40, r: 12, t: 12, b: 34 };
  const sxA = scaleOf(0, T, mA.l, wA - mA.r);
  const paths = useMemo(() => {
    const out: { alive: boolean; xs: number[]; ys: number[] }[] = [];
    for (let i = 0; i < SHOWN; i++) {
      const life = Math.min(data.death[i], T);
      const xs = [0];
      const ys = [0];
      let c = 0;
      for (let t = 0; t < life; t++) {
        c += data.r[i * TMAX + t];
        xs.push(t + 1);
        ys.push(c);
      }
      out.push({ alive: data.death[i] > T, xs, ys });
    }
    return out;
  }, [data, T]);
  const meanPath = useMemo(() => {
    const ys = new Array<number>(T + 1).fill(0);
    let n = 0;
    for (let i = 0; i < F; i++) {
      if (data.death[i] <= T) continue;
      n++;
      let c = 0;
      for (let t = 0; t < T; t++) {
        c += data.r[i * TMAX + t];
        ys[t + 1] += c;
      }
    }
    return ys.map((v) => (n ? v / n : 0));
  }, [data, T]);
  let ylo = -60;
  let yhi = 60;
  paths.forEach((p) => p.ys.forEach((v) => {
    ylo = Math.min(ylo, v);
    yhi = Math.max(yhi, v);
  }));
  ylo = Math.max(-150, Math.floor(ylo / 20) * 20);
  yhi = Math.min(150, Math.ceil(yhi / 20) * 20);
  const syA = scaleOf(ylo, yhi, hA - mA.b, mA.t);
  const xsAll = Array.from({ length: T + 1 }, (_, i) => i);

  /* ---------- panel B: media frente al horizonte ---------- */
  const hB = narrow ? 230 : 250;
  const mB = { l: 40, r: 12, t: 12, b: 36 };
  const sxB = scaleOf(1, TMAX, mB.l, wB - mB.r);
  const vals = series.map((s) => s.meanSurv).filter((v) => Number.isFinite(v));
  const allv = series.map((s) => s.meanAll);
  const bmax = Math.max(4, ...vals, ...allv, mu) * 1.15;
  const bmin = Math.min(-2, ...allv, mu, ...vals) - 1;
  const syB = scaleOf(bmin, bmax, hB - mB.b, mB.t);
  const horizons = series.map((_, i) => i + 1);

  const reset = () => {
    setTheta(-10);
    setT(5);
    setMu(0);
    setSeed(1);
  };

  const pTxt = !Number.isFinite(st.p) ? (en ? 'n/a' : 'n/d') : st.p < 1e-4 ? '< 0.0001' : num(st.p, 4);
  const spurious = st.meanSurv - mu;
  const calloutTxt =
    Math.abs(mu) < 0.01 && Number.isFinite(st.t) && Math.abs(st.t) > 3
      ? (en ? `No fund has skill (μ = 0), yet the ${intFmt(st.nSurv)} survivors “earn” ${num(st.meanSurv, 1)} % annually with $t = ${num(st.t, 1)}$. Any test would give enormous significance. Including closed funds, cohort mean is ${num(st.meanAll, 1)} %.` : `Ningún fondo tiene habilidad (μ = 0), pero los ${intFmt(st.nSurv)} supervivientes «ganan» un ${num(st.meanSurv, 1)} % anual con $t = ${num(st.t, 1)}$. Cualquier contraste daría una significación enorme. Incluyendo los cerrados, la media de la cohorte es ${num(st.meanAll, 1)} %.`)
      : theta >= 0 && theta > -0.5
        ? (en ? 'At threshold 0, funds with a negative year close: bias is maximal.' : 'Con el umbral en 0 se cierran los fondos con año negativo: el sesgo es máximo.')
        : (en ? `Bias (survivors minus truth) is ${num(spurious, 1)} points per year. Lower the threshold toward −30 to see it weaken: fewer removals mean less selection.` : `El sesgo (supervivientes menos verdad) es de ${num(spurious, 1)} puntos al año. Baja el umbral hacia −30 para ver cómo se diluye: con menos eliminados, menos selección.`);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'With $\\mu = 0$ and threshold $-10\\,\\%$, move horizon $T$ from 1 to 10: fewer funds remain, but survivors still “earn” about 6 % annually (one-year mean conditional on exceeding the threshold) and the full cohort remains at 0. Increase $\\mu$ to see when real skill is buried by the artifact.' : 'Con $\\mu = 0$ y umbral $-10\\,\\%$, mueve el horizonte $T$ de 1 a 10: cada vez quedan menos fondos, pero los supervivientes siguen «ganando» en torno a un 6 % anual (la media de un año condicionada a superar el umbral) y la cohorte completa sigue en 0. Sube $\\mu$ y mira cuándo la habilidad real queda enterrada bajo el artefacto.'}
      controls={
        <>
          <Slider label={en ? 'Closure threshold $\\theta$ (annual return, %)' : 'Umbral de cierre $\\theta$ (rentabilidad anual, %)'} value={theta} min={-30} max={0} step={1} onChange={setTheta} format={(v) => `${v} %`} color="var(--viz-8)" />
          <Slider label={en ? 'Horizon $T$ (years observed)' : 'Horizonte $T$ (años observados)'} value={T} min={1} max={TMAX} step={1} onChange={setT} format={(v) => String(v)} />
          <Slider label={en ? 'True mean annual return $\\mu$ (%)' : 'Rentabilidad anual media verdadera $\\mu$ (%)'} value={mu} min={-4} max={8} step={0.5} onChange={setMu} format={(v) => `${num(v, 1)} %`} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another 1000 funds' : 'Otros 1000 fondos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Funds alive after ${T} years (of 1000)` : `Fondos vivos tras ${T} años (de 1000)`} value={intFmt(st.nSurv)} />
          <Readout label={en ? 'Survivors’ annual mean' : 'Media anual de los supervivientes'} value={`${num(st.meanSurv, 2)} %`} color={C_SURV} emphasis />
          <Readout label={en ? 'Survivors’ $t$ and $p$ value (against $\\mu = 0$)' : '$t$ de los supervivientes y valor $p$ (contra $\\mu = 0$)'} value={`${num(st.t, 1)} ${en ? 'and' : 'y'} ${pTxt}`} color={C_SURV} />
          <Readout label={en ? 'Mean of entire cohort, including closed funds' : 'Media de toda la cohorte, cerrados incluidos'} value={`${num(st.meanAll, 2)} %`} color={C_ALL} emphasis />
          <Readout label={en ? 'True $\\mu$' : 'Verdad $\\mu$'} value={`${num(mu, 1)} %`} />
          <Callout tone={Math.abs(mu) < 0.01 && Math.abs(st.t) > 3 ? 'warn' : 'info'}>
            <RichText text={calloutTxt} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Cumulative return (%) of ${SHOWN} funds: closed funds in gray (×), survivor mean in orange` : `Rentabilidad acumulada (%) de ${SHOWN} fondos: en gris los cerrados (con ×), en naranja la media de los supervivientes`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, T, Math.min(T, 6)).map((t) => ({ ...t, label: String(Math.round(t.v)) }))} yTicks={linearTicks(ylo, yhi, 5)} xLabel={en ? 'year' : 'año'} ariaLabel={en ? 'Cumulative fund trajectories' : 'Trayectorias acumuladas de los fondos'}>
              {paths.map((p, i) => (
                <g key={i}>
                  <path d={linePath(p.xs, p.ys, sxA, syA)} fill="none" stroke={p.alive ? C_ALL : 'var(--ink-3)'} strokeWidth={p.alive ? 1.2 : 1} opacity={p.alive ? 0.55 : 0.4} />
                  {!p.alive && (
                    <text x={sxA(p.xs[p.xs.length - 1])} y={syA(p.ys[p.ys.length - 1]) + 3.5} textAnchor="middle" style={{ fontSize: 10, fill: 'var(--viz-8)', fontWeight: 700 }}>
                      ×
                    </text>
                  )}
                </g>
              ))}
              <path d={linePath(xsAll, xsAll.map((t) => mu * t), sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 3" />
              <path d={linePath(xsAll, meanPath, sxA, syA)} fill="none" stroke={C_SURV} strokeWidth={3} />
              <SvgText x={mA.l + 6} y={mA.t + 12} size={10.5} color="var(--ink-2)">
                {en ? 'dashed: true average outcome' : 'discontinua: lo que ocurre de verdad en promedio'}
              </SvgText>
            </Frame>
          </div>
          <Legend
            items={[
              { label: en ? 'surviving fund' : 'fondo superviviente', color: C_ALL, kind: 'line' },
              { label: en ? 'closed fund' : 'fondo cerrado', color: 'var(--ink-3)', kind: 'line' },
              { label: en ? 'survivor mean' : 'media de supervivientes', color: C_SURV, kind: 'line' },
              { label: en ? 'truth: μ·t' : 'verdad: μ·t', color: 'var(--ink-2)', kind: 'dash' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Mean annual return (%) by observed horizon' : 'Rentabilidad media anual (%) según el horizonte observado'} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={horizons.map((v) => ({ v, label: String(v) }))} yTicks={linearTicks(bmin, bmax, 5)} xLabel={en ? 'years of history required' : 'años de historial exigidos'} ariaLabel={en ? 'Survivor and full-cohort means by horizon' : 'Media de supervivientes y de toda la cohorte según el horizonte'}>
              <line x1={mB.l} x2={wB - mB.r} y1={syB(mu)} y2={syB(mu)} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 3" />
              <path d={linePath(horizons, series.map((s) => s.meanAll), sxB, syB)} fill="none" stroke={C_ALL} strokeWidth={2.4} />
              <path d={linePath(horizons, series.map((s) => s.meanSurv), sxB, syB)} fill="none" stroke={C_SURV} strokeWidth={2.6} />
              {series.map((s, i) => (
                <circle key={i} cx={sxB(i + 1)} cy={syB(Number.isFinite(s.meanSurv) ? s.meanSurv : mu)} r={i + 1 === T ? 6 : 3} fill={C_SURV} stroke="var(--viz-surface)" strokeWidth={i + 1 === T ? 1.6 : 0} />
              ))}
              <circle cx={sxB(T)} cy={syB(st.meanAll)} r={6} fill={C_ALL} stroke="var(--viz-surface)" strokeWidth={1.6} />
            </Frame>
          </div>
          <Legend
            items={[
              { label: en ? 'survivors only' : 'solo supervivientes', color: C_SURV, kind: 'line' },
              { label: en ? 'entire cohort' : 'cohorte completa', color: C_ALL, kind: 'line' },
              { label: en ? 'true μ' : 'verdad μ', color: 'var(--ink-2)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
