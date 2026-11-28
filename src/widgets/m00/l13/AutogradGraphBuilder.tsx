import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Widget, Select, Toggle, Button, ControlGroup, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { buildGraph, parseExpr, runBackward, ParseError, GRAD_FN, vec, num, r2, useElementWidth, type Built, type Leaf, type T, type BackwardEvent } from './lib';

/*
  Interactivo 1 de m00-l13: el grafo que construye autograd.
  Pregunta: ¿qué registra PyTorch al ejecutar una expresión y qué hace backward con ese registro?
  El lector escribe (o elige) una expresión con las hojas w, b, x, u y decide cuáles tienen requires_grad.
  El reproductor ejecuta el forward operación a operación (aparece cada grad_fn con lo que guarda) y después el
  backward en el orden del motor de PyTorch (mayor número de secuencia primero, AccumulateGrad en cuanto está listo):
  cada arista muestra el gradiente que transporta y cada hoja acumula en .grad. Al terminar, los tensores guardados
  se liberan salvo con retain_graph; un segundo backward da el error real de PyTorch, y una iteración nueva
  construye un grafo nuevo mientras .grad sigue acumulando hasta un zero_grad.
*/

const mono = 'var(--font-mono)';
const C_GRAPH = 'var(--viz-1)';
const C_GRAD = 'var(--viz-5)';
const C_OFF = 'var(--ink-3)';

const LEAVES: Leaf[] = [
  { name: 'w', value: [2], requiresGrad: true },
  { name: 'b', value: [-1], requiresGrad: true },
  { name: 'x', value: [1, -2, 3], requiresGrad: false },
  { name: 'u', value: [0.5, -1, 2], requiresGrad: true },
];
const VAR_NAMES = LEAVES.map((l) => l.name);

const PRESETS = [
  { value: 'relu', label: 'Neurona ReLU', src: '(w * x + b).relu().sum()' },
  { value: 'twice', label: 'Una hoja usada dos veces', src: '(w * x).sum() + w ** 2' },
  { value: 'tanh', label: 'Media de tanh', src: 'torch.tanh(u * x).mean()' },
  { value: 'lse', label: 'log-sum-exp', src: '(u * x).exp().sum().log()' },
  { value: 'detach', label: 'detach corta una rama', src: '(w * x).sum() * b.detach()' },
  { value: 'nan', label: 'Un NaN que se propaga', src: '(w * x).sqrt().sum()' },
  { value: 'vector', label: 'Salida no escalar', src: 'w * x + b' },
] as const;
const PRESET_EN: Record<string, string> = { relu: 'ReLU neuron', twice: 'One leaf used twice', tanh: 'Mean tanh', lse: 'log-sum-exp', detach: 'detach cuts a branch', nan: 'A propagating NaN', vector: 'Nonscalar output' };
const parseErrorEn = (message: string) => message
  .replace('número mal formado en la posición', 'malformed number at position')
  .replace('carácter no admitido', 'unsupported character').replace('en la posición', 'at position')
  .replace('se esperaba', 'expected').replace('al final', 'at end')
  .replace('pow necesita un exponente', 'pow needs an exponent').replace('el exponente de pow debe ser un número', 'pow exponent must be a number')
  .replace('square no lleva argumentos', 'square takes no arguments').replace('función no admitida', 'unsupported function').replace('Prueba ', 'Try ').replace(' o detach', ' or detach')
  .replace('recibe un solo tensor', 'takes one tensor').replace('se aplica a un tensor, no a un número', 'applies to a tensor, not a number')
  .replace('la expresión termina antes de tiempo', 'expression ends early').replace('falta el nombre de la función tras', 'missing function name after')
  .replace('variable desconocida', 'unknown variable').replace(': usa ', ': use ').replace('símbolo inesperado', 'unexpected symbol')
  .replace('falta el nombre del método tras el punto', 'missing method name after dot').replace('el exponente de ** debe ser un número', '** exponent must be a number')
  .replace('escribe una expresión', 'enter an expression').replace('sobra', 'unexpected trailing').replace('la expresión no usa ningún tensor', 'expression uses no tensor');
type PresetKey = (typeof PRESETS)[number]['value'] | 'custom';

const DEFAULT_RG: Record<string, boolean> = Object.fromEntries(LEAVES.map((l) => [l.name, l.requiresGrad]));

