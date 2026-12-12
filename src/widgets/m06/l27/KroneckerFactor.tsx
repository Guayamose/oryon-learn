import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, ControlGroup, num, fmtBytes, useNarrow } from '@/widgets/kit';
import { type Mat, kron, outer, add, scale, frob, eigSym, genEig, symPow, divColor, sci } from './lib';

/*
  Interactivo 1 de m06-l27: la factorización de Kronecker de K-FAC.
  Pregunta: ¿cuándo es buena la aproximación F ≈ A ⊗ G del bloque de Fisher de una capa lineal, y cuánto ahorra?
  Capa con 3 entradas y 2 salidas (bloque 6 × 6). Las entradas a son gaussianas con correlación c; el gradiente de
  salida es g = Σ_k z_k w_k(a) v_k, con z_k independientes y w_k(a)² = (1 − ρ) + ρ a_k²/Σ_kk: con ρ = 0, g es
  independiente de a y la factorización es exacta; con ρ > 0, la entrada k decide cuánto gradiente recibe la
  dirección de salida v_k. Todo es exacto (momentos gaussianos), sin muestreo:
     F = Σ_k E[w_k² a aᵀ] ⊗ v_k v_kᵀ,  E[w_k² a aᵀ] = Σ + 2ρ Σ e_k e_kᵀ Σ / Σ_kk,  A = Σ,  G = Σ_k v_k v_kᵀ.
*/

const DIN = 3;
const DOUT = 2;
const SCALES = [1, 0.8, 0.5];
const VS = [
  [1, 0.25],
  [-0.3, 0.8],
];
const GRAD: number[] = [1, 0.2, -0.5, 0.8, 0.3, -0.6]; // vec(∇W) de ejemplo (índice i·dout + k)

function build(rho: number, c: number) {
  const S: Mat = SCALES.map((si, i) => SCALES.map((sj, j) => si * sj * (i === j ? 1 : c)));
  let F: Mat = Array.from({ length: DIN * DOUT }, () => new Array(DIN * DOUT).fill(0));
  for (let k = 0; k < DOUT; k++) {
    const col = S.map((r) => r[k]);
    const Ak = add(S, scale(outer(col, col), (2 * rho) / S[k][k]));
    F = add(F, kron(Ak, outer(VS[k], VS[k])));
  }
  const G = add(outer(VS[0], VS[0]), outer(VS[1], VS[1]));
  return { A: S, G, F, K: kron(S, G) };
}

const kappa = (w: number[]) => Math.max(...w) / Math.min(...w);
const matVec = (M: Mat, v: number[]) => M.map((r) => r.reduce((s, x, j) => s + x * v[j], 0));

