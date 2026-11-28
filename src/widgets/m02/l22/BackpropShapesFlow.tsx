import { useState, type ReactNode } from 'react';
import { Widget, Slider, Toggle, ControlGroup, Readout, Callout, Player, useStepper, RichText, Tex } from '@/widgets/kit';
import { fmtCount, intFmt, r2 } from './lib';

/*
  Interactivo 4 de m02-l22: formas que fluyen hacia atrás.
  Grafo de un MLP de dos capas por lotes. La animación recorre el forward y después el backward; en cada paso muestra
  la regla VJP aplicada, las formas con números y un esquema del producto de matrices. Las formas siempre cuadran.
*/

type NodeId = 'X' | 'W1' | 'b1' | 'Z1' | 'A1' | 'W2' | 'b2' | 'Z2' | 'Y' | 'L';
type GradId = 'gX' | 'gW1' | 'gb1' | 'gZ1' | 'gA1' | 'gW2' | 'gb2' | 'gZ2' | 'gL';

interface Dims {
  B: number;
  D: number;
  H: number;
  K: number;
}

interface Step {
  phase: 'inicio' | 'forward' | 'backward';
  tex: string;
  note: string;
  /** nodos que intervienen (se resaltan) */
  uses: (NodeId | GradId)[];
  /** nodo o gradiente que se produce */
  makes?: NodeId | GradId;
  /** producto de matrices (filas, interior, columnas) y nombres de los factores */
  mm?: (d: Dims) => { r: number; k: number; c: number; a: string; b: string; out: string };
  /** forma del resultado y forma con la que debe coincidir */
  check?: (d: Dims) => { got: string; want: string; of: string };
}

const sh = (...xs: number[]) => xs.join(' × ');

