import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, LineChart, RichText, useWidth, useNarrow, num } from '@/widgets/kit';
import { avgBlocks, bfsPos, inorderPos, px, vebPos } from './lib';

/*
  Interactivo 4 de m08-l08: la disposición de van Emde Boas.
  Un árbol perfecto de 5 niveles se guarda en un array con tres ordenes distintos. Los nodos conservan su número de
  montículo (1..31); el array de abajo muestra qué nodo hay en cada posición y los bloques de B celdas se colorean.
  Una ruta raíz-hoja toca tantos bloques como colores distintos atraviesa. Abajo, el coste medio en un árbol de 12 niveles.
*/

type Layout = 'bfs' | 'inorder' | 'veb';
const H = 5;
const NLEAVES = 2 ** (H - 1);
const PALETTE = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-4)', 'var(--viz-5)'];
const PER_ROW = 16;

const posOf = (layout: Layout, idx: number, d: number) => (layout === 'bfs' ? bfsPos(idx, d) : layout === 'inorder' ? inorderPos(H, idx, d) : vebPos(H, idx, d));
const heapNo = (idx: number, d: number) => 2 ** d + idx;

export default function VebLayout({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [layout, setLayout] = useState<Layout>('veb');
  const [B, setB] = useState(3);
  const [leaf, setLeaf] = useState(5);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  // contenido del array: en cada posición, qué nodo (d, idx) hay
  const arr = useMemo(() => {
    const a: { d: number; idx: number }[] = new Array(2 ** H - 1);
    for (let d = 0; d < H; d++) for (let idx = 0; idx < 2 ** d; idx++) a[posOf(layout, idx, d)] = { d, idx };
    return a;
  }, [layout]);

  const blocks = (pos: number) => Math.floor(pos / B);
  const path = useMemo(() => Array.from({ length: H }, (_, d) => ({ d, idx: Math.floor(leaf / 2 ** (H - 1 - d)) })), [leaf]);
  const pathBlocks = useMemo(() => new Set(path.map((p) => Math.floor(posOf(layout, p.idx, p.d) / B))), [path, layout, B]);
  const avg = useMemo(() => avgBlocks(H, B), [B]);
  const avgNow = layout === 'bfs' ? avg.bfs : layout === 'inorder' ? avg.inorder : avg.veb;

  const big = useMemo(() => {
    const bfs: [number, number][] = [];
    const ino: [number, number][] = [];
    const veb: [number, number][] = [];
    const ideal: [number, number][] = [];
    for (let b = 1; b <= 7; b++) {
      const r = avgBlocks(12, 2 ** b);
      bfs.push([b, r.bfs]);
      ino.push([b, r.inorder]);
      veb.push([b, r.veb]);
      ideal.push([b, Math.log(2 ** 12) / Math.log(2 ** b + 1)]);
    }
    return { bfs, ino, veb, ideal };
  }, []);

  // ---------- geometría ----------
  const m = { l: 14, r: 14 };
  const plotW = w - m.l - m.r;
  const R = narrow ? 9 : 11;
  const dy = narrow ? 34 : 40;
  // en móvil el título ocupa casi todo el ancho y pisaría la raíz: se baja el árbol
  const topT = narrow ? 36 : 24;
  const treeBottom = topT + (H - 1) * dy + R + 6;
  const cw = Math.min(40, plotW / PER_ROW);
  const rowH = narrow ? 26 : 30;
  const arrTop = treeBottom + 24;
  const Hsvg = arrTop + 2 * (rowH + 14) + 4;

  const nodeXY = (idx: number, d: number) => ({ x: px(m.l + ((idx + 0.5) / 2 ** d) * plotW), y: px(topT + d * dy) });
  const cellXY = (i: number) => {
    const row = Math.floor(i / PER_ROW);
    const col = i % PER_ROW;
    const rowW = cw * PER_ROW;
    return { x: px(m.l + (plotW - rowW) / 2 + col * cw), y: px(arrTop + row * (rowH + 14)) };
  };
  const fillOf = (b: number) => `color-mix(in srgb, ${PALETTE[b % PALETTE.length]} 38%, var(--viz-surface))`;
  const onPath = (idx: number, d: number) => path[d].idx === idx;
  const nBlocks = Math.ceil((2 ** H - 1) / B);
  const idealBlocks = Math.max(1, Math.ceil(Math.log(2 ** H) / Math.log(B + 1)));

  const names: Record<Layout, string> = { bfs: en ? 'in level order (like a heap)' : 'por niveles (como un montículo)', inorder: en ? 'in order' : 'en orden simétrico', veb: en ? 'in van Emde Boas order' : 'de van Emde Boas' };
  const note =
    layout === 'veb'
      ? en ? 'The tree is split halfway up: first the top two levels, then each entire, contiguous three-level subtree below, each split again in the same way. At some recursion level the pieces fit in a block, whatever B is.' : 'El árbol se corta a media altura: primero la parte alta (2 niveles), luego cada subárbol de abajo (3 niveles) entero y contiguo, y cada uno se vuelve a cortar igual. En algún nivel de la recursión los trozos caben en un bloque, sea cual sea B.'
      : layout === 'bfs'
        ? en ? 'In level order, the top levels fit together in the first block, but each lower node is far from its children, so almost every step touches a new block.' : 'Por niveles, los primeros niveles caben juntos en el primer bloque, pero cada nodo de los niveles bajos está lejos de sus hijos y casi cada paso es un bloque nuevo.'
        : en ? 'In-order puts the root in the middle and each subtree in a contiguous range, but a node and its child share a block only when the range is short, near the leaves.' : 'En orden simétrico, la raíz queda en el centro y cada subárbol ocupa un tramo contiguo, pero un nodo y su hijo solo comparten bloque cuando el tramo es corto: cerca de las hojas.';

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setLayout('veb');
        setB(3);
        setLeaf(5);
      }}
      hint={en ? "Choose a leaf (using the control or by clicking it) and change the block size B. The van Emde Boas layout does not know B, yet performs well for all block sizes." : "Elige una hoja (con el control o haciendo clic en ella) y cambia el tamaño de bloque B. La disposición de van Emde Boas no conoce B y, aun así, se porta bien con todos."}
      controls={
        <>
          <Segmented<Layout>
            label={en ? "Array layout" : "Disposición en el array"}
            value={layout}
            onChange={setLayout}
            options={[
              { value: 'bfs', label: en ? 'Level order' : 'Niveles' },
              { value: 'inorder', label: en ? 'In-order' : 'Simétrica' },
              { value: 'veb', label: 'vEB' },
            ]}
          />
          <Slider label={en ? "Block size $B$ (cells)" : "Tamaño de bloque $B$ (celdas)"} value={B} min={2} max={8} step={1} onChange={setB} format={(v) => String(v)} color="var(--viz-2)" />
          <Slider label={en ? "Selected leaf" : "Hoja elegida"} value={leaf + 1} min={1} max={NLEAVES} step={1} onChange={(v) => setLeaf(v - 1)} format={(v) => String(v)} color="var(--viz-1)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Blocks touched by this path" : "Bloques que toca esta ruta"} value={String(pathBlocks.size)} color="var(--viz-1)" emphasis />
          <Readout label={en ? `Mean over ${NLEAVES} leaves` : `Media sobre las ${NLEAVES} hojas`} value={num(avgNow, 2)} color="var(--viz-3)" />
          <Readout label={en ? "Mean: level order, in-order, vEB" : "Media: niveles, simétrica, vEB"} value={`${num(avg.bfs, 2)} / ${num(avg.inorder, 2)} / ${num(avg.veb, 2)}`} />
          <Readout label={en ? "Lower bound (worst path) $\\lceil\\log_{B+1}(n+1)\\rceil$" : "Cota inferior (peor ruta) $\\lceil\\log_{B+1}(n+1)\\rceil$"} value={String(idealBlocks)} />
          <Readout label={en ? "Array blocks" : "Bloques del array"} value={String(nBlocks)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={Hsvg} role="img" aria-label={en ? `Perfect ${H}-level tree stored ${names[layout]}, with colored blocks` : `Árbol perfecto de ${H} niveles guardado ${names[layout]}, con los bloques coloreados`} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={m.l} y={14} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'Tree (each node shows its heap number)' : 'Árbol (cada nodo lleva su número de montículo)'}
          </text>
          {path.slice(1).map((p) => {
            const a = nodeXY(Math.floor(p.idx / 2), p.d - 1);
            const b = nodeXY(p.idx, p.d);
            return <line key={`pp${p.d}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--viz-1)" strokeWidth={9} strokeLinecap="round" opacity={0.18} />;
          })}
          {Array.from({ length: 2 ** H - 2 }, (_, k) => k + 1).map((hn) => {
            const d = Math.floor(Math.log2(hn + 1));
            const idx = hn + 1 - 2 ** d;
            const a = nodeXY(Math.floor(idx / 2), d - 1);
            const b = nodeXY(idx, d);
            return <line key={`e${hn}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--ink-3)" strokeWidth={1.3} opacity={0.7} />;
          })}
          {Array.from({ length: H }, (_, d) =>
            Array.from({ length: 2 ** d }, (_, idx) => {
              const { x, y } = nodeXY(idx, d);
              const b = blocks(posOf(layout, idx, d));
              const hot = onPath(idx, d);
              const isLeaf = d === H - 1;
              return (
                <g key={`n${d}-${idx}`} onClick={isLeaf ? () => setLeaf(idx) : undefined} style={{ cursor: isLeaf ? 'pointer' : 'default' }}>
                  <circle cx={x} cy={y} r={R} fill={fillOf(b)} stroke={hot ? 'var(--viz-1)' : 'var(--ink-3)'} strokeWidth={hot ? 3 : 1.2} />
                  <text x={x} y={y} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: narrow ? 8 : 9.5, fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}>
                    {heapNo(idx, d)}
                  </text>
                </g>
              );
            }),
          )}
          <text x={m.l} y={px(arrTop - 8)} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? `Array ${names[layout]}, in blocks of ${B}` : `Array ${names[layout]}, en bloques de ${B}`}
          </text>
          {arr.map((nd, i) => {
            const { x, y } = cellXY(i);
            const b = blocks(i);
            const hot = onPath(nd.idx, nd.d);
            const first = i % B === 0;
            return (
              <g key={`c${i}`}>
                <rect x={px(x + 0.5)} y={y} width={px(cw - 1)} height={rowH} rx={3} fill={fillOf(b)} stroke={hot ? 'var(--viz-1)' : 'var(--viz-grid)'} strokeWidth={hot ? 2.5 : 1} />
                {first && <line x1={px(x + 0.5)} x2={px(x + 0.5)} y1={y - 4} y2={y + rowH + 4} stroke="var(--ink)" strokeWidth={1.6} />}
                <text x={px(x + cw / 2)} y={y + rowH / 2} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: narrow ? 8.5 : 10, fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}>
                  {heapNo(nd.idx, nd.d)}
                </text>
                <text x={px(x + cw / 2)} y={y + rowH + 11} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 8, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' }}>
                  {i}
                </text>
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? 'path from root to selected leaf' : 'ruta raíz a la hoja elegida', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'one color per block of $B$ cells' : 'un color por bloque de $B$ celdas', color: 'var(--viz-3)', kind: 'area' },
          ]}
        />
        <div style={{ marginTop: '0.4rem', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={note} />
        </div>
        <div style={{ marginTop: '0.8rem', font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
          <RichText text={en ? "Blocks per search in a 12-level tree (4095 nodes) versus $b = \\log_2 B$" : "Bloques por búsqueda en un árbol de 12 niveles (4095 nodos) frente a $b = \\log_2 B$"} />
        </div>
        <LineChart
          height={narrow ? 200 : 220}
          x={{ label: 'b = log₂ B', domain: [1, 7], ticks: 6, format: (v) => String(Math.round(v)) }}
          y={{ label: en ? 'blocks' : 'bloques', format: (v) => num(v, 0) }}
          marker={Math.log2(B)}
          series={[
            { name: en ? 'level order' : 'por niveles', points: big.bfs, color: 'var(--viz-4)' },
            { name: en ? 'in-order' : 'simétrica', points: big.ino, color: 'var(--viz-2)' },
            { name: 'van Emde Boas', points: big.veb, color: 'var(--viz-7)' },
            { name: en ? 'lower bound $\\log_{B+1}(n+1)$' : 'cota inferior $\\log_{B+1}(n+1)$', points: big.ideal, color: 'var(--ink-2)', dashed: true },
          ]}
        />
      </div>
    </Widget>
  );
}
