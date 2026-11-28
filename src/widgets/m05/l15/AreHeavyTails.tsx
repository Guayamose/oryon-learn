import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Legend, RichText, Callout, Button } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, linePath, rng, f2, pctf, gammaSample, tQuantile, type Gen } from './lib';

/*
  Interactivo 4 de m05-l15: potencia del t frente a Wilcoxon (y al test de signos) según las colas.
  Pregunta: ¿cuánto se pierde al usar rangos si los datos son normales, y cuánto se gana si no lo son?
  Modelo: n diferencias pareadas iid con una familia simétrica (centro 0 + δ). Tests bilaterales de nivel 0.05 de H0: δ = 0:
  t de Student (n − 1 g.l.), Wilcoxon de rangos con signo (aproximación normal con corrección de continuidad) y signos (ídem).
  Se simulan R muestras base con números aleatorios comunes para todos los δ y para los tres tests.
  Panel izquierdo: potencia frente a δ/σ. Panel derecho: eficiencia relativa asintótica teórica de Wilcoxon frente a t en cada familia, con la cota 0.864,
  y la eficiencia que sale de la simulación, (δ_80 del t / δ_80 de Wilcoxon)², con el n elegido.
*/

type Fam = 'normal' | 'logistic' | 'laplace' | 't3' | 'contam';

interface FamInfo {
  label: string;
  sd: number;
  /** eficiencia asintótica de Wilcoxon frente a t: 12 σ² (∫f²)² */
  areW: number;
  /** eficiencia asintótica del test de signos frente a t: 4 f(0)² σ² */
  areS: number;
  draw: (g: Gen) => number;
}

const FAMS: Record<Fam, FamInfo> = {
  normal: { label: 'Normal', sd: 1, areW: 3 / Math.PI, areS: 2 / Math.PI, draw: (g) => g.normal() },
  logistic: {
    label: 'Logística',
    sd: Math.PI / Math.sqrt(3),
    areW: (Math.PI * Math.PI) / 9,
    areS: Math.PI ** 2 / 12,
    draw: (g) => {
      const u = Math.min(1 - 1e-12, Math.max(1e-12, g.uniform()));
      return Math.log(u / (1 - u));
    },
  },
  laplace: {
    label: 'Laplace',
    sd: Math.SQRT2,
    areW: 1.5,
    areS: 2,
    draw: (g) => {
      const u = g.uniform() - 0.5;
      return -Math.sign(u) * Math.log(Math.max(1e-12, 1 - 2 * Math.abs(u)));
    },
  },
  t3: {
    label: '$t$ con 3 g.l.',
    sd: Math.sqrt(3),
    areW: 1.8997721932938325,
    areS: 1.6211389382774037,
    draw: (g) => g.normal() / Math.sqrt((2 * gammaSample(1.5, g)) / 3),
  },
  contam: {
    label: '90 % N(0,1) + 10 % N(0,25)',
    sd: Math.sqrt(3.4),
    areW: 2.4120552779946105,
    areS: 1.8320389161285313,
    draw: (g) => (g.uniform() < 0.9 ? g.normal() : 5 * g.normal()),
  },
};
const FAM_KEYS = Object.keys(FAMS) as Fam[];
const SHORT: Record<Fam, string> = { normal: 'normal', logistic: 'logística', laplace: 'Laplace', t3: 't con 3 g.l.', contam: 'contaminada' };

const NS = [10, 20, 40, 80];
const R = 1000;
const J = 20;
const Z975 = 1.959963984540054;
const C_T = 'var(--viz-1)';
const C_W = 'var(--viz-2)';
const C_S = 'var(--viz-7)';

interface Sim {
  xs: number[];
  pt: number[];
  pw: number[];
  ps: number[];
}

