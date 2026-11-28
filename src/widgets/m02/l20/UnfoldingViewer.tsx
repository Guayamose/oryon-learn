import { useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Select, Slider, Button, Readout, Callout, RichText, Legend, useTween } from '@/widgets/kit';
import { useMounted, useElementWidth, rank, singularValues, nf, r2, type Mat } from './lib';

/*
  Desplegar un tensor.
  Pregunta: ¿qué es exactamente la matricización X₍ₙ₎ y por qué su rango (el rango multilineal) se lee con SVD de matrices?
  Un tensor 3 × 4 × 2 se dibuja como un bloque de cubos numerados que se puede girar. Al elegir el modo n y pulsar
  «Desplegar», cada cubo vuela a su casilla de X₍ₙ₎: las columnas de la matriz son las fibras de modo n (filas de cubos
  paralelas al eje n). La numeración por defecto es la de vec, así que X₍₁₎ se lee 1, 2, 3... columna a columna.
  Las lecturas dan el rango de cada desplegado (el rango multilineal) y los valores singulares que usaría la HOSVD.
*/

const I = 3, J = 4, K = 2;
type Mode = '1' | '2' | '3';
type Kind = 'count' | 'tucker' | 'rank1' | 'random';

function makeTensor(kind: Kind): number[][][] {
  const X = Array.from({ length: I }, () => Array.from({ length: J }, () => new Array(K).fill(0)));
  const M = [
    [1, 0, 2, 1],
    [0, 1, 1, 2],
    [1, 1, 3, 3],
  ];
  const a = [1, 2, 3], b = [1, 0, -1, 2], c = [1, -2];
  const rnd = [3, -1, 4, 1, -5, 2, 0, 2, -3, 1, 4, -2, 5, 1, -1, 3, 2, -4, 0, 3, -2, 1, -1, 4];
  for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) for (let k = 0; k < K; k++) {
    if (kind === 'count') X[i][j][k] = 1 + i + I * j + I * J * k;
    else if (kind === 'tucker') X[i][j][k] = M[i][j] * (k + 1);
    else if (kind === 'rank1') X[i][j][k] = a[i] * b[j] * c[k];
    else X[i][j][k] = rnd[i + I * j + I * J * k];
  }
  return X;
}

/** posición (fila, columna) de x_{ijk} en X₍ₙ₎ (convención de Kolda y Bader: el primer índice restante varía más rápido) */
function place(mode: Mode, i: number, j: number, k: number): [number, number, number] {
  // devuelve fila, columna y grupo de columnas (para separar bloques)
  if (mode === '1') return [i, j + J * k, k];
  if (mode === '2') return [j, i + I * k, k];
  return [k, i + I * j, j];
}
const dims = (mode: Mode) => (mode === '1' ? [I, J * K, K] : mode === '2' ? [J, I * K, K] : [K, I * J, J]);

function unfold(X: number[][][], mode: Mode): Mat {
  const [nr, nc] = dims(mode);
  const M: Mat = Array.from({ length: nr }, () => new Array(nc).fill(0));
  for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) for (let k = 0; k < K; k++) {
    const [r, c] = place(mode, i, j, k);
    M[r][c] = X[i][j][k];
  }
  return M;
}

type V3 = [number, number, number];
function rot([x, y, z]: V3, th: number, ph: number): V3 {
  const x1 = x * Math.cos(th) + z * Math.sin(th);
  const z1 = -x * Math.sin(th) + z * Math.cos(th);
  const y2 = y * Math.cos(ph) - z1 * Math.sin(ph);
  const z2 = y * Math.sin(ph) + z1 * Math.cos(ph);
  return [x1, y2, z2];
}

const FACES: { n: V3; v: V3[]; shade: number }[] = [
  { n: [0, 0, 1], v: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], shade: 0 },
  { n: [0, 0, -1], v: [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]], shade: 0 },
  { n: [1, 0, 0], v: [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], shade: 1 },
  { n: [-1, 0, 0], v: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], shade: 1 },
  { n: [0, 1, 0], v: [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]], shade: 2 },
  { n: [0, -1, 0], v: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], shade: 2 },
];

