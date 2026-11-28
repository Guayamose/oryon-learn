import { useMemo, useRef, useState } from 'react';
import { Widget, Select, Slider, Readout, Legend, RichText, Button, Callout, Toggle, useAnimationFrame } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, linePath, pctf, f2, phi } from './lib';

/*
  Interactivo 1 de m05-l11: construyendo la región más potente.
  Pregunta: entre todas las regiones de rechazo con el mismo tamaño α, ¿cuál tiene más potencia?
  Espacio muestral: dos observaciones (x₁, x₂), discretizado en 24 × 24 casillas; cada casilla tiene masa P₀ bajo H₀ y
  P₁ bajo H₁. El lector pinta su propia región (clic o arrastre) o carga una «ingenua»; el contorno azul es la región de
  Neyman-Pearson con exactamente su mismo tamaño (las casillas de mayor P₁/P₀ y, en la frontera, una fracción γ de una
  casilla: aleatorización). A la derecha, la frontera de Neyman-Pearson (potencia máxima frente a tamaño) y el punto
  del lector, que nunca queda por encima.
*/

const G = 24;
type PairKey = 'shift' | 'scale' | 'laplace' | 'corr';

const LAP = Math.SQRT2;
const lap = (x: number) => (LAP / 2) * Math.exp(-LAP * Math.abs(x));
const RHO = 0.75;

const PAIRS: Record<
  PairKey,
  { label: string; lo: number; hi: number; p1: (x: number, y: number) => number; naive: { label: string; stat: (x: number, y: number) => number; tex: string }; h1: string }
> = {
  shift: {
    label: 'Desplazamiento de la media',
    lo: -3.4,
    hi: 4.2,
    p1: (x, y) => phi(x - 0.8) * phi(y - 0.8),
    naive: { label: 'Solo mirar X₁', stat: (x) => x, tex: '$x_1 > c$' },
    h1: '$H_1$: $X_i \\iid \\Normal(0.8, 1)$',
  },
  scale: {
    label: 'Más dispersión',
    lo: -5,
    hi: 5,
    p1: (x, y) => (phi(x / 1.8) * phi(y / 1.8)) / (1.8 * 1.8),
    naive: { label: 'Alguna observación lejos', stat: (x, y) => Math.max(Math.abs(x), Math.abs(y)), tex: '$\\max\\abs{x_i} > c$' },
    h1: '$H_1$: $X_i \\iid \\Normal(0, 1.8^2)$',
  },
  laplace: {
    label: 'Normal frente a Laplace',
    lo: -4.4,
    hi: 4.4,
    p1: (x, y) => lap(x) * lap(y),
    naive: { label: 'Colas: lejos del centro', stat: (x, y) => Math.abs(x) + Math.abs(y), tex: '$\\abs{x_1} + \\abs{x_2} > c$' },
    h1: '$H_1$: $X_i$ iid Laplace de varianza 1',
  },
  corr: {
    label: 'Independencia frente a correlación',
    lo: -3.6,
    hi: 3.6,
    p1: (x, y) => Math.exp(-(x * x - 2 * RHO * x * y + y * y) / (2 * (1 - RHO * RHO))) / (2 * Math.PI * Math.sqrt(1 - RHO * RHO)),
    naive: { label: 'Producto grande', stat: (x, y) => x * y, tex: '$x_1 x_2 > c$' },
    h1: '$H_1$: normal bivariante con $\\rho = 0.75$',
  },
};

interface Space {
  P0: Float64Array;
  P1: Float64Array;
  order: number[]; // casillas por razón de verosimilitudes decreciente
  rankShade: Float64Array; // 0 (menor razón) a 1 (mayor)
  C0: Float64Array; // tamaño acumulado al añadir las casillas en orden
  C1: Float64Array; // potencia acumulada
  naiveStat: Float64Array;
}

function buildSpace(key: PairKey): Space {
  const P = PAIRS[key];
  const h = (P.hi - P.lo) / G;
  const P0 = new Float64Array(G * G);
  const P1 = new Float64Array(G * G);
  const naiveStat = new Float64Array(G * G);
  let s0 = 0;
  let s1 = 0;
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++) {
      const x = P.lo + (i + 0.5) * h;
      const y = P.lo + (j + 0.5) * h;
      const k = j * G + i;
      P0[k] = phi(x) * phi(y);
      P1[k] = P.p1(x, y);
      naiveStat[k] = P.naive.stat(x, y);
      s0 += P0[k];
      s1 += P1[k];
    }
  for (let k = 0; k < G * G; k++) {
    P0[k] /= s0;
    P1[k] /= s1;
  }
  const order = Array.from({ length: G * G }, (_, k) => k).sort((a, b) => P1[b] * P0[a] - P1[a] * P0[b] || a - b);
  const rankShade = new Float64Array(G * G);
  order.forEach((k, r) => (rankShade[k] = 1 - r / (G * G - 1)));
  const C0 = new Float64Array(G * G + 1);
  const C1 = new Float64Array(G * G + 1);
  for (let r = 0; r < G * G; r++) {
    C0[r + 1] = C0[r] + P0[order[r]];
    C1[r + 1] = C1[r] + P1[order[r]];
  }
  return { P0, P1, order, rankShade, C0, C1, naiveStat };
}