const STEPS: Step[] = [
  { phase: 'inicio', tex: String.raw`\mat{X}\in\R^{B\times D},\ \mat{W}_1\in\R^{D\times H},\ \mat{W}_2\in\R^{H\times K}`, note: 'Las formas de todos los nodos están fijadas por $B$, $D$, $H$ y $K$. Pulsa reproducir.', uses: [] },
  { phase: 'forward', tex: String.raw`\mat{Z}_1 = \mat{X}\mat{W}_1 + \vb{1}\vb{b}_1\T`, note: 'El sesgo $\\vb{b}_1$, de forma $(H)$, se copia en las $B$ filas por broadcasting.', uses: ['X', 'W1', 'b1'], makes: 'Z1', mm: (d) => ({ r: d.B, k: d.D, c: d.H, a: 'X', b: 'W₁', out: 'Z₁' }) },
  { phase: 'forward', tex: String.raw`\mat{A}_1 = \relu(\mat{Z}_1)`, note: 'Elemento a elemento: la forma no cambia. Para el backward basta guardar la máscara $\\ind[\\mat{Z}_1 > 0]$.', uses: ['Z1'], makes: 'A1' },
  { phase: 'forward', tex: String.raw`\mat{Z}_2 = \mat{A}_1\mat{W}_2 + \vb{1}\vb{b}_2\T`, note: 'Segunda capa lineal: los logits, una fila por ejemplo.', uses: ['A1', 'W2', 'b2'], makes: 'Z2', mm: (d) => ({ r: d.B, k: d.H, c: d.K, a: 'A₁', b: 'W₂', out: 'Z₂' }) },
  { phase: 'forward', tex: String.raw`L = -\tfrac{1}{B}\textstyle\sum_i \log \softmax(\vb{z}_i)_{y_i}`, note: 'Softmax por filas y entropía cruzada media: un escalar. Se guarda $\\mat{P} = \\softmax(\\mat{Z}_2)$.', uses: ['Z2', 'Y'], makes: 'L' },
  { phase: 'backward', tex: String.raw`\grad_{\mat{Z}_2} L = \tfrac{1}{B}(\mat{P} - \mat{Y})`, note: 'El VJP fusionado de softmax con entropía cruzada: sin jacobianos de $K\\times K$.', uses: ['gL', 'Z2', 'Y'], makes: 'gZ2', check: (d) => ({ got: sh(d.B, d.K), want: sh(d.B, d.K), of: '\\mat{Z}_2' }) },
  { phase: 'backward', tex: String.raw`\grad_{\mat{W}_2} L = \mat{A}_1\T\,\grad_{\mat{Z}_2} L`, note: 'Capa lineal, gradiente de los pesos: la entrada traspuesta por el gradiente de la salida. El índice $B$ se contrae: suma sobre el lote.', uses: ['A1', 'gZ2'], makes: 'gW2', mm: (d) => ({ r: d.H, k: d.B, c: d.K, a: 'A₁ᵀ', b: '∇Z₂', out: '∇W₂' }), check: (d) => ({ got: sh(d.H, d.K), want: sh(d.H, d.K), of: '\\mat{W}_2' }) },
  { phase: 'backward', tex: String.raw`\grad_{\vb{b}_2} L = (\grad_{\mat{Z}_2} L)\T\vb{1}`, note: 'El broadcasting del forward se convierte en una suma sobre el lote.', uses: ['gZ2'], makes: 'gb2', check: (d) => ({ got: `${d.K}`, want: `${d.K}`, of: '\\vb{b}_2' }) },
  { phase: 'backward', tex: String.raw`\grad_{\mat{A}_1} L = \grad_{\mat{Z}_2} L\;\mat{W}_2\T`, note: 'Capa lineal, gradiente de la entrada: se contrae el índice $K$.', uses: ['gZ2', 'W2'], makes: 'gA1', mm: (d) => ({ r: d.B, k: d.K, c: d.H, a: '∇Z₂', b: 'W₂ᵀ', out: '∇A₁' }), check: (d) => ({ got: sh(d.B, d.H), want: sh(d.B, d.H), of: '\\mat{A}_1' }) },
  { phase: 'backward', tex: String.raw`\grad_{\mat{Z}_1} L = \grad_{\mat{A}_1} L \odot \ind[\mat{Z}_1 > 0]`, note: 'Jacobiano diagonal: el VJP es un producto elemento a elemento con la máscara.', uses: ['gA1', 'Z1'], makes: 'gZ1', check: (d) => ({ got: sh(d.B, d.H), want: sh(d.B, d.H), of: '\\mat{Z}_1' }) },
  { phase: 'backward', tex: String.raw`\grad_{\mat{W}_1} L = \mat{X}\T\,\grad_{\mat{Z}_1} L`, note: 'La misma regla que en la segunda capa, ahora con $\\mat{X}$.', uses: ['X', 'gZ1'], makes: 'gW1', mm: (d) => ({ r: d.D, k: d.B, c: d.H, a: 'Xᵀ', b: '∇Z₁', out: '∇W₁' }), check: (d) => ({ got: sh(d.D, d.H), want: sh(d.D, d.H), of: '\\mat{W}_1' }) },
  { phase: 'backward', tex: String.raw`\grad_{\vb{b}_1} L = (\grad_{\mat{Z}_1} L)\T\vb{1}`, note: 'Otra suma sobre el lote.', uses: ['gZ1'], makes: 'gb1', check: (d) => ({ got: `${d.H}`, want: `${d.H}`, of: '\\vb{b}_1' }) },
  { phase: 'backward', tex: String.raw`\grad_{\mat{X}} L = \grad_{\mat{Z}_1} L\;\mat{W}_1\T`, note: 'Solo hace falta si $\\mat{X}$ sale de una capa anterior. En la primera capa se omite.', uses: ['gZ1', 'W1'], makes: 'gX', mm: (d) => ({ r: d.B, k: d.H, c: d.D, a: '∇Z₁', b: 'W₁ᵀ', out: '∇X' }), check: (d) => ({ got: sh(d.B, d.D), want: sh(d.B, d.D), of: '\\mat{X}' }) },
];

function shapeOf(id: NodeId | GradId, d: Dims): string {
  const base = id.startsWith('g') ? (id.slice(1) as NodeId) : (id as NodeId);
  switch (base) {
    case 'X':
      return sh(d.B, d.D);
    case 'W1':
      return sh(d.D, d.H);
    case 'b1':
      return `${d.H}`;
    case 'Z1':
    case 'A1':
      return sh(d.B, d.H);
    case 'W2':
      return sh(d.H, d.K);
    case 'b2':
      return `${d.K}`;
    case 'Z2':
    case 'Y':
      return sh(d.B, d.K);
    case 'L':
      return 'escalar';
  }
}

