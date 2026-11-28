import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, Legend, RichText, rng } from '@/widgets/kit';
import { type Grid, clamp, colSums, frob, fx, maxMinor, mutualInfoBits, normalize, productOf, rowSums, singularValues, svgHalo, svgText, panelTitle, r2, useNarrow, useWidth } from './lib';

/*
  Interactivo 2 de m04-l07: la independencia como rango uno.
  Pregunta: ¿cómo se reconoce, mirando solo la tabla de una conjunta discreta, que X e Y son independientes?
  La tabla P (4×4) se edita celda a celda (arrastrar una celda hacia arriba o hacia abajo, o con las flechas). A su derecha, el producto
  de sus marginales p_X p_Yᵀ: la ley producto con las mismas marginales (la más cercana a P en divergencia KL). Y los valores singulares de P: la
  independencia es exactamente rango uno, es decir, todos los menores 2×2 son cero. El deslizador mezcla P con su producto:
  la dependencia baja linealmente, pero el rango solo cae a uno en el extremo.
*/

const R = 4;
type Kind = 'dep' | 'prod' | 'near' | 'diag' | 'block' | 'rand';

function make(kind: Kind, seed = 3): Grid {
  const a = [0.4, 0.3, 0.2, 0.1];
  const b = [0.15, 0.35, 0.25, 0.25];
  const g: Grid = a.map((x) => b.map((y) => x * y));
  const r = rng(seed * 31 + 5);
  switch (kind) {
    case 'prod':
      return g;
    case 'near':
      return normalize(g.map((row) => row.map((v) => v * (1 + 0.35 * (r.uniform() - 0.5)))));
    case 'diag':
      return normalize(g.map((row, i) => row.map((v, j) => 0.25 * v + (i === j ? 0.2 : 0))));
    case 'block':
      return normalize(g.map((row, i) => row.map((v, j) => (i < 2 === j < 2 ? 3 * v : 0.5 * v))));
    case 'rand':
      return normalize(Array.from({ length: R }, () => Array.from({ length: R }, () => Math.exp(1.1 * r.normal()))));
    default:
      return normalize(g.map((row, i) => row.map((v, j) => v * (1 + 1.6 * Math.sin(1.7 * i + 2.3 * j + 0.4) * 0.5))));
  }
}

