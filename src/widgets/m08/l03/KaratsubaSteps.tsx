import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Segmented, Slider, Button, Player, useStepper, Readout, Legend, RichText, ControlGroup, rng, num } from '@/widgets/kit';
import { karaTree, pad, grp, sci, type KNode, type KKind } from './lib';

/*
  Interactivo 2 de m08-l03: Karatsuba paso a paso.
  Pregunta: ¿cómo se multiplican dos números de 8 cifras con tres productos de 4 cifras en vez de cuatro?
  Un reproductor recorre los cinco pasos de la raíz (partir, tres productos, recuperar el término cruzado,
  recombinar y comprobar). Debajo, el árbol de llamadas se despliega nivel a nivel: cada producto se vuelve a
  partir en tres, así que hay 3^k nodos frente a los 4^k del método escolar. Pulsa un nodo para ver su operación.
  Se usa la variante con resta, (x1 - x0)(y0 - y1), que mantiene todos los operandos en la mitad de cifras.
*/

const KIND_COLOR: Record<KKind, string> = { root: 'var(--ink-2)', hi: 'var(--viz-1)', lo: 'var(--viz-2)', mid: 'var(--viz-5)' };
const KIND_NAME: Record<KKind, string> = { root: 'producto original', hi: 'altos', lo: 'bajos', mid: 'diferencias' };

const PRESETS: Record<string, { label: string; x: bigint; y: bigint }> = {
  a: { label: '12345678 × 87654321', x: 12345678n, y: 87654321n },
  b: { label: '99999999 × 99999999', x: 99999999n, y: 99999999n },
  c: { label: '31415926 × 27182818', x: 31415926n, y: 27182818n },
};

const N = 8;

interface Laid {
  node: KNode;
  depth: number;
  x: number;
  path: string;
  kids: Laid[];
}

function layout(node: KNode, depth: number, dmax: number, counter: { v: number }, path: string): Laid {
  if (depth >= dmax || node.kids.length === 0) {
    const x = counter.v++;
    return { node, depth, x, path, kids: [] };
  }
  const kids = node.kids.map((k, i) => layout(k, depth + 1, dmax, counter, path + i));
  return { node, depth, x: kids.reduce((s, k) => s + k.x, 0) / kids.length, path, kids };
}