/** Región de Neyman-Pearson de tamaño exacto a: j casillas completas y una fracción γ de la siguiente. */
function npAt(S: Space, a: number) {
  let j = 0;
  while (j < G * G && S.C0[j + 1] <= a + 1e-15) j++;
  const next = j < G * G ? S.order[j] : -1;
  const gamma = next >= 0 ? Math.max(0, Math.min(1, (a - S.C0[j]) / S.P0[next])) : 0;
  const power = S.C1[j] + (next >= 0 ? gamma * S.P1[next] : 0);
  return { j, next, gamma, power };
}

/** Contorno (aristas exteriores) de un conjunto de casillas, como camino SVG. */
function outline(inside: (k: number) => boolean, sx: (i: number) => number, sy: (j: number) => number): string {
  let d = '';
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++) {
      if (!inside(j * G + i)) continue;
      const x0 = sx(i);
      const x1 = sx(i + 1);
      const y0 = sy(j);
      const y1 = sy(j + 1);
      if (i === 0 || !inside(j * G + i - 1)) d += `M${x0},${y0}L${x0},${y1}`;
      if (i === G - 1 || !inside(j * G + i + 1)) d += `M${x1},${y0}L${x1},${y1}`;
      if (j === 0 || !inside((j - 1) * G + i)) d += `M${x0},${y0}L${x1},${y0}`;
      if (j === G - 1 || !inside((j + 1) * G + i)) d += `M${x0},${y1}L${x1},${y1}`;
    }
  return d;
}

const C_USER = 'var(--viz-2)';
const C_NP = 'var(--viz-1)';

