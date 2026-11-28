import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Segmented, Button, Readout, Callout, RichText, Legend, ControlGroup } from '@/widgets/kit';
import { useNarrow, useWidth, makeRng, eigSym, cmix, r2, sci, panelTitle, TXT, type P2 } from './lib';

/*
  Interactivo 3 de m11-l13: ¿es un kernel válido?
  Pregunta: ¿cómo se comprueba en la práctica que una similitud es un kernel?
  El lector elige una función (RBF, polinómico, sigmoide, intersección de histogramas, distancia negativa,
  exponencial de la distancia), sus parámetros y una composición (suma o producto con un RBF, exponencial,
  normalización), y ve la matriz de Gram sobre n puntos uniformes en [−1, 1]² como mapa de calor y su espectro.
  Un autovalor negativo se pinta en rojo y su autovector c da Σ cᵢcⱼk(xᵢ, xⱼ) < 0, imposible si k = φᵀφ.
  Descubre que la sigmoide casi nunca es semidefinida positiva, que el polinómico deja de serlo con c < 0, que −‖x − z‖
  nunca lo es (traza nula) pero exp(−γ‖x − z‖) sí, y que sumar un kernel o normalizar conserva la validez.
  Datos: puntos uniformes con semilla; todo lo demás se calcula aquí (autovalores por Jacobi).
*/

type Base = 'rbf' | 'poly' | 'sigmoid' | 'min' | 'negdist' | 'expdist';
type Op = 'none' | 'sum' | 'prod' | 'exp' | 'norm';
type ScaleMode = 'log' | 'lin';

const BASES: { value: Base; label: string }[] = [
  { value: 'sigmoid', label: 'Sigmoide tanh(a xᵀz + c)' },
  { value: 'poly', label: 'Polinómico (xᵀz + c)^p' },
  { value: 'rbf', label: 'RBF exp(−γ‖x − z‖²)' },
  { value: 'expdist', label: 'Exponencial exp(−γ‖x − z‖)' },
  { value: 'negdist', label: 'Distancia negativa −‖x − z‖' },
  { value: 'min', label: 'Intersección Σ min(xₖ + 1, zₖ + 1)' },
];

const OPS: { value: Op; label: string }[] = [
  { value: 'none', label: 'k' },
  { value: 'sum', label: 'k + RBF' },
  { value: 'prod', label: 'k · RBF' },
  { value: 'exp', label: 'exp(k)' },
  { value: 'norm', label: 'normalizada' },
];

const INIT = { base: 'sigmoid' as Base, op: 'none' as Op, n: 20, seed: 1, g: 0, p: 2, c: 1, a: 1, sc: 1 };

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const pow10 = (e: number) => `10${String(e).split('').map((ch) => SUP[ch] ?? ch).join('')}`;

const dot = (u: P2, v: P2) => u[0] * v[0] + u[1] * v[1];
const dist = (u: P2, v: P2) => Math.hypot(u[0] - v[0], u[1] - v[1]);