function simulate(fam: Fam, n: number, seed: number): Sim {
  const F = FAMS[fam];
  const g = rng(seed * 104729 + n * 31 + FAM_KEYS.indexOf(fam));
  const base = new Float64Array(R * n);
  for (let i = 0; i < base.length; i++) base[i] = F.draw(g);
  const crit = tQuantile(0.975, n - 1);
  const dmax = 3.6 / Math.sqrt(n);
  const xs: number[] = [];
  const pt: number[] = [];
  const pw: number[] = [];
  const ps: number[] = [];
  const mu = (n * (n + 1)) / 4;
  const sw = Math.sqrt((n * (n + 1) * (2 * n + 1)) / 24);
  const d = new Float64Array(n);
  const ab = new Float64Array(n);
  const ord = Array.from({ length: n }, (_, i) => i);
  for (let j = 0; j <= J; j++) {
    const delta = (dmax * j) / J; // en unidades de σ
    const shift = delta * F.sd;
    let rt = 0;
    let rw = 0;
    let rs = 0;
    for (let r = 0; r < R; r++) {
      let sum = 0;
      let pos = 0;
      for (let i = 0; i < n; i++) {
        const v = base[r * n + i] + shift;
        d[i] = v;
        ab[i] = Math.abs(v);
        sum += v;
        if (v > 0) pos++;
      }
      const m = sum / n;
      let ss = 0;
      for (let i = 0; i < n; i++) ss += (d[i] - m) ** 2;
      const t = m / Math.sqrt(ss / (n - 1) / n);
      if (Math.abs(t) > crit) rt++;
      ord.sort((a, b) => ab[a] - ab[b]);
      let wp = 0;
      for (let k = 0; k < n; k++) if (d[ord[k]] > 0) wp += k + 1;
      if ((Math.abs(wp - mu) - 0.5) / sw > Z975) rw++;
      if ((Math.abs(pos - n / 2) - 0.5) / (Math.sqrt(n) / 2) > Z975) rs++;
    }
    xs.push(delta);
    pt.push(rt / R);
    pw.push(rw / R);
    ps.push(rs / R);
  }
  return { xs, pt, pw, ps };
}

/** δ en el que la curva cruza el nivel p (interpolación lineal), o NaN si no llega. */
function cross(xs: number[], ps: number[], level: number): number {
  for (let i = 1; i < xs.length; i++) {
    if (ps[i - 1] < level && ps[i] >= level) return xs[i - 1] + ((level - ps[i - 1]) / (ps[i] - ps[i - 1])) * (xs[i] - xs[i - 1]);
  }
  return NaN;
}