interface Layout {
  pos: Map<number, { x: number; y: number }>;
  height: number;
  nodeW: number;
}

/** capas por camino más largo desde la raíz; hojas abajo; orden por baricentro de las entradas */
function layoutGraph(b: Built, W: number, narrow: boolean): Layout {
  const { nodes, root } = b;
  const layer = new Map<number, number>();
  const visit = (id: number, d: number) => {
    if ((layer.get(id) ?? -1) >= d) return;
    layer.set(id, d);
    for (const j of nodes[id].inputs) visit(j, d + 1);
  };
  visit(root, 0);
  const used = [...layer.keys()];
  const leaves = used.filter((id) => nodes[id].kind === 'leaf');
  const maxL = Math.max(0, ...used.filter((id) => nodes[id].kind !== 'leaf').map((id) => layer.get(id)!)) + 1;
  for (const id of leaves) layer.set(id, maxL);
  // hojas en orden de primera aparición en el forward
  const first = new Map<number, number>();
  for (const id of b.forwardOrder) for (const j of nodes[id].inputs) if (!first.has(j)) first.set(j, nodes[id].order);
  leaves.sort((p, q) => (first.get(p) ?? 0) - (first.get(q) ?? 0));
  const byLayer: number[][] = Array.from({ length: maxL + 1 }, () => []);
  for (const id of used) byLayer[layer.get(id)!].push(id);
  const maxPer = Math.max(...byLayer.map((l) => l.length));
  const gap = narrow ? 6 : 12;
  const nodeW = r2(Math.min(narrow ? 128 : 150, (W - gap * (maxPer - 1)) / maxPer));
  const xs = new Map<number, number>();
  const place = (ids: number[], ideal: (id: number) => number) => {
    const order = ids.slice().sort((p, q) => ideal(p) - ideal(q));
    const pts = order.map((id) => ideal(id));
    const minD = nodeW + gap;
    for (let i = 1; i < pts.length; i++) pts[i] = Math.max(pts[i], pts[i - 1] + minD);
    // centra el bloque alrededor de la media de los ideales y lo mete en el ancho
    const meanIdeal = order.reduce((s, id) => s + ideal(id), 0) / order.length;
    const meanNow = pts.reduce((s, x) => s + x, 0) / pts.length;
    let shift = meanIdeal - meanNow;
    const lo = nodeW / 2;
    const hi = W - nodeW / 2;
    shift = Math.max(lo - pts[0], Math.min(hi - pts[pts.length - 1], shift));
    order.forEach((id, i) => xs.set(id, pts[i] + shift));
  };
  // hojas repartidas por todo el ancho (con un margen si son pocas)
  const nl = leaves.length;
  const inset = nl <= 2 ? W * 0.18 : 0;
  place(leaves, (id) => (nl === 1 ? W / 2 : nodeW / 2 + inset + ((W - nodeW - 2 * inset) * leaves.indexOf(id)) / (nl - 1)));
  for (let L = maxL - 1; L >= 0; L--) {
    place(byLayer[L], (id) => {
      const ins = nodes[id].inputs;
      return ins.length ? ins.reduce((s, j) => s + (xs.get(j) ?? W / 2), 0) / ins.length : W / 2;
    });
  }
  const rowH = narrow ? 74 : 80;
  const top = 56;
  const pos = new Map<number, { x: number; y: number }>();
  for (const id of used) pos.set(id, { x: r2(xs.get(id)!), y: r2(top + layer.get(id)! * rowH) });
  return { pos, height: r2(top + maxL * rowH + 34), nodeW };
}

const ellipsizeLeft = (s: string, n: number) => (s.length <= n ? s : `…${s.slice(s.length - n + 1)}`);
const ellipsize = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);
const tensorTxt = (v: T) => (v.length === 1 ? `tensor(${num(v[0], 4)})` : `tensor([${v.map((t) => num(t, 4)).join(', ')}])`);

