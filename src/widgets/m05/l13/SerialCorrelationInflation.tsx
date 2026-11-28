import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, RichText, Button, Callout, Toggle } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, linePath, rng, f2, pctf, lgam, tUpper, ar1Series, serialTests, nwLag, ar1AsymptoticSize } from './lib';

/*
  Interactivo 4 de m05-l13: la dependencia que infla los falsos positivos.
  Pregunta: si los datos son una serie AR(1) de media cero (H0 cierta) pero se contrasta con el t de una muestra que supone
  independencia, ¿cuántas veces se rechaza? ¿Y con errores estándar robustos?
  Modelo: x_t = φ x_{t−1} + ε_t, ε_t ~ N(0, 1), estacionaria. Se simulan R series de longitud n y se calculan tres estadísticos t
  con la misma media y distinto error estándar: i.i.d., Newey-West (Bartlett, retardo ⌊4 (n/100)^(2/9)⌋) y el ajuste AR(1)
  (varianza multiplicada por (1 + φ̂)/(1 − φ̂)). Todos se comparan con el cuantil de la t con n − 1 grados de libertad.
  Paneles: trayectorias de ejemplo, histograma del t i.i.d. frente a la t teórica, tamaño real de cada test frente a φ y
  barras con las tasas de rechazo de la configuración actual.
*/

const NS = [20, 50, 100, 200, 500];
const R_MAIN = 2500;
const R_CURVE = 500;
const C_IID = 'var(--viz-1)';
const C_NW = 'var(--viz-2)';
const C_AR = 'var(--viz-3)';
const C_REJ = 'var(--viz-8)';
const PHI_GRID = [-0.8, -0.6, -0.4, -0.2, 0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95];

const tPdf = (x: number, nu: number) => Math.exp(lgam((nu + 1) / 2) - lgam(nu / 2) - 0.5 * Math.log(nu * Math.PI) - ((nu + 1) / 2) * Math.log(1 + (x * x) / nu));

interface Rates {
  iid: number;
  nw: number;
  ar: number;
  ts: Float64Array;
}

function simulate(n: number, phi: number, R: number, seed: number, keep: boolean): Rates {
  const g = rng(seed);
  const crit = tUpper(0.025, n - 1);
  const lag = nwLag(n);
  const buf = new Float64Array(n);
  const ts = new Float64Array(keep ? R : 0);
  let a = 0;
  let b = 0;
  let c = 0;
  for (let r = 0; r < R; r++) {
    ar1Series(n, phi, g, buf);
    const t = serialTests(buf, lag);
    if (Math.abs(t.tIid) > crit) a++;
    if (Math.abs(t.tNw) > crit) b++;
    if (Math.abs(t.tAr) > crit) c++;
    if (keep) ts[r] = t.tIid;
  }
  return { iid: a / R, nw: b / R, ar: c / R, ts };
}

