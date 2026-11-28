import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Plot, Draggable, PointMark, Segment, Curve, Parametric, Slider, Select, Segmented, Readout, Callout, Legend, RichText, usePlot, useNarrow, useThemeName, ROLE, type Vec2 } from '@/widgets/kit';
import { num, PlotText, cabs, cdiv, cmul, csqrt, csub, cpow, cadd, type C } from './lib';

/*
  Interactivo 3 de m01-l13: la singularidad que manda.
  Pregunta: ¿de qué depende la velocidad a la que crecen los coeficientes de una función generatriz?
  Arriba, el retrato de fase de f en el plano complejo (el color es el argumento de f(x) y los anillos, la escala de
  |f|): los polos son los puntos donde confluyen todos los colores, y el punto de ramificación de la raíz cuadrada
  arrastra un corte. El disco de convergencia llega justo hasta la singularidad más cercana al origen. Abajo, el
  cociente a_n/a_(n−1) y la raíz |a_n|^(1/n) frente a n, junto a 1/R. El lector arrastra los polos (o el punto de
  ramificación) y ve cambiar la tasa de crecimiento; con un par complejo o un polo negativo dominantes, el cociente
  oscila pero el lím sup de la raíz n-ésima sigue siendo 1/R.
*/

type Mode = 'poles' | 'sqrt';
interface State {
  mode: Mode;
  poles: Vec2[]; // asas; si |Im| > umbral, representan un par conjugado
  branch: number; // punto de ramificación (modo sqrt)
}
const PRESETS: Record<string, { label: string; s: State }> = {
  // polos exactos 1/φ y −φ, para que los coeficientes sean los de Fibonacci (a_30 = F_31 = 1 346 269)
  fib: { label: 'Fibonacci: 1/(1 − x − x²)', s: { mode: 'poles', poles: [[(Math.sqrt(5) - 1) / 2, 0], [-(1 + Math.sqrt(5)) / 2, 0]], branch: 0.25 } },
  neg: { label: 'Polo negativo dominante', s: { mode: 'poles', poles: [[-0.55, 0], [1.25, 0]], branch: 0.25 } },
  pair: { label: 'Par complejo dominante', s: { mode: 'poles', poles: [[0.4, 0.6], [1.3, 0]], branch: 0.25 } },
  near: { label: 'Dos polos casi igual de cerca', s: { mode: 'poles', poles: [[0.7, 0], [-0.76, 0]], branch: 0.25 } },
  cat: { label: 'Catalan (raíz cuadrada) y un polo lejano', s: { mode: 'sqrt', poles: [[1.2, 0]], branch: 0.25 } },
  catpole: { label: 'Raíz cuadrada en 0.6 y un polo más cercano', s: { mode: 'sqrt', poles: [[0.4, 0]], branch: 0.6 } },
};
type PresetKey = keyof typeof PRESETS;

const SNAP = 0.05;
const XR_WIDE: [number, number] = [-2.6, 2.6];
const XR_NARROW: [number, number] = [-2, 2];
const YR: [number, number] = [-1.5, 1.5];
const NMAX = 80;

/** Lista de polos reales o complejos (con sus conjugados). */
function polesOf(handles: Vec2[]): C[] {
  const out: C[] = [];
  for (const h of handles) {
    if (Math.abs(h[1]) < SNAP) out.push([h[0], 0]);
    else out.push([h[0], Math.abs(h[1])], [h[0], -Math.abs(h[1])]);
  }
  return out;
}

/** Coeficientes reales de Q(x) = Π (1 − x/ρ). */
function denom(poles: C[]): number[] {
  let q: C[] = [[1, 0]];
  for (const r of poles) {
    const inv = cdiv([1, 0], r);
    const next: C[] = Array.from({ length: q.length + 1 }, () => [0, 0] as C);
    for (let i = 0; i < q.length; i++) {
      next[i] = cadd(next[i], q[i]);
      next[i + 1] = csub(next[i + 1], cmul(q[i], inv));
    }
    q = next;
  }
  return q.map((z) => z[0]);
}