function MatrixPanel({
  title,
  g,
  editable,
  highlight,
  onEdit,
  W,
  tone,
}: {
  title: string;
  g: Grid;
  editable: boolean;
  highlight?: Grid;
  onEdit?: (i: number, j: number, v: number) => void;
  W: number;
  tone: string;
}) {
  const cell = clamp((W - 54) / R, 34, 60);
  const x0 = 8;
  const y0 = 6;
  const wSvg = x0 + cell * R + 34;
  const hSvg = y0 + cell * R + 26;
  const rs = rowSums(g);
  const cs = colSums(g);
  const pmax = Math.max(...g.flat(), 1e-9);
  const drag = useRef<{ i: number; j: number; y: number; v: number } | null>(null);

  const down = (i: number, j: number) => (e: RPointerEvent<SVGGElement>) => {
    if (!editable) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { i, j, y: e.clientY, v: g[i][j] };
  };
  const move = (e: RPointerEvent<SVGGElement>) => {
    const d = drag.current;
    if (!d || !onEdit) return;
    onEdit(d.i, d.j, clamp(d.v + (d.y - e.clientY) / 400, 0, 1));
  };
  const up = () => {
    drag.current = null;
  };
  const key = (i: number, j: number) => (e: KeyboardEvent<SVGGElement>) => {
    if (!editable || !onEdit) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onEdit(i, j, clamp(g[i][j] + 0.01, 0, 1));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onEdit(i, j, clamp(g[i][j] - 0.01, 0, 1));
    }
  };

  return (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}>
        <RichText text={title} />
      </div>
      <svg width="100%" viewBox={`0 0 ${r2(wSvg)} ${r2(hSvg)}`} role="group" aria-label={title} style={{ display: 'block', maxWidth: 320, margin: '0 auto', touchAction: editable ? 'none' : 'auto' }}>
        {g.map((row, i) =>
          row.map((v, j) => {
            const dev = highlight ? Math.abs(highlight[i][j] - v) : 0;
            return (
              <g
                key={`${i}-${j}`}
                tabIndex={editable ? 0 : -1}
                role={editable ? 'slider' : undefined}
                aria-label={editable ? `celda ${i + 1}, ${j + 1}` : undefined}
                aria-valuemin={editable ? 0 : undefined}
                aria-valuemax={editable ? 1 : undefined}
                aria-valuenow={editable ? Number(v.toFixed(3)) : undefined}
                onPointerDown={down(i, j)}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={up}
                onKeyDown={key(i, j)}
                style={{ cursor: editable ? 'ns-resize' : 'default', outline: 'none' }}
              >
                <rect x={r2(x0 + j * cell + 1.5)} y={r2(y0 + i * cell + 1.5)} width={r2(cell - 3)} height={r2(cell - 3)} rx={4} fill="var(--surface)" stroke="var(--viz-axis)" />
                <rect
                  x={r2(x0 + j * cell + 1.5)}
                  y={r2(y0 + (i + 1) * cell - 1.5 - (v / pmax) * (cell - 3))}
                  width={r2(cell - 3)}
                  height={r2((v / pmax) * (cell - 3))}
                  rx={4}
                  fill={tone}
                  fillOpacity={0.55}
                />
                <text x={r2(x0 + j * cell + cell / 2)} y={r2(y0 + i * cell + cell / 2 + 4)} textAnchor="middle" style={{ ...svgHalo, fontSize: 11.5, fontWeight: 700, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {fx(v, 3)}
                </text>
                {highlight && dev > 5e-4 && <rect x={r2(x0 + j * cell + 1.5)} y={r2(y0 + i * cell + 1.5)} width={r2(cell - 3)} height={r2(cell - 3)} rx={4} fill="none" stroke="var(--viz-8)" strokeWidth={1.8} style={{ pointerEvents: 'none' }} />}
              </g>
            );
          }),
        )}
        {rs.map((v, i) => (
          <text key={`r${i}`} x={r2(x0 + R * cell + 4)} y={r2(y0 + i * cell + cell / 2 + 4)} style={{ ...svgText, fontSize: 10.5, fill: 'var(--viz-3)', fontWeight: 600 }}>
            {fx(v, 2)}
          </text>
        ))}
        {cs.map((v, j) => (
          <text key={`c${j}`} x={r2(x0 + j * cell + cell / 2)} y={r2(y0 + R * cell + 14)} textAnchor="middle" style={{ ...svgText, fontSize: 10.5, fill: 'var(--viz-2)', fontWeight: 600 }}>
            {fx(v, 2)}
          </text>
        ))}
      </svg>
    </div>
  );
}

