import { useMemo, useRef, useState, type PointerEvent as RPointerEvent, type KeyboardEvent as RKeyboardEvent } from 'react';
import { Widget, Select, Segmented, Button, Readout, Callout, RichText, Legend, fmt } from '@/widgets/kit';
import { svd, numericalRank, sumOfOuters, subMat, frob, outer, bestRankOne, useElementWidth, type Mat } from './lib';

/*
  Mosaico de capas de rango uno.
  Pregunta: ¿cuánta estructura cabe en una suma de k productos exteriores u vᵀ? El usuario edita u (barras a la
  izquierda: escalan cada fila) y v (barras arriba: escalan cada columna) de cada capa, añade capas y compara la
  suma Â con el objetivo A y con el residuo A − Â. La cruz necesita 2 capas, el tablero solo 1, las valoraciones
  casi caben en 2 y el triángulo no admite atajos. «Ajustar» calcula la mejor capa posible para el residuo.
*/

const N = 8;
const VMAX = 1.5;
const MAX_LAYERS = 4;

type Target = 'cruz' | 'tablero' | 'valoraciones' | 'triangulo';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const TARGETS: Record<Target, { name: string; A: Mat }> = {
  cruz: { name: 'Cruz', A: range(N).map((i) => range(N).map((j) => (i === 3 || i === 4 || j === 3 || j === 4 ? 1 : 0))) },
  tablero: { name: 'Tablero (±1)', A: range(N).map((i) => range(N).map((j) => ((i + j) % 2 === 0 ? 1 : -1))) },
  valoraciones: {
    name: 'Valoraciones (usuarios × películas)',
    // dos gustos latentes (acción frente a drama y gusto general), redondeados a una décima
    A: [
      [1.0, 0.9, 0.7, 0.2, -0.6, -0.7, -0.5, 0.2],
      [0.9, 0.9, 0.7, 0.5, -0.3, -0.5, -0.1, 0.5],
      [-0.7, -0.6, -0.6, 0.1, 0.8, 0.8, 0.7, 0.3],
      [-0.3, -0.1, -0.3, 0.5, 0.7, 0.7, 0.8, 0.7],
      [0.5, 0.7, 0.3, 0.7, 0.3, 0.1, 0.5, 0.9],
      [0.7, 0.6, 0.6, -0.1, -0.8, -0.8, -0.7, -0.3],
      [-0.1, 0.0, -0.1, 0.3, 0.4, 0.4, 0.5, 0.4],
      [0.7, 0.8, 0.5, 0.7, 0.0, -0.1, 0.2, 0.8],
    ],
  },
  triangulo: { name: 'Triángulo', A: range(N).map((i) => range(N).map((j) => (i >= j ? 1 : 0))) },
};

const zerosV = () => new Array(N).fill(0);
const INIT = {
  us: [[0, 0, 0, 1, 1, 0, 0, 0]],
  vs: [[1, 1, 1, 1, 1, 1, 1, 1]],
};

/** Color divergente: azul negativo, gris en 0, rojo positivo (valores recortados a ±1). */
function divColor(v: number): string {
  const x = Math.max(-1, Math.min(1, v));
  const p = Math.round(Math.abs(x) * 100);
  return `color-mix(in srgb, ${x >= 0 ? 'var(--div-pos)' : 'var(--div-neg)'} ${p}%, var(--div-mid))`;
}

function Heat({ M, cell, x = 0, y = 0, outline }: { M: Mat; cell: number; x?: number; y?: number; outline?: string }) {
  return (
    <g>
      {M.map((row, i) =>
        row.map((v, j) => <rect key={`${i}-${j}`} x={x + j * cell} y={y + i * cell} width={cell} height={cell} fill={divColor(v)} stroke="var(--viz-surface)" strokeWidth={cell > 12 ? 1 : 0.5} />),
      )}
      <rect x={x - 0.5} y={y - 0.5} width={N * cell + 1} height={N * cell + 1} fill="none" stroke={outline ?? 'var(--line-strong)'} strokeWidth={outline ? 2 : 1} rx={2} />
    </g>
  );
}

