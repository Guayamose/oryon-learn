import { useEffect, useMemo, useState, type PointerEvent } from 'react';
import { Widget, Slider, Readout, Legend, Callout, RichText, Button, num, useWidth, useNarrow } from '@/widgets/kit';
import { correlated, digammaTable, gaussMI, ksg, niceTicks, normalPairs, px } from './lib';

/*
  Interactivo 2 de m07-l17: vecinos que miden información (KSG, algoritmo 1).
  Pregunta: ¿cómo convierte KSG distancias entre puntos en nats, y por qué se equivoca cuando la dependencia es fuerte?
  Nube de n puntos de una gaussiana 2D con correlación ρ. Al pasar el puntero (o tocar) un punto i se dibujan la caja
  de la norma del máximo hasta su k-ésimo vecino conjunto (semilado ε_i) y las dos franjas |x − x_i| < ε_i y
  |y − y_i| < ε_i; n_x(i) y n_y(i) cuentan los puntos de cada franja. Cuanto más estrecha la caja respecto a las franjas,
  mayor la contribución ψ(k) + ψ(n) − ψ(n_x + 1) − ψ(n_y + 1). Debajo, la media de la estimación sobre 4 muestras frente a
  la verdad −½ log(1 − ρ²): KSG acierta cerca de la independencia y se queda corto cuando ρ → 1.
*/

const I_GRID = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
const I_MAX = 5;
const rhoOf = (I: number) => Math.sqrt(1 - Math.exp(-2 * I));
const SEEDS = 4;
const D = 3.4;