function coefficients(st: State, poles: C[]): number[] {
  const q = denom(poles);
  const a: number[] = [1];
  for (let n = 1; n <= NMAX; n++) {
    let s = 0;
    for (let k = 1; k < q.length && k <= n; k++) s -= q[k] * a[n - k];
    a.push(s);
  }
  if (st.mode === 'sqrt') {
    // C(x/(4ρ)): C_n (4ρ)^(−n), con C_(n+1) = C_n · 2(2n+1)/(n+2)
    let c = 1;
    const out = [a[0] + 1];
    for (let n = 0; n < NMAX; n++) {
      c = (c * 2 * (2 * n + 1)) / (n + 2) / (4 * st.branch);
      out.push(a[n + 1] + c);
    }
    return out;
  }
  return a;
}

function evalF(st: State, poles: C[], z: C): C {
  let f: C = [1, 0];
  for (const r of poles) f = cdiv(f, csub([1, 0], cdiv(z, r)));
  if (st.mode === 'sqrt') {
    const u = cdiv(z, [4 * st.branch, 0]);
    let cat: C;
    if (cabs(u) < 1e-6) cat = cadd([1, 0], u);
    else {
      const s = csqrt(csub([1, 0], cmul([4, 0], u)));
      cat = cdiv(csub([1, 0], s), cmul([2, 0], u));
    }
    f = cadd(f, cat);
  }
  return f;
}