export default function NeymanPearsonRegion({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const english: Record<PairKey, { label: string; naive: string; h1: string }> = {
    shift: { label: 'Mean shift', naive: 'look only at X₁', h1: PAIRS.shift.h1 },
    scale: { label: 'More dispersion', naive: 'an observation far away', h1: PAIRS.scale.h1 },
    laplace: { label: 'Normal versus Laplace', naive: 'tails: far from center', h1: '$H_1$: $X_i$ iid Laplace with variance 1' },
    corr: { label: 'Independence versus correlation', naive: 'large product', h1: '$H_1$: bivariate normal with $\\rho = 0.75$' },
  };
  const narrow = useNarrow();
  const [pair, setPair] = useState<PairKey>('shift');
  const [alpha, setAlpha] = useState(0.1);
  const [shade, setShade] = useState(true);
  const S = useMemo(() => buildSpace(pair), [pair]);

  const naiveRegion = (Sp: Space, a: number) => {
    // umbral de la región ingenua: el mayor conjunto {stat > c} con tamaño ≤ a
    const idx = Array.from({ length: G * G }, (_, k) => k).sort((p, q) => Sp.naiveStat[q] - Sp.naiveStat[p]);
    const r = new Uint8Array(G * G);
    let acc = 0;
    let i = 0;
    while (i < idx.length) {
      // añade los empates en bloque para que la región sea {stat > c}
      let j = i;
      let block = 0;
      while (j < idx.length && Math.abs(Sp.naiveStat[idx[j]] - Sp.naiveStat[idx[i]]) < 1e-12) block += Sp.P0[idx[j++]];
      if (acc + block > a + 1e-12) break;
      for (let t = i; t < j; t++) r[idx[t]] = 1;
      acc += block;
      i = j;
    }
    return r;
  };

  const [region, setRegion] = useState<Uint8Array>(() => naiveRegion(buildSpace('shift'), 0.1));
  const [anim, setAnim] = useState<number | null>(null); // casillas añadidas en la animación
  const paint = useRef<{ on: boolean; val: number } | null>(null);

  const [refA, wA] = useWidth<HTMLDivElement>(380, 250);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 240);

  const userSize = useMemo(() => region.reduce((s, v, k) => s + (v ? S.P0[k] : 0), 0), [region, S]);
  const userPower = useMemo(() => region.reduce((s, v, k) => s + (v ? S.P1[k] : 0), 0), [region, S]);
  const np = useMemo(() => npAt(S, userSize), [S, userSize]);
  const npTarget = useMemo(() => npAt(S, alpha), [S, alpha]);

  const target = npTarget.j;
  useAnimationFrame(
    (_t, dt) => {
      if (anim === null) return;
      const nxt = anim + Math.max(0.5, dt * Math.max(8, target / 2.2));
      if (nxt >= target) {
        const r = new Uint8Array(G * G);
        for (let t = 0; t < target; t++) r[S.order[t]] = 1;
        setRegion(r);
        setAnim(null);
      } else setAnim(nxt);
    },
    anim !== null,
  );

  const reset = () => {
    setPair('shift');
    setAlpha(0.1);
    setShade(true);
    setAnim(null);
    setRegion(naiveRegion(buildSpace('shift'), 0.1));
  };

  /* panel del espacio muestral */
  const side = Math.max(220, Math.min(wA, narrow ? 360 : 400));
  const mA = { l: 30, r: 8, t: 8, b: 30 };
  const P = PAIRS[pair];
  const gx = scaleOf(0, G, mA.l, side - mA.r);
  const gy = scaleOf(0, G, side - mA.b, mA.t);
  const vx = scaleOf(P.lo, P.hi, mA.l, side - mA.r);
  const vy = scaleOf(P.lo, P.hi, side - mA.b, mA.t);
  const ticks = linearTicks(P.lo, P.hi, 4).filter((t) => t.v > P.lo + 0.2 && t.v < P.hi - 0.2);

  const cellAt = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * side;
    const py = ((e.clientY - box.top) / box.height) * side;
    const i = Math.floor(((px - mA.l) / (side - mA.l - mA.r)) * G);
    const j = Math.floor(((side - mA.b - py) / (side - mA.t - mA.b)) * G);
    return i >= 0 && i < G && j >= 0 && j < G ? j * G + i : -1;
  };
  const apply = (k: number, val: number) => {
    if (k < 0) return;
    setRegion((r) => {
      if (r[k] === val) return r;
      const c = r.slice();
      c[k] = val;
      return c;
    });
  };

  const animCount = anim === null ? null : Math.floor(anim);
  const inUser = (k: number) => (animCount !== null ? false : region[k] === 1);
  const npSet = useMemo(() => {
    const s = new Uint8Array(G * G);
    for (let t = 0; t < np.j; t++) s[S.order[t]] = 1;
    return s;
  }, [np.j, S]);
  const animSet = useMemo(() => {
    if (animCount === null) return null;
    const s = new Uint8Array(G * G);
    for (let t = 0; t < animCount; t++) s[S.order[t]] = 1;
    return s;
  }, [animCount, S]);

  /* panel de la frontera */
  const hB = narrow ? 250 : Math.max(250, side - 20);
  const mB = { l: 40, r: 12, t: 14, b: 38 };
  const aMax = 0.4;
  const sxB = scaleOf(0, aMax, mB.l, wB - mB.r);
  const syB = scaleOf(0, 1, hB - mB.b, mB.t);
  const frontier = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let r = 0; r <= G * G; r++) {
      if (S.C0[r] > aMax + 0.02) break;
      xs.push(S.C0[r]);
      ys.push(S.C1[r]);
    }
    return { xs, ys };
  }, [S]);

  const gap = np.power - userPower;
  const animSize = animCount !== null ? S.C0[animCount] : 0;
  const animPower = animCount !== null ? S.C1[animCount] : 0;

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Paint cells with the mouse or your finger to construct your rejection region. The blue outline is the Neyman-Pearson region with the same size." : "Pinta casillas con el ratón o el dedo para construir tu región de rechazo. El contorno azul es la región de Neyman-Pearson con tu mismo tamaño."}
      controls={
        <>
          <Select
            label={en ? "Simple hypotheses (H₀: X₁, X₂ iid N(0, 1))" : "Hipótesis simples (H₀: X₁, X₂ iid N(0, 1))"}
            value={pair}
            options={(Object.keys(PAIRS) as PairKey[]).map((k) => ({ value: k, label: en ? english[k].label : PAIRS[k].label }))}
            onChange={(k) => {
              setPair(k);
              setAnim(null);
              setRegion(naiveRegion(buildSpace(k), alpha));
            }}
          />
          <Slider label={en ? "Target size $\\alpha$ for buttons" : "Tamaño objetivo $\\alpha$ de los botones"} value={alpha} min={0.02} max={0.3} step={0.01} onChange={setAlpha} format={(v) => f2(v, 2)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => { setAnim(null); setRegion(naiveRegion(S, alpha)); }}>
              {en ? `Naive region: ${english[pair].naive}` : `Región ingenua: ${P.naive.label.toLowerCase()}`}
            </Button>
            <Button variant="primary" onClick={() => setAnim(0)} disabled={anim !== null}>
              {en ? 'Fill by likelihood ratio' : 'Llenar por razón de verosimilitudes'}
            </Button>
            <Button onClick={() => { setAnim(null); setRegion(new Uint8Array(G * G)); }}>{en ? 'Clear' : 'Vaciar'}</Button>
          </div>
          <Toggle label={en ? "Shade by $p_1/p_0$ (darker means higher)" : "Sombrear por $p_1/p_0$ (más oscuro, mayor)"} checked={shade} onChange={setShade} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Size of your region, $P_0(R)$" : "Tamaño de tu región, $P_0(R)$"} value={pctf(animCount !== null ? animSize : userSize, 2)} color={C_USER} emphasis />
          <Readout label={en ? "Power of your region, $P_1(R)$" : "Potencia de tu región, $P_1(R)$"} value={pctf(animCount !== null ? animPower : userPower, 1)} color={C_USER} emphasis />
          <Readout label={en ? "Neyman-Pearson at the same size" : "Neyman-Pearson con el mismo tamaño"} value={pctf(np.power, 1)} color={C_NP} emphasis />
          <Readout label={en ? "Randomized boundary cell, $\\gamma$" : "Casilla frontera aleatorizada, $\\gamma$"} value={np.next >= 0 && np.gamma > 1e-6 ? f2(np.gamma, 2) : (en ? 'none' : 'ninguna')} />
          {animCount === null && userSize > 0 && (
            <Callout tone={gap > 0.0005 ? 'warn' : 'good'}>
              <RichText
                text={
                  gap > 0.0005
                    ? (en ? `At the same size, Neyman-Pearson detects $H_1$ ${pctf(gap, 1)} more often. No region exceeds it.` : `Con el mismo tamaño, Neyman-Pearson detecta $H_1$ un ${pctf(gap, 1)} más de las veces. Ninguna región lo supera.`)
                    : (en ? 'Your region matches Neyman-Pearson: it selected the cells with the highest $p_1/p_0$.' : 'Tu región coincide con la de Neyman-Pearson: ha cogido las casillas de mayor $p_1/p_0$.')
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow, 1.05)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Sample space $(x_1, x_2)$ in ${G}×${G} cells. ${english[pair].h1}` : `Espacio muestral $(x_1, x_2)$ en ${G}×${G} casillas. ${P.h1}`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <svg
              viewBox={`0 0 ${side} ${side}`}
              width={side}
              height={side}
              role="img"
              aria-label={en ? "Sample space grid; press a cell to add or remove it from the rejection region" : "Rejilla del espacio muestral; pulsa una casilla para añadirla o quitarla de la región de rechazo"}
              style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'crosshair', userSelect: 'none' }}
              onPointerDown={(e) => {
                const k = cellAt(e);
                if (k < 0) return;
                setAnim(null);
                const val = region[k] ? 0 : 1;
                paint.current = { on: true, val };
                (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
                apply(k, val);
              }}
              onPointerMove={(e) => {
                if (paint.current?.on) apply(cellAt(e), paint.current.val);
              }}
              onPointerUp={() => (paint.current = null)}
              onPointerCancel={() => (paint.current = null)}
            >
              {Array.from({ length: G * G }, (_, k) => {
                const i = k % G;
                const j = Math.floor(k / G);
                const x = gx(i);
                const y = gy(j + 1);
                const w = Math.round((gx(i + 1) - x) * 100) / 100;
                const hh = Math.round((gy(j) - y) * 100) / 100;
                const on = animSet ? animSet[k] === 1 : inUser(k);
                return (
                  <g key={k}>
                    <rect x={x} y={y} width={w} height={hh} fill="var(--viz-surface)" />
                    {shade && <rect x={x} y={y} width={w} height={hh} fill="var(--ink)" opacity={Math.round((0.03 + 0.3 * S.rankShade[k] ** 2) * 1000) / 1000} />}
                    {on && <rect x={x} y={y} width={w} height={hh} fill={animSet ? C_NP : C_USER} opacity={0.62} />}
                  </g>
                );
              })}
              {/* rejilla tenue */}
              <path
                d={Array.from({ length: G + 1 }, (_, t) => `M${gx(t)},${gy(0)}L${gx(t)},${gy(G)}M${gx(0)},${gy(t)}L${gx(G)},${gy(t)}`).join('')}
                stroke="var(--viz-grid)"
                strokeWidth={0.5}
                fill="none"
              />
              {/* región de Neyman-Pearson con el tamaño del lector, y la casilla aleatorizada */}
              {animSet === null && np.next >= 0 && np.gamma > 1e-6 && (
                <rect
                  x={gx(np.next % G)}
                  y={gy(Math.floor(np.next / G) + 1)}
                  width={Math.round((gx(1) - gx(0)) * 100) / 100}
                  height={Math.round((gy(0) - gy(1)) * 100) / 100}
                  fill="none"
                  stroke={C_NP}
                  strokeWidth={1.6}
                  strokeDasharray="2 2"
                />
              )}
              {animSet === null && <path d={outline((k) => npSet[k] === 1, gx, gy)} stroke={C_NP} strokeWidth={2.4} fill="none" strokeLinecap="square" />}
              {/* ejes */}
              <line x1={mA.l} x2={side - mA.r} y1={side - mA.b} y2={side - mA.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              <line x1={mA.l} x2={mA.l} y1={mA.t} y2={side - mA.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              {ticks.map((t) => (
                <g key={t.v}>
                  <text x={vx(t.v)} y={side - mA.b + 14} textAnchor="middle" style={{ font: '11px var(--font-sans)', fill: 'var(--viz-text)' }}>
                    {t.label}
                  </text>
                  <text x={mA.l - 5} y={Math.round((vy(t.v) + 3.8) * 100) / 100} textAnchor="end" style={{ font: '11px var(--font-sans)', fill: 'var(--viz-text)' }}>
                    {t.label}
                  </text>
                </g>
              ))}
              <text x={side - mA.r} y={side - 4} textAnchor="end" style={{ font: '11.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
                x₁
              </text>
              <text x={mA.l + 4} y={mA.t + 11} textAnchor="start" style={{ font: '11.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
                x₂
              </text>
            </svg>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'your rejection region' : 'tu región de rechazo', color: C_USER, kind: 'area' },
                { label: en ? 'Neyman-Pearson, same size' : 'Neyman-Pearson, mismo tamaño', color: C_NP, kind: 'line' },
                { label: en ? 'randomized cell (fraction γ)' : 'casilla aleatorizada (fracción γ)', color: C_NP, kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Power versus size: no region lies above the frontier" : "Potencia frente a tamaño: ninguna región queda por encima de la frontera"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame
              width={wB}
              height={hB}
              m={mB}
              sx={sxB}
              sy={syB}
              xTicks={linearTicks(0, aMax, 4)}
              yTicks={linearTicks(0, 1, 5)}
              xLabel={en ? "size α = P₀(reject)" : "tamaño α = P₀(rechazar)"}
              yLabel={en ? "power" : "potencia"}
              ariaLabel={en ? "Neyman-Pearson frontier of power versus size and the point for the reader's region" : "Frontera de Neyman-Pearson de potencia frente a tamaño y el punto de la región del lector"}
            >
              <line x1={sxB(0)} y1={syB(0)} x2={sxB(aMax)} y2={syB(aMax)} stroke="var(--ink-3)" strokeDasharray="4 4" strokeWidth={1.2} />
              <path d={linePath(frontier.xs, frontier.ys, sxB, syB)} fill="none" stroke={C_NP} strokeWidth={2.4} />
              {animCount !== null && <circle cx={sxB(animSize)} cy={syB(animPower)} r={5} fill={C_NP} stroke="var(--viz-surface)" strokeWidth={1.5} />}
              {animCount === null && userSize > 0 && userSize <= aMax && (
                <g>
                  <line x1={sxB(userSize)} x2={sxB(userSize)} y1={syB(userPower)} y2={syB(np.power)} stroke="var(--ink-2)" strokeDasharray="3 3" />
                  <circle cx={sxB(userSize)} cy={syB(np.power)} r={5} fill={C_NP} stroke="var(--viz-surface)" strokeWidth={1.5} />
                  <circle cx={sxB(userSize)} cy={syB(userPower)} r={6} fill={C_USER} stroke="var(--viz-surface)" strokeWidth={1.5} />
                </g>
              )}
              <SvgText x={sxB(aMax) - 4} y={syB(0.22)} anchor="end" color="var(--ink-2)" size={10.5} weight={500}>
                {en ? 'ignore the data: φ ≡ α' : 'ignorar los datos: φ ≡ α'}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'Neyman-Pearson frontier' : 'frontera de Neyman-Pearson', color: C_NP, kind: 'line' },
                { label: en ? 'your region' : 'tu región', color: C_USER, kind: 'dot' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