const SLICE = ['var(--viz-2)', 'var(--viz-3)'];
const TH0 = -0.5, PH0 = 0.4;

/** Interactivo de m02-l20: matricización de un tensor de orden 3, fibra a fibra. */
export default function UnfoldingViewer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner en={locale === 'en'} /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

function Inner({ en }: { en: boolean }) {
  const [mode, setMode] = useState<Mode>('1');
  const [kind, setKind] = useState<Kind>('count');
  const [open, setOpen] = useState(false);
  const [fiber, setFiber] = useState(0);
  const [view, setView] = useState<[number, number]>([TH0, PH0]);
  const drag = useRef<{ x: number; y: number; th: number; ph: number } | null>(null);
  const [ref, width] = useElementWidth<HTMLDivElement>(560);
  const u = useTween(open ? 1 : 0, 1100);

  const X = useMemo(() => makeTensor(kind), [kind]);
  const [nr, nc, ng] = dims(mode);
  const Xn = useMemo(() => unfold(X, mode), [X, mode]);
  const ranks = useMemo(() => (['1', '2', '3'] as Mode[]).map((m) => rank(unfold(X, m))), [X]);
  const sv = useMemo(() => singularValues(Xn), [Xn]);
  const f = Math.min(fiber, nc - 1);

  // escalas: el bloque 3D y la matriz desplegada usan tamaños de casilla distintos
  const W = Math.max(300, width);
  const groupGap = 0.4;
  const matUnits = nc + (ng - 1) * groupGap;
  const s2 = Math.min(44, (W - 56) / (matUnits + 0.4));
  const s3 = Math.min(56, W / 8.4);
  const s = s3 + (s2 - s3) * u;
  const H = Math.round(Math.max(s3 * 5.6, 4 * s2 + 70));
  const cx = W / 2 + 16 * u, cy = H / 2 + 14 * u;
  const th = view[0] * (1 - u), ph = view[1] * (1 - u);
  const D = 1.5; // separación entre cortes frontales
  const hs = 0.45; // medio lado de cada cubo

  const cells = [] as { i: number; j: number; k: number; p: [number, number]; depth: number; col: number; group: number }[];
  for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) for (let k = 0; k < K; k++) {
    const w: V3 = [j - (J - 1) / 2, -(i - (I - 1) / 2), -(k - (K - 1) / 2) * D];
    const pr = rot(w, th, ph);
    const [row, col, group] = place(mode, i, j, k);
    const tx = col - (nc - 1) / 2 + (group - (ng - 1) / 2) * groupGap;
    const ty = -(row - (nr - 1) / 2);
    const px = pr[0] + (tx - pr[0]) * u;
    const py = pr[1] + (ty - pr[1]) * u;
    cells.push({ i, j, k, p: [px, py], depth: pr[2] * (1 - u), col, group });
  }
  cells.sort((a, b) => a.depth - b.depth);

  const toScreen = (x: number, y: number): [number, number] => [r2(cx + s * x), r2(cy - s * y)];

  const fiberCells = cells.filter((c) => c.col === f);
  const fiberIdx = (() => {
    const c = fiberCells[0];
    if (!c) return '';
    const one = (n: number) => String(n + 1);
    if (mode === '1') return `x_{:,${one(c.j)},${one(c.k)}}`;
    if (mode === '2') return `x_{${one(c.i)},:,${one(c.k)}}`;
    return `x_{${one(c.i)},${one(c.j)},:}`;
  })();

  const colFormula = mode === '1' ? 'j + 4(k - 1)' : mode === '2' ? 'i + 3(k - 1)' : 'i + 3(j - 1)';
  const fastName = mode === '1' ? 'j' : 'i';
  const groupName = mode === '3' ? 'j' : 'k';

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (u > 0.02) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, th: view[0], ph: view[1] };
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    setView([Math.max(-1.4, Math.min(1.4, d.th + (e.clientX - d.x) * 0.01)), Math.max(-1.2, Math.min(1.2, d.ph + (e.clientY - d.y) * 0.01))]);
  };
  const onUp = () => {
    drag.current = null;
  };

  const textOpacity = Math.max(0, (u - 0.75) / 0.25);
  const axisOpacity = Math.max(0, 1 - u * 3);

  // ejes del bloque (en el estado plegado)
  // cada eje recorre un borde del bloque, un poco separado de él
  const xl = -(J - 1) / 2 - 1.3, xr = (J - 1) / 2 + 1.0, yb = -(I - 1) / 2 - 1.0, zf = ((K - 1) / 2) * D;
  const axes: { from: V3; to: V3; label: string }[] = [
    { from: [xl, (I - 1) / 2 + 0.2, zf], to: [xl, -(I - 1) / 2 - 0.4, zf], label: 'modo 1 (i)' },
    { from: [-(J - 1) / 2 - 0.2, yb, zf], to: [(J - 1) / 2 + 0.4, yb, zf], label: 'modo 2 (j)' },
    { from: [xr, yb, zf], to: [xr, yb, -zf - 0.6], label: 'modo 3 (k)' },
  ];

  return (
    <Widget
      hint={en ? "Choose a mode and select “Unfold”. Drag the block to rotate it; select a cube to choose its fiber." : "Elige el modo y pulsa «Desplegar». Arrastra el bloque para girarlo; pulsa un cubo para seleccionar su fibra."}
      onReset={() => {
        setMode('1');
        setKind('count');
        setOpen(false);
        setFiber(0);
        setView([TH0, PH0]);
      }}
      controls={
        <>
          <Segmented
            label={en ? "Mode $n$" : "Modo $n$"}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setFiber(0);
            }}
            options={[
              { value: '1', label: en ? 'mode 1' : 'modo 1' },
              { value: '2', label: en ? 'mode 2' : 'modo 2' },
              { value: '3', label: en ? 'mode 3' : 'modo 3' },
            ]}
          />
          <Button variant="primary" onClick={() => setOpen((o) => !o)}>
            {open ? (en ? 'Fold' : 'Plegar') : (en ? 'Unfold' : 'Desplegar')}
          </Button>
          <Slider label={en ? `Fiber (column of $\\mat{X}_{(${mode})}$)` : `Fibra (columna de $\\mat{X}_{(${mode})}$)`} value={f + 1} min={1} max={nc} step={1} onChange={(v) => setFiber(v - 1)} format={(v) => String(v)} />
          <Select
            label="Tensor"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'count', label: en ? 'Numbered 1 to 24' : 'Numerado 1 a 24' },
              { value: 'tucker', label: 'Tucker (2, 2, 1)' },
              { value: 'rank1', label: en ? 'Rank one a∘b∘c' : 'Rango uno a∘b∘c' },
              { value: 'random', label: en ? 'Generic' : 'Genérico' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "unfolded shape" : "forma del desplegado"} value={`X(${mode}): ${nr} × ${nc}`} />
          <Readout label={en ? `column of $x_{ijk}$ in $\\mat{X}_{(${mode})}$` : `columna de $x_{ijk}$ en $\\mat{X}_{(${mode})}$`} value={colFormula} tex />
          <Readout label={en ? "selected fiber" : "fibra seleccionada"} value={fiberIdx} tex emphasis />
          <Readout label={en ? "ranks of $\\mat{X}_{(1)}, \\mat{X}_{(2)}, \\mat{X}_{(3)}$" : "rangos de $\\mat{X}_{(1)}, \\mat{X}_{(2)}, \\mat{X}_{(3)}$"} value={`(${ranks.join(', ')})`} emphasis />
          <Readout label={en ? `singular values of $\\mat{X}_{(${mode})}$` : `valores singulares de $\\mat{X}_{(${mode})}$`} value={sv.map((x) => (x < 1e-9 * (sv[0] || 1) ? '0' : nf(x, 2, true))).join(', ')} />
          <Callout tone="info">
            <RichText
              text={
                en ? (kind === 'count' && mode === '1'
                  ? 'With vec numbering, $\\mat{X}_{(1)}$ reads $1, 2, 3, \\dots$ column by column: $\\vecop(\\mat{\\mathcal{X}}) = \\vecop(\\mat{X}_{(1)})$.'
                  : `The multilinear rank is $(${ranks.join(', ')})$. HOSVD takes the left singular vectors of $\\mat{X}_{(${mode})}$ as $\\mat{U}_${mode}$: only ${ranks[Number(mode) - 1]} are needed.`)
                : kind === 'count' && mode === '1'
                  ? 'Con la numeración de vec, $\\mat{X}_{(1)}$ se lee $1, 2, 3, \\dots$ columna a columna: $\\vecop(\\mat{\\mathcal{X}}) = \\vecop(\\mat{X}_{(1)})$.'
                  : `El rango multilineal es $(${ranks.join(', ')})$. La HOSVD toma como $\\mat{U}_${mode}$ los vectores singulares izquierdos de $\\mat{X}_{(${mode})}$: solo hacen falta ${ranks[Number(mode) - 1]}.`
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <Legend
          items={[
            { label: en ? 'frontal slice $k = 1$' : 'corte frontal $k = 1$', color: SLICE[0], kind: 'area' },
            { label: en ? 'frontal slice $k = 2$' : 'corte frontal $k = 2$', color: SLICE[1], kind: 'area' },
            { label: en ? 'selected fiber' : 'fibra seleccionada', color: 'var(--ink)', kind: 'line' },
          ]}
        />
        <svg
          width={W}
          height={H}
          role="img"
          aria-label={en ? `3 by 4 by 2 tensor ${open ? 'unfolded in mode ' + mode : 'folded'}` : `tensor de 3 por 4 por 2 ${open ? 'desplegado en modo ' + mode : 'plegado'}`}
          style={{ display: 'block', margin: '6px auto 0', touchAction: u < 0.02 ? 'none' : 'auto', cursor: u < 0.02 ? 'grab' : 'default', userSelect: 'none' }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >

          {textOpacity > 0 && (
            <g opacity={textOpacity} fontFamily="var(--font-sans)">
              {Array.from({ length: nr }, (_, r) => {
                const [x, y] = toScreen(-(nc - 1) / 2 - ((ng - 1) / 2) * groupGap - 0.5, -(r - (nr - 1) / 2));
                return (
                  <text key={`r${r}`} x={x - 6} y={y + 4} textAnchor="end" fontSize={11} fill="var(--ink-2)">
                    {`${mode === '1' ? 'i' : mode === '2' ? 'j' : 'k'}=${r + 1}`}
                  </text>
                );
              })}
              {Array.from({ length: ng }, (_, g) => {
                const per = nc / ng;
                const x0 = -(nc - 1) / 2 + g * per + (g - (ng - 1) / 2) * groupGap - 0.45;
                const x1 = x0 + per - 0.1;
                const top = (nr - 1) / 2 + 0.5;
                const [sx0, sy] = toScreen(x0, top);
                const [sx1] = toScreen(x1, top);
                return (
                  <g key={`g${g}`}>
                    <line x1={sx0} x2={sx1} y1={sy - 22} y2={sy - 22} stroke="var(--line-strong)" strokeWidth={1} />
                    <text x={r2((sx0 + sx1) / 2)} y={sy - 27} textAnchor="middle" fontSize={11} fill="var(--ink-2)">
                      {`${groupName}=${g + 1}`}
                    </text>
                    {Array.from({ length: per }, (_, q) => {
                      const [qx] = toScreen(x0 + 0.45 + q, top);
                      return (
                        <text key={q} x={qx} y={sy - 8} textAnchor="middle" fontSize={9.5} fill="var(--ink-3)">
                          {`${fastName}=${q + 1}`}
                        </text>
                      );
                    })}
                  </g>
                );
              })}
            </g>
          )}

          {cells.map((c) => {
            const sel = c.col === f;
            const base = SLICE[c.k];
            const val = X[c.i][c.j][c.k];
            const center: V3 = [c.p[0], c.p[1], 0];
            const visible = FACES.map((fc) => ({ fc, nz: rot(fc.n, th, ph)[2] })).filter((x) => x.nz > 1e-3);
            return (
              <g
                key={`${c.i}-${c.j}-${c.k}`}
                onClick={() => setFiber(c.col)}
                style={{ cursor: 'pointer' }}
              >
                {visible.map(({ fc, nz }, q) => {
                  const pts = fc.v
                    .map((v) => {
                      const rv = rot([v[0] * hs, v[1] * hs, v[2] * hs], th, ph);
                      const [x, y] = toScreen(center[0] + rv[0], center[1] + rv[1]);
                      return `${x},${y}`;
                    })
                    .join(' ');
                  // luz cenital: tapa más clara, lateral más oscuro
                  const pct = (sel ? [80, 92, 64] : [30, 46, 16])[fc.shade];
                  return (
                    <polygon
                      key={q}
                      points={pts}
                      fill={`color-mix(in oklab, ${base} ${pct}%, var(--surface))`}
                      stroke={sel ? 'var(--ink)' : 'var(--line-strong)'}
                      strokeWidth={sel ? 1.6 : 0.8}
                      strokeLinejoin="round"
                      opacity={nz < 0.25 ? 0.9 : 1}
                    />
                  );
                })}
                {(() => {
                  const fz = rot([0, 0, 1], th, ph)[2];
                  if (fz < 0.35) return null;
                  const off = rot([0, 0, hs], th, ph);
                  const [x, y] = toScreen(center[0] + off[0], center[1] + off[1]);
                  return (
                    <text x={x} y={r2(y + s * 0.13)} textAnchor="middle" fontSize={Math.max(9, Math.min(13, s * 0.36))} fontWeight={sel ? 700 : 500} fill={sel ? 'white' : 'var(--ink)'} fontFamily="var(--font-sans)" style={{ pointerEvents: 'none' }}>
                      {nf(val, 0)}
                    </text>
                  );
                })()}
              </g>
            );
          })}
          {axisOpacity > 0 && (
            <g opacity={axisOpacity}>
              {axes.map((a) => {
                const p0 = rot(a.from, th, ph);
                const p1 = rot(a.to, th, ph);
                const [x0, y0] = toScreen(p0[0], p0[1]);
                const [x1, y1] = toScreen(p1[0], p1[1]);
                const ang = Math.atan2(y1 - y0, x1 - x0);
                const ah = 7;
                return (
                  <g key={a.label}>
                    <line x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--ink-3)" strokeWidth={1.5} />
                    <path d={`M${x1},${y1} L${r2(x1 - ah * Math.cos(ang - 0.4))},${r2(y1 - ah * Math.sin(ang - 0.4))} L${r2(x1 - ah * Math.cos(ang + 0.4))},${r2(y1 - ah * Math.sin(ang + 0.4))} Z`} fill="var(--ink-3)" />
                    {(() => {
                      // modo 1: sobre el inicio de la flecha; modo 2: bajo la punta; modo 3: junto a la punta, sin salirse
                      let tx = x1, ty = y1 + 16, anchor: 'start' | 'middle' | 'end' = 'middle';
                      if (a.label.startsWith('modo 1')) {
                        tx = x0;
                        ty = y0 - 8;
                      } else if (a.label.startsWith('modo 3')) {
                        tx = x1 + 6;
                        ty = y1 - 6;
                        anchor = 'start';
                        if (tx + 72 > W) {
                          // sin sitio a la derecha: bajo la punta, alineado a su derecha (fuera del bloque)
                          tx = x1;
                          ty = y1 + 16;
                          anchor = 'end';
                        }
                      }
                      return (
                        <text x={r2(tx)} y={r2(ty)} textAnchor={anchor} fontSize={11} fill="var(--ink-2)" fontFamily="var(--font-sans)">
                          {en ? a.label.replace('modo', 'mode') : a.label}
                        </text>
                      );
                    })()}
                  </g>
                );
              })}
            </g>
          )}
        </svg>
      </div>
    </Widget>
  );
}