function HeatGrid({ M, vmax, block, title, hover, onHover, label }: { M: Mat; vmax: number; block: number; title: string; hover: [number, number] | null; onHover: (h: [number, number] | null) => void; label: string }) {
  const n = M.length;
  const cell = 20;
  const size = n * cell;
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4, minHeight: '1.2em' }}>
        <RichText text={title} />
      </div>
      <svg viewBox={`-1 -1 ${size + 2} ${size + 2}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={label} onMouseLeave={() => onHover(null)}>
        {M.map((row, i) =>
          row.map((v, j) => (
            <rect
              key={`${i}-${j}`}
              x={j * cell}
              y={i * cell}
              width={cell}
              height={cell}
              fill={divColor(v / vmax)}
              stroke={hover && hover[0] === i && hover[1] === j ? 'var(--ink)' : 'none'}
              strokeWidth={1.5}
              onMouseEnter={() => onHover([i, j])}
            />
          )),
        )}
        {Array.from({ length: n / block + 1 }, (_, b) => (
          <g key={b} stroke="var(--ink-3)" strokeWidth={b === 0 || b === n / block ? 1 : 0.6} opacity={0.8}>
            <line x1={b * block * cell} x2={b * block * cell} y1={0} y2={size} />
            <line y1={b * block * cell} y2={b * block * cell} x1={0} x2={size} />
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function KroneckerFactor({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [rho, setRho] = useState(0.6);
  const [c, setC] = useState(0.5);
  const [logd, setLogd] = useState(10);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const narrow = useNarrow();

  const { A, G, F, K } = useMemo(() => build(rho, c), [rho, c]);
  const D = useMemo(() => F.map((r, i) => r.map((v, j) => v - K[i][j])), [F, K]);
  const vmax = useMemo(() => Math.max(...F.flat().map(Math.abs), ...K.flat().map(Math.abs)), [F, K]);

  const stats = useMemo(() => {
    const rel = frob(D) / frob(F);
    const kF = kappa(eigSym(F).w);
    const dg = F.map((r, i) => r.map((_, j) => (i === j ? F[i][i] : 0)));
    const kDiag = kappa(genEig(F, dg));
    const kK = kappa(genEig(F, K));
    // dirección natural F⁻¹∇ frente a la de K-FAC (A⊗G)⁻¹∇
    const nat = matVec(symPow(F, -1, 0), GRAD);
    const kf = matVec(symPow(K, -1, 0), GRAD);
    const cos = nat.reduce((s, x, i) => s + x * kf[i], 0) / (Math.hypot(...nat) * Math.hypot(...kf));
    return { rel, kF, kDiag, kK, cos };
  }, [D, F, K]);

  const d = Math.pow(2, logd);
  const fullEntries = Math.pow(d, 4);
  const facEntries = 2 * d * d;
  const fullInv = Math.pow(d * d, 3);
  const facInv = 2 * Math.pow(d, 3);

  const reset = () => {
    setRho(0.6);
    setC(0.5);
    setLogd(10);
    setHover(null);
  };

  const hoverText = (() => {
    if (!hover) return null;
    const [r, s] = hover;
    const i = Math.floor(r / DOUT) + 1;
    const k = (r % DOUT) + 1;
    const j = Math.floor(s / DOUT) + 1;
    const l = (s % DOUT) + 1;
    return { lab: `$F_{(${i},${k}),(${j},${l})} = \\E[a_${i} a_${j}\\, g_${k} g_${l}]$`, f: F[r][s], k: K[r][s], lab2: `$A_{${i}${j}}\\,G_{${k}${l}}$` };
  })();

  const status =
    rho < 0.02
      ? { tone: 'good' as const, text: (en ? "With $\\rho = 0$ the output gradient is independent of the input and $F = \\mat{A} \\otimes \\mat{G}$ exactly, regardless of the correlation between inputs." : 'Con $\\rho = 0$ el gradiente de salida es independiente de la entrada y $F = \\mat{A} \\otimes \\mat{G}$ exactamente, sea cual sea la correlación entre entradas.') }
      : rho > 0.75
        ? { tone: 'warn' as const, text: (en ? "Each input determines which output receives the gradient: $F$ is a sum of two distinct Kronecker products and cannot be represented by one product. Even so, preconditioning gives $\\kappa = 1 + 2\\rho$, much better than the diagonal." : 'Cada entrada decide qué salida recibe gradiente: $F$ es una suma de dos productos de Kronecker distintos y un solo producto no la representa. Aun así, el precondicionado deja $\\kappa = 1 + 2\\rho$, mucho mejor que la diagonal.') }
        : { tone: 'info' as const, text: (en ? "The Frobenius error is large, but what matters for preconditioning is $\\kappa$ of $(\\mat{A}\\otimes\\mat{G})^{-1}F$: raise correlation $c$ and compare with the diagonal." : 'El error de Frobenius es grande, pero lo que importa al precondicionar es $\\kappa$ de $(\\mat{A}\\otimes\\mat{G})^{-1}F$: sube la correlación $c$ y compara con la diagonal.') };

  const gridCols = narrow ? 'repeat(2, minmax(0, 1fr))' : 'repeat(3, minmax(0, 1fr))';

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Move $\\rho$ and $c$ and compare the heat maps; hover over a cell to read its formula. The width slider scales the cost to a real layer." : String.raw`Mueve $\rho$ y $c$ y compara los mapas de calor; pasa el puntero por una celda para leer su fórmula. El deslizador de anchura escala el coste a una capa real.`}
      controls={
        <>
          <ControlGroup title={en ? "Layer statistics" : "Estadísticas de la capa"}>
            <Slider label={en ? "Input-gradient coupling $\\rho$" : String.raw`Acoplamiento entrada-gradiente $\rho$`} value={rho} min={0} max={1} step={0.01} onChange={setRho} format={(v) => num(v, 2)} color="var(--viz-5)" />
            <Slider label={en ? "Input correlation $c$" : "Correlación entre entradas $c$"} value={c} min={-0.45} max={0.95} step={0.01} onChange={setC} format={(v) => num(v, 2)} color="var(--viz-1)" />
          </ControlGroup>
          <ControlGroup title={en ? "Cost in a real layer" : "Coste en una capa real"}>
            <Slider label={en ? "Width $d$ ($d \\times d$ layer)" : String.raw`Anchura $d$ (capa $d \times d$)`} value={logd} min={6} max={14} step={1} onChange={setLogd} format={(v) => String(Math.pow(2, v))} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Relative error $\\norm{F - \\mat{A}\\otimes\\mat{G}}_F / \\norm{F}_F$" : String.raw`Error relativo $\norm{F - \mat{A}\otimes\mat{G}}_F / \norm{F}_F$`} value={num(stats.rel, 3)} />
          <Readout label={en ? "$\\kappa(F)$, unpreconditioned" : String.raw`$\kappa(F)$, sin precondicionar`} value={num(stats.kF, 1)} />
          <Readout label={en ? "$\\kappa$ with diagonal of $F$" : String.raw`$\kappa$ con la diagonal de $F$`} value={num(stats.kDiag, 2)} color="var(--viz-2)" />
          <Readout label={en ? "$\\kappa$ with K-FAC" : String.raw`$\kappa$ con K-FAC`} value={num(stats.kK, 2)} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Cosine between $F^{-1}\\nabla$ and the K-FAC direction" : String.raw`Coseno entre $F^{-1}\nabla$ y la dirección de K-FAC`} value={num(stats.cos, 3)} />
          {hoverText && (
            <>
              <Readout label={hoverText.lab} value={num(hoverText.f, 3)} />
              <Readout label={`${en ? "Approximation" : "Aproximación"} ${hoverText.lab2}`} value={num(hoverText.k, 3)} />
            </>
          )}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: gridCols, gap: '0.75rem', alignItems: 'end' }}>
        <HeatGrid M={F} vmax={vmax} block={DOUT} title={en ? "Block Fisher $F$" : "Fisher del bloque $F$"} hover={hover} onHover={setHover} label={en ? "Heat map of the full block Fisher" : "Mapa de calor de la Fisher completa del bloque"} />
        <HeatGrid M={K} vmax={vmax} block={DOUT} title="K-FAC: $\mat{A}\otimes\mat{G}$" hover={hover} onHover={setHover} label={en ? "Heat map of the Kronecker approximation" : "Mapa de calor de la aproximación de Kronecker"} />
        <HeatGrid M={D} vmax={vmax} block={DOUT} title={en ? "Difference $F - \\mat{A}\\otimes\\mat{G}$" : String.raw`Diferencia $F - \mat{A}\otimes\mat{G}$`} hover={hover} onHover={setHover} label={en ? "Heat map of the difference" : "Mapa de calor de la diferencia"} />
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)', gap: '0.6rem', alignItems: 'end' }}>
          <HeatGrid M={A} vmax={Math.max(...A.flat().map(Math.abs))} block={3} title="$\mat{A} = \E[\vb{a}\vb{a}\T]$" hover={null} onHover={() => undefined} label={en ? "Input factor A" : "Factor de entradas A"} />
          <HeatGrid M={G} vmax={Math.max(...G.flat().map(Math.abs))} block={2} title="$\mat{G} = \E[\vb{g}\vb{g}\T]$" hover={null} onHover={() => undefined} label={en ? "Gradient factor G" : "Factor de gradientes G"} />
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0.5rem 0 0.25rem', font: '0.75rem var(--font-sans)', color: 'var(--ink-2)' }}>
        <span>{en ? "negative" : "negativo"}</span>
        <span style={{ flex: '0 1 160px', height: 10, borderRadius: 3, background: 'linear-gradient(90deg, var(--div-neg), var(--div-mid), var(--div-pos))' }} />
        <span>{en ? "positive" : "positivo"}</span>
        <span style={{ marginLeft: 'auto' }}>
          <RichText text={en ? "$2\\times 2$ blocks: $A_{ij}\\,\\mat{G}$" : String.raw`bloques $2\times 2$: $A_{ij}\,\mat{G}$`} />
        </span>
      </div>
      <div style={{ marginTop: '0.6rem', border: '1px solid var(--line)', borderRadius: 'var(--r-md)', overflow: 'hidden', font: '0.8rem var(--font-sans)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1fr)', background: 'var(--surface-2)', color: 'var(--ink-2)', fontWeight: 600 }}>
          <div style={{ padding: '0.35rem 0.5rem', minWidth: 0 }}>{`${en ? "Layer" : "Capa"} ${d} × ${d}`}</div>
          <div style={{ padding: '0.35rem 0.5rem', minWidth: 0 }}>{en ? "Full block" : "Bloque completo"}</div>
          <div style={{ padding: '0.35rem 0.5rem', minWidth: 0 }}>{en ? "Factors A and G" : "Factores A y G"}</div>
        </div>
        {[
          [(en ? "Entries" : 'Entradas'), sci(fullEntries), sci(facEntries)],
          [(en ? "Memory in fp32" : 'Memoria en fp32'), fmtBytes(4 * fullEntries), fmtBytes(4 * facEntries)],
          [(en ? "Invert (∝ n³)" : 'Invertir (∝ n³)'), sci(fullInv), sci(facInv)],
        ].map(([a, b, cc]) => (
          <div key={a} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1fr)', borderTop: '1px solid var(--line)', color: 'var(--ink)' }}>
            <div style={{ padding: '0.3rem 0.5rem', color: 'var(--ink-2)', minWidth: 0 }}>{a}</div>
            <div style={{ padding: '0.3rem 0.5rem', fontVariantNumeric: 'tabular-nums', minWidth: 0 }}>{b}</div>
            <div style={{ padding: '0.3rem 0.5rem', fontVariantNumeric: 'tabular-nums', minWidth: 0 }}>{cc}</div>
          </div>
        ))}
      </div>
    </Widget>
  );
}