export default function KsgNeighbors({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mi, setMi] = useState(1);
  const rho = rhoOf(mi);
  const [k, setK] = useState(3);
  const [n, setN] = useState(150);
  const [seed, setSeed] = useState(3);
  const [sel, setSel] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [wrapRef, w] = useWidth<HTMLDivElement>(520, 280);
  const narrow = useNarrow();

  const z = useMemo(() => normalPairs(400, seed), [seed]);
  const data = useMemo(() => {
    const sub = { z1: z.z1.subarray(0, n), z2: z.z2.subarray(0, n) };
    return correlated(sub, rho);
  }, [z, n, rho]);
  const est = useMemo(() => (mounted ? ksg(data.x, data.y, k, true) : null), [mounted, data, k]);

  // sesgo frente a ρ (media de SEEDS muestras); solo depende de n, k y la semilla
  const curve = useMemo(() => {
    if (!mounted) return null;
    const zs = Array.from({ length: SEEDS }, (_, s) => normalPairs(n, 1000 + seed * 17 + s));
    return I_GRID.map((I) => {
      let s = 0;
      for (const zz of zs) {
        const d = correlated(zz, rhoOf(I));
        s += ksg(d.x, d.y, k).mi;
      }
      return { I, mi: s / SEEDS };
    });
  }, [mounted, n, k, seed]);

  // punto inicial: el más próximo a (1.4, 1.4ρ), algo fuera del núcleo para que la caja se vea bien
  const defaultIdx = useMemo(() => {
    let best = 0;
    let bd = Infinity;
    for (let j = 0; j < n; j++) {
      const dd = (data.x[j] - 1.4) ** 2 + (data.y[j] - 1.4 * rho) ** 2;
      if (dd < bd) {
        bd = dd;
        best = j;
      }
    }
    return best;
  }, [data, n, rho]);
  const i = sel === null ? defaultIdx : Math.min(sel, n - 1);
  const P = est?.points[i];
  const truth = gaussMI(rho);
  const psi = useMemo(() => digammaTable(n + 2), [n]);

  // ---------- geometría del diagrama de dispersión ----------
  const side = Math.min(w, narrow ? 340 : 400);
  const off = px((w - side) / 2);
  const S = (v: number) => px(((v + D) / (2 * D)) * side);
  const SX = (v: number) => px(off + S(v));
  const SY = (v: number) => px(side - S(v));
  const sc = side / (2 * D);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - rect.left - off) / side) * 2 * D - D;
    const my = (1 - (e.clientY - rect.top) / side) * 2 * D - D;
    let best = 0;
    let bd = Infinity;
    for (let j = 0; j < n; j++) {
      const dd = (data.x[j] - mx) ** 2 + (data.y[j] - my) ** 2;
      if (dd < bd) {
        bd = dd;
        best = j;
      }
    }
    if (bd < 0.5) setSel(best);
  };

  // ---------- geometría de la curva de sesgo ----------
  const cm = { l: 40, r: 14, t: 10, b: 30 };
  const ch = narrow ? 150 : 170;
  const cw = w - cm.l - cm.r;
  const yMax = 5.2;
  const CX = (I: number) => px(cm.l + (I / I_MAX) * cw);
  const CY = (v: number) => px(cm.t + (ch - cm.t - cm.b) * (1 - Math.max(-0.2, Math.min(v, yMax)) / yMax));
  const exact = `M${CX(0)},${CY(0)}L${CX(I_MAX)},${CY(I_MAX)}`;

  const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

  const reset = () => {
    setMi(1);
    setK(3);
    setN(150);
    setSeed(3);
    setSel(null);
  };

  const note = (() => {
    if (!est) return null;
    const b = est.mi - truth;
    if (mi > 2.8)
      return { tone: 'warn' as const, text: en ? `With $I = ${num(mi, 1)}$ nats the cloud is almost a line ($\\rho = ${num(rho, 4)}$). Boxes are tiny but not tiny enough: each is square while density is an even narrower diagonal ribbon, so density inside is not uniform and the estimate falls short (bias ${num(b, 2)} nats). Required sample count grows as $e^{I}$.` : `Con $I = ${num(mi, 1)}$ nats la nube es casi una recta ($\\rho = ${num(rho, 4)}$). Las cajas son diminutas, pero no lo bastante: la caja es cuadrada y la densidad, una cinta diagonal aún más estrecha, así que dentro de la caja no es uniforme, y la estimación se queda corta (sesgo ${num(b, 2)} nats). El número de muestras necesario crece como $e^{I}$.` };
    if (mi < 0.03) return { tone: 'good' as const, text: en ? 'Independence: the strips contain points they touch, the three biases cancel, and the estimate stays near 0 (it may be negative).' : 'Independencia: las franjas contienen los puntos que «tocan», los sesgos de los tres términos se cancelan y la estimación queda cerca de 0 (puede salir negativa).' };
    return { tone: 'info' as const, text: en ? 'The joint box contains $k$ neighbors; the strips contain many more if the cloud is narrow. That contrast is the information.' : 'La caja conjunta contiene $k$ vecinos; las franjas, muchos más si la nube es estrecha. Ese contraste es la información.' };
  })();

  return (
    <Widget
      onReset={reset}
      hint={en ? "Hover over or touch points. Raise $I$ above 3 nats and see the lower curve separate from the diagonal; then increase $n$." : "Pasa el puntero (o toca) por los puntos. Sube $I$ por encima de 3 nats y mira cómo la curva de abajo se separa de la diagonal; después sube $n$."}
      controls={
        <>
          <Slider label={en ? "True information $I$ (nats)" : "Información verdadera $I$ (nats)"} value={mi} min={0} max={I_MAX} step={0.05} onChange={setMi} color="var(--viz-1)" />
          <Slider label={en ? "Neighbors $k$" : "Vecinos $k$"} value={k} min={1} max={10} step={1} onChange={setK} format={(v) => String(v)} color="var(--viz-5)" />
          <Slider label={en ? "Points $n$" : "Puntos $n$"} value={n} min={50} max={400} step={10} onChange={setN} format={(v) => String(v)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'New sample' : 'Nueva muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\varepsilon_i$ (box half-side)" : "$\\varepsilon_i$ (semilado de la caja)"} value={P ? num(P.eps, 3) : '…'} color="var(--viz-5)" />
          <Readout label={en ? "$n_x(i)$ in vertical strip" : "$n_x(i)$ en la franja vertical"} value={P ? String(P.nx) : '…'} color="var(--viz-2)" />
          <Readout label={en ? "$n_y(i)$ in horizontal strip" : "$n_y(i)$ en la franja horizontal"} value={P ? String(P.ny) : '…'} color="var(--viz-3)" />
          <Readout label={en ? "Point $i$ contribution" : "Contribución del punto $i$"} value={P ? num(psi[k] + psi[n] - psi[P.nx + 1] - psi[P.ny + 1], 3) : '…'} />
          <Readout label={en ? "KSG $\\hat I$ (mean of $n$)" : "KSG $\\hat I$ (media de las $n$)"} value={est ? num(est.mi, 3) : '…'} emphasis />
          <Readout label={en ? "Exact $-\\tfrac12\\log(1-\\rho^2)$" : "Exacta $-\\tfrac12\\log(1-\\rho^2)$"} value={num(truth, 3)} />
          <Readout label={en ? "Correlation $\\rho$" : "Correlación $\\rho$"} value={num(rho, rho > 0.999 ? 5 : 3)} />
          {note && (
            <Callout tone={note.tone}>
              <RichText text={note.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg
          width={w}
          height={side}
          role="img"
          aria-label={en ? "Point cloud with kth-neighbor box and marginal strips counted by KSG" : "Nube de puntos con la caja del k-ésimo vecino y las franjas marginales que cuenta KSG"}
          style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'crosshair' }}
          onPointerMove={onMove}
          onPointerDown={onMove}
        >
          <rect x={off} y={0} width={side} height={side} fill="none" stroke="var(--viz-grid)" />
          {[-3, -2, -1, 0, 1, 2, 3].map((t) => (
            <g key={t}>
              <line x1={SX(t)} x2={SX(t)} y1={0} y2={side} stroke="var(--viz-grid)" strokeWidth={t === 0 ? 1.25 : 0.75} />
              <line x1={off} x2={off + side} y1={SY(t)} y2={SY(t)} stroke="var(--viz-grid)" strokeWidth={t === 0 ? 1.25 : 0.75} />
            </g>
          ))}
          {P && (
            <>
              <rect x={SX(data.x[i] - P.eps)} y={0} width={px(2 * P.eps * sc)} height={side} fill="var(--viz-2)" opacity={0.16} />
              <rect x={off} y={SY(data.y[i] + P.eps)} width={side} height={px(2 * P.eps * sc)} fill="var(--viz-3)" opacity={0.16} />
              <rect x={SX(data.x[i] - P.eps)} y={SY(data.y[i] + P.eps)} width={px(2 * P.eps * sc)} height={px(2 * P.eps * sc)} fill="var(--viz-5)" fillOpacity={0.12} stroke="var(--viz-5)" strokeWidth={2} />
            </>
          )}
          {Array.from({ length: n }, (_, j) => {
            if (j === i) return null;
            let fill = 'var(--ink-3)';
            let op = 0.45;
            if (P) {
              const dx = Math.abs(data.x[j] - data.x[i]);
              const dy = Math.abs(data.y[j] - data.y[i]);
              const inX = dx < P.eps;
              const inY = dy < P.eps;
              if (Math.max(dx, dy) <= P.eps) {
                fill = 'var(--viz-5)';
                op = 1;
              } else if (inX) {
                fill = 'var(--viz-2)';
                op = 0.95;
              } else if (inY) {
                fill = 'var(--viz-3)';
                op = 0.95;
              }
            }
            return <circle key={j} cx={SX(data.x[j])} cy={SY(data.y[j])} r={narrow ? 2.6 : 3} fill={fill} opacity={op} />;
          })}
          {P && <circle cx={SX(data.x[P.kth])} cy={SY(data.y[P.kth])} r={7} fill="none" stroke="var(--viz-5)" strokeWidth={1.75} />}
          <circle cx={SX(data.x[i])} cy={SY(data.y[i])} r={5.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} />
        </svg>
        <Legend
          items={[
            { label: en ? 'point $i$' : 'punto $i$', color: 'var(--viz-1)', kind: 'dot' },
            { label: en ? 'joint box: $k$ neighbors' : 'caja conjunta: $k$ vecinos', color: 'var(--viz-5)', kind: 'area' },
            { label: en ? 'strip $\\abs{x - x_i} < \\varepsilon_i$' : 'franja $\\abs{x - x_i} < \\varepsilon_i$', color: 'var(--viz-2)', kind: 'area' },
            { label: en ? 'strip $\\abs{y - y_i} < \\varepsilon_i$' : 'franja $\\abs{y - y_i} < \\varepsilon_i$', color: 'var(--viz-3)', kind: 'area' },
          ]}
        />
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? `Mean KSG estimate (4 samples of $n = ${n}$, $k = ${k}$) versus true $I$` : `Estimación KSG media (4 muestras de $n = ${n}$, $k = ${k}$) frente a la $I$ verdadera`} />
        </div>
        <svg width={w} height={ch} role="img" aria-label={en ? "Mean KSG estimate versus exact mutual information" : "Estimación KSG media frente a la información mutua exacta"} style={{ display: 'block', maxWidth: '100%' }}>
          {niceTicks(0, 5, 5).map((t) => (
            <g key={t}>
              <line x1={cm.l} x2={w - cm.r} y1={CY(t)} y2={CY(t)} stroke="var(--viz-grid)" />
              <text x={cm.l - 6} y={CY(t)} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(t, t % 1 ? 1 : 0)}
              </text>
            </g>
          ))}
          {[0, 1, 2, 3, 4, 5].map((t) => (
            <text key={t} x={CX(t)} y={ch - cm.b + 15} textAnchor="middle" style={txt}>
              {t}
            </text>
          ))}
          <text x={w - cm.r} y={ch - 2} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'True I (nats)' : 'I verdadera (nats)'}
          </text>
          <path d={exact} fill="none" stroke="var(--ink-2)" strokeWidth={1.75} strokeDasharray="5 4" />
          {curve && (
            <>
              <path d={curve.map((c, t) => `${t ? 'L' : 'M'}${CX(c.I)},${CY(c.mi)}`).join('')} fill="none" stroke="var(--viz-5)" strokeWidth={2.5} />
              {curve.map((c) => (
                <circle key={c.I} cx={CX(c.I)} cy={CY(c.mi)} r={3} fill="var(--viz-5)" />
              ))}
            </>
          )}
          <line x1={CX(mi)} x2={CX(mi)} y1={cm.t} y2={ch - cm.b} stroke="var(--viz-1)" strokeWidth={1.25} strokeDasharray="2 3" />
          {est && <circle cx={CX(mi)} cy={CY(est.mi)} r={5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />}
        </svg>
        <Legend
          items={[
            { label: en ? 'exact' : 'exacta', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'KSG, mean of 4 samples' : 'KSG, media de 4 muestras', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'sample above' : 'la muestra de arriba', color: 'var(--viz-1)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