export default function AutogradGraphBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('relu');
  const [src, setSrc] = useState<string>(PRESETS[0].src);
  const [rg, setRg] = useState<Record<string, boolean>>(DEFAULT_RG);
  const [retain, setRetain] = useState(false);
  // retain_graph con el que se ejecutó el último backward (el interruptor solo afecta al siguiente)
  const [retainUsed, setRetainUsed] = useState(false);
  const [prior, setPrior] = useState<Record<string, T>>({});
  const [runZeroed, setRunZeroed] = useState(false);
  const [calls, setCalls] = useState(0);
  const [againError, setAgainError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [ref, W] = useElementWidth<HTMLDivElement>(640);
  const narrow = W < 520;

  // análisis: si falla, se mantiene el último grafo válido
  const parsed = useMemo(() => {
    try {
      return { ast: parseExpr(src, VAR_NAMES), error: null as string | null };
    } catch (e) {
      return { ast: null, error: e instanceof ParseError ? e.message : String(e) };
    }
  }, [src]);
  const [lastAst, setLastAst] = useState(() => parseExpr(PRESETS[0].src, VAR_NAMES));
  useEffect(() => {
    if (parsed.ast) setLastAst(parsed.ast);
  }, [parsed.ast]);
  const ast = parsed.ast ?? lastAst;

  const leaves = useMemo(() => LEAVES.map((l) => ({ ...l, requiresGrad: rg[l.name] })), [rg]);
  const built = useMemo(() => buildGraph(ast, leaves), [ast, leaves]);
  const back = useMemo(() => runBackward(built), [built]);
  const { nodes, root, forwardOrder } = built;
  const F = forwardOrder.length;
  const B = back.ok ? back.events.length : 1;
  // empieza con el forward y el backward ya hechos: el estado inicial muestra el grafo completo y los gradientes
  const stepper = useStepper(1 + F + B, { interval: 900, startAtEnd: true });
  const { setStep, setPlaying } = stepper;
  // al cambiar de grafo, el paso anterior puede quedar fuera de rango durante un render
  const step = Math.min(stepper.step, F + B);

  const resetRun = (r: boolean = retain) => {
    setRetainUsed(r);
    setPrior({});
    setRunZeroed(false);
    setCalls(0);
    setAgainError(null);
    setSelected(null);
    setPlaying(false);
    setStep(F + B);
  };
  // un grafo nuevo (otra expresión u otros requires_grad) empieza de cero
  useEffect(() => resetRun(), [built]); // eslint-disable-line react-hooks/exhaustive-deps

  const fwdDone = Math.min(step, F); // operaciones ejecutadas
  const bwdDone = Math.max(0, step - F); // eventos de backward ejecutados (o 1 = error)
  const finished = step === F + B;
  const backwardComplete = back.ok && finished;
  // al completarse un backward, queda fijado el retain_graph con el que se llamó
  useEffect(() => {
    if (backwardComplete) setRetainUsed(retain);
  }, [backwardComplete]); // eslint-disable-line react-hooks/exhaustive-deps
  // nodos que ejecutó el backward: solo esos liberan lo que guardaron
  const executed = useMemo(() => new Set(back.ok ? back.events.filter((e) => !e.accumulate).map((e) => e.node) : []), [back]);
  const freedNode = (id: number) => backwardComplete && !retainUsed && executed.has(id);
  const freed = backwardComplete && !retainUsed;
  // PyTorch solo protesta en el segundo backward si algún nodo recorrido guardó un SavedVariable
  const needsSaved = [...executed].some((id) => nodes[id].saved.some((t) => t.freeable));
  const visible = (id: number) => nodes[id].kind === 'leaf' || nodes[id].order < fwdDone;
  const usedLeaves = useMemo(() => [...new Set(forwardOrder.flatMap((id) => nodes[id].inputs).filter((j) => nodes[j].kind === 'leaf'))], [forwardOrder, nodes]);

  // gradientes enviados por arista y acumulados en las hojas hasta el paso actual
  const { edgeGrad, leafRun, activeNode, activeEvent } = useMemo(() => {
    const eg = new Map<string, T>();
    const lr = new Map<number, T>();
    let act: number | null = null;
    let ev: BackwardEvent | null = null;
    if (back.ok) {
      for (let i = 0; i < bwdDone; i++) {
        const e = back.events[i];
        for (const o of e.out) {
          const k = `${e.node}-${o.to}`;
          const prev = eg.get(k);
          eg.set(k, prev ? prev.map((v, j) => v + o.grad[j]) : o.grad);
        }
        if (e.accumulate) lr.set(e.node, e.gradIn);
        if (i === bwdDone - 1) {
          act = e.node;
          ev = e;
        }
      }
    }
    return { edgeGrad: eg, leafRun: lr, activeNode: act, activeEvent: ev };
  }, [back, bwdDone]);

  const gradOf = (id: number): T | null => {
    const n = nodes[id];
    const p = prior[n.leafName!];
    const run = runZeroed ? undefined : leafRun.get(id);
    if (!p && !run) return null;
    if (p && run) return p.map((v, i) => v + run[i]);
    return (p ?? run)!;
  };

  const commitRun = () => {
    const next: Record<string, T> = { ...prior };
    if (back.ok && !runZeroed) {
      for (const [id, g] of back.grads) {
        const name = nodes[id].leafName!;
        next[name] = next[name] ? next[name].map((v, i) => v + g[i]) : g.slice();
      }
    }
    setPrior(next);
    setRunZeroed(false);
  };

  const backwardAgain = () => {
    if (!backwardComplete) return;
    if (freed && needsSaved) {
      setAgainError(
        'RuntimeError: Trying to backward through the graph a second time (or directly access saved tensors after they have already been freed). Saved intermediate values of the graph are freed when you call .backward() or autograd.grad(). Specify retain_graph=True if you need to backward through the graph a second time...',
      );
      return;
    }
    commitRun();
    setCalls((c) => c + 1);
    setAgainError(null);
    setStep(F);
    setPlaying(true);
  };
  const newIteration = () => {
    commitRun();
    setCalls((c) => c + 1);
    setAgainError(null);
    setStep(0);
    setPlaying(true);
  };
  const zeroGrad = () => {
    setPrior({});
    setRunZeroed(true);
    setAgainError(null);
  };

  const lay = useMemo(() => layoutGraph(built, W, narrow), [built, W, narrow]);
  const fs = narrow ? 10 : 11;
  const charW = fs * 0.61;
  const maxChars = Math.max(6, Math.floor((lay.nodeW - 10) / charW));
  const boxH = 52;

  const savedNow = nodes
    .filter((n) => n.kind === 'op' && n.requiresGrad && visible(n.id) && !freedNode(n.id))
    .reduce((s, n) => s + n.saved.filter((t) => t.isTensor).length, 0);
  const rootVal = nodes[root].value;
  const callsTotal = calls + (backwardComplete ? 1 : 0);

  const stepLabel = (s0: number) => {
    const s = Math.min(s0, F + B);
    if (s === 0) return en ? 'Leaves created. Press ▶ to run forward.' : 'Hojas creadas. Pulsa ▶ para ejecutar el forward.';
    if (s <= F) {
      const n = nodes[forwardOrder[s - 1]];
      const name = n.op === 'detach' ? (en ? 'detach(): new tensor without history' : 'detach(): tensor nuevo sin historia') : n.requiresGrad ? `${en ? 'creates' : 'crea'} ${GRAD_FN[n.op!]}` : (en ? 'no grad_fn: no input requires grad' : 'sin grad_fn: ninguna entrada requiere grad');
      return `forward ${s}/${F} · ${ellipsize(n.label, 26)} · ${name}`;
    }
    if (!back.ok) return en ? 'backward() fails' : 'backward() falla';
    const e = back.events[s - F - 1];
    const n = nodes[e.node];
    if (e.accumulate) return `backward ${s - F}/${B} · AccumulateGrad: ${n.leafName}.grad += ${vec(e.gradIn)}`;
    return `backward ${s - F}/${B} · ${GRAD_FN[n.op!]} ${en ? 'receives' : 'recibe'} ${vec(e.gradIn)}`;
  };

  /* ---------- detalle del nodo seleccionado ---------- */
  const sel = selected !== null && lay.pos.has(selected) && visible(selected) ? selected : root;
  const selVisible = visible(sel);
  const selNode = nodes[sel];
  const fnName = (id: number | null) => {
    if (id === null) return 'None';
    const n = nodes[id];
    if (!n.requiresGrad) return 'None';
    return n.kind === 'leaf' ? '<AccumulateGrad>' : `<${GRAD_FN[n.op!]}>`;
  };
  // ruta desde la raíz por next_functions
  const pathTo = useMemo(() => {
    const paths = new Map<number, string>();
    paths.set(root, 'y.grad_fn');
    const q = [root];
    while (q.length) {
      const id = q.shift()!;
      const n = nodes[id];
      if (n.kind !== 'op' || !n.requiresGrad) continue;
      n.slots.forEach((j, k) => {
        if (j === null || !nodes[j].requiresGrad || paths.has(j)) return;
        paths.set(j, `${paths.get(id)}.next_functions[${k}][0]`);
        q.push(j);
      });
    }
    return paths;
  }, [nodes, root]);

  const detailRows: [string, string][] = [];
  if (selNode.kind === 'leaf') {
    const g = gradOf(sel);
    detailRows.push([`${selNode.leafName}.is_leaf, .requires_grad`, `True, ${selNode.requiresGrad ? 'True' : 'False'}`]);
    detailRows.push([`${selNode.leafName}.grad_fn`, 'None']);
    if (selNode.requiresGrad && pathTo.has(sel)) detailRows.push([pathTo.get(sel)!.replace('y.grad_fn', 'y.grad_fn'), '<AccumulateGrad>']);
    detailRows.push([`${selNode.leafName}.grad`, g ? tensorTxt(g) : selNode.requiresGrad ? (en ? 'None (no backward yet)' : 'None (aún no hay backward)') : 'None (requires_grad=False)']);
  } else if (selVisible) {
    const isRoot = sel === root;
    const nm = isRoot ? 'y' : 't';
    detailRows.push([`${nm} = ${ellipsize(selNode.label, 34)}`, `${tensorTxt(selNode.value)}`]);
    if (selNode.op === 'detach') {
      detailRows.push([`${nm}.grad_fn, ${nm}.is_leaf`, 'None, True']);
      detailRows.push([`${nm}.requires_grad`, en ? 'False: shares memory, but not history' : 'False: comparte memoria, pero no historia']);
    } else if (!selNode.requiresGrad) {
      detailRows.push([`${nm}.grad_fn, ${nm}.requires_grad`, 'None, False']);
    } else {
      if (!isRoot && pathTo.has(sel)) detailRows.push([pathTo.get(sel)!, `<${GRAD_FN[selNode.op!]}>`]);
      else detailRows.push([`${nm}.grad_fn`, `<${GRAD_FN[selNode.op!]}>`]);
      detailRows.push([`${nm}.grad_fn.next_functions`, `(${selNode.slots.map((j) => `(${fnName(j)}, 0)`).join(', ')}${selNode.slots.length === 1 ? ',' : ''})`]);
      for (const s of selNode.saved) {
        const dead = freedNode(sel) && s.freeable;
        detailRows.push([`${nm}.grad_fn.${s.name}`, dead ? (en ? 'RuntimeError: already freed' : 'RuntimeError: ya liberado') : s.isTensor ? `tensor(${s.value})` : s.value]);
      }
      detailRows.push([`${nm}.is_leaf, ${nm}.grad`, en ? 'False, None (not a leaf: retain_grad())' : 'False, None (no es hoja: retain_grad())']);
    }
  }

  /* ---------- dibujo ---------- */
  const edgesDrawn: { from: number; to: number; k: number }[] = [];
  for (const id of forwardOrder) nodes[id].inputs.forEach((j, k) => edgesDrawn.push({ from: id, to: j, k }));

  const legend = [
    { label: en ? 'graph node (grad_fn)' : 'nodo del grafo (grad_fn)', color: C_GRAPH, kind: 'line' as const },
    { label: en ? 'traveling gradient' : 'gradiente que viaja', color: C_GRAD, kind: 'line' as const },
    { label: en ? 'outside the graph' : 'fuera del grafo', color: C_OFF, kind: 'dash' as const },
  ];

  const inputStyle: CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    fontFamily: mono,
    fontSize: '0.85rem',
    padding: '0.4rem 0.5rem',
    border: `1px solid ${parsed.error ? 'var(--danger-ink)' : 'var(--line-strong)'}`,
    borderRadius: 6,
    background: 'var(--surface)',
    color: 'var(--ink)',
  };

  return (
    <Widget
      onReset={() => {
        setPreset('relu');
        setSrc(PRESETS[0].src);
        setRg(DEFAULT_RG);
        setRetain(false);
        resetRun(false);
      }}
      hint={en ? 'Press ▶ to see forward record each `grad_fn` and backward traverse it in reverse. Select a node to inspect its `next_functions` and saved values.' : 'Pulsa ▶ y mira cómo el forward registra cada `grad_fn` y el backward lo recorre al revés. Pulsa un nodo para ver sus `next_functions` y lo que guarda.'}
      controls={
        <>
          <Select
            label={en ? 'Example' : 'Ejemplo'}
            value={preset}
            options={[...PRESETS.map((p) => ({ value: p.value as PresetKey, label: en ? PRESET_EN[p.value] : p.label })), ...(preset === 'custom' ? [{ value: 'custom' as PresetKey, label: en ? 'Custom expression' : 'Expresión propia' }] : [])]}
            onChange={(k) => {
              setPreset(k);
              const p = PRESETS.find((q) => q.value === k);
              if (p) setSrc(p.src);
            }}
          />
          <ControlGroup title={en ? 'Expression for y' : 'Expresión de y'}>
            <input
              aria-label={en ? 'PyTorch expression' : 'Expresión de PyTorch'}
              spellCheck={false}
              value={src}
              onChange={(e) => {
                setSrc(e.target.value);
                setPreset('custom');
              }}
              style={inputStyle}
            />
            {parsed.error && <div style={{ color: 'var(--danger-ink)', fontSize: '0.75rem', marginTop: 4 }}>{en ? parseErrorEn(parsed.error) : parsed.error}</div>}
            <div style={{ color: 'var(--ink-3)', fontSize: '0.72rem', marginTop: 4, fontFamily: mono }}>w = 2, b = −1, x = [1, −2, 3], u = [0.5, −1, 2]</div>
          </ControlGroup>
          <ControlGroup title="requires_grad">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.25rem 0.75rem' }}>
              {LEAVES.map((l) => (
                <Toggle key={l.name} label={`\`${l.name}\``} checked={rg[l.name]} onChange={(v) => setRg({ ...rg, [l.name]: v })} color={C_GRAPH} />
              ))}
            </div>
          </ControlGroup>
          <ControlGroup title={en ? 'After backward' : 'Después del backward'}>
            <Toggle label="`retain_graph=True`" checked={retain} onChange={setRetain} color={C_GRAD} />
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
              <Button onClick={backwardAgain} disabled={!backwardComplete} title={en ? 'y.backward() on the same graph' : 'y.backward() sobre el mismo grafo'}>
                {en ? 'backward again' : 'backward otra vez'}
              </Button>
              <Button onClick={newIteration} disabled={!finished} title={en ? 'new forward (new graph) and backward' : 'forward nuevo (grafo nuevo) y backward'}>
                {en ? 'another iteration' : 'otra iteración'}
              </Button>
              <Button onClick={zeroGrad} disabled={step === 0 && Object.keys(prior).length === 0}>
                zero_grad()
              </Button>
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="y" value={step >= F ? vec(rootVal, rootVal.length > 1 ? 2 : 3) : (en ? '(not computed)' : '(sin calcular)')} />
          {usedLeaves
            .filter((id) => nodes[id].requiresGrad)
            .map((id) => {
              const g = gradOf(id);
              return <Readout key={id} label={`${nodes[id].leafName}.grad`} value={g ? vec(g, g.length > 1 ? 2 : 3) : 'None'} color={C_GRAD} emphasis={!!g} />;
            })}
          <Readout label={en ? 'Live saved tensors' : 'Tensores guardados vivos'} value={String(savedNow)} />
          <Readout label={en ? 'Backward calls' : 'Llamadas a backward'} value={String(callsTotal)} />
          {!back.ok && finished && (
            <Callout tone="warn">
              <code style={{ fontFamily: mono, fontSize: '0.75rem', wordBreak: 'break-word' }}>{back.error}</code>
            </Callout>
          )}
          {againError && (
            <Callout tone="warn">
              <code style={{ fontFamily: mono, fontSize: '0.72rem', wordBreak: 'break-word' }}>{againError}</code>
              <div style={{ fontSize: '0.75rem', marginTop: 4 }}>
                <RichText text={en ? 'The previous backward ran without `retain_graph=True`. Enable it and press “another iteration”: `retain_graph` matters on the call that frees the graph, not the next one.' : 'El backward anterior se llamó sin `retain_graph=True`. Activa la casilla y pulsa «otra iteración»: el `retain_graph` cuenta en la llamada que libera, no en la siguiente.'} />
              </div>
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <Player stepper={stepper} label={stepLabel} />
        <svg width={W} height={lay.height} role="img" aria-label={en ? 'Expression autograd graph' : 'Grafo de autograd de la expresión'} style={{ display: 'block', overflow: 'visible', marginTop: 6 }}>
          <defs>
            <marker id="ag-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={C_GRAD} />
            </marker>
          </defs>
          {/* aristas: de cada operación a sus entradas */}
          {edgesDrawn.map(({ from, to, k }) => {
            if (!visible(from)) return null;
            const a = lay.pos.get(from)!;
            const b = lay.pos.get(to)!;
            const inGraph = nodes[from].requiresGrad && nodes[to].requiresGrad;
            const g = edgeGrad.get(`${from}-${to}`);
            const x1 = a.x;
            const y1 = r2(a.y + boxH / 2);
            const x2 = b.x;
            const y2 = r2(b.y - boxH / 2);
            const my = r2((y1 + y2) / 2);
            const d = `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`;
            // etiqueta en el punto t = 0.4 de la curva, más cerca del nodo que envía: no choca con la insignia del que recibe
            const tl = 0.4;
            const mx = r2(x1 + (x2 - x1) * (3 * tl * tl - 2 * tl ** 3));
            const ly = r2(y1 * (1 - tl) ** 3 + 3 * my * (1 - tl) * tl + y2 * tl ** 3);
            const firing = activeEvent && !activeEvent.accumulate && activeEvent.node === from && activeEvent.out.some((o) => o.to === to);
            return (
              <g key={`${from}-${to}-${k}`}>
                <path d={d} fill="none" stroke={g ? C_GRAD : inGraph ? 'var(--line-strong)' : C_OFF} strokeWidth={g ? (firing ? 3.2 : 2.2) : 1.3} strokeDasharray={inGraph ? undefined : '4 4'} opacity={inGraph || g ? 1 : 0.6} markerEnd={g ? 'url(#ag-arrow)' : undefined} />
                {g && (
                  // fondo opaco: el halo del texto no cubre los espacios y la arista se vería a través
                  <rect x={r2(mx - (ellipsize(vec(g), maxChars + 2).length * charW) / 2 - 3)} y={r2(ly - fs * 0.72)} width={r2(ellipsize(vec(g), maxChars + 2).length * charW + 6)} height={r2(fs * 1.44)} rx={3} fill="var(--viz-surface)" />
                )}
                {g && (
                  <text x={mx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize={fs} fontFamily={mono} fontWeight={650} fill={C_GRAD} style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 4 }}>
                    {ellipsize(vec(g), maxChars + 2)}
                  </text>
                )}
              </g>
            );
          })}
          {/* nodos */}
          {[...lay.pos.entries()].map(([id, p]) => {
            const n = nodes[id];
            const shown = visible(id);
            const w = lay.nodeW;
            const x = r2(p.x - w / 2);
            const y = r2(p.y - boxH / 2);
            const isLeaf = n.kind === 'leaf';
            const inGraph = n.requiresGrad;
            const justCreated = !isLeaf && n.order === fwdDone - 1 && step <= F && step > 0;
            const active = activeNode === id;
            const isSel = sel === id;
            const stroke = active ? C_GRAD : inGraph ? C_GRAPH : C_OFF;
            const fill = isLeaf && inGraph ? `color-mix(in srgb, ${C_GRAPH} 16%, var(--viz-surface))` : inGraph ? `color-mix(in srgb, ${C_GRAPH} 6%, var(--viz-surface))` : 'var(--viz-surface)';
            let l1: string;
            let l2: string;
            let l3: string;
            if (isLeaf) {
              const g = gradOf(id);
              l1 = `${n.leafName} = ${vec(n.value)}`;
              l2 = inGraph ? 'AccumulateGrad' : narrow ? 'rg=False' : 'requires_grad=False';
              l3 = inGraph ? `.grad = ${g ? vec(g) : 'None'}` : narrow ? (en ? 'no graph' : 'sin grafo') : (en ? 'not in graph' : 'no está en el grafo');
            } else {
              l1 = n.op === 'detach' ? 'detach()' : inGraph ? GRAD_FN[n.op!] : (en ? 'no grad_fn' : 'sin grad_fn');
              l2 = ellipsizeLeft(n.label, maxChars);
              l3 = `= ${vec(n.value)}`;
            }
            const nSaved = n.saved.filter((t) => t.isTensor).length;
            return (
              <g
                key={id}
                opacity={shown ? 1 : 0}
                style={{ cursor: shown ? 'pointer' : 'default', transition: 'opacity 0.35s' }}
                onClick={() => shown && setSelected(id)}
                role="button"
                aria-label={`${en ? 'node' : 'nodo'} ${l1}`}
              >
                {(active || justCreated) && <rect x={r2(x - 4)} y={r2(y - 4)} width={r2(w + 8)} height={boxH + 8} rx={10} fill="none" stroke={active ? C_GRAD : C_GRAPH} strokeWidth={2} opacity={0.45} />}
                <rect x={x} y={y} width={w} height={boxH} rx={7} fill={fill} stroke={stroke} strokeWidth={isSel ? 2.4 : inGraph ? 1.5 : 1.1} strokeDasharray={inGraph ? undefined : '4 3'} />
                <text x={p.x} y={r2(y + 15)} textAnchor="middle" fontSize={fs} fontFamily={mono} fontWeight={700} fill={inGraph ? 'var(--ink)' : 'var(--ink-3)'}>
                  {ellipsize(l1, maxChars)}
                </text>
                <text x={p.x} y={r2(y + 30)} textAnchor="middle" fontSize={fs - 0.5} fontFamily={mono} fill="var(--ink-2)">
                  {ellipsize(l2, maxChars)}
                </text>
                <text x={p.x} y={r2(y + 44)} textAnchor="middle" fontSize={fs - 0.5} fontFamily={mono} fontWeight={isLeaf && inGraph ? 700 : 400} fill={isLeaf && inGraph && gradOf(id) ? C_GRAD : 'var(--ink-2)'}>
                  {ellipsize(l3, maxChars)}
                </text>
                {!isLeaf && inGraph && nSaved > 0 && (
                  <g>
                    <title>{freedNode(id) ? (en ? 'saved tensors freed' : 'tensores guardados liberados') : (en ? `${nSaved} tensor(s) saved for backward` : `${nSaved} tensor(es) guardado(s) para el backward`)}</title>
                    <rect x={r2(x + w - 14)} y={r2(y - 7)} width={20} height={14} rx={4} fill={freedNode(id) ? 'var(--viz-surface)' : 'var(--viz-6)'} stroke="var(--viz-6)" strokeDasharray={freedNode(id) ? '2 2' : undefined} />
                    <text x={r2(x + w - 4)} y={r2(y + 3.5)} textAnchor="middle" fontSize={9.5} fontWeight={700} fontFamily={mono} fill={freedNode(id) ? 'var(--viz-6)' : 'var(--viz-surface)'}>
                      {freedNode(id) ? '×' : nSaved}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
          {step > 0 && back.ok && (
            <text x={r2(lay.pos.get(root)!.x)} y={14} textAnchor="middle" fontSize={fs} fontFamily={mono} fill="var(--ink-3)">
              {step > F ? (en ? 'y.backward(): initial gradient 1' : 'y.backward(): gradiente inicial 1') : step === F ? (en ? 'y.backward() starts here' : 'y.backward() empieza aquí') : ''}
            </text>
          )}
        </svg>
        <div style={{ marginTop: '0.25rem' }}>
          <Legend items={[...legend, { label: en ? 'saved tensors (× = freed)' : 'tensores guardados (× = liberados)', color: 'var(--viz-6)', kind: 'dot' as const }]} />
        </div>
        <div
          style={{
            marginTop: '0.5rem',
            border: '1px solid var(--line)',
            borderRadius: 8,
            background: 'var(--surface-2)',
            padding: '0.45rem 0.6rem',
            fontFamily: mono,
            fontSize: narrow ? '0.7rem' : '0.76rem',
            display: 'grid',
            gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)',
            columnGap: '0.75rem',
            rowGap: narrow ? 0 : '0.15rem',
          }}
        >
          {detailRows.map(([k, v], i) => (
            <div key={i} style={{ display: 'contents' }}>
              <div style={{ color: 'var(--syn-variable)', overflowWrap: 'anywhere', marginTop: narrow && i > 0 ? '0.3rem' : 0 }}>{k}</div>
              <div style={{ color: v.startsWith('RuntimeError') ? 'var(--danger-ink)' : 'var(--ink-2)', overflowWrap: 'anywhere' }}>{narrow ? `→ ${v}` : v}</div>
            </div>
          ))}
        </div>
        {selected === null && (
          <div style={{ fontSize: '0.72rem', color: 'var(--ink-3)', marginTop: 4 }}>
            <RichText text={en ? 'Details of root `y`. Select any node to see its details.' : 'Detalle de la raíz `y`. Pulsa cualquier nodo para ver el suyo.'} />
          </div>
        )}
      </div>
    </Widget>
  );
}