export default function SerialCorrelationInflation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [phi, setPhi] = useState(0.5);
  const [ni, setNi] = useState(1);
  const [fixes, setFixes] = useState(true);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(400, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 240);

  const n = NS[ni];
  const nu = n - 1;
  const crit = useMemo(() => tUpper(0.025, nu), [nu]);
  const sim = useMemo(() => simulate(n, phi, R_MAIN, seed * 8191 + 3, true), [n, phi, seed]);
  const curve = useMemo(() => {
    const iid: number[] = [];
    const nw: number[] = [];
    const ar: number[] = [];
    for (let k = 0; k < PHI_GRID.length; k++) {
      const o = simulate(n, PHI_GRID[k], R_CURVE, 313 + k * 17 + seed, false);
      iid.push(o.iid);
      nw.push(o.nw);
      ar.push(o.ar);
    }
    return { iid, nw, ar };
  }, [n, seed]);
  const paths = useMemo(() => {
    const L = 80;
    return [0, 1, 2].map((k) => ar1Series(L, phi, rng(seed * 101 + k * 7 + 5)));
  }, [phi, seed]);

  const lam = (1 + phi) / (1 - phi);
  const neff = n / lam;
  const theory = ar1AsymptoticSize(phi);
  const mc = 1.96 * Math.sqrt((0.05 * 0.95) / R_MAIN);

  /* A: trayectorias */
  const hA = narrow ? 150 : 168;
  const mA = { l: 30, r: 10, t: 10, b: 38 };
  const sxA = scaleOf(0, 79, mA.l, wA - mA.r);
  let amp = 2;
  for (const p of paths) for (let i = 0; i < p.length; i++) amp = Math.max(amp, Math.abs(p[i]));
  const ampR = Math.ceil(amp);
  const syA = scaleOf(-ampR, ampR, hA - mA.b, mA.t);
  const idxs = Array.from({ length: 80 }, (_, i) => i);
  const pathColors = ['var(--viz-6)', 'var(--viz-5)', 'var(--viz-7)'];

  /* B: histograma de t */
  const hB = narrow ? 210 : 230;
  const mB = { l: 30, r: 10, t: 10, b: 34 };
  // el eje se ensancha con la desviación asintótica √λ del estadístico; lo que cae fuera se descarta
  const TL = Math.min(28, Math.max(6, 2 * Math.ceil(1.75 * Math.sqrt(Math.max(1, lam)))));
  const NBn = 48;
  const bw = (2 * TL) / NBn;
  const dens = new Float64Array(NBn);
  for (let i = 0; i < sim.ts.length; i++) {
    const b = Math.floor((sim.ts[i] + TL) / bw);
    if (b >= 0 && b < NBn) dens[b] += 1 / (sim.ts.length * bw);
  }
  const sxB = scaleOf(-TL, TL, mB.l, wB - mB.r);
  let ym = 0.42;
  for (let b = 0; b < NBn; b++) ym = Math.max(ym, dens[b] * 1.08);
  const syB = scaleOf(0, ym, hB - mB.b, mB.t);
  const tx: number[] = [];
  const ty: number[] = [];
  for (let k = 0; k <= 200; k++) {
    const x = -TL + (2 * TL * k) / 200;
    tx.push(x);
    ty.push(tPdf(x, nu));
  }

  /* C: tamaño frente a φ */
  const hC = narrow ? 200 : 220;
  const mC = { l: 40, r: 12, t: 12, b: 38 };
  const sxC = scaleOf(-0.8, 0.95, mC.l, wA - mC.r);
  const syC = scaleOf(0, 0.8, hC - mC.b, mC.t);
  const thx = Array.from({ length: 120 }, (_, i) => -0.8 + (1.75 * i) / 119);
  const thy = thx.map((p) => ar1AsymptoticSize(p));

  /* D: barras */
  const hD = narrow ? 120 : 130;
  const mD = { l: 100, r: 56, t: 8, b: 22 };
  const sxD = scaleOf(0, 0.8, mD.l, wB - mD.r);
  const bars = [
    { name: 't i.i.d.', v: sim.iid, c: C_IID },
    ...(fixes
      ? [
          { name: 'Newey-West', v: sim.nw, c: C_NW },
          { name: en ? 'AR(1) adjustment' : 'ajuste AR(1)', v: sim.ar, c: C_AR },
        ]
      : []),
  ];
  const rowH = (hD - mD.t - mD.b) / bars.length;

  const reset = () => {
    setPhi(0.5);
    setNi(1);
    setFixes(true);
    setSeed(1);
  };

  const message =
    Math.abs(phi) < 0.05
      ? (en ? 'With $\\varphi = 0$ the series is independent and the $t$ test works: it rejects 5% and its histogram matches Student’s $t$. Increase $\\varphi$.' : 'Con $\\varphi = 0$ la serie es independiente y el test $t$ cumple: rechaza el 5 % y su histograma coincide con la $t$ de Student. Sube $\\varphi$.')
      : phi > 0
        ? (en ? `With $\\varphi = ${f2(phi, 2)}$ each observation provides only $1/${f2(lam, 1)}$ as much information: the sample is worth $n_{\\mathrm{ef}} = ${f2(neff, 1)}$, not $${n}$. The i.i.d. $t$ rejects ${pctf(sim.iid, 1)}; asymptotic theory gives ${pctf(theory, 1)}.${fixes ? ` Newey-West falls to ${pctf(sim.nw, 1)} and the AR(1) adjustment to ${pctf(sim.ar, 1)}${Math.max(sim.nw, sim.ar) > 0.05 + mc ? ': they improve, but at this persistence and $n$ do not reach 5%.' : ': at this length the corrections work.'}` : ''}` : `Con $\\varphi = ${f2(phi, 2)}$ cada observación aporta solo $1/${f2(lam, 1)}$ de información: la muestra «vale» $n_{\\mathrm{ef}} = ${f2(neff, 1)}$, no $${n}$. El $t$ i.i.d. rechaza ${pctf(sim.iid, 1)}; la teoría asintótica da ${pctf(theory, 1)}.${fixes ? ` Newey-West baja a ${pctf(sim.nw, 1)} y el ajuste AR(1) a ${pctf(sim.ar, 1)}${Math.max(sim.nw, sim.ar) > 0.05 + mc ? ': mejoran, pero con esta persistencia y este $n$ no llegan al 5 %.' : ': con esta longitud las correcciones ya funcionan.'}` : ''}`)
        : (en ? `With $\\varphi < 0$ the series oscillates and averages offset each other: the i.i.d. standard error is too large and the test is conservative (${pctf(sim.iid, 1)}). The error goes in the opposite direction but remains an error.` : `Con $\\varphi < 0$ la serie oscila y las medias se compensan: el error estándar i.i.d. es demasiado grande y el test es conservador (${pctf(sim.iid, 1)}). El error es de signo contrario, pero sigue siendo un error.`);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Increase $\\varphi$ and watch the $t$ histogram widen far beyond the theoretical bell curve as the red rejection region grows. A larger $n$ does not fix the problem: $\\lambda$ stays the same and the test still assumes $n$ independent observations." : "Sube $\\varphi$ y mira el histograma de $t$: se ensancha mucho más allá de la campana teórica, y la región de rechazo (roja) crece. Con $n$ mayor el problema no se arregla: el factor $\\lambda$ es el mismo y el test sigue creyendo que tiene $n$ datos independientes."}
      controls={
        <>
          <Slider label={en ? "Autocorrelation $\\varphi$" : "Autocorrelación $\\varphi$"} value={phi} min={-0.8} max={0.95} step={0.05} onChange={(v) => setPhi(Math.round(v * 100) / 100)} format={(v) => f2(v, 2)} color={C_IID} />
          <Slider label={en ? "Series length $n$" : "Longitud de la serie $n$"} value={ni} min={0} max={NS.length - 1} step={1} onChange={(v) => setNi(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <Toggle label={en ? "Compare robust standard errors" : "Comparar con errores estándar robustos"} checked={fixes} onChange={setFixes} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? `Another ${R_MAIN} series` : `Otras ${R_MAIN} series`}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "i.i.d. $t$ rejects (nominal 5%)" : "El $t$ i.i.d. rechaza (nominal 5 %)"} value={`${pctf(sim.iid, 1)} ± ${f2(100 * mc, 1)}`} emphasis color={C_IID} />
          <Readout label={en ? "Asymptotic theory $2\\{1 - \\Phi(1.96/\\sqrt{\\lambda})\\}$" : "Teoría asintótica $2\\{1 - \\Phi(1.96/\\sqrt{\\lambda})\\}$"} value={pctf(theory, 1)} />
          <Readout label={en ? "Variance inflation $\\lambda = (1+\\varphi)/(1-\\varphi)$" : "Inflación de la varianza $\\lambda = (1+\\varphi)/(1-\\varphi)$"} value={`×${f2(lam, 2)}`} />
          <Readout label={en ? "Effective sample size $n_{\\mathrm{ef}} = n/\\lambda$" : "Tamaño muestral efectivo $n_{\\mathrm{ef}} = n/\\lambda$"} value={f2(neff, 1)} />
          {fixes && <Readout label={en ? "Newey-West | AR(1) adjustment reject" : "Newey-West | ajuste AR(1) rechazan"} value={`${pctf(sim.nw, 1)} | ${pctf(sim.ar, 1)}`} />}
          <Callout tone={phi > 0.1 ? 'warn' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Three zero-mean series ($H_0$ true), first 80 time points" : "Tres series de media cero (verdad: $H_0$ cierta), primeros 80 instantes"} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, 79, 4)} yTicks={linearTicks(-ampR, ampR, 4)} xLabel={en ? "time t" : "instante t"} ariaLabel={en ? "Three paths of zero-mean AR(1) series" : "Tres trayectorias de series AR(1) de media cero"}>
              <line x1={mA.l} x2={wA - mA.r} y1={syA(0)} y2={syA(0)} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 3" />
              {paths.map((p, k) => (
                <path key={k} d={linePath(idxs, p, sxA, syA)} fill="none" stroke={pathColors[k]} strokeWidth={1.8} strokeOpacity={0.9} />
              ))}
            </Frame>
          </div>
          <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
            <RichText text={en ? `Actual size versus $\\varphi$ with $n = ${n}$ (${R_CURVE} series per point)` : `Tamaño real frente a $\\varphi$ con $n = ${n}$ (${R_CURVE} series por punto)`} />
          </div>
          <Frame width={wA} height={hC} m={mC} sx={sxC} sy={syC} xTicks={[-0.8, -0.4, 0, 0.4, 0.8].map((v) => ({ v, label: f2(v, 1) }))} yTicks={[0, 0.2, 0.4, 0.6, 0.8].map((v) => ({ v, label: `${Math.round(v * 100)} %` }))} xLabel={en ? "autocorrelation φ" : "autocorrelación φ"} ariaLabel={en ? "Rejection rate of each test versus autocorrelation" : "Tasa de rechazo de cada test frente a la autocorrelación"}>
            <line x1={mC.l} x2={wA - mC.r} y1={syC(0.05)} y2={syC(0.05)} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 3" />
            <path d={linePath(thx, thy, sxC, syC)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="2 3" />
            <path d={linePath(PHI_GRID, curve.iid, sxC, syC)} fill="none" stroke={C_IID} strokeWidth={2.4} />
            {fixes && <path d={linePath(PHI_GRID, curve.nw, sxC, syC)} fill="none" stroke={C_NW} strokeWidth={2.2} />}
            {fixes && <path d={linePath(PHI_GRID, curve.ar, sxC, syC)} fill="none" stroke={C_AR} strokeWidth={2.2} />}
            <line x1={sxC(phi)} x2={sxC(phi)} y1={mC.t} y2={hC - mC.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
            <circle cx={sxC(phi)} cy={syC(Math.min(0.8, sim.iid))} r={5.5} fill={C_IID} stroke="var(--viz-surface)" strokeWidth={1.5} />
            <SvgText x={mC.l + 6} y={syC(0.05) - 6} color="var(--ink)" size={10.5}>
              nominal 5 %
            </SvgText>
          </Frame>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `i.i.d. $t$ statistic in ${R_MAIN} series versus its assumed $t_{${nu}}$ distribution` : `Estadístico $t$ i.i.d. en ${R_MAIN} series frente a la $t_{${nu}}$ que supone`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(-TL, TL, 8)} yTicks={[]} xLabel={en ? "t statistic" : "estadístico t"} ariaLabel={en ? "Histogram of the t statistic with autocorrelated series versus Student's t distribution" : "Histograma del estadístico t con series autocorrelacionadas frente a la distribución t de Student"}>
              {Array.from({ length: NBn }, (_, b) => {
                const centre = -TL + (b + 0.5) * bw;
                const rej = Math.abs(centre) > crit;
                return <rect key={b} x={sxB(-TL + b * bw) + 0.5} y={syB(dens[b])} width={Math.max(0.5, sxB(bw - TL) - sxB(-TL) - 1)} height={Math.max(0, syB(0) - syB(dens[b]))} fill={rej ? C_REJ : C_IID} fillOpacity={rej ? 0.8 : 0.5} />;
              })}
              <path d={linePath(tx, ty, sxB, syB)} fill="none" stroke="var(--ink)" strokeWidth={2} />
              <line x1={sxB(crit)} x2={sxB(crit)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="4 3" />
              <line x1={sxB(-crit)} x2={sxB(-crit)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="4 3" />
              <SvgText x={sxB(crit) + 4} y={mB.t + 11} color="var(--ink-2)" size={10.5}>
                {`±${f2(crit, 2)}`}
              </SvgText>
            </Frame>
          </div>
          <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
            <RichText text={en ? "Fraction of series in which each test rejects (nominal 5%)" : "Fracción de series en las que cada test rechaza (nominal 5 %)"} />
          </div>
          <svg viewBox={`0 0 ${wB} ${hD}`} width={wB} height={hD} role="img" aria-label={en ? "Rejection rates for each procedure" : "Tasas de rechazo de cada procedimiento"} style={{ display: 'block', maxWidth: '100%' }}>
            {[0, 0.2, 0.4, 0.6, 0.8].map((v) => (
              <g key={v}>
                <line x1={sxD(v)} x2={sxD(v)} y1={mD.t} y2={hD - mD.b} stroke="var(--viz-grid)" />
                <text x={sxD(v)} y={hD - 8} textAnchor="middle" style={{ font: '11px var(--font-sans)', fill: 'var(--viz-text)' }}>{`${Math.round(v * 100)} %`}</text>
              </g>
            ))}
            {bars.map((br, k) => {
              const y = Math.round((mD.t + k * rowH + rowH * 0.18) * 100) / 100;
              const bh = Math.round(rowH * 0.64 * 100) / 100;
              return (
                <g key={br.name}>
                  <rect x={mD.l} y={y} width={Math.max(1, sxD(Math.min(0.8, br.v)) - mD.l)} height={bh} fill={br.c} fillOpacity={0.85} rx={3} />
                  <text x={mD.l - 6} y={y + bh / 2 + 4} textAnchor="end" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>{br.name}</text>
                  <text x={sxD(Math.min(0.8, br.v)) + 5} y={y + bh / 2 + 4} style={{ font: '700 11px var(--font-sans)', fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{pctf(br.v, 1)}</text>
                </g>
              );
            })}
            <line x1={sxD(0.05)} x2={sxD(0.05)} y1={mD.t} y2={hD - mD.b} stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="5 3" />
          </svg>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: '$t$ i.i.d.', color: C_IID, kind: 'line' },
                { label: en ? 'theoretical $t_{n-1}$' : '$t_{n-1}$ teórica', color: 'var(--ink)', kind: 'line' },
                { label: en ? 'i.i.d. $t$ rejection' : 'rechazo del $t$ i.i.d.', color: C_REJ, kind: 'area' },
                { label: en ? 'asymptotic theory' : 'teoría asintótica', color: 'var(--ink-2)', kind: 'dash' },
                ...(fixes ? [{ label: 'Newey-West', color: C_NW, kind: 'line' as const }, { label: en ? 'AR(1) adjustment' : 'ajuste AR(1)', color: C_AR, kind: 'line' as const }] : []),
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
