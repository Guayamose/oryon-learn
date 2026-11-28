import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Legend, RichText, Callout, Button, Player, useStepper } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, linePath, rng, f2, pctf, Phi, PhiInv, type Scale } from './lib';

/*
  Interactivo 3 de m05-l15: la banda DKW alrededor de la ECDF.
  Pregunta: ¿cuánta incertidumbre hay en la función de distribución entera, y por qué una banda por puntos no vale?
  Llegan observaciones una a una de una F (cualquiera: por la transformación integral de probabilidad, los resultados no dependen de ella).
  Panel izquierdo: F verdadera (negro), la ECDF con n datos (azul), la banda DKW de semianchura ε_n = √(ln(2/α)/(2n)) (sombreada, simultánea)
  y, opcionalmente, la banda puntual Fn ± z·√(F(1−F)/n) con la varianza verdadera (la versión más favorable a la banda puntual).
  Panel superior derecho: la distancia máxima D_n de la muestra en curso frente a ε_n.
  Panel inferior derecho: cobertura de la F entera medida con 400 muestras anidadas, para la banda DKW y para la puntual.
*/

const NMAX = 200;
const N0 = 3;
const R = 400;
const INIT_STEP = 47; // n = 50
const C_F = 'var(--ink)';
const C_ECDF = 'var(--viz-1)';
const C_DKW = 'var(--viz-5)';
const C_PW = 'var(--viz-4)';

type Dist = 'normal' | 'exp' | 'bi';
const DISTS: Record<Dist, { label: string; F: (x: number) => number; Q: (u: number) => number; lo: number; hi: number }> = {
  normal: { label: 'Normal', F: Phi, Q: PhiInv, lo: -3.6, hi: 3.6 },
  exp: { label: 'Exponencial', F: (x) => (x <= 0 ? 0 : 1 - Math.exp(-x)), Q: (u) => -Math.log(1 - u), lo: -0.3, hi: 5 },
  bi: {
    label: 'Dos picos',
    F: (x) => 0.5 * Phi((x + 1.5) / 0.6) + 0.5 * Phi((x - 1.5) / 0.6),
    Q: (u) => {
      let lo = -6;
      let hi = 6;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (0.5 * Phi((mid + 1.5) / 0.6) + 0.5 * Phi((mid - 1.5) / 0.6) < u) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    },
    lo: -3.6,
    hi: 3.6,
  },
};

const ALPHAS = [0.1, 0.05, 0.01];

/** Distancia de Kolmogorov entre la ECDF de las uniformes ordenadas y la identidad. */
function kolmo(u: Float64Array): number {
  const n = u.length;
  let d = 0;
  for (let k = 0; k < n; k++) d = Math.max(d, (k + 1) / n - u[k], u[k] - k / n);
  return d;
}

/** ¿Contiene la banda puntual Fn ± z·√(F(1−F)/n) a toda F? Se comprueba en los extremos de cada tramo (la razón |c − u|/√(u(1−u)) es monótona a cada lado de c). */
function pointwiseContains(u: Float64Array, z: number): boolean {
  const n = u.length;
  for (let k = 0; k <= n; k++) {
    const c = k / n;
    const ends = [k === 0 ? 0 : u[k - 1], k === n ? 1 : u[k]];
    for (const e of ends) {
      if (e <= 0 || e >= 1) continue;
      if (Math.abs(c - e) > z * Math.sqrt((e * (1 - e)) / n)) return false;
    }
  }
  return true;
}