export default function AreHeavyTails({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [fam, setFam] = useState<Fam>('laplace');
  const [nIdx, setNIdx] = useState(1);
  const [seed, setSeed] = useState(1);
  const [showSign, setShowSign] = useState(false);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);

  const n = NS[nIdx];
  const F = FAMS[fam];
  const sim = useMemo(() => simulate(fam, n, seed), [fam, n, seed]);

  const d80t = cross(sim.xs, sim.pt, 0.8);
  const d80w = cross(sim.xs, sim.pw, 0.8);
  const areEmp = Number.isFinite(d80t) && Number.isFinite(d80w) ? (d80t / d80w) ** 2 : NaN;

  /* panel izquierdo */
  const hA = narrow ? 280 : 330;
  const mA = { l: 44, r: 14, t: 14, b: 40 };
  const xmax = sim.xs[sim.xs.length - 1];
  const sxA = scaleOf(0, xmax, mA.l, wA - mA.r);
  const syA = scaleOf(0, 1, hA - mA.b, mA.t);
  const pctTicks = [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ v, label: `${Math.round(v * 100)} %` }));

  /* panel derecho: barras de ARE */
  const hB = narrow ? 260 : 330;
  const mB = { l: 100, r: 16, t: 10, b: 36 };
  const AMAX = 2.9;
  const sxB = scaleOf(0, AMAX, mB.l, wB - mB.r);
  const rowH = (hB - mB.t - mB.b) / FAM_KEYS.length;
  const yRow = (i: number) => mB.t + i * rowH;

  const sizeT = sim.pt[0];
  const sizeW = sim.pw[0];
  const sizeS = sim.ps[0];
  const msg =
    F.areW < 1
      ? `Con datos normales Wilcoxon pierde poco: su eficiencia asintótica es $3/\\pi \\approx 0.955$, es decir, necesita un 4.7 % más de datos que el $t$ para la misma potencia. El test de signos pierde bastante más ($2/\\pi \\approx 0.64$).`
      : F.areW < 1.2
        ? `Con una logística (colas algo más pesadas que la normal) ya empata y gana un poco: $\\pi^2/9 \\approx 1.10$.`
        : `Con colas pesadas Wilcoxon necesita ${pctf(1 - 1 / F.areW, 0)} menos datos que el $t$ para la misma potencia (eficiencia ${f2(F.areW, 2)}). El $t$ mide el desplazamiento con el ruido de $\\sigma$, que inflan los valores extremos; los rangos lo miden con la masa del centro.`;

  const shortEn: Record<Fam, string> = { normal: "normal", logistic: "logistic", laplace: "Laplace", t3: "t with 3 df", contam: "contaminated" };
  const msgEn = F.areW < 1
    ? `With normal data Wilcoxon loses little: asymptotic efficiency is $3/\\pi \\approx 0.955$, so it needs 4.7% more data than $t$ for the same power. The sign test loses considerably more ($2/\\pi \\approx 0.64$).`
    : F.areW < 1.2
      ? `With a logistic (somewhat heavier tails than normal), it already matches and slightly beats $t$: $\\pi^2/9 \\approx 1.10$.`
      : `With heavy tails Wilcoxon needs ${pctf(1 - 1 / F.areW, 0)} fewer observations than $t$ for the same power (efficiency ${f2(F.areW, 2)}). The $t$ measures shift against noise $\\sigma$, inflated by extremes; ranks use central mass.`;
  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setFam('laplace');
        setNIdx(1);
        setSeed(1);
        setShowSign(false);
      }}
      hint={en ? "Explore the five families at fixed $n$ and note where each curve crosses 80%. Under normality $t$ is just above. Changing families barely moves the $t$ curve (in $\\sigma$ units its power depends little on shape); Wilcoxon shifts left. Also check size: with $\\delta = 0$ all three should reject about 5%." : "Recorre las cinco familias con $n$ fijo y fíjate en dónde corta cada curva el 80 %. Con la normal, el $t$ queda apenas por encima. Al cambiar de familia, la curva del $t$ casi no se mueve (en unidades de $\\sigma$ su potencia depende poco de la forma); es la de Wilcoxon la que se desplaza a la izquierda. Comprueba también el nivel: con $\\delta = 0$ los tres deben rechazar cerca del 5 %."}
      controls={
        <>
          <Segmented label={en ? "Data distribution" : "Distribución de los datos"} value={fam} options={FAM_KEYS.map((k) => ({ value: k, label: en ? ({ normal: "Normal", logistic: "Logistic", laplace: "Laplace", t3: "$t$ with 3 df", contam: "90 % N(0,1) + 10 % N(0,25)" } as Record<Fam, string>)[k] : FAMS[k].label }))} onChange={(v) => setFam(v as Fam)} />
          <Segmented label={en ? "Sample size $n$" : "Tamaño de la muestra $n$"} value={String(nIdx)} options={NS.map((v, i) => ({ value: String(i), label: String(v) }))} onChange={(v) => setNIdx(Number(v))} />
          <Toggle label={en ? "Show sign test" : "Mostrar el test de signos"} checked={showSign} onChange={setShowSign} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New" : "Nuevas"} {R} {en ? "simulations" : "simulaciones"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Simulated size at $\\delta = 0$: $t$ | Wilcoxon | sign" : "Nivel simulado con $\\delta = 0$: $t$ | Wilcoxon | signos"} value={`${pctf(sizeT, 1)} | ${pctf(sizeW, 1)} | ${pctf(sizeS, 1)}`} />
          <Readout label={en ? "Theoretical Wilcoxon efficiency versus $t$ (asymptotic)" : "Eficiencia teórica de Wilcoxon frente a $t$ (asintótica)"} value={f2(F.areW, 3)} emphasis color={C_W} />
          <Readout label={en ? "Simulated efficiency $(\\delta_{80}^t/\\delta_{80}^W)^2$ at this $n$" : "Eficiencia simulada $(\\delta_{80}^t/\\delta_{80}^W)^2$ con este $n$"} value={Number.isFinite(areEmp) ? f2(areEmp, 2) : (en ? "no crossing" : 'sin cruce')} emphasis />
          <Readout label={en ? "Theoretical sign-test efficiency versus $t$" : "Eficiencia teórica de signos frente a $t$"} value={f2(F.areS, 3)} color={C_S} />
          <Callout tone="info">
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.25)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`${en ? "Power versus shift" : "Potencia frente al desplazamiento"} (${en ? "data" : "datos"} ${en ? shortEn[fam] : SHORT[fam]}, $n = ${n}$, ${R} ${en ? "simulations per point" : "simulaciones por punto"})`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, xmax, 5)} yTicks={pctTicks} xLabel={en ? "shift δ in standard deviation σ units" : "desplazamiento δ en unidades de la desviación típica σ"} ariaLabel={en ? "Simulated power curves of t, Wilcoxon and sign tests versus mean shift" : "Curvas de potencia simuladas del test t, del de Wilcoxon y del de signos frente al desplazamiento de la media"}>
              <line x1={sxA(0)} x2={sxA(xmax)} y1={syA(0.05)} y2={syA(0.05)} stroke="var(--ink-3)" strokeDasharray="3 3" />
              <line x1={sxA(0)} x2={sxA(xmax)} y1={syA(0.8)} y2={syA(0.8)} stroke="var(--viz-6)" strokeDasharray="4 3" />
              {showSign && <path d={linePath(sim.xs, sim.ps, sxA, syA)} fill="none" stroke={C_S} strokeWidth={2} strokeDasharray="5 3" />}
              <path d={linePath(sim.xs, sim.pt, sxA, syA)} fill="none" stroke={C_T} strokeWidth={2.6} />
              <path d={linePath(sim.xs, sim.pw, sxA, syA)} fill="none" stroke={C_W} strokeWidth={2.6} />
              {Number.isFinite(d80t) && <circle cx={sxA(d80t)} cy={syA(0.8)} r={5} fill={C_T} stroke="var(--viz-surface)" strokeWidth={1.5} />}
              {Number.isFinite(d80w) && <circle cx={sxA(d80w)} cy={syA(0.8)} r={5} fill={C_W} stroke="var(--viz-surface)" strokeWidth={1.5} />}
              <SvgText x={sxA(xmax) - 4} y={syA(0.8) - 6} anchor="end" color="var(--viz-6)" size={10.5}>
                80 %
              </SvgText>
              <SvgText x={sxA(xmax) - 4} y={syA(0.05) - 5} anchor="end" color="var(--ink-3)" size={10.5}>
                5 %
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "Student's t" : 't de Student'), color: C_T, kind: 'line' },
                { label: (en ? "Wilcoxon signed-rank" : 'Wilcoxon de rangos con signo'), color: C_W, kind: 'line' },
                ...(showSign ? [{ label: (en ? "sign test" : 'signos'), color: C_S, kind: 'dash' as const }] : []),
                { label: (en ? "80% power level (points mark crossings)" : 'nivel de potencia 80 % (los puntos marcan el cruce)'), color: 'var(--viz-6)', kind: 'dash' as const },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Asymptotic relative efficiency of Wilcoxon versus $t$" : "Eficiencia relativa asintótica de Wilcoxon frente a $t$"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={() => 0} xTicks={[0, 0.5, 1, 1.5, 2, 2.5].map((v) => ({ v, label: String(v) }))} yTicks={[]} overlay={<g>{FAM_KEYS.map((k, i) => (<text key={k} x={mB.l - 8} y={yRow(i) + rowH * 0.58} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fontWeight: k === fam ? 700 : 500, fill: k === fam ? 'var(--ink)' : 'var(--ink-2)' }}>{en ? shortEn[k] : SHORT[k]}</text>))}</g>} xLabel={en ? "efficiency (t sample size / Wilcoxon sample size)" : "eficiencia (n del t / n de Wilcoxon)"} ariaLabel={en ? "Asymptotic relative efficiency of Wilcoxon versus t across five distribution families" : "Eficiencia relativa asintótica de Wilcoxon frente al t en cinco familias de distribuciones"}>
              <rect x={sxB(0)} y={mB.t} width={sxB(0.864) - sxB(0)} height={hB - mB.t - mB.b} fill="var(--viz-8)" fillOpacity={0.1} />
              <line x1={sxB(1)} x2={sxB(1)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="4 3" />
              {FAM_KEYS.map((k, i) => {
                const on = k === fam;
                const v = FAMS[k].areW;
                return (
                  <g key={k}>
                    <rect x={sxB(0)} y={yRow(i) + rowH * 0.2} width={Math.max(1, sxB(v) - sxB(0))} height={rowH * 0.6} fill={on ? C_W : 'var(--ink-3)'} fillOpacity={on ? 0.9 : 0.4} rx={3} />
                    <SvgText x={sxB(v) + 5} y={yRow(i) + rowH * 0.58} color={on ? C_W : 'var(--ink-2)'} size={11}>
                      {f2(v, 2)}
                    </SvgText>
                  </g>
                );
              })}
              {Number.isFinite(areEmp) && (
                <path d={`M${sxB(Math.min(AMAX - 0.02, areEmp))},${yRow(FAM_KEYS.indexOf(fam)) + rowH * 0.14} l5,${rowH * 0.36} l-5,${rowH * 0.36} l-5,-${rowH * 0.36}Z`} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={1} />
              )}
              <SvgText x={sxB(0.864) - 3} y={hB - mB.b - 5} anchor="end" color="var(--viz-8)" size={10}>
                0.864
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "theory $12\\sigma^2(\\int f^2)^2$" : 'teoría $12\\sigma^2(\\int f^2)^2$'), color: C_W, kind: 'area' },
                { label: (en ? "simulated at this $n$" : 'simulada con este $n$'), color: 'var(--ink)', kind: 'dot' },
                { label: (en ? "Hodges–Lehmann bound 0.864" : 'cota de Hodges y Lehmann 0.864'), color: 'var(--viz-8)', kind: 'area' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
