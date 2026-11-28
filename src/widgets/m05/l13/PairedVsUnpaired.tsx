import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, RichText, Button, Callout, Toggle } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, rng, f2, meanOf, varOf, tTwoSided, pText } from './lib';

/*
  Interactivo 2 de m05-l13: el poder del emparejamiento.
  Pregunta: con los mismos datos, ¿cuánto cambia la evidencia según se analicen como pareados o como grupos independientes?
  Modelo: n sujetos medidos antes (x) y después (y). Cada sujeto tiene un nivel propio común a las dos medidas (peso ρ en la
  varianza), de modo que Corr(x, y) = ρ y ambas medidas tienen desviación 10; el efecto es un desplazamiento δ de «después».
  Con las mismas perturbaciones aleatorias fijadas por la semilla, se barre ρ: el test no pareado casi no se mueve y el pareado
  gana órdenes de magnitud de evidencia.
  Panel izquierdo: antes y después unidos por segmentos (azul: sube; rojo: baja).
  Panel derecho: evidencia −log10 p de cada test frente a ρ, con la posición actual.
*/

const MU = 50;
const SD = 10;
const NMAX = 40;
const C_UP = 'var(--viz-1)';
const C_DOWN = 'var(--viz-8)';
const C_PAIR = 'var(--viz-5)';
const C_UNP = 'var(--viz-4)';

interface Draw {
  u: Float64Array;
  e1: Float64Array;
  e2: Float64Array;
}

function draws(seed: number): Draw {
  const g = rng(seed);
  const u = new Float64Array(NMAX);
  const e1 = new Float64Array(NMAX);
  const e2 = new Float64Array(NMAX);
  for (let i = 0; i < NMAX; i++) {
    u[i] = g.normal();
    e1[i] = g.normal();
    e2[i] = g.normal();
  }
  return { u, e1, e2 };
}

function build(d: Draw, n: number, rho: number, delta: number) {
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const a = Math.sqrt(rho);
  const b = Math.sqrt(1 - rho);
  for (let i = 0; i < n; i++) {
    x[i] = MU + SD * (a * d.u[i] + b * d.e1[i]);
    y[i] = MU + delta + SD * (a * d.u[i] + b * d.e2[i]);
  }
  return { x, y };
}

function analyse(x: Float64Array, y: Float64Array) {
  const n = x.length;
  const dif = new Float64Array(n);
  for (let i = 0; i < n; i++) dif[i] = y[i] - x[i];
  const dbar = meanOf(dif);
  const sd2 = varOf(dif);
  const sx2 = varOf(x);
  const sy2 = varOf(y);
  const sePair = Math.sqrt(sd2 / n);
  const seUnp = Math.sqrt((sx2 + sy2) / n);
  const r = (sx2 + sy2 - sd2) / (2 * Math.sqrt(sx2 * sy2));
  const pPair = tTwoSided(dbar / sePair, n - 1);
  const pUnp = tTwoSided(dbar / seUnp, 2 * n - 2);
  return { dbar, sePair, seUnp, r, pPair, pUnp, tPair: dbar / sePair, tUnp: dbar / seUnp };
}

const evid = (p: number) => Math.min(8, -Math.log10(Math.max(p, 1e-12)));