/** Heatmap pequeño con título (KaTeX). */
function SmallHeat({ M, title, cell }: { M: Mat; title: string; cell: number }) {
  const S = N * cell;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', minHeight: 18 }}>
        <RichText text={title} />
      </div>
      <svg width={S + 2} height={S + 2} viewBox={`-1 -1 ${S + 2} ${S + 2}`} role="img" aria-label={title.replace(/\$/g, '')}>
        <Heat M={M} cell={cell} />
      </svg>
    </div>
  );
}

/**
 * Editor: Â como mapa de calor, con las barras de u (izquierda, una por fila) y de v (arriba, una por columna)
 * de la capa activa. Se arrastra sobre las barras para «pintar» valores; con el teclado, flechas.
 */
function Editor({ M, u, v, cell, onU, onV, index, locale }: { M: Mat; u: number[]; v: number[]; cell: number; onU: (i: number, x: number) => void; onV: (j: number, x: number) => void; index: number; locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const BW = 66; // ancho de la zona de barras de u
  const BH = 66; // alto de la zona de barras de v
  const pad = 8;
  const x0 = BW + pad;
  const y0 = BH + pad;
  const S = N * cell;
  const W = x0 + S + 2;
  const H = y0 + S + 2;
  const half = BW / 2 - 5;
  const k = half / VMAX; // píxeles por unidad
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<'u' | 'v' | null>(null);
  const local = (e: RPointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height];
  };
  const snap = (x: number) => Math.round(Math.max(-VMAX, Math.min(VMAX, x)) * 20) / 20;
  const applyU = (px: number, py: number) => {
    const i = Math.floor((py - y0) / cell);
    if (i >= 0 && i < N) onU(i, snap((px - BW / 2) / k));
  };
  const applyV = (px: number, py: number) => {
    const j = Math.floor((px - x0) / cell);
    if (j >= 0 && j < N) onV(j, snap((BH / 2 - py) / k));
  };
  const down = (which: 'u' | 'v') => (e: RPointerEvent<SVGRectElement>) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = which;
    const [px, py] = local(e);
    if (which === 'u') applyU(px, py);
    else applyV(px, py);
  };
  const move = (e: RPointerEvent<SVGRectElement>) => {
    if (!drag.current) return;
    const [px, py] = local(e);
    if (drag.current === 'u') applyU(px, py);
    else applyV(px, py);
  };
  const up = () => {
    drag.current = null;
  };
  const keyU = (i: number) => (e: RKeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 0.1 : e.key === 'ArrowLeft' ? -0.1 : 0;
    if (d) {
      e.preventDefault();
      onU(i, snap(u[i] + d));
    }
  };
  const keyV = (j: number) => (e: RKeyboardEvent) => {
    const d = e.key === 'ArrowUp' ? 0.1 : e.key === 'ArrowDown' ? -0.1 : 0;
    if (d) {
      e.preventDefault();
      onV(j, snap(v[j] + d));
    }
  };
  return (
    <div style={{ position: 'relative', width: W, flex: 'none' }}>
      <svg ref={svgRef} width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', touchAction: 'none' }} role="group" aria-label={en ? "Active layer editor" : "Editor de la capa activa"}>
        {/* zona de u */}
        <rect x={0} y={y0} width={BW} height={S} fill="var(--surface-2)" rx={4} />
        <line x1={BW / 2} x2={BW / 2} y1={y0 - 3} y2={y0 + S + 3} stroke="var(--line-strong)" />
        {u.map((val, i) => (
          <g key={i} tabIndex={0} role="slider" aria-label={(en ? `u, row ${i + 1}` : `u, fila ${i + 1}`)} aria-valuenow={val} aria-valuemin={-VMAX} aria-valuemax={VMAX} onKeyDown={keyU(i)} style={{ outline: 'none' }}>
            <rect x={Math.min(BW / 2, BW / 2 + clampV(val) * k)} y={y0 + i * cell + 4} width={Math.max(1, Math.abs(clampV(val)) * k)} height={cell - 8} rx={2} fill="var(--ink-2)" opacity={0.9} />
          </g>
        ))}
        <rect x={0} y={y0} width={BW} height={S} fill="transparent" style={{ cursor: 'ew-resize' }} onPointerDown={down('u')} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        {/* zona de v */}
        <rect x={x0} y={0} width={S} height={BH} fill="var(--surface-2)" rx={4} />
        <line x1={x0 - 3} x2={x0 + S + 3} y1={BH / 2} y2={BH / 2} stroke="var(--line-strong)" />
        {v.map((val, j) => (
          <g key={j} tabIndex={0} role="slider" aria-label={(en ? `v, column ${j + 1}` : `v, columna ${j + 1}`)} aria-valuenow={val} aria-valuemin={-VMAX} aria-valuemax={VMAX} onKeyDown={keyV(j)} style={{ outline: 'none' }}>
            <rect x={x0 + j * cell + 4} y={Math.min(BH / 2, BH / 2 - clampV(val) * k)} width={cell - 8} height={Math.max(1, Math.abs(clampV(val)) * k)} rx={2} fill="var(--ink-2)" opacity={0.9} />
          </g>
        ))}
        <rect x={x0} y={0} width={S} height={BH} fill="transparent" style={{ cursor: 'ns-resize' }} onPointerDown={down('v')} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        <Heat M={M} cell={cell} x={x0} y={y0} />
      </svg>
      <div style={{ position: 'absolute', left: x0 - 6, top: BH / 2, transform: 'translate(-100%, -50%)', fontSize: 'var(--text-sm)', color: 'var(--ink)', pointerEvents: 'none' }}>
        <RichText text={`$\\vb{v}_{${index + 1}}\\T$`} />
      </div>
      <div style={{ position: 'absolute', left: BW / 2, top: y0 - 4, transform: 'translate(-50%, -100%)', fontSize: 'var(--text-sm)', color: 'var(--ink)', pointerEvents: 'none' }}>
        <RichText text={`$\\vb{u}_{${index + 1}}$`} />
      </div>
    </div>
  );
}