const TEXNAME: Record<NodeId, string> = { X: '\\mat{X}', W1: '\\mat{W}_1', b1: '\\vb{b}_1', Z1: '\\mat{Z}_1', A1: '\\mat{A}_1', W2: '\\mat{W}_2', b2: '\\vb{b}_2', Z2: '\\mat{Z}_2', Y: '\\mat{Y}', L: 'L' };
const texOf = (id: NodeId | GradId) => (id.startsWith('g') ? (id === 'gL' ? '\\partial L/\\partial L' : `\\grad_{${TEXNAME[id.slice(1) as NodeId]}} L`) : TEXNAME[id as NodeId]);

const FWD = 'var(--viz-1)';
const BWD = 'var(--viz-5)';

function Chip({ id, d, state, english }: { id: NodeId | GradId; d: Dims; state: 'hidden' | 'idle' | 'on' | 'active'; english: boolean }) {
  const grad = id.startsWith('g');
  const color = grad ? BWD : id === 'W1' || id === 'W2' || id === 'b1' || id === 'b2' ? 'var(--viz-2)' : id === 'Y' ? 'var(--ink-3)' : FWD;
  if (state === 'hidden')
    return <div aria-hidden="true" style={{ border: '1px dashed var(--line)', borderRadius: 6, height: 44, opacity: 0.6 }} />;
  return (
    <div
      style={{
        border: `${state === 'active' ? 2 : 1.3}px solid ${state === 'idle' ? 'var(--line)' : color}`,
        background: state === 'active' ? `color-mix(in srgb, ${color} 16%, var(--surface))` : 'var(--surface)',
        borderRadius: 6,
        padding: '0.2rem 0.15rem',
        minWidth: 0,
        textAlign: 'center',
        opacity: state === 'idle' ? 0.55 : 1,
        boxShadow: state === 'active' ? `0 0 0 3px color-mix(in srgb, ${color} 18%, transparent)` : 'none',
        transition: 'all var(--dur-2) var(--ease-out)',
      }}
    >
      <div style={{ fontSize: 'var(--text-sm)', lineHeight: 1.25, overflow: 'hidden' }}>
        <Tex>{id === 'gL' ? '1' : texOf(id)}</Tex>
      </div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--ink-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{id === 'gL' ? '∂L/∂L' : shapeOf(id, d).replace(/ × /g, '×').replace('escalar', english ? 'scalar' : 'escalar')}</div>
    </div>
  );
}

function OpRow({ label, fwdOn, bwdOn }: { label: string; fwdOn: boolean; bwdOn: boolean }) {
  return (
    <>
      <div style={{ textAlign: 'center', fontSize: 'var(--text-xs)', color: fwdOn ? 'var(--ink)' : 'var(--ink-3)', lineHeight: 1.2, padding: '0.1rem 0' }}>
        <span style={{ color: fwdOn ? FWD : 'var(--line-strong)', fontSize: 14 }} aria-hidden="true">
          ↓{' '}
        </span>
        <RichText text={label} />
      </div>
      <div style={{ textAlign: 'center', color: bwdOn ? BWD : 'var(--line-strong)', fontSize: 14, lineHeight: 1.2 }} aria-hidden="true">
        ↑
      </div>
    </>
  );
}