function hsl(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/** Retrato de fase de f dibujado en un canvas y colocado bajo el resto del plano. */
function PhasePortrait({ f, dark }: { f: (z: C) => C; dark: boolean }) {
  const { xDomain, yDomain, sx, sy } = usePlot();
  const [href, setHref] = useState('');
  const nx = 200;
  const ny = Math.round((nx * (yDomain[1] - yDomain[0])) / (xDomain[1] - xDomain[0]));
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = nx;
    c.height = ny;
    const g = c.getContext('2d')!;
    const img = g.createImageData(nx, ny);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const x = xDomain[0] + ((xDomain[1] - xDomain[0]) * (i + 0.5)) / nx;
        const y = yDomain[1] - ((yDomain[1] - yDomain[0]) * (j + 0.5)) / ny;
        const w = f([x, y]);
        const arg = Math.atan2(w[1], w[0]);
        const mod = cabs(w);
        const h = (arg / (2 * Math.PI) + 1) % 1;
        const band = Number.isFinite(mod) && mod > 0 ? Math.log2(mod) - Math.floor(Math.log2(mod)) : 0.5;
        const l = dark ? 0.3 + 0.24 * band : 0.56 + 0.24 * band;
        const [r, gg, b] = hsl(h, dark ? 0.62 : 0.68, l);
        const o = 4 * (j * nx + i);
        img.data[o] = r;
        img.data[o + 1] = gg;
        img.data[o + 2] = b;
        img.data[o + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    setHref(c.toDataURL());
  }, [f, dark, nx, ny, xDomain[0], xDomain[1], yDomain[0], yDomain[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!href) return null;
  return (
    <image
      href={href}
      x={sx(xDomain[0])}
      y={sy(yDomain[1])}
      width={sx(xDomain[1]) - sx(xDomain[0])}
      height={sy(yDomain[0]) - sy(yDomain[1])}
      preserveAspectRatio="none"
      opacity={0.92}
      style={{ pointerEvents: 'none' }}
    />
  );
}

export default function DominantSingularity({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('fib');
  const [st, setSt] = useState<State>(PRESETS.fib.s);
  const [n, setN] = useState(30);
  const narrow = useNarrow();
  const dark = useThemeName() === 'dark';
  const XR = narrow ? XR_NARROW : XR_WIDE;

  const poles = useMemo(() => polesOf(st.poles), [st.poles]);
  const a = useMemo(() => coefficients(st, poles), [st, poles]);
  const f = useMemo(() => (z: C) => evalF(st, poles, z), [st, poles]);

  // singularidades y radio de convergencia
  const minPole = Math.min(...poles.map(cabs));
  const R = st.mode === 'sqrt' ? Math.min(minPole, st.branch) : minPole;
  const tol = 1e-3 * R;
  const branchDominant = st.mode === 'sqrt' && st.branch < minPole - tol;
  const dominantPoles = branchDominant ? [] : poles.filter((p) => cabs(p) <= R + tol);
  const nearlyDouble = poles.some((p, i) => poles.some((q, j) => j > i && cabs(csub(p, q)) < 0.03));

  // predicción asintótica en n
  const predict = (k: number): number | null => {
    if (branchDominant) return st.branch ** -k / (Math.sqrt(Math.PI) * k ** 1.5);
    if (nearlyDouble) return null;
    let s: C = [0, 0];
    for (const p of dominantPoles) {
      let K: C = [1, 0];
      for (const q of poles) if (q !== p) K = cdiv(K, csub([1, 0], cdiv(p, q)));
      s = cadd(s, cmul(K, cpow(cdiv([1, 0], p), k)));
    }
    return s[0];
  };
  const pred = predict(n);

  let kind: string;
  if (branchDominant) kind = `${en ? 'square-root branch point at' : 'punto de ramificación de tipo raíz cuadrada en'} $x = ${num(st.branch, 3)}$`;
  else if (dominantPoles.length === 1) kind = en ? `${dominantPoles[0][0] > 0 ? 'positive' : 'negative'} real simple pole at $x = ${num(dominantPoles[0][0], 3).replace('−', '-')}$` : `polo simple real ${dominantPoles[0][0] > 0 ? 'positivo' : 'negativo'} en $x = ${num(dominantPoles[0][0], 3).replace('−', '-')}$`;
  else if (dominantPoles.length === 2 && dominantPoles[0][1] !== 0) kind = en ? 'conjugate pair of complex poles' : 'par de polos complejos conjugados';
  else kind = en ? `${dominantPoles.length} equidistant poles` : `${dominantPoles.length} polos a la misma distancia`;

  const ratio = (k: number) => a[k] / a[k - 1];
  const root = (k: number) => Math.abs(a[k]) ** (1 / k);
  const anyNeg = a.some((v) => v < 0) || dominantPoles.some((p) => p[0] < 0 || p[1] !== 0);
  const yTop = Math.max((anyNeg ? 2 : 1.5) / R, 1.6);
  const yBot = anyNeg ? -yTop : 0;
  const clampY = (v: number) => (Number.isFinite(v) ? Math.max(yBot - 1, Math.min(yTop + 1, v)) : yTop + 1);
  const ratioPts: Vec2[] = [];
  const rootPts: Vec2[] = [];
  for (let k = 1; k <= NMAX; k++) {
    ratioPts.push([k, clampY(ratio(k))]);
    rootPts.push([k, clampY(root(k))]);
  }

  const apply = (k: PresetKey) => {
    setPreset(k);
    setSt(PRESETS[k].s);
  };
  const setMode = (m: Mode) => {
    if (m === 'poles') apply('fib');
    else apply('cat');
  };
  const moveHandle = (i: number, p: Vec2) => {
    let q: Vec2 = [Math.max(XR[0] + 0.05, Math.min(XR[1] - 0.05, p[0])), Math.max(YR[0] + 0.05, Math.min(YR[1] - 0.05, p[1]))];
    if (Math.abs(q[1]) < SNAP) q = [q[0], 0];
    if (Math.hypot(q[0], q[1]) < 0.12) {
      const s = 0.12 / (Math.hypot(q[0], q[1]) || 1);
      q = [q[0] * s || 0.12, q[1] * s];
    }
    setSt((s) => ({ ...s, poles: s.poles.map((h, j) => (j === i ? q : h)) }));
  };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        apply(preset);
        setN(30);
      }}
      hint={en ? 'Drag the poles (points) or the branch point (magenta point on the real axis). Moving a pole off the real axis reveals its conjugate.' : 'Arrastra los polos (puntos) o el punto de ramificación (punto magenta sobre el eje real). Si separas un polo del eje real aparece su conjugado.'}
      controls={
        <>
          <Segmented
            label={en ? 'Singularities' : 'Singularidades'}
            value={st.mode}
            options={[
              { value: 'poles', label: en ? 'Poles' : 'Polos' },
              { value: 'sqrt', label: en ? 'Square root + pole' : 'Raíz cuadrada + polo' },
            ]}
            onChange={setMode}
          />
          <Select label={en ? 'Example' : 'Ejemplo'} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).filter((k) => PRESETS[k].s.mode === st.mode).map((k) => ({ value: k, label: en ? ({ fib: 'Fibonacci: 1/(1 − x − x²)', neg: 'Dominant negative pole', pair: 'Dominant complex pair', near: 'Two poles at nearly equal distance', cat: 'Catalan (square root) and a distant pole', catpole: 'Square root at 0.6 and a closer pole' } as Record<string, string>)[k] ?? PRESETS[k].label : PRESETS[k].label }))} onChange={apply} />
          <Slider label="$n$" value={n} min={2} max={NMAX} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Radius of convergence $R$' : 'Radio de convergencia $R$'} value={num(R, 4)} />
          <div style={{ font: '0.8rem var(--font-sans)', color: 'var(--ink-2)', lineHeight: 1.35 }}>
            <RichText text={`${en ? 'Dominant' : 'Domina'}: ${kind}.`} />
          </div>
          <Readout label="$1/R$" value={num(1 / R, 4)} emphasis />
          <Readout label={`$a_{${n}}/a_{${n - 1}}$`} value={num(ratio(n), 4)} color={ROLE.u} />
          <Readout label={`$\\lvert a_{${n}}\\rvert^{1/${n}}$`} value={num(root(n), 4)} color={ROLE.e1} />
          <Readout label={`$a_{${n}}$`} value={num(a[n], 3)} />
          {pred !== null ? (
            <Readout label={en ? '$a_n$ / singularity prediction' : '$a_n$ / predicción de la singularidad'} value={num(a[n] / pred, 4)} />
          ) : (
            <Readout label={en ? 'Prediction' : 'Predicción'} value={en ? 'near-double pole: grows as n·R^(−n)' : 'polo casi doble: crece como n·R^(−n)'} />
          )}
          {dominantPoles.length >= 2 && !branchDominant && (
            <Callout tone="warn">
              <RichText text={en ? 'Several singularities at the same distance: the ratio $a_n/a_{n-1}$ does not converge, but $\\limsup \\lvert a_n\\rvert^{1/n} = 1/R$ still holds (Cauchy-Hadamard).' : 'Varias singularidades a la misma distancia: el cociente $a_n/a_{n-1}$ no converge, pero $\\limsup \\lvert a_n\\rvert^{1/n} = 1/R$ sigue valiendo (Cauchy-Hadamard).'} />
            </Callout>
          )}
          {branchDominant && (
            <Callout tone="info">
              <RichText text={en ? 'Square root: the ratio approaches $1/R$ as $1 - \\tfrac{3}{2n}$, much more slowly than with a pole. This is the $n^{-3/2}$ factor.' : 'Raíz cuadrada: el cociente se acerca a $1/R$ como $1 - \\tfrac{3}{2n}$, mucho más despacio que con un polo. Es el factor $n^{-3/2}$.'} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.1rem' }}>
        <RichText text={en ? 'Phase portrait of $f$ in the complex plane: color = argument of $f(x)$, rings = scale of $\\lvert f(x)\\rvert$' : 'Retrato de fase de $f$ en el plano complejo: color = argumento de $f(x)$, anillos = escala de $\\lvert f(x)\\rvert$'} />
      </div>
      <Plot x={XR} y={YR} height={narrow ? 300 : 360} grid={false} axes={false} ariaLabel={en ? 'Generating function phase portrait' : 'Retrato de fase de la función generatriz'}>
        <PhasePortrait f={f} dark={dark} />
        {[-2, -1, 1, 2].filter((t) => Math.abs(t) < XR[1] - 0.25).map((t) => (
          <g key={`t${t}`}>
            <Segment from={[t, -0.05]} to={[t, 0.05]} color="var(--ink)" width={1} opacity={0.6} />
            <PlotText at={[t, 0]} offset={[0, 13]} style={{ fontSize: 11, fontWeight: 500 }}>
              {t < 0 ? `−${-t}` : String(t)}
            </PlotText>
          </g>
        ))}
        {[-1, 1].map((t) => (
          <g key={`ti${t}`}>
            <Segment from={[-0.05, t]} to={[0.05, t]} color="var(--ink)" width={1} opacity={0.6} />
            <PlotText at={[0, t]} offset={[-14, 0]} style={{ fontSize: 11, fontWeight: 500 }}>
              {t < 0 ? '−i' : 'i'}
            </PlotText>
          </g>
        ))}
        <Parametric f={(t) => [R * Math.cos(t), R * Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--ink)" width={2} dashed />
        <Segment from={[XR[0], 0]} to={[XR[1], 0]} color="var(--ink)" width={0.75} opacity={0.5} />
        <Segment from={[0, YR[0]]} to={[0, YR[1]]} color="var(--ink)" width={0.75} opacity={0.5} />
        {st.mode === 'sqrt' && (
          <>
            <Segment from={[st.branch, 0]} to={[XR[1], 0]} color="var(--ink)" width={3.5} />
            <PlotText at={[Math.min(st.branch + 0.6, 1.6), 0]} offset={[0, -12]} style={{ fill: 'var(--ink)' }}>
              {en ? 'branch cut' : 'corte'}
            </PlotText>
          </>
        )}
        {poles
          .filter((p) => p[1] < 0)
          .map((p, i) => (
            <PointMark key={`g${i}`} at={p} color="var(--ink)" r={5} hollow />
          ))}
        {st.poles.map((h, i) => (
          <Draggable key={`h${i}`} value={h} onChange={(p) => moveHandle(i, p)} color="var(--ink)" r={6.5} name={`${en ? 'pole' : 'polo'} ${i + 1}`} label={`\\rho_${i + 1}`} labelOffset={[10, -16]} />
        ))}
        {st.mode === 'sqrt' && (
          <Draggable
            value={[st.branch, 0]}
            onChange={(p) => setSt((s) => ({ ...s, branch: Math.max(0.1, Math.min(1.8, p[0])) }))}
            constrain={(p) => [p[0], 0]}
            color={ROLE.w}
            r={7}
            name={en ? 'branch point' : 'punto de ramificación'}
            label="\rho_{\surd}"
            labelOffset={[-6, 14]}
          />
        )}
      </Plot>
      <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.25rem 0.1rem' }}>
        <RichText text={en ? 'Ratio $a_n/a_{n-1}$ and root $\\lvert a_n\\rvert^{1/n}$ against $n$; the dashed line is $1/R$' : 'Cociente $a_n/a_{n-1}$ y raíz $\\lvert a_n\\rvert^{1/n}$ frente a $n$; la línea discontinua es $1/R$'} />
      </div>
      <Plot x={[0, NMAX]} y={[yBot, yTop]} equal={false} height={narrow ? 170 : 200} grid="major" xStep={10} margin={{ left: 34, bottom: 20, top: 8, right: 8 }} ariaLabel={en ? 'Convergence of coefficient ratios' : 'Convergencia del cociente de coeficientes'}>
        <Segment from={[0, 1 / R]} to={[NMAX, 1 / R]} color="var(--ink-2)" width={1.5} dashed />
        {anyNeg && <Segment from={[0, -1 / R]} to={[NMAX, -1 / R]} color="var(--ink-2)" width={1} dashed opacity={0.6} />}
        <Segment from={[n, yBot]} to={[n, yTop]} color="var(--ink-3)" width={1} />
        <Curve points={rootPts} color={ROLE.e1} width={2} />
        <Curve points={ratioPts} color={ROLE.u} width={2} />
        <PointMark at={[n, clampY(ratio(n))]} color={ROLE.u} r={4.5} />
        <PointMark at={[n, clampY(root(n))]} color={ROLE.e1} r={4.5} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$a_n/a_{n-1}$', color: ROLE.u, kind: 'line' },
            { label: '$\\lvert a_n\\rvert^{1/n}$', color: ROLE.e1, kind: 'line' },
            { label: en ? '$\\pm 1/R$ and convergence disk' : '$\\pm 1/R$ y disco de convergencia', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