const clampV = (x: number) => Math.max(-VMAX, Math.min(VMAX, x));

export default function RankOneMosaic({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [target, setTarget] = useState<Target>('cruz');
  const [us, setUs] = useState<number[][]>(INIT.us);
  const [vs, setVs] = useState<number[][]>(INIT.vs);
  const [active, setActive] = useState(0);
  const [ref, W] = useElementWidth<HTMLDivElement>(640);
  const narrow = W < 540;

  const A = TARGETS[target].A;
  const K = us.length;
  const Ahat = useMemo(() => sumOfOuters(us, vs, N, N), [us, vs]);
  const R = useMemo(() => subMat(A, Ahat), [A, Ahat]);
  const err = frob(R) / frob(A);
  const rankA = useMemo(() => numericalRank(svd(A).s, 1e-9), [A]);
  const layers = useMemo(() => us.map((u, k) => outer(u, vs[k])), [us, vs]);

  const setU = (i: number, x: number) => setUs((cur) => cur.map((u, k) => (k === active ? u.map((y, ii) => (ii === i ? x : y)) : u)));
  const setV = (j: number, x: number) => setVs((cur) => cur.map((v, k) => (k === active ? v.map((y, jj) => (jj === j ? x : y)) : v)));

  const others = (k: number) => sumOfOuters(us.filter((_, j) => j !== k), vs.filter((_, j) => j !== k), N, N);
  const fitActive = () => {
    const { u, v } = bestRankOne(subMat(A, others(active)), vs[active]);
    setUs((cur) => cur.map((x, k) => (k === active ? u : x)));
    setVs((cur) => cur.map((x, k) => (k === active ? v : x)));
  };
  const fitAll = () => {
    const nu: number[][] = [];
    const nv: number[][] = [];
    let Rk = A;
    for (let k = 0; k < K; k++) {
      const { u, v } = bestRankOne(Rk);
      nu.push(u);
      nv.push(v);
      Rk = subMat(Rk, outer(u, v));
    }
    setUs(nu);
    setVs(nv);
  };
  const addLayer = () => {
    if (K >= MAX_LAYERS) return;
    setUs((c) => [...c, zerosV()]);
    setVs((c) => [...c, zerosV()]);
    setActive(K);
  };
  const removeLayer = () => {
    if (K <= 1) return;
    setUs((c) => c.filter((_, k) => k !== active));
    setVs((c) => c.filter((_, k) => k !== active));
    setActive(Math.max(0, active - 1));
  };
  const clearLayer = () => {
    setUs((c) => c.map((x, k) => (k === active ? zerosV() : x)));
    setVs((c) => c.map((x, k) => (k === active ? zerosV() : x)));
  };
  const chooseTarget = (t: Target) => {
    setTarget(t);
    setUs([zerosV()]);
    setVs([zerosV()]);
    setActive(0);
  };
  const reset = () => {
    setTarget('cruz');
    setUs(INIT.us);
    setVs(INIT.vs);
    setActive(0);
  };

  const exact = err < 1e-9;
  const cellBig = narrow ? 28 : 32;
  const cellSmall = narrow ? 15 : 17;
  const cellThumb = narrow ? 7 : 9;

  let status;
  if (exact)
    status = (
      <Callout tone="good">
        <RichText text={`Reconstrucción exacta con ${K} capa${K > 1 ? 's' : ''}: $\\rank \\mat{A} \\le ${K}$.${K > rankA ? ` En realidad basta${rankA > 1 ? 'n' : ''} ${rankA}.` : ''}`} />
      </Callout>
    );
  else if (K < rankA)
    status = (
      <Callout tone="info">
        <RichText text={`$\\rank \\mat{A} = ${rankA}$: con ${K} capa${K > 1 ? 's' : ''} no se puede reconstruir exactamente, porque ${K > 1 ? `una suma de ${K} productos exteriores tiene` : 'un producto exterior tiene'} rango $\\le ${K}$.${target === 'valoraciones' && K >= 2 ? ' Pero mira el error: casi todo cabe en 2.' : ''}`} />
      </Callout>
    );
  else
    status = (
      <Callout tone="info">
        <RichText text={`Hay capas suficientes ($\\rank \\mat{A} = ${rankA}$), pero no están bien elegidas. Pulsa «Ajustar» o edita la capa activa mirando el residuo.`} />
      </Callout>
    );


  if (en) {
    if (exact)
      status = <Callout tone="good"><RichText text={`Exact reconstruction with ${K} layer${K > 1 ? 's' : ''}: $\\rank \\mat{A} \\le ${K}$.${K > rankA ? ` In fact ${rankA} suffice.` : ''}`} /></Callout>;
    else if (K < rankA)
      status = <Callout tone="info"><RichText text={`$\\rank \\mat{A} = ${rankA}$: ${K} layer${K > 1 ? 's' : ''} cannot reconstruct exactly, because ${K > 1 ? `a sum of ${K} outer products has` : 'an outer product has'} rank $\\le ${K}$.${target === 'valoraciones' && K >= 2 ? ' But look at the error: almost everything fits in 2.' : ''}`} /></Callout>;
    else
      status = <Callout tone="info"><RichText text={`There are enough layers ($\\rank \\mat{A} = ${rankA}$), but they are not well chosen. Press Fit or edit the active layer while watching the residual.`} /></Callout>;
  }

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag over the active layer's $\\vb{u}$ bars (left) and $\\vb{v}\\T$ bars (top). Fit calculates the best layer for what remains." : "Arrastra sobre las barras de $\\vb{u}$ (izquierda) y $\\vb{v}\\T$ (arriba) de la capa activa. «Ajustar» calcula la mejor capa para lo que falta."}
      onReset={reset}
      controls={
        <>
          <Select label={en ? "Target $\\mat{A}$" : "Objetivo $\\mat{A}$"} value={target} onChange={chooseTarget} options={(Object.keys(TARGETS) as Target[]).map((k) => ({ value: k, label: en ? ({ cruz: 'Cross', tablero: 'Checkerboard (±1)', valoraciones: 'Ratings (users × films)', triangulo: 'Triangle' } as const)[k] : TARGETS[k].name }))} />
          <Segmented label={en ? "Active layer" : "Capa activa"} value={String(active)} onChange={(v) => setActive(Number(v))} options={us.map((_, k) => ({ value: String(k), label: `$${k + 1}$` }))} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <Button onClick={fitActive} variant="primary">
              {en ? 'Fit this layer' : 'Ajustar esta capa'}
            </Button>
            <Button onClick={fitAll}>{en ? 'Fit all' : 'Ajustar todas'}</Button>
            <Button onClick={addLayer} disabled={K >= MAX_LAYERS}>
              {en ? 'Add layer' : 'Añadir capa'}
            </Button>
            <Button onClick={removeLayer} disabled={K <= 1}>
              {en ? 'Remove layer' : 'Quitar capa'}
            </Button>
            <Button onClick={clearLayer}>{en ? 'Set to zero' : 'Poner a cero'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="Error $\norm{\mat{A} - \hat{\mat{A}}}_F / \norm{\mat{A}}_F$" value={`${fmt(100 * err, 1)} %`} emphasis />
          <Readout label="$\rank \mat{A}$" value={String(rankA)} />
          <Readout label={en ? "Layers $k$ (so $\\rank \\hat{\\mat{A}} \\le k$)" : "Capas $k$ (así que $\\rank \\hat{\\mat{A}} \\le k$)"} value={String(K)} />
          <Readout label={en ? "Stored numbers $k(m + n)$" : "Números guardados $k(m + n)$"} value={(en ? `${K * 2 * N} of ${N * N}` : `${K * 2 * N} de ${N * N}`)} />
          {status}
        </>
      }
    >
      <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Legend
          items={[
            { label: (en ? 'positive' : 'positivo'), color: 'var(--div-pos)', kind: 'area' },
            { label: (en ? 'negative' : 'negativo'), color: 'var(--div-neg)', kind: 'area' },
            { label: (en ? 'entries of $\\vb{u}$ and $\\vb{v}$ of the active layer' : 'entradas de $\\vb{u}$ y $\\vb{v}$ de la capa activa'), color: 'var(--ink-2)', kind: 'area' },
          ]}
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: narrow ? 14 : 22, alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
              <RichText text={(en ? `Sum of layers $\\hat{\\mat{A}} = \\sum_{k} \\vb{u}_k\\vb{v}_k\\T$ (editing layer ${active + 1})` : `Suma de las capas $\\hat{\\mat{A}} = \\sum_{k} \\vb{u}_k\\vb{v}_k\\T$ (editas la capa ${active + 1})`)} />
            </div>
            <Editor locale={locale} M={Ahat} u={us[active]} v={vs[active]} cell={cellBig} onU={setU} onV={setV} index={active} />
          </div>
          <div style={{ display: 'flex', flexDirection: narrow ? 'row' : 'column', gap: 14, flexWrap: 'wrap' }}>
            <SmallHeat M={A} title={en ? "Target $\\mat{A}$" : "Objetivo $\\mat{A}$"} cell={cellSmall} />
            <SmallHeat M={R} title={en ? "Residual $\\mat{A} - \\hat{\\mat{A}}$" : "Residuo $\\mat{A} - \\hat{\\mat{A}}$"} cell={cellSmall} />
          </div>
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginBottom: 4 }}>
            <RichText text={en ? "Layers (click one to edit it):" : "Las capas (pulsa una para editarla):"} />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
            {layers.map((L, k) => (
              <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {k > 0 && <span style={{ color: 'var(--ink-2)', fontSize: 16 }}>+</span>}
                <button
                  type="button"
                  onClick={() => setActive(k)}
                  aria-pressed={k === active}
                  aria-label={(en ? `Layer ${k + 1}` : `Capa ${k + 1}`)}
                  style={{ padding: 2, border: 0, borderRadius: 4, background: 'transparent', cursor: 'pointer', lineHeight: 0 }}
                >
                  <svg width={N * cellThumb + 2} height={N * cellThumb + 2} viewBox={`-1 -1 ${N * cellThumb + 2} ${N * cellThumb + 2}`}>
                    <Heat M={L} cell={cellThumb} outline={k === active ? 'var(--ink)' : undefined} />
                  </svg>
                </button>
              </div>
            ))}
            <span style={{ color: 'var(--ink-2)', fontSize: 16 }}>=</span>
            <svg width={N * cellThumb + 2} height={N * cellThumb + 2} viewBox={`-1 -1 ${N * cellThumb + 2} ${N * cellThumb + 2}`} role="img" aria-label={en ? "Sum of layers" : "Suma de las capas"}>
              <Heat M={Ahat} cell={cellThumb} />
            </svg>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginLeft: 4 }}>
              <RichText text="$\hat{\mat{A}}$" />
            </span>
          </div>
        </div>
      </div>
    </Widget>
  );
}