export default function RankOneIndependence({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [kind, setKind] = useState<Kind>('dep');
  const [seed, setSeed] = useState(3);
  const [base, setBase] = useState<Grid>(() => make('dep'));
  const [lam, setLam] = useState(0);
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(640, 280);

  const baseN = normalize(base);
  const prodBase = productOf(baseN);
  const P = baseN.map((row, i) => row.map((v, j) => (1 - lam) * v + lam * prodBase[i][j]));
  const pr = productOf(P);
  const sv = singularValues(P);
  const rank = sv.filter((s) => s > 1e-6 * sv[0]).length;
  const minor = maxMinor(P);
  const mi = mutualInfoBits(P);
  const dProd = frob(P.map((row, i) => row.map((v, j) => v - pr[i][j])));
  const dBest = Math.sqrt(sv.slice(1).reduce((s, x) => s + x * x, 0));
  const indep = rank === 1;

  const colW = narrow ? W : Math.max(170, (W - 24) / 3);

  const onEdit = (i: number, j: number, v: number) => {
    // se edita la tabla de partida: el valor mostrado es (1 - λ) P0 + λ producto, y aquí se fija P directamente cuando λ = 0
    const next = baseN.map((row) => row.slice());
    next[i][j] = v;
    if (next.flat().reduce((a, b) => a + b, 0) <= 0) return;
    setBase(next);
    setKind('dep');
  };

  const setPreset = (k: Kind) => {
    setKind(k);
    setBase(make(k, seed));
    setLam(0);
  };

  const sMax = Math.max(sv[0], 1e-9);
  const specW = Math.max(170, colW);
  const specH = 150;
  const bx0 = 34;
  const bw = (specW - bx0 - 10) / R;

  const status = indep
    ? { tone: 'good' as const, text: (en ? "Rank one: $\\mat{P} = \\vb{p}_X \\vb{p}_Y\\T$ is an outer product, all $2 \\times 2$ minors vanish and $X \\indep Y$." : 'Rango uno: $\\mat{P} = \\vb{p}_X \\vb{p}_Y\\T$ es un producto exterior, todos los menores $2 \\times 2$ se anulan y $X \\indep Y$.') }
    : { tone: 'warn' as const, text: (en ? `Rank ${rank}: there is dependence because $\\sigma_2 / \\sigma_1 = ${fx(sv[1] / sv[0], 3)}$ is nonzero and the largest $2 \\times 2$ minor equals $${fx(minor, 4)}$ instead of $0$. Mixing with the product does not reduce rank until exactly $\\lambda = 1$.${lam > 0 ? ' (With $\\lambda > 0$ the table cannot be edited: return to $\\lambda = 0$ to drag cells.)' : ''}` : `Rango ${rank}: hay dependencia, porque $\\sigma_2 / \\sigma_1 = ${fx(sv[1] / sv[0], 3)}$ no es cero y el menor $2 \\times 2$ más grande vale $${fx(minor, 4)}$ en lugar de $0$. Mezclar con el producto no baja el rango hasta llegar exactamente a $\\lambda = 1$.${lam > 0 ? ' (Con $\\lambda > 0$ la tabla no se edita: vuelve a $\\lambda = 0$ para arrastrar celdas.)' : ''}`) };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setKind('dep');
        setSeed(3);
        setBase(make('dep'));
        setLam(0);
      }}
      hint={en ? "Drag a cell up or down (or use arrow keys when it is focused). Then move $\\lambda$ and observe the singular values." : "Arrastra una celda hacia arriba o abajo (o usa las flechas con la celda enfocada). Después mueve $\\lambda$ y observa los valores singulares."}
      controls={
        <>
          <Segmented<Kind>
            label={en ? "Starting table" : "Tabla de partida"}
            value={kind}
            onChange={setPreset}
            options={[
              { value: 'dep', label: (en ? "dependent" : 'dependiente') },
              { value: 'prod', label: (en ? "product" : 'producto') },
              { value: 'near', label: (en ? "almost product" : 'casi producto') },
              { value: 'diag', label: 'diagonal' },
              { value: 'block', label: (en ? "blocks" : 'bloques') },
              { value: 'rand', label: (en ? "random" : 'al azar') },
            ]}
          />
          <Slider label={en ? "Mix with product $\\lambda$" : "Mezcla con el producto $\\lambda$"} value={lam} min={0} max={1} step={0.01} onChange={setLam} format={(v) => fx(v, 2)} color="var(--viz-5)" />
          <Button
            onClick={() => {
              setSeed((s) => s + 1);
              setKind('rand');
              setBase(make('rand', seed + 1));
              setLam(0);
            }}
          >{en ? "Another random table" : "\n            Otra tabla al azar\n          "}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Rank of $\\mat{P}$" : "Rango de $\\mat{P}$"} value={String(rank)} emphasis />
          <Readout label="$\sigma_2 / \sigma_1$" value={fx(sv[1] / sv[0], 4)} />
          <Readout label={en ? "Largest $2 \\times 2$ minor" : "Mayor menor $2 \\times 2$"} value={fx(minor, 5)} />
          <Readout label="$I(X; Y)$" value={`${fx(mi, 4)} bits`} />
          <Readout label="$\norm{\mat{P} - \vb{p}_X\vb{p}_Y\T}_F$" value={fx(dProd, 4)} />
          <Readout label={en ? "Best rank one (Eckart–Young), error" : "Mejor rango uno (Eckart-Young), error"} value={fx(dBest, 4)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: '0.4rem 0.8rem', minWidth: 0 }}>
        <MatrixPanel title={en ? "Joint $\\mat{P}$ (rows $=$ values of $Y$)" : "Conjunta $\\mat{P}$ (filas $=$ valores de $Y$)"} g={P} editable={lam === 0} highlight={pr} onEdit={onEdit} W={colW} tone="var(--viz-1)" />
        <MatrixPanel title={en ? "Product of marginals $\\vb{p}_X\\vb{p}_Y\\T$" : "Producto de marginales $\\vb{p}_X\\vb{p}_Y\\T$"} g={pr} editable={false} W={colW} tone="var(--viz-5)" />
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Singular values of $\\mat{P}$" : "Valores singulares de $\\mat{P}$"} />
          </div>
          <svg width="100%" viewBox={`0 0 ${r2(specW)} ${specH}`} role="img" aria-label={en ? "Singular values of the joint table" : "Valores singulares de la tabla conjunta"} style={{ display: 'block', maxWidth: 320, margin: '0 auto' }}>
            {[0, 0.5, 1].map((t) => (
              <g key={t}>
                <line x1={bx0} x2={r2(specW - 8)} y1={r2(120 - t * 100)} y2={r2(120 - t * 100)} stroke={t === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} />
                <text x={bx0 - 5} y={r2(124 - t * 100)} textAnchor="end" style={svgText}>
                  {fx(t * sMax, 2)}
                </text>
              </g>
            ))}
            {sv.map((s, k) => {
              const h = (s / sMax) * 100;
              return (
                <g key={k}>
                  <rect x={r2(bx0 + k * bw + bw * 0.18)} y={r2(120 - h)} width={r2(bw * 0.64)} height={r2(Math.max(h, 0))} rx={2} fill={k === 0 ? 'var(--viz-1)' : 'var(--viz-8)'} fillOpacity={0.88} />
                  <text x={r2(bx0 + k * bw + bw / 2)} y={r2(Math.min(114, 120 - h - 4))} textAnchor="middle" style={{ ...svgHalo, fontSize: 10.5, fontWeight: 600 }}>
                    {fx(s, 3)}
                  </text>
                  <text x={r2(bx0 + k * bw + bw / 2)} y={136} textAnchor="middle" style={svgText}>
                    {`σ${['₁', '₂', '₃', '₄'][k]}`}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "red cells: $\\Pr(x, y) \\ne p_X(x)p_Y(y)$" : 'celdas rojas: $\\Pr(x, y) \\ne p_X(x)p_Y(y)$'), color: 'var(--viz-8)', kind: 'line' },
          { label: '$\\sigma_1$', color: 'var(--viz-1)', kind: 'area' },
          { label: (en ? "$\\sigma_2, \\sigma_3, \\sigma_4$: zero if and only if independent" : '$\\sigma_2, \\sigma_3, \\sigma_4$: cero si y solo si hay independencia'), color: 'var(--viz-8)', kind: 'area' },
          { label: (en ? "marginal of $Y$ (right)" : 'marginal de $Y$ (derecha)'), color: 'var(--viz-3)', kind: 'dot' },
          { label: (en ? "marginal of $X$ (bottom)" : 'marginal de $X$ (abajo)'), color: 'var(--viz-2)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