export default function PairedVsUnpaired({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [rho, setRho] = useState(0.8);
  const [delta, setDelta] = useState(5);
  const [n, setN] = useState(12);
  const [seed, setSeed] = useState(3);
  const [segs, setSegs] = useState(true);
  const [refA, wA] = useWidth<HTMLDivElement>(380, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 240);

  const dr = useMemo(() => draws(seed * 7717 + 5), [seed]);
  const cur = useMemo(() => {
    const { x, y } = build(dr, n, rho, delta);
    return { x, y, ...analyse(x, y) };
  }, [dr, n, rho, delta]);

  const curve = useMemo(() => {
    const rs: number[] = [];
    const pp: number[] = [];
    const pu: number[] = [];
    for (let k = 0; k <= 49; k++) {
      const r = (0.985 * k) / 49;
      const { x, y } = build(dr, n, r, delta);
      const a = analyse(x, y);
      rs.push(r);
      pp.push(evid(a.pPair));
      pu.push(evid(a.pUnp));
    }
    return { rs, pp, pu };
  }, [dr, n, delta]);

  /* panel izquierdo */
  const hA = narrow ? 270 : 330;
  const mA = { l: 38, r: 14, t: 14, b: 28 };
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) {
    lo = Math.min(lo, cur.x[i], cur.y[i]);
    hi = Math.max(hi, cur.x[i], cur.y[i]);
  }
  const yLo = Math.floor((lo - 4) / 10) * 10;
  const yHi = Math.ceil((hi + 4) / 10) * 10;
  const sxA = scaleOf(-0.4, 1.4, mA.l, wA - mA.r);
  const syA = scaleOf(yLo, yHi, hA - mA.b, mA.t);
  const yTicksA = [];
  for (let v = yLo; v <= yHi; v += 10) yTicksA.push({ v, label: String(v) });
  const meanX = meanOf(cur.x);
  const meanY = meanOf(cur.y);

  /* panel derecho */
  const hB = narrow ? 270 : 330;
  const mB = { l: 52, r: 14, t: 14, b: 40 };
  const sxB = scaleOf(0, 1, mB.l, wB - mB.r);
  const syB = scaleOf(0, 8, hB - mB.b, mB.t);
  const yTicksB = [
    { v: 0, label: '1' },
    { v: 1.301, label: '0.05' },
    { v: 3, label: '10⁻³' },
    { v: 5, label: '10⁻⁵' },
    { v: 7, label: '10⁻⁷' },
  ];

  const reset = () => {
    setRho(0.8);
    setDelta(5);
    setN(12);
    setSeed(3);
    setSegs(true);
  };

  const ratio = cur.seUnp / cur.sePair;
  const sigPair = cur.pPair < 0.05;
  const sigUnp = cur.pUnp < 0.05;
  const message =
    sigPair && !sigUnp
      ? (en ? `The same data: not significant as independent groups ($p = ${pText(cur.pUnp)}$) and significant as pairs ($p = ${pText(cur.pPair)}$). The only difference is the model: the paired test knows each subject is compared with themselves.` : `Los mismos datos: no significativos como grupos independientes ($p = ${pText(cur.pUnp)}$) y significativos como pares ($p = ${pText(cur.pPair)}$). La diferencia entre las dos conclusiones es solo el modelo: el pareado conoce que cada sujeto se compara consigo mismo.`)
      : sigPair && sigUnp
        ? (en ? `Both tests reject, but the paired test does so with ${f2(evid(cur.pPair) - evid(cur.pUnp), 1)} more orders of magnitude of evidence. Lower $\\rho$ and watch them converge.` : `Los dos tests rechazan, pero el pareado lo hace con ${f2(evid(cur.pPair) - evid(cur.pUnp), 1)} órdenes de magnitud más de evidencia. Baja $\\rho$ y observa cómo se acercan.`)
        : rho < 0.15
          ? (en ? `With $\\rho \\approx 0$ pairing adds nothing: the two standard errors agree. Pairing costs little, but does not help when measurements are uncorrelated.` : `Con $\\rho \\approx 0$ el emparejamiento no aporta nada: los dos errores estándar coinciden. Emparejar no cuesta apenas nada, pero tampoco ayuda si las medidas no están correlacionadas.`)
          : (en ? `Neither test reaches significance at this effect and $n$. Increase $\\delta$ or $n$ and see which crosses the threshold first.` : `Ninguno de los dos llega a significación con este efecto y este $n$. Sube $\\delta$ o $n$ y ve cuál cruza antes el umbral.`);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Increase within-subject correlation $\\rho$: the segments become almost parallel, the paired standard error drops and the p value falls several orders of magnitude, while the unpaired value barely moves." : "Sube la correlación intrasujeto $\\rho$: los segmentos se vuelven casi paralelos, el error estándar pareado se desploma y el valor p cae varios órdenes de magnitud, mientras el no pareado casi no se mueve."}
      controls={
        <>
          <Slider label={en ? "Within-subject correlation $\\rho$" : "Correlación intrasujeto $\\rho$"} value={rho} min={0} max={0.985} step={0.005} onChange={setRho} format={(v) => f2(v, 2)} color={C_PAIR} />
          <Slider label={en ? "Effect $\\delta$ (points)" : "Efecto $\\delta$ (puntos)"} value={delta} min={0} max={15} step={0.5} onChange={setDelta} format={(v) => f2(v, 1)} />
          <Slider label={en ? "Subjects $n$" : "Sujetos $n$"} value={n} min={6} max={NMAX} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Toggle label={en ? "Connect each subject with a segment" : "Unir cada sujeto con un segmento"} checked={segs} onChange={setSegs} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mean difference $\\bar d$" : "Diferencia media $\\bar d$"} value={f2(cur.dbar, 2)} />
          <Readout label={en ? "Sample correlation $r$ (before, after)" : "Correlación muestral $r$ (antes, después)"} value={f2(cur.r, 2)} />
          <Readout label={en ? "Unpaired | paired standard error" : "Error estándar no pareado | pareado"} value={`${f2(cur.seUnp, 2)} | ${f2(cur.sePair, 2)} (×${f2(ratio, 1)})`} />
          <Readout label={en ? "Unpaired p value" : "Valor p no pareado"} value={pText(cur.pUnp)} emphasis color={C_UNP} />
          <Readout label={en ? "Paired p value" : "Valor p pareado"} value={pText(cur.pPair)} emphasis color={C_PAIR} />
          <Callout tone={sigPair && !sigUnp ? 'warn' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `${n} subjects measured before and after (each segment is a subject)` : `${n} sujetos medidos antes y después (cada segmento es un sujeto)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={[{ v: 0, label: en ? 'before' : 'antes' }, { v: 1, label: en ? 'after' : 'después' }]} yTicks={yTicksA} yLabel={en ? "score" : "puntuación"} ariaLabel={en ? "Each subject's measurements before and after, connected by segments" : "Medidas de cada sujeto antes y después, unidas por segmentos"}>
              {segs &&
                Array.from({ length: n }, (_, i) => (
                  <line key={`s${i}`} x1={sxA(0)} y1={syA(cur.x[i])} x2={sxA(1)} y2={syA(cur.y[i])} stroke={cur.y[i] >= cur.x[i] ? C_UP : C_DOWN} strokeWidth={1.6} strokeOpacity={0.6} />
                ))}
              {Array.from({ length: n }, (_, i) => (
                <g key={`p${i}`}>
                  <circle cx={sxA(0)} cy={syA(cur.x[i])} r={3.6} fill={cur.y[i] >= cur.x[i] ? C_UP : C_DOWN} fillOpacity={0.9} />
                  <circle cx={sxA(1)} cy={syA(cur.y[i])} r={3.6} fill={cur.y[i] >= cur.x[i] ? C_UP : C_DOWN} fillOpacity={0.9} />
                </g>
              ))}
              <line x1={sxA(0)} y1={syA(meanX)} x2={sxA(1)} y2={syA(meanY)} stroke="var(--ink)" strokeWidth={3} />
              <circle cx={sxA(0)} cy={syA(meanX)} r={6.5} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={2.6} />
              <circle cx={sxA(1)} cy={syA(meanY)} r={6.5} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={2.6} />
              <SvgText x={sxA(0.5)} y={syA((meanX + meanY) / 2) - 10} anchor="middle" color="var(--ink)" size={11}>
                {`${en ? 'mean' : 'media'}: ${cur.dbar >= 0 ? '+' : ''}${f2(cur.dbar, 1)}`}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'subject increases' : 'sujeto que sube', color: C_UP, kind: 'dot' },
                { label: en ? 'subject decreases' : 'sujeto que baja', color: C_DOWN, kind: 'dot' },
                { label: en ? 'group mean' : 'media del grupo', color: 'var(--ink)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Evidence $-\\log_{10} p$ for each test as $\\rho$ varies (same perturbations)" : "Evidencia $-\\log_{10} p$ de cada test al variar $\\rho$ (mismas perturbaciones)"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={[0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: String(v) }))} yTicks={yTicksB} xLabel={en ? "within-subject correlation ρ" : "correlación intrasujeto ρ"} yLabel={en ? "p value" : "valor p"} ariaLabel={en ? "Evidence of paired and unpaired tests versus within-subject correlation" : "Evidencia del test pareado y del no pareado según la correlación intrasujeto"}>
              <line x1={mB.l} x2={wB - mB.r} y1={syB(1.301)} y2={syB(1.301)} stroke="var(--ink)" strokeWidth={1.3} strokeDasharray="5 3" />
              <path d={linePath(curve.rs, curve.pu, sxB, syB)} fill="none" stroke={C_UNP} strokeWidth={2.4} />
              <path d={linePath(curve.rs, curve.pp, sxB, syB)} fill="none" stroke={C_PAIR} strokeWidth={2.4} />
              <line x1={sxB(rho)} x2={sxB(rho)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
              <circle cx={sxB(rho)} cy={syB(evid(cur.pUnp))} r={5.5} fill={C_UNP} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <circle cx={sxB(rho)} cy={syB(evid(cur.pPair))} r={5.5} fill={C_PAIR} stroke="var(--viz-surface)" strokeWidth={1.5} />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'paired' : 'pareado', color: C_PAIR, kind: 'line' },
                { label: en ? 'unpaired' : 'no pareado', color: C_UNP, kind: 'line' },
                { label: '$p = 0.05$', color: 'var(--ink)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