export default function GramPsdChecker({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [base, setBase] = useState<Base>(INIT.base);
  const [op, setOp] = useState<Op>(INIT.op);
  const [n, setN] = useState(INIT.n);
  const [seed, setSeed] = useState(INIT.seed);
  const [lgG, setLgG] = useState(INIT.g); // log10 γ
  const [p, setP] = useState(INIT.p);
  const [c, setC] = useState(INIT.c); // c del polinómico
  const [a, setA] = useState(INIT.a); // pendiente de la sigmoide
  const [sc, setSc] = useState(INIT.sc); // c de la sigmoide
  const [scale, setScale] = useState<ScaleMode>('log');

  const X = useMemo(() => {
    const g = makeRng(1000 + seed);
    return Array.from({ length: n }, () => [-1 + 2 * g.uniform(), -1 + 2 * g.uniform()] as P2);
  }, [n, seed]);

  const gamma = 10 ** lgG;
  const kBase = (u: P2, v: P2): number => {
    switch (base) {
      case 'rbf':
        return Math.exp(-gamma * dist(u, v) ** 2);
      case 'poly':
        return (dot(u, v) + c) ** p;
      case 'sigmoid':
        return Math.tanh(a * dot(u, v) + sc);
      case 'min':
        return Math.min(u[0] + 1, v[0] + 1) + Math.min(u[1] + 1, v[1] + 1);
      case 'negdist':
        return -dist(u, v);
      case 'expdist':
        return Math.exp(-gamma * dist(u, v));
    }
  };

  const { K, ok } = useMemo(() => {
    const K = new Float64Array(n * n);
    for (let i = 0; i < n; i++)
      for (let j = i; j < n; j++) {
        let v = kBase(X[i], X[j]);
        const r = Math.exp(-(dist(X[i], X[j]) ** 2));
        if (op === 'sum') v = v + r;
        else if (op === 'prod') v = v * r;
        else if (op === 'exp') v = Math.exp(v);
        K[i * n + j] = v;
        K[j * n + i] = v;
      }
    let ok = true;
    if (op === 'norm') {
      const d = Array.from({ length: n }, (_, i) => K[i * n + i]);
      if (d.some((v) => !(v > 0))) ok = false;
      else for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) K[i * n + j] /= Math.sqrt(d[i] * d[j]);
    }
    return { K, ok };
  }, [X, n, base, op, gamma, p, c, a, sc]); // eslint-disable-line react-hooks/exhaustive-deps

  const eig = useMemo(() => (ok ? eigSym(K, n, true) : null), [K, n, ok]);
  const lmin = eig ? eig.w[0] : NaN;
  const lmax = eig ? eig.w[n - 1] : NaN;
  const amax = eig ? Math.max(Math.abs(lmin), Math.abs(lmax)) : 1;
  const tolNeg = 1e-10 * amax;
  const nNeg = eig ? Array.from(eig.w).filter((v) => v < -tolNeg).length : 0;
  const roundOff = eig && lmin < 0 && lmin >= -tolNeg;
  const trace = Array.from({ length: n }, (_, i) => K[i * n + i]).reduce((s, v) => s + v, 0);
  // testigo: el autovector del menor autovalor
  const witness = eig && nNeg > 0 ? Array.from({ length: n }, (_, i) => eig.V[i * n + 0]) : null;
  const quad = witness ? witness.reduce((s, ci, i) => s + witness.reduce((t, cj, j) => t + ci * cj * K[i * n + j], 0), 0) : NaN;

  // ------- geometría
  const W = Math.max(240, w);
  const twoCol = !narrow && W >= 540;
  const side = r2(twoCol ? Math.min(300, (W - 24) / 2) : Math.min(W, 320));
  const cell = side / n;
  let kAbs = 0;
  for (let i = 0; i < n * n; i++) kAbs = Math.max(kAbs, Math.abs(K[i]));
  const heat = (v: number) => {
    const t = kAbs > 0 ? v / kAbs : 0;
    return t >= 0 ? cmix('var(--div-pos)', 'var(--div-mid)', t) : cmix('var(--div-neg)', 'var(--div-mid)', -t);
  };

  // espectro
  const SW = twoCol ? r2(W - side - 24) : W;
  const SH = twoCol ? side : 200;
  const m = { l: 46, r: 8, t: 10, b: 22 };
  const vals = eig ? Array.from(eig.w).reverse() : [];
  const floor = Math.max(amax * 1e-8, 1e-12);
  const tr = (v: number) => (scale === 'lin' ? v : Math.sign(v) * Math.max(0, Math.log10(Math.abs(v) / floor)));
  const topV = tr(amax) || 1;
  const botV = Math.min(0, ...vals.map(tr));
  const yr: [number, number] = [Math.min(botV, -0.15 * topV), topV * 1.05];
  const syS = (v: number) => r2(m.t + ((yr[1] - v) / (yr[1] - yr[0])) * (SH - m.t - m.b));
  const bw = (SW - m.l - m.r) / Math.max(1, vals.length);
  const ticks: { v: number; label: string }[] = [];
  if (scale === 'log') {
    const e0 = Math.ceil(Math.log10(floor));
    const e1 = Math.floor(Math.log10(amax));
    const step = Math.max(1, Math.ceil((e1 - e0) / 3));
    for (let e = e1; e >= e0; e -= step) {
      ticks.push({ v: tr(10 ** e), label: pow10(e) });
      if (tr(-(10 ** e)) >= yr[0]) ticks.push({ v: tr(-(10 ** e)), label: `−${pow10(e)}` });
    }
    ticks.push({ v: 0, label: '0' });
  } else {
    for (const v of [yr[0], 0, amax / 2, amax]) ticks.push({ v, label: sci(v, 2) });
  }

  const status = (() => {
    if (!ok) return { tone: 'warn' as const, text: (en ? 'Cannot normalize: some $k(\\vb{x}, \\vb{x}) \\le 0$, and $\\sqrt{k(\\vb{x}, \\vb{x})\\,k(\\vb{z}, \\vb{z})}$ does not exist.' : 'No se puede normalizar: algún $k(\\vb{x}, \\vb{x}) \\le 0$, y $\\sqrt{k(\\vb{x}, \\vb{x})\\,k(\\vb{z}, \\vb{z})}$ no existe.') };
    if (nNeg > 0)
      return {
        tone: 'warn' as const,
        text: (en ? `Not a kernel: ${nNeg} negative eigenvalue${nNeg > 1 ? 's' : ''}. With $\\vb{c}$ the eigenvector of $\\lambda_{\\min}$, $\\sum_{ij} c_i c_j k(\\vb{x}_i, \\vb{x}_j) = ${sci(quad, 3)} < 0$, and if $k = \\phi\\T\\phi$ this would be $\\norm{\\sum_i c_i \\phi(\\vb{x}_i)}^2 \\ge 0$.` : `No es un kernel: ${nNeg} autovalor${nNeg > 1 ? 'es' : ''} negativo${nNeg > 1 ? 's' : ''}. Con $\\vb{c}$ el autovector de $\\lambda_{\\min}$, $\\sum_{ij} c_i c_j k(\\vb{x}_i, \\vb{x}_j) = ${sci(quad, 3)} < 0$, y si fuera $k = \\phi\\T\\phi$ eso sería $\\norm{\\sum_i c_i \\phi(\\vb{x}_i)}^2 \\ge 0$.`),
      };
    if (roundOff) return { tone: 'good' as const, text: (en ? `Positive semidefinite except for rounding: $\\lambda_{\\min} = ${sci(lmin, 2)}$ is of order $10^{-16}\\,\\lambda_{\\max}$.` : `Semidefinida positiva salvo redondeo: $\\lambda_{\\min} = ${sci(lmin, 2)}$ es del orden de $10^{-16}\\,\\lambda_{\\max}$.`) };
    return { tone: 'good' as const, text: (en ? 'Positive semidefinite on these points: consistent with a valid kernel (change the points to test it).' : 'Semidefinida positiva en estos puntos: compatible con un kernel válido (cambia los puntos para ponerlo a prueba.') };
  })();

  const reset = () => {
    setBase(INIT.base);
    setOp(INIT.op);
    setN(INIT.n);
    setSeed(INIT.seed);
    setLgG(INIT.g);
    setP(INIT.p);
    setC(INIT.c);
    setA(INIT.a);
    setSc(INIT.sc);
    setScale('log');
  };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Change the function, parameters or composition and click “Other points”. One negative eigenvalue suffices to rule it out." : "Cambia la función, sus parámetros o la composición, y pulsa «Otros puntos». Un autovalor negativo basta para descartarla."}
      controls={
        <>
          <Select label={en ? "Function" : "Función"} value={base} options={en ? BASES.map((x) => ({ ...x, label: x.label.replace('Sigmoide', 'Sigmoid').replace('Polinómico', 'Polynomial').replace('Exponencial', 'Exponential').replace('Distancia negativa', 'Negative distance').replace('Intersección', 'Intersection') })) : BASES} onChange={setBase} />
          <ControlGroup title={en ? "Parameters" : "Parámetros"}>
            {(base === 'rbf' || base === 'expdist') && <Slider label="$\gamma$" value={lgG} min={-1} max={1.5} step={0.05} onChange={setLgG} format={(v) => (10 ** v).toPrecision(2)} />}
            {base === 'poly' && (
              <>
                <Slider label={en ? "Degree $p$" : "Grado $p$"} value={p} min={1} max={5} step={1} onChange={setP} />
                <Slider label="$c$" value={c} min={-1} max={2} step={0.05} onChange={setC} />
              </>
            )}
            {base === 'sigmoid' && (
              <>
                <Slider label="$a$" value={a} min={0.05} max={5} step={0.05} onChange={setA} />
                <Slider label="$c$" value={sc} min={-2} max={2} step={0.05} onChange={setSc} />
              </>
            )}
            {(base === 'min' || base === 'negdist') && <div style={{ font: '0.8rem var(--font-sans)', color: 'var(--ink-3)' }}>{en ? 'No parameters.' : 'Sin parámetros.'}</div>}
          </ControlGroup>
          <Select label={en ? "Composition" : "Composición"} value={op} options={en ? OPS.map((x) => ({ ...x, label: x.value === 'norm' ? 'normalized' : x.label })) : OPS} onChange={setOp} />
          <Slider label={en ? "Points $n$" : "Puntos $n$"} value={n} min={4} max={40} step={1} onChange={setN} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'end' }}>
            <Button onClick={() => setSeed(seed + 1)}>{en ? 'Other points' : 'Otros puntos'}</Button>
          </div>
          <Segmented
            label={en ? "Spectrum scale" : "Escala del espectro"}
            value={scale}
            onChange={setScale}
            options={[
              { value: 'log', label: en ? "Signed log" : "Log. con signo" },
              { value: 'lin', label: en ? "Linear" : "Lineal" },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label="$\lambda_{\max}$" value={eig ? sci(lmax, 3) : '−'} />
          <Readout label="$\lambda_{\min}$" value={eig ? sci(lmin, 3) : '−'} color={nNeg > 0 ? 'var(--viz-8)' : undefined} emphasis />
          <Readout label={en ? "Negative eigenvalues" : "Autovalores negativos"} value={eig ? `${nNeg} ${en ? 'of' : 'de'} ${n}` : '−'} />
          <Readout label={en ? "Trace $= \\sum_i \\lambda_i$" : "Traza $= \\sum_i \\lambda_i$"} value={sci(trace, 3)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: twoCol ? 'minmax(0, auto) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: '0.75rem 1.5rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Gram matrix $K_{ij} = k(\\vb{x}_i, \\vb{x}_j)$, ${n} × ${n}` : `Matriz de Gram $K_{ij} = k(\\vb{x}_i, \\vb{x}_j)$, ${n} × ${n}`} />
          </div>
          <svg viewBox={`0 0 ${side} ${side}`} width={side} height={side} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? "Gram matrix heatmap" : "Mapa de calor de la matriz de Gram"}>
            {Array.from({ length: n }, (_, i) =>
              Array.from({ length: n }, (_, j) => (
                <rect key={`${i}-${j}`} x={r2(j * cell)} y={r2(i * cell)} width={r2(cell + 0.4)} height={r2(cell + 0.4)} fill={heat(K[i * n + j])} />
              )),
            )}
          </svg>
          <Legend
            items={[
              { label: `$K_{ij} < 0$ (${en ? 'minimum' : 'mínimo'} ${sci(Math.min(...K), 2)})`, color: 'var(--div-neg)', kind: 'area' },
              { label: `$K_{ij} > 0$ (${en ? 'maximum' : 'máximo'} ${sci(Math.max(...K), 2)})`, color: 'var(--div-pos)', kind: 'area' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Spectrum of $\\mat{K}$, largest to smallest: negative eigenvalues in red" : "Espectro de $\\mat{K}$, de mayor a menor: en rojo, los autovalores negativos"} />
          </div>
          <svg viewBox={`0 0 ${SW} ${SH}`} width={SW} height={SH} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? "Eigenvalues of the Gram matrix" : "Autovalores de la matriz de Gram"}>
            {ticks.map((t, i) => (
              <g key={i}>
                <line x1={m.l} x2={SW - m.r} y1={syS(t.v)} y2={syS(t.v)} stroke={t.v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={t.v === 0 ? 1.25 : 1} />
                <text x={m.l - 5} y={r2(syS(t.v) + 3.5)} textAnchor="end" style={{ ...TXT, fontSize: 10 }}>
                  {t.label}
                </text>
              </g>
            ))}
            {vals.map((v, k) => {
              const isNeg = v < -tolNeg;
              const y0 = syS(0);
              const y1 = syS(tr(v));
              return (
                <rect
                  key={k}
                  x={r2(m.l + k * bw + bw * 0.12)}
                  y={Math.min(y0, y1)}
                  width={r2(Math.max(1, bw * 0.76))}
                  height={r2(Math.max(isNeg ? 2 : 0.5, Math.abs(y1 - y0)))}
                  fill={isNeg ? 'var(--viz-8)' : 'var(--viz-1)'}
                  opacity={isNeg ? 1 : 0.85}
                />
              );
            })}
            <text x={r2((m.l + SW - m.r) / 2)} y={SH - 5} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
              {en ? 'eigenvalue index' : 'índice del autovalor'}
            </text>
          </svg>
          {scale === 'log' && (
            <div style={{ font: '0.74rem var(--font-sans)', color: 'var(--ink-3)', margin: '0.2rem 0 0 0.25rem' }}>
              <RichText text={en ? `Signed log scale: $|\\lambda|$ below ${sci(floor, 1)} are drawn as 0.` : `Escala logarítmica con signo: los $|\\lambda|$ menores que ${sci(floor, 1)} se dibujan como 0.`} />
            </div>
          )}
        </div>
      </div>
    </Widget>
  );
}
