import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Segmented, Select, Toggle, Button, ControlGroup, Readout, Callout, RichText } from '@/widgets/kit';
import { r2, useElementWidth } from './lib';

/** logits de 4 ejemplos sobre 6 clases */
const X = [
  [2.1, 0.3, -1.0, 4.2, 0.0, 1.5],
  [0.5, 3.3, 1.2, -0.4, 2.8, 0.1],
  [-1.2, 0.8, 0.6, 1.9, -0.3, 5.0],
  [1.4, 1.4, 2.2, 0.7, 3.6, -2.0],
];
const R = 4;
const C = 6;

type Axis = '1' | '0';
const PICK_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-7)', 'var(--viz-4)'];

const argsortDesc = (row: number[]) => row.map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((p) => p[1]);

const PRESETS: Record<string, { label: string; axis: Axis; idx: number[][] }> = {
  labels: { label: 'Etiquetas: logit de la clase correcta', axis: '1', idx: [[3], [1], [5], [2]] },
  top2: { label: 'Top-2 de cada fila (argsort)', axis: '1', idx: X.map((r) => argsortDesc(r).slice(0, 2)) },
  rep: { label: 'Índices repetidos en una fila', axis: '1', idx: [[0, 0, 3], [1, 4, 1], [5, 5, 5], [2, 4, 2]] },
  cols: { label: 'dim = 0: mejor ejemplo de cada clase', axis: '0', idx: [X[0].map((_, j) => argsortDesc(X.map((r) => r[j]))[0])] },
};

const mono = 'var(--font-mono)';
const fmt = (x: number) => (Math.abs(x) < 1e-9 ? '0.0' : x.toFixed(1).replace('-', '−'));

interface Hover {
  i: number;
  j: number;
}

/**
 * Interactivo 4 de m00-l06: gather por filas y su adjunto, scatter-add.
 * out[i, j] = x[i, idx[i, j]] (dim = 1) o x[idx[i, j], j] (dim = 0): el índice tiene la forma de la salida, como en
 * np.take_along_axis y torch.gather. Con «backward» se ve que el gradiente respecto a x es un scatter-add de g sobre
 * las mismas posiciones, que acumula cuando un índice se repite.
 */