/** Esquema a escala (raíz cuadrada) de un producto (r×k)(k×c) = r×c con la dimensión interior resaltada. */
function MatmulSketch({ r, k, c, a, b, out, english }: { r: number; k: number; c: number; a: string; b: string; out: string; english: boolean }) {
  const mx = Math.max(r, k, c);
  const px = (x: number) => r2(10 + 62 * Math.sqrt(x / mx));
  const [ra, ka, ca] = [px(r), px(k), px(c)];
  const H = Math.max(ra, ka) + 34;
  const x1 = 6;
  const x2 = x1 + ka + 24;
  const x3 = x2 + ca + 24;
  const W = x3 + ca + 8;
  const top = 18;
  const rect = (x: number, w: number, h: number, name: string, dims: string, color: string, innerTop: boolean, innerRight: boolean) => (
    <g>
      <rect x={x} y={top} width={w} height={h} rx={2} fill={`color-mix(in srgb, ${color} 14%, var(--surface))`} stroke={color} strokeWidth={1.2} />
      {innerRight && <line x1={x} y1={top + h + 3} x2={x + w} y2={top + h + 3} stroke="var(--viz-4)" strokeWidth={3} strokeLinecap="round" />}
      {innerTop && <line x1={x - 3} y1={top} x2={x - 3} y2={top + h} stroke="var(--viz-4)" strokeWidth={3} strokeLinecap="round" />}
      <text x={r2(x + w / 2)} y={12} textAnchor="middle" fontSize={11} fill="var(--ink)" fontWeight={600}>
        {name}
      </text>
      <text x={r2(x + w / 2)} y={r2(top + h + 16)} textAnchor="middle" fontSize={10} fill="var(--ink-2)" fontFamily="var(--font-mono)">
        {dims}
      </text>
    </g>
  );
  return (
    <svg viewBox={`0 0 ${r2(W)} ${r2(H + 4)}`} width={r2(W)} height={r2(H + 4)} style={{ maxWidth: '100%', height: 'auto', display: 'block', margin: '0 auto' }} role="img" aria-label={english ? `Matrix product of ${r}×${k} by ${k}×${c}` : `Producto de matrices de ${r}×${k} por ${k}×${c}`}>
      {rect(x1, ka, ra, a, `${r}×${k}`, 'var(--ink-3)', false, true)}
      <text x={r2(x1 + ka + 12)} y={r2(top + ra / 2 + 4)} textAnchor="middle" fontSize={13} fill="var(--ink-2)">
        ·
      </text>
      {rect(x2, ca, ka, b, `${k}×${c}`, 'var(--ink-3)', true, false)}
      <text x={r2(x2 + ca + 12)} y={r2(top + Math.min(ra, ka) / 2 + 4)} textAnchor="middle" fontSize={13} fill="var(--ink-2)">
        =
      </text>
      {rect(x3, ca, ra, out, `${r}×${c}`, 'var(--viz-5)', false, false)}
    </svg>
  );
}

