import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Tex, useWidth, r2, fmt, clamp } from '@/widgets/kit';

const N = 5;
const Z0 = [2, 1, 0.4, -0.5, -1.2];
const LOGT0 = 0;
const ZMAX = 3;
const MIXED = [1, -0.5, 0.3, 0.8, -1];

type VecKey = 'e1' | 'e3' | 'ones' | 'mix';
const VEC: Record<VecKey, { label: string; v: number[] }> = {
  e1: { label: '$\\vb{e}_1$', v: [1, 0, 0, 0, 0] },
  e3: { label: '$\\vb{e}_3$', v: [0, 0, 1, 0, 0] },
  ones: { label: '$\\vb{1}$', v: [1, 1, 1, 1, 1] },
  mix: { label: 'mixto', v: MIXED },
};

function softmax(z: number[], tau: number) {
  const s = z.map((v) => v / tau);
  const m = Math.max(...s);
  const e = s.map((v) => Math.exp(v - m));
  const t = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / t);
}

const C_Z = 'var(--viz-1)';
const C_P = 'var(--viz-5)';
const C_JVP = 'var(--viz-2)';
const C_VJP = 'var(--viz-3)';

/** Diagrama de barras con cero en el centro (o en la base si `positive`), opcionalmente editable arrastrando. */
function Bars({
  values,
  color,
  width,
  height,
  scale,
  positive = false,
  onChange,
  name,
  digits = 2,
}: {
  values: number[];
  color: string;
  width: number;
  height: number;
  scale: number;
  positive?: boolean;
  onChange?: (i: number, v: number) => void;
  name: string;
  digits?: number;
}) {
  const pad = 20;
  const inner = height - 2 * pad;
  const y0 = positive ? pad + inner : pad + inner / 2;
  const k = positive ? inner / scale : inner / 2 / scale;
  const bw = width / values.length;
  const drag = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const fromY = (py: number) => clamp((y0 - py) / k, -scale, scale);
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { i: clamp(Math.floor(((e.clientX - r.left) / r.width) * values.length), 0, values.length - 1), py: ((e.clientY - r.top) / r.height) * height };
  };
  return (
    <svg
      ref={svgRef}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={name}
      style={{ display: 'block', touchAction: onChange ? 'none' : undefined, cursor: onChange ? 'ns-resize' : undefined }}
      onPointerDown={
        onChange
          ? (e) => {
              const { i, py } = pick(e);
              drag.current = i;
              (e.target as Element).setPointerCapture?.(e.pointerId);
              onChange(i, Math.round(fromY(py) * 10) / 10);
            }
          : undefined
      }
      onPointerMove={
        onChange
          ? (e) => {
              if (drag.current === null) return;
              const { py } = pick(e);
              onChange(drag.current, Math.round(fromY(py) * 10) / 10);
            }
          : undefined
      }
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <line x1={0} x2={width} y1={r2(y0)} y2={r2(y0)} stroke="var(--viz-axis)" strokeWidth={1} />
      {values.map((v, i) => {
        const vv = clamp(v, -scale, scale);
        const top = vv >= 0 ? y0 - vv * k : y0;
        const h = Math.abs(vv) * k;
        const x = i * bw + bw * 0.2;
        const label = fmt(v, digits);
        return (
          <g key={i}>
            <rect x={r2(x)} y={r2(top)} width={r2(bw * 0.6)} height={r2(Math.max(0.5, h))} rx={2} fill={color} fillOpacity={0.75} />
            <text
              x={r2(i * bw + bw / 2)}
              y={r2(vv >= 0 ? top - 6 : top + h + 16)}
              textAnchor="middle"
              style={{ fontSize: 14, fill: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}
            >
              {label}
            </text>
            {onChange && (
              <rect
                x={r2(i * bw)}
                y={0}
                width={r2(bw)}
                height={height}
                fill="transparent"
                tabIndex={0}
                role="slider"
                aria-label={`logit ${i + 1}`}
                aria-valuemin={-scale}
                aria-valuemax={scale}
                aria-valuenow={v}
                onKeyDown={(e: KeyboardEvent<SVGRectElement>) => {
                  const st = e.shiftKey ? 0.01 : 0.1;
                  if (e.key === 'ArrowUp') onChange(i, clamp(Math.round((v + st) * 100) / 100, -scale, scale));
                  else if (e.key === 'ArrowDown') onChange(i, clamp(Math.round((v - st) * 100) / 100, -scale, scale));
                  else return;
                  e.preventDefault();
                }}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Caption({ tex, color }: { tex: string; color: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', margin: '0.15rem 0 0.1rem' }}>
      <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 2, background: color, flex: '0 0 auto' }} />
      <RichText text={tex} />
    </div>
  );
}

/**
 * Interactivo 4 de m03-l08: el jacobiano de softmax, J = (diag(p) − p pᵀ)/τ, con p = softmax(z/τ).
 * El lector arrastra los logits y la temperatura y ve J como mapa de calor, su acción sobre un vector (JVP) y sobre un
 * covector (VJP). J es simétrica y anula 𝟏; con temperatura baja p se vuelve casi one-hot y J se anula casi por completo.
 */
export default function SoftmaxJacobianHeatmap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [z, setZ] = useState<number[]>(Z0);
  const [logT, setLogT] = useState(LOGT0);
  const [vk, setVk] = useState<VecKey>('e1');
  const [uk, setUk] = useState<VecKey>('mix');
  const [ref, W] = useWidth<HTMLDivElement>(620, 280);

  const tau = 10 ** logT;
  const p = softmax(z, tau);
  const J = p.map((pi, i) => p.map((pj, j) => ((i === j ? pi : 0) - pi * pj) / tau));
  const v = VEC[vk].v;
  const u = VEC[uk].v;
  const Jv = J.map((row) => row.reduce((a, x, j) => a + x * v[j], 0));
  // VJP sin formar J: uᵀJ = p ⊙ (u − ⟨u, p⟩) / τ
  const up = u.reduce((a, x, i) => a + x * p[i], 0);
  const uJ = p.map((pi, i) => (pi * (u[i] - up)) / tau);
  const fro = Math.sqrt(J.flat().reduce((a, x) => a + x * x, 0));
  const maxAbs = Math.max(...J.flat().map(Math.abs));
  const pmax = Math.max(...p);

  const twoCol = W >= 560;
  const colW = twoCol ? Math.floor((W - 24) / 2) : W;
  const barH = 144;
  const cell = Math.floor(Math.min(colW - 28, 300) / N);
  const hmW = cell * N + 22;
  const S = 0.25; // escala de color: |J_ij| = 0.25 es saturación completa
  const vecScale = Math.max(0.1, ...Jv.map(Math.abs), ...uJ.map(Math.abs)) * 1.15;

  const setLogit = (i: number, val: number) => setZ(z.map((x, j) => (j === i ? val : x)));

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Drag the logit bars (or use the arrow keys) and lower the temperature to its minimum." : "Arrastra las barras de los logits (o usa las flechas del teclado) y baja la temperatura hasta el mínimo."}
      onReset={() => {
        setZ(Z0);
        setLogT(LOGT0);
        setVk('e1');
        setUk('mix');
      }}
      controls={
        <>
          <Slider label={en ? "Temperature $\\tau$" : "Temperatura $\\tau$"} value={logT} min={-1.3} max={0.7} step={0.01} onChange={setLogT} format={(t) => fmt(10 ** t, 2)} color={C_P} />
          <Segmented label={en ? "JVP vector $\\vb{v}$" : "Vector $\\vb{v}$ del JVP"} value={vk} onChange={setVk} options={(Object.keys(VEC) as VecKey[]).map((k) => ({ value: k, label: en && k === 'mix' ? 'mixed' : VEC[k].label }))} />
          <Segmented label={en ? "VJP covector $\\vb{u}$" : "Covector $\\vb{u}$ del VJP"} value={uk} onChange={setUk} options={(Object.keys(VEC) as VecKey[]).map((k) => ({ value: k, label: en && k === 'mix' ? 'mixed' : VEC[k].label }))} />
        </>
      }
      readouts={
        <>
          <Readout label="$\max_i p_i$" value={fmt(pmax, 3)} color={C_P} />
          <Readout label="$\norm{\mat{J}}_F$" value={fmt(fro, 3)} emphasis />
          <Readout label="$\max_{ij} \abs{J_{ij}}$" value={fmt(maxAbs, 3)} />
          {fro < 0.03 ? (
            <Callout tone="warn">
              <RichText text={pmax > 0.9 ? en ? 'Near saturation, $\\vb{p}$ is concentrated and $\\mat{J}$ has small norm here. A bounded incoming covector is attenuated, although its VJP need not be exactly zero.' : 'Cerca de la saturación, $\\vb{p}$ está concentrada y $\\mat{J}$ tiene aquí norma pequeña. Un covector entrante acotado se atenúa, aunque su VJP no tiene por qué ser exactamente cero.' : en ? 'The Jacobian has small norm here, so its action on a bounded vector is small. Its size depends on both $\\vb{p}$ and $\\tau$.' : 'El jacobiano tiene aquí norma pequeña, por lo que su acción sobre un vector acotado es pequeña. Su tamaño depende tanto de $\\vb{p}$ como de $\\tau$.'} />
            </Callout>
          ) : vk === 'ones' || uk === 'ones' ? (
            <Callout tone="info">
              <RichText text={en ? "$\\mat{J}\\vb{1} = \\vb{0}$ and $\\vb{1}\\T\\mat{J} = \\vb{0}\\T$: adding a constant to the logits does not change $\\vb{p}$, and $\\sum_i p_i = 1$ cannot change." : "$\\mat{J}\\vb{1} = \\vb{0}$ y $\\vb{1}\\T\\mat{J} = \\vb{0}\\T$: sumar una constante a los logits no cambia $\\vb{p}$, y $\\sum_i p_i = 1$ no puede cambiar."} />
            </Callout>
          ) : null}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: twoCol ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: '0.75rem 1.5rem' }}>
          <div style={{ minWidth: 0 }}>
            <Caption tex={en ? "Logits $\\vb{z}$ (drag the bars)" : "Logits $\\vb{z}$ (arrastra las barras)"} color={C_Z} />
            <Bars values={z} color={C_Z} width={colW} height={barH} scale={ZMAX} onChange={setLogit} name={en ? "Editable logits" : "Logits editables"} digits={1} />
            <Caption tex={`$\\vb{p} = \\softmax(\\vb{z}/\\tau)$, ${en ? 'with' : 'con'} $\\tau = ${fmt(tau, 2)}$`} color={C_P} />
            <Bars values={p} color={C_P} width={colW} height={barH - 20} scale={1} positive name={en ? "Probabilities" : "Probabilidades"} />
          </div>
          <div style={{ minWidth: 0 }}>
            <Caption tex="$\mat{J} = (\diag(\vb{p}) - \vb{p}\vb{p}\T)/\tau$" color="var(--div-pos)" />
            <svg width={hmW} height={cell * N + 22} viewBox={`0 0 ${hmW} ${cell * N + 22}`} role="img" aria-label={en ? "Softmax Jacobian heatmap" : "Mapa de calor del jacobiano de softmax"} style={{ display: 'block', margin: '0 auto' }}>
              {J.map((row, i) =>
                row.map((val, j) => {
                  const a = Math.min(1, Math.abs(val) / S);
                  return (
                    <g key={`${i}-${j}`}>
                      <rect x={22 + j * cell} y={i * cell} width={cell - 2} height={cell - 2} rx={3} fill="var(--div-mid)" />
                      <rect x={22 + j * cell} y={i * cell} width={cell - 2} height={cell - 2} rx={3} fill={val >= 0 ? 'var(--div-pos)' : 'var(--div-neg)'} fillOpacity={r2(0.08 + 0.92 * a)} opacity={Math.abs(val) < 5e-4 ? 0 : 1} />
                      <text x={r2(22 + j * cell + (cell - 2) / 2)} y={r2(i * cell + (cell - 2) / 2 + 4)} textAnchor="middle" style={{ fontSize: 14, fill: a > 0.6 ? 'var(--ink-inverse)' : 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                        {fmt(val, 2)}
                      </text>
                    </g>
                  );
                }),
              )}
              {Array.from({ length: N }, (_, i) => (
                <text key={`r${i}`} x={10} y={r2(i * cell + (cell - 2) / 2 + 4)} textAnchor="middle" style={{ fontSize: 14, fill: 'var(--ink-2)' }}>
                  {i + 1}
                </text>
              ))}
              {Array.from({ length: N }, (_, j) => (
                <text key={`c${j}`} x={r2(22 + j * cell + (cell - 2) / 2)} y={cell * N + 15} textAnchor="middle" style={{ fontSize: 14, fill: 'var(--ink-2)' }}>
                  {j + 1}
                </text>
              ))}
            </svg>
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', textAlign: 'center', marginTop: '0.15rem' }}>
              <RichText text={en ? "Red positive, blue negative; full color from $\\abs{J_{ij}} = 0.25$." : "Rojo positivo, azul negativo; color pleno a partir de $\\abs{J_{ij}} = 0.25$."} />
            </div>
          </div>
          <div style={{ minWidth: 0 }}>
            <Caption tex={`JVP: $\\mat{J}\\vb{v}$ ${en ? 'with' : 'con'} $\\vb{v} = $ ${en && vk === 'mix' ? 'mixed' : VEC[vk].label}`} color={C_JVP} />
            <Bars values={Jv} color={C_JVP} width={colW} height={barH} scale={vecScale} name={en ? "Jacobian-vector product" : "Producto jacobiano-vector"} digits={3} />
          </div>
          <div style={{ minWidth: 0 }}>
            <Caption tex={`VJP: $\\vb{u}\\T\\mat{J} = \\vb{p} \\odot (\\vb{u} - \\inner{\\vb{u}}{\\vb{p}}\\vb{1})/\\tau$, $\\vb{u} = $ ${en && uk === 'mix' ? 'mixed' : VEC[uk].label}`} color={C_VJP} />
            <Bars values={uJ} color={C_VJP} width={colW} height={barH} scale={vecScale} name={en ? "Vector-Jacobian product" : "Producto vector-jacobiano"} digits={3} />
          </div>
        </div>
        <div style={{ textAlign: 'center', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginTop: '0.4rem', overflowX: 'auto', overflowY: 'hidden' }}>
          <Tex>{`\\textstyle\\sum_i (\\mat{J}\\vb{v})_i = ${fmt(Jv.reduce((a, b) => a + b, 0), 3).replace('−', '-')}, \\qquad \\inner{\\vb{u}\\T\\mat{J}}{\\vb{1}} = ${fmt(uJ.reduce((a, b) => a + b, 0), 3).replace('−', '-')}`}</Tex>
        </div>
      </div>
    </Widget>
  );
}