export default function GatherLens({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [preset, setPreset] = useState('top2');
  const [axis, setAxis] = useState<Axis>('1');
  const [idx, setIdx] = useState<number[][]>(PRESETS.top2.idx);
  const [backward, setBackward] = useState(false);
  const [hover, setHover] = useState<Hover | null>(null);
  const [ref, W] = useElementWidth<HTMLDivElement>(620);

  const oR = idx.length;
  const oC = idx[0].length;
  const out = idx.map((row, i) => row.map((v, j) => (axis === '1' ? X[i][v] : X[v][j])));
  const srcOf = (i: number, j: number): [number, number] => (axis === '1' ? [i, idx[i][j]] : [idx[i][j], j]);
  /** color de la «elección»: la columna j de idx (dim = 1) o su fila i (dim = 0) */
  const pickOf = (i: number, j: number) => (axis === '1' ? j : i);

  const hits = useMemo(() => {
    const m = X.map((r) => r.map(() => [] as number[]));
    idx.forEach((row, i) => row.forEach((_, j) => {
      const [a, b] = axis === '1' ? [i, idx[i][j]] : [idx[i][j], j];
      m[a][b].push(pickOf(i, j));
    }));
    return m;
  }, [idx, axis]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (p: string) => {
    setPreset(p);
    if (p === 'custom') return;
    setAxis(PRESETS[p].axis);
    setIdx(PRESETS[p].idx.map((r) => [...r]));
    setHover(null);
  };
  const setAxisReset = (a: Axis) => {
    setAxis(a);
    setPreset('custom');
    setHover(null);
    setIdx(a === '1' ? [[0], [0], [0], [0]] : [[0, 0, 0, 0, 0, 0]]);
  };
  const cycle = (i: number, j: number) => {
    setIdx(idx.map((row, a) => row.map((v, b) => (a === i && b === j ? (v + 1) % (axis === '1' ? C : R) : v))));
    setPreset('custom');
  };
  const grow = (d: number) => {
    setPreset('custom');
    setHover(null);
    if (axis === '1') setIdx(idx.map((row) => (d > 0 ? [...row, (row[row.length - 1] + 1) % C] : row.slice(0, -1))));
    else setIdx(d > 0 ? [...idx, idx[idx.length - 1].map((v) => (v + 1) % R)] : idx.slice(0, -1));
  };
  const canGrow = axis === '1' ? oC < 4 : oR < 3;
  const canShrink = axis === '1' ? oC > 1 : oR > 1;

  /* ------------------------------ geometría ------------------------------ */
  const wide = W >= 560;
  const gapM = wide ? 30 : 18;
  const lab = 16; // espacio para índices de fila
  const cs = wide
    ? Math.max(24, Math.min(40, Math.floor((W - lab - 2 * gapM - 8) / (C + oC + oC))))
    : Math.max(22, Math.min(44, Math.floor((W - lab - 8) / C)));
  const csSmall = wide ? cs : Math.max(22, Math.min(cs, Math.floor((W - gapM) / (2 * Math.max(oC, 1)))));
  const fs = cs >= 34 ? 11.5 : cs >= 28 ? 10.5 : 9.5;

  type Block = { x: number; y: number; c: number };
  let bx: Block, bi: Block, bo: Block;
  const top = 34;
  if (wide) {
    const totalW = lab + C * cs + gapM + oC * cs + gapM + oC * cs;
    const x0 = Math.max(0, (W - totalW) / 2);
    bx = { x: x0 + lab, y: top, c: cs };
    bi = { x: bx.x + C * cs + gapM, y: top, c: cs };
    bo = { x: bi.x + oC * cs + gapM, y: top, c: cs };
  } else {
    const x0 = Math.max(0, (W - lab - C * cs) / 2);
    bx = { x: x0 + lab, y: top, c: cs };
    const y2 = top + R * cs + 44;
    const pairW = 2 * oC * csSmall + gapM;
    const px = (W - pairW) / 2;
    bi = { x: px, y: y2, c: csSmall };
    bo = { x: px + oC * csSmall + gapM, y: y2, c: csSmall };
  }
  const fwdBottom = Math.max(bx.y + R * cs, bi.y + oR * bi.c, bo.y + oR * bo.c);
  const backTop = fwdBottom + 66;
  // backward: g (forma de out) y grad_x (forma de x)
  let bg: Block = { x: 0, y: 0, c: cs };
  let bgx: Block = { x: 0, y: 0, c: cs };
  if (wide) {
    const totalW = oC * cs + gapM + lab + C * cs;
    const x0 = Math.max(0, (W - totalW) / 2);
    bg = { x: x0, y: backTop, c: cs };
    bgx = { x: x0 + oC * cs + gapM + lab, y: backTop, c: cs };
  } else {
    bg = { x: (W - oC * csSmall) / 2, y: backTop, c: csSmall };
    bgx = { x: Math.max(0, (W - lab - C * cs) / 2) + lab, y: backTop + oR * csSmall + 40, c: cs };
  }
  const svgH = backward ? Math.max(bg.y + oR * bg.c, bgx.y + R * bgx.c) + 12 : fwdBottom + 10;

  const hSrc = hover ? srcOf(hover.i, hover.j) : null;
  const gradX = X.map((r, a) => r.map((_, b) => hits[a][b].length));

  const cell = (key: string, b: Block, i: number, j: number, text: string, opts: { fill?: string; hl?: boolean; dim?: boolean; badge?: string; onClick?: () => void; onEnter?: () => void }) => (
    <g key={key} onClick={opts.onClick} onMouseEnter={opts.onEnter} onTouchStart={opts.onEnter} onMouseLeave={() => opts.onEnter && setHover(null)} style={{ cursor: opts.onClick || opts.onEnter ? 'pointer' : undefined }}>
      <rect
        x={r2(b.x + j * b.c + 1)}
        y={r2(b.y + i * b.c + 1)}
        width={r2(b.c - 2)}
        height={r2(b.c - 2)}
        rx={3}
        fill={opts.fill ? `color-mix(in srgb, ${opts.fill} 28%, var(--viz-surface))` : 'var(--surface-2)'}
        stroke={opts.hl ? 'var(--ink)' : opts.fill ?? 'var(--line)'}
        strokeWidth={opts.hl ? 2.6 : opts.fill ? 1.6 : 1}
      />
      <text x={r2(b.x + j * b.c + b.c / 2)} y={r2(b.y + i * b.c + b.c / 2 + fs * 0.36)} textAnchor="middle" fontFamily={mono} fontSize={b.c < 26 ? 9 : fs} fill={opts.dim ? 'var(--ink-3)' : 'var(--ink)'} fontWeight={opts.fill ? 650 : 400} style={{ pointerEvents: 'none' }}>
        {text}
      </text>
      {opts.badge && (
        <text x={r2(b.x + (j + 1) * b.c - 3)} y={r2(b.y + i * b.c + 9)} textAnchor="end" fontSize={7.5} fontFamily={mono} fontWeight={700} fill="var(--ink-2)" style={{ pointerEvents: 'none' }}>
          {opts.badge}
        </text>
      )}
    </g>
  );

  const title = (key: string, b: Block, text: string, ncols: number, color = 'var(--ink-2)') => (
    <text key={key} x={r2(b.x + (ncols * b.c) / 2)} y={r2(b.y - 18)} textAnchor="middle" fontSize={11} fill={color} fontWeight={600} fontFamily={mono}>
      {text}
    </text>
  );
  const rowNums = (key: string, b: Block, n: number) =>
    Array.from({ length: n }, (_, i) => (
      <text key={`${key}${i}`} x={r2(b.x - 5)} y={r2(b.y + i * b.c + b.c / 2 + 3.5)} textAnchor="end" fontSize={9} fontFamily={mono} fill="var(--ink-3)">
        {i}
      </text>
    ));
  const colNums = (key: string, b: Block, n: number) =>
    Array.from({ length: n }, (_, j) => (
      <text key={`${key}${j}`} x={r2(b.x + j * b.c + b.c / 2)} y={r2(b.y - 4)} textAnchor="middle" fontSize={9} fontFamily={mono} fill="var(--ink-3)">
        {j}
      </text>
    ));

  const nodes: ReactNode[] = [];
  nodes.push(title('tx', bx, `x  (${R}, ${C})`, C));
  nodes.push(...rowNums('rx', bx, R), ...colNums('cx', bx, C));
  X.forEach((row, i) =>
    row.forEach((v, j) => {
      const h = hits[i][j];
      nodes.push(cell(`x${i}-${j}`, bx, i, j, fmt(v), { fill: h.length ? PICK_COLORS[h[0] % 4] : undefined, hl: !!hSrc && hSrc[0] === i && hSrc[1] === j, dim: !h.length, badge: h.length > 1 ? `×${h.length}` : undefined }));
    }),
  );
  nodes.push(title('ti', bi, `idx  (${oR}, ${oC})`, oC));
  idx.forEach((row, i) => row.forEach((v, j) => nodes.push(cell(`i${i}-${j}`, bi, i, j, String(v), { fill: PICK_COLORS[pickOf(i, j) % 4], hl: hover?.i === i && hover?.j === j, onClick: () => cycle(i, j) }))));
  nodes.push(title('to', bo, `out  (${oR}, ${oC})`, oC, 'var(--ink)'));
  out.forEach((row, i) => row.forEach((v, j) => nodes.push(cell(`o${i}-${j}`, bo, i, j, fmt(v), { fill: PICK_COLORS[pickOf(i, j) % 4], hl: hover?.i === i && hover?.j === j, onEnter: () => setHover({ i, j }) }))));

  if (backward) {
    nodes.push(<line key="sepb" x1={0} x2={W} y1={r2(backTop - 56)} y2={r2(backTop - 56)} stroke="var(--line)" />);
    nodes.push(
      <text key="bt" x={2} y={r2(backTop - 38)} fontSize={11.5} fontWeight={650} fill="var(--viz-5)">
        {""}{tr("backward: grad_x = scatter-add de g")}{"\n      "}</text>,
    );
    nodes.push(title('tg', bg, `g = ∂L/∂out`, oC));
    out.forEach((row, i) => row.forEach((_, j) => nodes.push(cell(`g${i}-${j}`, bg, i, j, '1', { fill: PICK_COLORS[pickOf(i, j) % 4], hl: hover?.i === i && hover?.j === j, onEnter: () => setHover({ i, j }) }))));
    nodes.push(title('tgx', bgx, `grad_x  (${R}, ${C})`, C, 'var(--viz-5)'));
    nodes.push(...rowNums('rgx', bgx, R), ...colNums('cgx', bgx, C));
    gradX.forEach((row, i) =>
      row.forEach((v, j) =>
        nodes.push(cell(`gx${i}-${j}`, bgx, i, j, String(v), { fill: v > 1 ? 'var(--viz-5)' : v === 1 ? PICK_COLORS[hits[i][j][0] % 4] : undefined, hl: !!hSrc && hSrc[0] === i && hSrc[1] === j, dim: v === 0 })),
      ),
    );
  }

  /* ------------------------------ lecturas ------------------------------ */
  const formula = axis === '1' ? 'out[i, j] = x[i, idx[i, j]]' : 'out[i, j] = x[idx[i, j], j]';
  let hoverText = tr("Pasa el puntero (o toca) una celda de out.");
  if (hover) {
    const [a, b] = srcOf(hover.i, hover.j);
    hoverText = axis === '1' ? `out[${hover.i}, ${hover.j}] = x[${hover.i}, idx[${hover.i}, ${hover.j}]] = x[${a}, ${b}] = ${fmt(X[a][b])}` : `out[${hover.i}, ${hover.j}] = x[idx[${hover.i}, ${hover.j}], ${hover.j}] = x[${a}, ${b}] = ${fmt(X[a][b])}`;
  }
  const repeated = gradX.some((r) => r.some((v) => v > 1));

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Pulsa una celda de idx para cambiar su valor. Activa el backward y busca qué pasa cuando un índice se repite.")}
      onReset={() => {
        choose('top2');
        setBackward(false);
      }}
      controls={
        <>
          <ControlGroup title={tr("Índices")}>
            <Select label={tr("Ejemplo")} value={preset} onChange={choose} options={[...Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: tr(v.label) })), { value: 'custom', label: tr("Personalizado") }]} />
            <Segmented label={tr("Eje (`dim`)")} value={axis} onChange={setAxisReset} options={[{ value: '1', label: 'dim = 1' }, { value: '0', label: 'dim = 0' }]} />
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <Button onClick={() => grow(1)} disabled={!canGrow}>
                {axis === '1' ? tr("Más columnas") : tr("Más filas")}
              </Button>
              <Button onClick={() => grow(-1)} disabled={!canShrink}>
                {axis === '1' ? tr("Menos columnas") : tr("Menos filas")}
              </Button>
            </div>
          </ControlGroup>
          <ControlGroup title={tr("Gradiente")}>
            <Toggle label={tr("Ver el backward ($g$ = unos)")} checked={backward} onChange={setBackward} color="var(--viz-5)" />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Regla")} value={formula} emphasis />
          <Readout label="NumPy" value={axis === '1' ? 'np.take_along_axis(x, idx, axis=1)' : 'np.take_along_axis(x, idx, axis=0)'} />
          <Readout label={tr("Con índices")} value={axis === '1' ? 'x[np.arange(4)[:, None], idx]' : 'x[idx, np.arange(6)]'} />
          <Readout label="PyTorch" value={`torch.gather(x, ${axis}, idx)`} />
          <Readout label={tr("En cambio, `np.take` daría")} value={axis === '1' ? `${en ? "shape" : "forma"} (4, ${oR}, ${oC})` : `${en ? "shape" : "forma"} (${oR}, ${oC}, 6)`} />
          {backward &&
            (repeated ? (
              <Callout tone="warn">
                <RichText text={tr("Un índice repetido recibe la suma de sus gradientes: el backward de gather es `np.add.at(grad_x, …, g)`, no una asignación.")} />
              </Callout>
            ) : (
              <Callout tone="info">
                <RichText text={tr("Sin repetidos, cada posición elegida recibe un 1 y el resto 0. Repite un índice en una fila.")} />
              </Callout>
            ))}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={r2(svgH)} role="img" aria-label={tr("Gather por filas y su backward")} style={{ display: 'block', overflow: 'visible' }}>
          {nodes}
        </svg>
        <div style={{ textAlign: 'center', fontFamily: mono, fontSize: '0.78rem', color: 'var(--ink-2)', minHeight: '1.3em', padding: '0.5rem 0 0.1rem', overflowX: 'auto', whiteSpace: 'nowrap' }}>{hoverText}</div>
      </div>
    </Widget>
  );
}