export default function BackpropShapesFlow({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const notes = [
    'All node shapes are fixed by $B$, $D$, $H$ and $K$. Press play.',
    String.raw`Bias $\vb{b}_1$, shape $(H)$, is broadcast to the $B$ rows.`,
    String.raw`Elementwise: shape is unchanged. Backward only needs the mask $\ind[\mat{Z}_1 > 0]$.`,
    'Second linear layer: logits, one row per example.',
    String.raw`Rowwise softmax and mean cross-entropy: a scalar. Save $\mat{P} = \softmax(\mat{Z}_2)$.`,
    String.raw`The fused softmax cross-entropy VJP: no $K\times K$ Jacobians.`,
    'Linear layer, weight gradient: transposed input times output gradient. Index $B$ is contracted: sum over the batch.',
    'Forward broadcasting becomes a sum over the batch in backward.',
    'Linear layer, input gradient: contract index $K$.',
    'Diagonal Jacobian: the VJP is an elementwise product with the mask.',
    String.raw`The same rule as the second layer, now with $\mat{X}$.`,
    'Another sum over the batch.',
    String.raw`Needed only if $\mat{X}$ comes from an earlier layer. It is omitted in the first layer.`,
  ];
  const [d, setD] = useState<Dims>({ B: 32, D: 64, H: 128, K: 10 });
  const [withGX, setWithGX] = useState(false);
  const steps = withGX ? STEPS : STEPS.slice(0, -1);
  const stepper = useStepper(steps.length, { interval: 1700, startAtEnd: true });
  const si = Math.min(stepper.step, steps.length - 1);
  const step = steps[si];

  // qué existe ya en el paso actual
  const made = new Set<string>(['X', 'W1', 'b1', 'W2', 'b2', 'Y']);
  steps.slice(1, si + 1).forEach((s) => s.makes && made.add(s.makes));
  if (si >= 5) made.add('gL');
  const active = new Set<string>([...(step.uses as string[]), ...(step.makes ? [step.makes] : [])]);
  const state = (id: NodeId | GradId): 'hidden' | 'idle' | 'on' | 'active' => {
    if (active.has(id)) return 'active';
    if (!made.has(id)) return id.startsWith('g') ? 'hidden' : 'idle';
    return 'on';
  };

  const fwdFlops = 2 * d.B * (d.D * d.H + d.H * d.K);
  const bwdFlops = 2 * d.B * (d.D * d.H + 2 * d.H * d.K) + (withGX ? 2 * d.B * d.D * d.H : 0);
  const stored = d.B * (d.D + 2 * d.H + d.K);
  const params = d.D * d.H + d.H + d.H * d.K + d.K;
  const mm = step.mm?.(d);
  const chk0 = step.check?.(d);
  // en los productos, la forma obtenida sale del producto (r×k)(k×c) = r×c, no de la forma esperada
  const chk = chk0 && mm ? { ...chk0, got: sh(mm.r, mm.c) } : chk0;
  const opOn = (fw: number, bw: number[]) => ({ fwdOn: si >= fw, bwdOn: bw.some((b) => si >= b && b < steps.length) });

  const set = (k: keyof Dims) => (v: number) => setD({ ...d, [k]: Math.round(v) });
  const cols = 'minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 1fr)';
  const cell = (child: ReactNode, key: string) => (
    <div key={key} style={{ minWidth: 0 }}>
      {child}
    </div>
  );

  return (
    <Widget
      layout="bottom"
      hint={english ? 'Play step by step and change $B$, $D$, $H$ and $K$: every gradient has its variable’s shape.' : 'Reproduce paso a paso y cambia $B$, $D$, $H$ y $K$: cada gradiente sale con la forma de su variable.'}
      onReset={() => {
        setD({ B: 32, D: 64, H: 128, K: 10 });
        setWithGX(false);
        stepper.setPlaying(false);
        stepper.setStep(STEPS.length - 2);
      }}
      controls={
        <>
          <ControlGroup title={english ? 'Dimensions' : 'Dimensiones'}>
            <Slider label={english ? '$B$ (batch)' : '$B$ (lote)'} value={d.B} min={1} max={256} step={1} onChange={set('B')} />
            <Slider label={english ? '$D$ (input)' : '$D$ (entrada)'} value={d.D} min={2} max={784} step={1} onChange={set('D')} />
            <Slider label={english ? '$H$ (hidden)' : '$H$ (oculta)'} value={d.H} min={2} max={512} step={1} onChange={set('H')} />
            <Slider label={english ? '$K$ (classes)' : '$K$ (clases)'} value={d.K} min={2} max={100} step={1} onChange={set('K')} />
          </ControlGroup>
          <ControlGroup title={english ? 'Options' : 'Opciones'}>
            <Toggle label={english ? String.raw`Also compute $\grad_{\mat{X}} L$` : String.raw`Calcular también $\grad_{\mat{X}} L$`} checked={withGX} onChange={(v) => { setWithGX(v); }} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Parameters' : 'Parámetros'} value={intFmt(params)} />
          <Readout label={english ? String.raw`Saved for backward: $\mat{X}$, mask, $\mat{A}_1$, $\mat{P}$` : String.raw`Guardado para el backward: $\mat{X}$, máscara, $\mat{A}_1$, $\mat{P}$`} value={`${fmtCount(stored)} ${english ? 'values' : 'valores'}`} />
          <Readout label={english ? 'Product FLOPs, forward' : 'FLOP de los productos, forward'} value={fmtCount(fwdFlops)} />
          <Readout label={english ? 'Product FLOPs, backward' : 'FLOP de los productos, backward'} value={`${fmtCount(bwdFlops)} (${(bwdFlops / fwdFlops).toFixed(2)} ×)`} emphasis />
        </>
      }
    >
      <div style={{ padding: '0 0.25rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: cols, gap: '0.3rem 0.5rem', alignItems: 'center' }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', textAlign: 'center' }}>{english ? 'parameters' : 'parámetros'}</div>
          <div style={{ fontSize: 'var(--text-xs)', color: FWD, textAlign: 'center', fontWeight: 600 }}>forward ↓</div>
          <div style={{ fontSize: 'var(--text-xs)', color: BWD, textAlign: 'center', fontWeight: 600 }}>backward ↑</div>

          {cell(null, 'x0')}
          {cell(<Chip english={english} id="X" d={d} state={state('X')} />, 'x1')}
          {cell(<Chip english={english} id="gX" d={d} state={withGX ? state('gX') : 'hidden'} />, 'x2')}

          {cell(
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 4 }}>
              <Chip english={english} id="W1" d={d} state={state('W1')} />
              <Chip english={english} id="b1" d={d} state={state('b1')} />
              <Chip english={english} id="gW1" d={d} state={state('gW1')} />
              <Chip english={english} id="gb1" d={d} state={state('gb1')} />
            </div>,
            'o1p',
          )}
          <OpRow label="$\cdot\,\mat{W}_1 + \vb{b}_1$" {...opOn(1, [10, 12])} />

          {cell(null, 'z1')}
          {cell(<Chip english={english} id="Z1" d={d} state={state('Z1')} />, 'z1c')}
          {cell(<Chip english={english} id="gZ1" d={d} state={state('gZ1')} />, 'z1g')}

          {cell(<div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', textAlign: 'center' }}>{english ? 'save the mask' : 'guarda la máscara'}</div>, 'o2p')}
          <OpRow label="$\relu$" {...opOn(2, [9])} />

          {cell(null, 'a1')}
          {cell(<Chip english={english} id="A1" d={d} state={state('A1')} />, 'a1c')}
          {cell(<Chip english={english} id="gA1" d={d} state={state('gA1')} />, 'a1g')}

          {cell(
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 4 }}>
              <Chip english={english} id="W2" d={d} state={state('W2')} />
              <Chip english={english} id="b2" d={d} state={state('b2')} />
              <Chip english={english} id="gW2" d={d} state={state('gW2')} />
              <Chip english={english} id="gb2" d={d} state={state('gb2')} />
            </div>,
            'o3p',
          )}
          <OpRow label="$\cdot\,\mat{W}_2 + \vb{b}_2$" {...opOn(3, [6])} />

          {cell(null, 'z2')}
          {cell(<Chip english={english} id="Z2" d={d} state={state('Z2')} />, 'z2c')}
          {cell(<Chip english={english} id="gZ2" d={d} state={state('gZ2')} />, 'z2g')}

          {cell(<Chip english={english} id="Y" d={d} state={state('Y')} />, 'o4p')}
          <OpRow label={english ? 'softmax + cross-entropy' : 'softmax + entropía cruzada'} {...opOn(4, [5])} />

          {cell(null, 'l')}
          {cell(<Chip english={english} id="L" d={d} state={state('L')} />, 'lc')}
          {cell(<Chip english={english} id="gL" d={d} state={state('gL')} />, 'lg')}
        </div>

        <div style={{ marginTop: '0.8rem', borderTop: '1px solid var(--line)', paddingTop: '0.6rem', minHeight: 170 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: step.phase === 'backward' ? BWD : step.phase === 'forward' ? FWD : 'var(--ink-3)' }}>{english && step.phase === 'inicio' ? 'start' : step.phase}</span>
            <span style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', minWidth: 0 }}>
              <RichText text={english ? notes[si] : step.note} />
            </span>
          </div>
          <div style={{ textAlign: 'center', margin: '0.5rem 0', overflowX: 'auto', overflowY: 'hidden' }}>
            <Tex display>{step.tex}</Tex>
          </div>
          {mm && <MatmulSketch {...mm} english={english} />}
          {chk && (
            <div style={{ textAlign: 'center', fontSize: 'var(--text-sm)', marginTop: '0.35rem', color: 'var(--ink-2)' }}>
              <span style={{ fontFamily: 'var(--font-mono)' }}>{chk.got}</span> <RichText text={`= ${english ? 'shape of' : 'forma de'} $${chk.of}$`} />{' '}
              <span style={{ color: chk.got === chk.want ? 'var(--success-ink)' : 'var(--danger-ink, var(--viz-8))', fontWeight: 700 }}>{chk.got === chk.want ? '✓' : '✗'}</span>
            </div>
          )}
        </div>
        <div style={{ marginTop: '0.5rem' }}>
          <Player stepper={stepper} label={(k) => (k === 0 ? (english ? 'start' : 'inicio') : k <= 4 ? `forward ${k}/4` : `backward ${k - 4}/${steps.length - 5}`)} />
        </div>
        {si === steps.length - 1 && (
          <div style={{ marginTop: '0.5rem' }}>
            <Callout tone="good">
              <RichText text={english ? `Every gradient has its variable’s shape. Backward matrix products cost ${(bwdFlops / fwdFlops).toFixed(2)} times forward${withGX ? ': with $\\grad_{\\mat{X}} L$, exactly twice.' : '.'}` : `Todos los gradientes tienen la forma de su variable. El backward ha costado ${(bwdFlops / fwdFlops).toFixed(2)} veces el forward en productos de matrices${withGX ? ': con $\\grad_{\\mat{X}} L$, exactamente el doble.' : '.'}`} />
            </Callout>
          </div>
        )}
      </div>
    </Widget>
  );
}