export default function DkwBand({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [distKey, setDistKey] = useState<Dist>('normal');
  const [alphaIdx, setAlphaIdx] = useState(1);
  const [showPw, setShowPw] = useState(true);
  const [seed, setSeed] = useState(1);
  const stepper = useStepper(NMAX - N0 + 1, { interval: 110, startAtEnd: false });
  const [refA, wA] = useWidth<HTMLDivElement>(420, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);

  const { setStep } = stepper;
  useEffect(() => setStep(INIT_STEP), [setStep]);

  const n = N0 + stepper.step;
  const alpha = ALPHAS[alphaIdx];
  const eps = Math.sqrt(Math.log(2 / alpha) / (2 * n));
  const z = PhiInv(1 - alpha / 2);
  const dist = DISTS[distKey];

  /* la muestra en curso (primer renglón) y R muestras anidadas para la cobertura */
  const mat = useMemo(() => {
    const g = rng(seed * 7919 + 5);
    const a = new Float64Array((R + 1) * NMAX);
    for (let i = 0; i < a.length; i++) a[i] = Math.min(1 - 1e-12, Math.max(1e-12, g.uniform()));
    return a;
  }, [seed]);

  const run = useMemo(() => {
    const u = mat.subarray(0, NMAX);
    const x = Float64Array.from(u, (v) => dist.Q(v));
    return { u, x };
  }, [mat, dist]);

  /* D_n de la muestra en curso para cada n */
  const dn = useMemo(() => {
    const out = new Float64Array(NMAX + 1).fill(NaN);
    for (let m = N0; m <= NMAX; m++) out[m] = kolmo(Float64Array.from(run.u.subarray(0, m)).sort());
    return out;
  }, [run]);

  const cover = useMemo(() => {
    let cd = 0;
    let cp = 0;
    for (let r = 1; r <= R; r++) {
      const u = Float64Array.from(mat.subarray(r * NMAX, r * NMAX + n)).sort();
      if (kolmo(u) <= eps) cd++;
      if (pointwiseContains(u, z)) cp++;
    }
    return { dkw: cd / R, pw: cp / R };
  }, [mat, n, eps, z]);

  const xsN = useMemo(() => Float64Array.from(run.x.subarray(0, n)).sort(), [run, n]);
  const Dn = dn[n];
  const inside = Dn <= eps;

  /* panel izquierdo */
  const hA = narrow ? 290 : 350;
  const mA = { l: 36, r: 12, t: 12, b: 38 };
  const sxA = scaleOf(dist.lo, dist.hi, mA.l, wA - mA.r);
  const syA = scaleOf(0, 1, hA - mA.b, mA.t);
  const verts: [number, number][] = [[dist.lo, 0]];
  for (let k = 0; k < n; k++) {
    const x = Math.min(dist.hi, Math.max(dist.lo, xsN[k]));
    verts.push([x, k / n], [x, (k + 1) / n]);
  }
  verts.push([dist.hi, 1]);
  const upper = verts.map(([x, y]) => `${sxA(x)},${syA(Math.min(1, y + eps))}`);
  const lower = verts.map(([x, y]) => `${sxA(x)},${syA(Math.max(0, y - eps))}`).reverse();
  const bandPath = `M${upper.join('L')}L${lower.join('L')}Z`;
  const ecdfPath = `M${verts.map(([x, y]) => `${sxA(x)},${syA(y)}`).join('L')}`;
  const NG = 360;
  const gx = Array.from({ length: NG + 1 }, (_, i) => dist.lo + ((dist.hi - dist.lo) * i) / NG);
  const Fgrid = gx.map((x) => dist.F(x));
  const FnGrid: number[] = [];
  let ptr = 0;
  for (const x of gx) {
    while (ptr < n && xsN[ptr] <= x) ptr++;
    FnGrid.push(ptr / n);
  }
  const hw = Fgrid.map((F) => z * Math.sqrt((F * (1 - F)) / n));
  const pwUp = linePath(gx, FnGrid.map((v, i) => Math.min(1, v + hw[i])), sxA, syA);
  const pwLo = linePath(gx, FnGrid.map((v, i) => Math.max(0, v - hw[i])), sxA, syA);
  const Fpath = linePath(gx, Fgrid, sxA, syA);

  /* panel superior derecho: D_n frente a ε_n */
  const hB1 = narrow ? 200 : 190;
  const mB = { l: 40, r: 12, t: 12, b: 36 };
  const sxB: Scale = scaleOf(0, NMAX, mB.l, wB - mB.r);
  const ymaxB = 0.6;
  const syB1 = scaleOf(0, ymaxB, hB1 - mB.b, mB.t);
  const ns = Array.from({ length: NMAX - N0 + 1 }, (_, i) => N0 + i);
  const epsCurve = ns.map((m) => Math.sqrt(Math.log(2 / alpha) / (2 * m)));
  const dnShown = ns.filter((m) => m <= n);

  /* panel inferior derecho: coberturas */
  const hB2 = 138;
  const mC = { l: 40, r: 14, t: 6, b: 24 };
  const sxC = scaleOf(0, 1, mC.l, wB - mC.r);
  const barH = 26;
  const rows = [
    { label: (en ? "DKW band" : 'banda DKW'), v: cover.dkw, color: C_DKW, y: 12 },
    { label: (en ? "pointwise band" : 'banda puntual'), v: cover.pw, color: C_PW, y: 64 },
  ];

  const reset = () => {
    setDistKey('normal');
    setAlphaIdx(1);
    setShowPw(true);
    setSeed(1);
    stepper.setPlaying(false);
    stepper.setStep(INIT_STEP);
  };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Press play and watch the band narrow like $1/\\sqrt n$. Coverage below uses 400 samples: the DKW band contains the entire $F$ about $1 - \\alpha$ of the time; the pointwise band rarely contains it all. Change distributions: nothing changes because $F(X) \\sim \\mathrm{U}(0,1)$." : "Pulsa reproducir y mira cómo la banda se estrecha como $1/\\sqrt n$. La cobertura de abajo se mide con 400 muestras: la banda DKW contiene toda la $F$ en torno al $1 - \\alpha$; la banda puntual la contiene entera muy pocas veces. Cambia de distribución: no cambia nada, porque $F(X) \\sim \\mathrm{U}(0,1)$."}
      controls={
        <>
          <Player locale={localeOverride} stepper={stepper} label={(s) => `n = ${N0 + s}`} />
          <Segmented label={en ? "True distribution $F$" : "Distribución verdadera $F$"} value={distKey} options={(Object.keys(DISTS) as Dist[]).map((k) => ({ value: k, label: en ? ({ normal: "Normal", exp: "Exponential", bi: "Two peaks" } as Record<Dist, string>)[k] : DISTS[k].label }))} onChange={(v) => setDistKey(v as Dist)} />
          <Segmented label={en ? "Level $1 - \\alpha$" : "Nivel $1 - \\alpha$"} value={String(alphaIdx)} options={ALPHAS.map((a, i) => ({ value: String(i), label: pctf(1 - a, 0) }))} onChange={(v) => setAlphaIdx(Number(v))} />
          <Toggle label={en ? "Show pointwise band" : "Mostrar la banda puntual"} checked={showPw} onChange={setShowPw} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New sample" : "Otra muestra"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Sample size $n$" : "Tamaño de la muestra $n$"} value={String(n)} />
          <Readout label={`${en ? "DKW half-width" : "Semianchura DKW"} $\\varepsilon_n = \\sqrt{\\ln(2/\\alpha)/(2n)}$`} value={f2(eps, 4)} emphasis color={C_DKW} />
          <Readout label={en ? "Maximum distance $D_n = \\sup_x |F_n - F|$" : "Distancia máxima $D_n = \\sup_x |F_n - F|$"} value={f2(Dn, 4)} color={C_ECDF} />
          <Readout label={`${en ? "Entire F coverage" : "Cobertura de la $F$ entera"} (${R} ${en ? "replicates" : "réplicas"}): DKW | ${en ? "pointwise" : "puntual"}`} value={`${pctf(cover.dkw, 1)} | ${pctf(cover.pw, 1)}`} emphasis />
          <Callout tone={inside ? 'good' : 'warn'}>
            <RichText text={inside ? en ? `In this sample the entire true $F$ fits inside the band: $D_n = ${f2(Dn, 3)} \\le \\varepsilon_n = ${f2(eps, 3)}$.` : `En esta muestra la $F$ verdadera cabe entera en la banda: $D_n = ${f2(Dn, 3)} \\le \\varepsilon_n = ${f2(eps, 3)}$.` : en ? `This sample falls in the unlucky ${pctf(alpha, 0)}: $D_n = ${f2(Dn, 3)} > \\varepsilon_n = ${f2(eps, 3)}$ and the band does not contain $F$.` : `Esta muestra cae en el ${pctf(alpha, 0)} desafortunado: $D_n = ${f2(Dn, 3)} > \\varepsilon_n = ${f2(eps, 3)}$ y la banda no contiene a $F$.`} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: '0.6rem 1.1rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`${en ? "ECDF with" : "La ECDF con"} $n = ${n}$ ${en ? "observations and its" : "datos y su banda del"} ${pctf(1 - alpha, 0)}${en ? " band" : ""}`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(dist.lo, dist.hi, 6)} yTicks={[0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: String(v) }))} xLabel="x" ariaLabel={en ? "Empirical distribution function with DKW and optional pointwise bands and true distribution function" : "Función de distribución empírica con la banda DKW y, opcionalmente, la banda puntual, junto a la función de distribución verdadera"}>
              <path d={bandPath} fill={C_DKW} fillOpacity={0.2} />
              {showPw && <path d={pwUp} fill="none" stroke={C_PW} strokeWidth={1.8} strokeDasharray="4 3" />}
              {showPw && <path d={pwLo} fill="none" stroke={C_PW} strokeWidth={1.8} strokeDasharray="4 3" />}
              <path d={ecdfPath} fill="none" stroke={C_ECDF} strokeWidth={1.8} strokeLinejoin="round" />
              <path d={Fpath} fill="none" stroke={C_F} strokeWidth={2.2} />
              <SvgText x={sxA(dist.lo) + 6} y={mA.t + 12} color={C_ECDF} size={11}>
                {`n = ${n}`}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "true $F$" : '$F$ verdadera'), color: C_F, kind: 'line' },
                { label: 'ECDF $F_n$', color: C_ECDF, kind: 'line' },
                { label: (en ? "DKW band (simultaneous)" : 'banda DKW (simultánea)'), color: C_DKW, kind: 'area' },
                ...(showPw ? [{ label: (en ? "pointwise band $F_n \\pm z\\sqrt{F(1-F)/n}$" : 'banda puntual $F_n \\pm z\\sqrt{F(1-F)/n}$'), color: C_PW, kind: 'dash' as const }] : []),
              ]}
            />
          </div>
        </div>

        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Maximum distance $D_n$ for this sample versus half-width $\\varepsilon_n$" : "Distancia máxima $D_n$ de esta muestra frente a la semianchura $\\varepsilon_n$"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB1} m={mB} sx={sxB} sy={syB1} xTicks={linearTicks(0, NMAX, 4)} yTicks={linearTicks(0, ymaxB, 3)} xLabel="n" ariaLabel={en ? "Maximum distance between ECDF and F versus band half-width as a function of n" : "Distancia máxima entre la ECDF y la F frente a la semianchura de la banda, en función de n"}>
              <path d={linePath(ns, epsCurve, sxB, syB1)} fill="none" stroke={C_DKW} strokeWidth={2.2} />
              <path d={linePath(dnShown, dnShown.map((m) => dn[m]), sxB, syB1)} fill="none" stroke={C_ECDF} strokeWidth={1.8} />
              <circle cx={sxB(n)} cy={syB1(Dn)} r={4.5} fill={inside ? C_ECDF : 'var(--viz-8)'} stroke="var(--viz-surface)" strokeWidth={1.4} />
              <SvgText x={sxB(NMAX) - 4} y={syB1(epsCurve[epsCurve.length - 1]) - 7} anchor="end" color={C_DKW} size={10.5}>
                ε_n
              </SvgText>
            </Frame>
          </div>
          <div style={panelTitle}>
            <RichText text={`${en ? "Entire F coverage with" : "Cobertura de la $F$ entera con"} $n = ${n}$ (${R} ${en ? "samples" : "muestras"})`} />
          </div>
          <svg viewBox={`0 0 ${wB} ${hB2}`} width={wB} height={hB2} role="img" aria-label={en ? "Simultaneous coverage of DKW and pointwise bands" : "Cobertura simultánea de la banda DKW y de la banda puntual"} style={{ display: 'block', maxWidth: '100%' }}>
            <line x1={sxC(1 - alpha)} x2={sxC(1 - alpha)} y1={mC.t} y2={hB2 - mC.b} stroke="var(--ink-2)" strokeDasharray="4 3" />
            {rows.map((r) => (
              <g key={r.label}>
                <rect x={sxC(0)} y={r.y} width={Math.max(1, sxC(r.v) - sxC(0))} height={barH} fill={r.color} fillOpacity={0.85} rx={3} />
                <SvgText x={sxC(0) + 6} y={r.y + 17} color="var(--ink)" size={11}>
                  {r.label}
                </SvgText>
                <SvgText x={Math.min(wB - mC.r - 2, sxC(r.v) + 6 + (r.v > 0.85 ? -60 : 0))} y={r.y + 17} anchor="start" color="var(--ink)" size={11.5}>
                  {pctf(r.v, 1)}
                </SvgText>
              </g>
            ))}
            {[0, 0.25, 0.5, 0.75, 1].map((v) => (
              <text key={v} x={sxC(v)} y={hB2 - 8} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)' }}>
                {`${Math.round(v * 100)} %`}
              </text>
            ))}
            <SvgText x={sxC(1 - alpha) - 4} y={hB2 - 32} anchor="end" color="var(--ink-2)" size={10}>
              {`nivel ${Math.round((1 - alpha) * 100)} %`}
            </SvgText>
          </svg>
        </div>
      </div>
    </Widget>
  );
}