function findPath(n: KNode, path: string): KNode {
  let cur = n;
  for (const ch of path) cur = cur.kids[Number(ch)] ?? cur;
  return cur;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

export default function KaratsubaSteps({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState('a');
  const [custom, setCustom] = useState<{ x: bigint; y: bigint } | null>(null);
  const [seed, setSeed] = useState(1);
  const [depth, setDepth] = useState(3);
  const [sel, setSel] = useState('');
  const stepper = useStepper(5, { interval: 1400, startAtEnd: true });
  const step = stepper.step;

  const { x, y } = custom ?? PRESETS[preset];
  const tree = useMemo(() => karaTree(x, y, N), [x, y]);
  const p = tree.parts!;
  const ok = tree.prod === x * y;

  const counter = { v: 0 };
  const laid = layout(tree, 0, depth, counter, '');
  const leaves = counter.v;
  const TW = 360;
  const rowH = 52;
  const TH = 30 + depth * rowH + 22;
  const px = (v: number) => r2(14 + ((v + 0.5) / leaves) * (TW - 28));
  const py = (d: number) => r2(18 + d * rowH);
  const radius = depth >= 3 ? 5.5 : depth === 2 ? 8 : 10;

  const edges: ReactElement[] = [];
  const nodes: ReactElement[] = [];
  const walk = (L: Laid) => {
    L.kids.forEach((k) => {
      edges.push(<line key={`e${k.path}`} x1={px(L.x)} y1={py(L.depth)} x2={px(k.x)} y2={py(k.depth)} stroke={KIND_COLOR[k.node.kind]} strokeWidth={1.3} opacity={0.7} />);
      walk(k);
    });
    const selected = sel === L.path;
    const expandable = L.kids.length === 0 && L.node.kids.length > 0;
    nodes.push(
      <g key={`n${L.path}`} onClick={() => setSel(L.path)} style={{ cursor: 'pointer' }} role="button" aria-label={en ? `Call with ${L.node.n} digits` : `Llamada de ${L.node.n} cifras`}>
        <circle cx={px(L.x)} cy={py(L.depth)} r={radius + 5} fill="transparent" />
        <circle
          cx={px(L.x)}
          cy={py(L.depth)}
          r={radius}
          fill={expandable ? 'var(--viz-surface)' : KIND_COLOR[L.node.kind]}
          fillOpacity={expandable ? 1 : 0.88}
          stroke={selected ? 'var(--ink)' : KIND_COLOR[L.node.kind]}
          strokeWidth={selected ? 2.6 : 1.6}
        />
      </g>,
    );
  };
  walk(laid);

  const node = findPath(tree, sel);
  const nn = node.n;
  const levels = [0, 1, 2, 3].map((k) => ({ k, kara: Math.pow(3, k), esc: Math.pow(4, k) }));
  const cur = levels[depth];

  const val = (v: bigint, n = N / 2) => grp(v < 0n ? '-' + pad(-v, n) : pad(v, n)).replace('-', '−');

  const stepBody: ReactElement = (() => {
    const mono = { fontFamily: 'var(--font-mono)', fontSize: '0.84rem', overflowWrap: 'anywhere' as const };
    const row = (lab: string, color: string, v: string) => (
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 8.5rem) minmax(0, 1fr)', gap: '0.5rem', alignItems: 'baseline', padding: '0.18rem 0' }}>
        <span style={{ color, fontWeight: 650, minWidth: 0 }}>
          <RichText text={lab} />
        </span>
        <span style={mono}>{v}</span>
      </div>
    );
    if (step === 0)
      return (
        <>
          {row('$x$', 'var(--ink)', grp(pad(x, N)))}
          {row('$y$', 'var(--ink)', grp(pad(y, N)))}
          <p style={{ margin: '0.35rem 0 0', fontSize: '0.84rem', color: 'var(--ink-2)' }}>
            <RichText text={en ? "Schoolbook method: 4 products of 4-digit numbers (plus additions). Karatsuba uses 3." : "Método escolar: 4 productos de 4 cifras por 4 cifras (más sumas). Karatsuba usará 3."} />
          </p>
        </>
      );
    if (step === 1)
      return (
        <>
          {row('$x = x_1 B + x_0$', KIND_COLOR.hi, `${val(p.x1)}  ·  ${val(p.x0)}`)}
          {row('$y = y_1 B + y_0$', KIND_COLOR.lo, `${val(p.y1)}  ·  ${val(p.y0)}`)}
          <p style={{ margin: '0.35rem 0 0', fontSize: '0.84rem', color: 'var(--ink-2)' }}>
            <RichText text={en ? "With $B = 10^4$. The high parts $x_1, y_1$ and low parts $x_0, y_0$ have 4 digits." : "Con $B = 10^4$. Los números altos $x_1, y_1$ y los bajos $x_0, y_0$ tienen 4 cifras."} />
          </p>
        </>
      );
    if (step === 2)
      return (
        <>
          {row('$P_1 = x_1 y_1$', KIND_COLOR.hi, val(p.P1, 8))}
          {row('$P_2 = x_0 y_0$', KIND_COLOR.lo, val(p.P2, 8))}
          {row('$P_3 = (x_1 - x_0)(y_0 - y_1)$', KIND_COLOR.mid, val(p.P3, 8))}
          <p style={{ margin: '0.35rem 0 0', fontSize: '0.84rem', color: 'var(--ink-2)' }}>
            <RichText text={en ? `Three recursive products of size 4. The factors of $P_3$ are $${(p.x1 - p.x0).toString()}$ and $${(p.y0 - p.y1).toString()}$: they still have at most 4 digits.` : `Tres productos recursivos de tamaño 4. Los factores de $P_3$ son $${(p.x1 - p.x0).toString()}$ y $${(p.y0 - p.y1).toString()}$: siguen teniendo 4 cifras como mucho.`} />
          </p>
        </>
      );
    if (step === 3)
      return (
        <>
          {row('$x_1 y_0 + x_0 y_1$', 'var(--ink)', val(p.x1 * p.y0 + p.x0 * p.y1, 8))}
          {row('$P_1 + P_2 + P_3$', KIND_COLOR.mid, val(p.cross, 8))}
          <p style={{ margin: '0.35rem 0 0', fontSize: '0.84rem', color: 'var(--ink-2)' }}>
            <RichText text={en ? "Expanding $P_3 = x_1 y_0 - x_1 y_1 - x_0 y_0 + x_0 y_1$ shows that $P_1 + P_2 + P_3$ is exactly the cross term: what previously took two products now takes two additions." : "Desarrollando $P_3 = x_1 y_0 - x_1 y_1 - x_0 y_0 + x_0 y_1$ se ve que $P_1 + P_2 + P_3$ es exactamente el término cruzado: lo que antes costaba dos productos ahora cuesta dos sumas."} />
          </p>
        </>
      );
    return (
      <>
        {row('$P_1 B^2$', KIND_COLOR.hi, grp(pad(p.P1 * p.B * p.B, 16)))}
        {row('$(P_1+P_2+P_3)\\,B$', KIND_COLOR.mid, grp(pad(p.cross * p.B, 16)))}
        {row('$P_2$', KIND_COLOR.lo, grp(pad(p.P2, 16)))}
        {row(en ? 'sum' : 'suma', 'var(--ink)', grp(pad(tree.prod, 16)))}
        {row(en ? '$x \\cdot y$ directly' : '$x \\cdot y$ directo', 'var(--ink-2)', grp(pad(x * y, 16)))}
        <p style={{ margin: '0.35rem 0 0', fontSize: '0.84rem', color: ok ? 'var(--success-ink)' : 'var(--danger-ink)', fontWeight: 600 }}>{ok ? (en ? 'They match: the algorithm is correct in this case.' : 'Coinciden: el algoritmo es correcto en este caso.') : (en ? 'They do not match.' : 'No coinciden.')}</p>
      </>
    );
  })();

  const stepTitles = en ? ['1. The two numbers', '2. Split in half', '3. Three products', '4. Recover the cross term', '5. Recombine and check'] : ['1. Los dos números', '2. Partir por la mitad', '3. Tres productos', '4. Recuperar el término cruzado', '5. Recombinar y comprobar'];

  return (
    <Widget
      layout="side"
      onReset={() => {
        setPreset('a');
        setCustom(null);
        setDepth(3);
        setSel('');
        stepper.setPlaying(false);
        stepper.setStep(4);
      }}
      hint={en ? "Walk through the five steps, then expand the tree: select a node to see what that call multiplies." : "Recorre los cinco pasos y después despliega el árbol: pulsa un nodo para ver qué multiplica esa llamada."}
      controls={
        <>
          <ControlGroup title={en ? "Operands" : "Operandos"}>
            <Segmented
              options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }]}
              value={custom ? 'x' : preset}
              onChange={(v) => {
                if (v === 'x') return;
                setCustom(null);
                setPreset(v);
                setSel('');
              }}
            />
            <Button
              onClick={() => {
                const g = rng(seed * 7919 + 13);
                const mk = () => BigInt(g.int(10000000, 99999999));
                setCustom({ x: mk(), y: mk() });
                setSeed(seed + 1);
                setSel('');
              }}
            >
              {en ? 'Other random values' : 'Otros al azar'}
            </Button>
          </ControlGroup>
          <ControlGroup title={en ? "Root steps" : "Pasos de la raíz"}>
            <Player stepper={stepper} label={(s) => `${s + 1} / 5`} />
          </ControlGroup>
          <ControlGroup title={en ? "Call tree" : "Árbol de llamadas"}>
            <Slider label={en ? "Expanded levels" : "Niveles desplegados"} value={depth} min={0} max={3} step={1} onChange={(v) => { setDepth(v); setSel(''); }} format={(v) => String(v)} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={depth === 3 ? (en ? 'Single-digit products, Karatsuba' : 'Productos de una cifra, Karatsuba') : (en ? `Calls at level ${depth}, Karatsuba` : `Llamadas en el nivel ${depth}, Karatsuba`)} value={String(cur.kara)} emphasis />
          <Readout label={depth === 3 ? (en ? 'Single-digit products, schoolbook' : 'Productos de una cifra, método escolar') : (en ? `Calls at level ${depth}, schoolbook` : `Llamadas en el nivel ${depth}, método escolar`)} value={String(cur.esc)} />
          <Readout label={en ? "Saving" : "Ahorro"} value={`${num((1 - cur.kara / cur.esc) * 100, 0)} %`} />
          <Readout label={en ? `Selected call (${{root:'original product',hi:'high parts',lo:'low parts',mid:'differences'}[node.kind]})` : `Llamada seleccionada (${KIND_NAME[node.kind]})`} value={`${nn} ${en ? 'digits' : 'cifras'}`} />
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-md)', padding: '0.55rem 0.75rem', background: 'var(--surface-2)' }}>
          <div style={{ fontWeight: 650, fontSize: '0.85rem', marginBottom: '0.25rem', color: 'var(--ink)' }}>{stepTitles[step]}</div>
          {stepBody}
        </div>
        <svg viewBox={`0 0 ${TW} ${TH}`} width="100%" role="img" aria-label={en ? "Karatsuba call tree" : "Árbol de llamadas de Karatsuba"} style={{ display: 'block', marginTop: 8, maxHeight: 280 }}>
          {edges}
          {nodes}
          <text x={8} y={TH - 5} fontSize={10} fill="var(--ink-3)" fontFamily="var(--font-sans)">
            {depth < 3 ? (en ? `${sci(leaves)} nodes at the last level; hollow nodes can be expanded further` : `${sci(leaves)} nodos en el último nivel; los huecos (sin relleno) se pueden seguir desplegando`) : (en ? `${sci(leaves)} leaves: single-digit products (base case)` : `${sci(leaves)} hojas: productos de una cifra (caso base)`)}
          </text>
        </svg>
        <div style={{ marginTop: '0.25rem', fontSize: '0.84rem', color: 'var(--ink-2)' }}>
          <RichText
            text={
              node.kids.length
                ? (en ? `Selected node: $${node.x.toString()} \\times ${node.y.toString()}$ with ${nn} digits is solved using three ${nn / 2}-digit products.` : `Nodo elegido: $${node.x.toString()} \\times ${node.y.toString()}$ con ${nn} cifras se resuelve con tres productos de ${nn / 2} cifras.`)
                : (en ? `Selected node: $${node.x.toString()} \\times ${node.y.toString()} = ${node.prod.toString()}$, a single-digit product (base case).` : `Nodo elegido: $${node.x.toString()} \\times ${node.y.toString()} = ${node.prod.toString()}$, producto de una cifra (caso base).`)
            }
          />
        </div>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: en ? 'high parts $x_1 y_1$' : 'altos $x_1 y_1$', color: KIND_COLOR.hi, kind: 'dot' },
              { label: en ? 'low parts $x_0 y_0$' : 'bajos $x_0 y_0$', color: KIND_COLOR.lo, kind: 'dot' },
              { label: en ? 'differences $(x_1 - x_0)(y_0 - y_1)$' : 'diferencias $(x_1 - x_0)(y_0 - y_1)$', color: KIND_COLOR.mid, kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
