import { useId, useMemo, useState } from 'react';
import {
  Widget, Slider, Readout, Player, useStepper, RichText, num, r2,
} from '@/widgets/kit';

type Edge = { node: Value; local: number };

/** Un escalar conserva sus padres, derivadas locales y un adjunto acumulable. */
class Value {
  grad = 0;
  constructor(public data: number, public op: string, public parents: Edge[] = []) {}
  backward() {
    for (const edge of this.parents) {
      edge.node.grad += this.grad * edge.local;
      if (!Number.isFinite(edge.node.grad) || Math.abs(edge.node.grad) > 1e12) throw new Error('El gradiente supera el límite numérico del visor.');
    }
  }
}

type Token = { kind: 'number' | 'name' | 'symbol'; text: string };
type Program = { nodes: Value[]; frames: (number[] | null)[] };
const MAX_NODES = 18;
const MAX_SOURCE = 120;
const MAX_VALUE = 1e8;

/** Tokenizador y descenso recursivo con gramática cerrada; no ejecuta código escrito. */
function parseExpression(source: string, inputs: Record<string, number>): Program {
  const tokens: Token[] = [];
  let pos = 0;
  while (pos < source.length) {
    const rest = source.slice(pos);
    const whitespace = /^\s+/.exec(rest);
    if (whitespace) { pos += whitespace[0].length; continue; }
    const number = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(rest);
    if (number) { tokens.push({ kind: 'number', text: number[0] }); pos += number[0].length; continue; }
    const name = /^[A-Za-z_][A-Za-z_0-9]*/.exec(rest);
    if (name) { tokens.push({ kind: 'name', text: name[0] }); pos += name[0].length; continue; }
    if ('+-*/^()'.includes(rest[0])) { tokens.push({ kind: 'symbol', text: rest[0] }); pos++; continue; }
    throw new Error('Símbolo no admitido en la expresión.');
  }
  let cursor = 0;
  let count = 0;
  const variables: Record<string, Value> = {};
  const make = (data: number, op: string, parents: Edge[] = []) => {
    count++;
    if (count > MAX_NODES) throw new Error('El grafo supera el límite de 18 nodos.');
    if (!Number.isFinite(data) || Math.abs(data) > MAX_VALUE || parents.some((p) => !Number.isFinite(p.local) || Math.abs(p.local) > MAX_VALUE)) {
      throw new Error('Valor o derivada local fuera del rango admitido.');
    }
    return new Value(data, op, parents);
  };
  const peek = () => tokens[cursor]?.text;
  const take = (s: string) => { if (peek() === s) { cursor++; return true; } return false; };
  const expect = (s: string) => { if (!take(s)) throw new Error('Se esperaba «' + s + '».'); };

  const atom = (): Value => {
    const token = tokens[cursor++];
    if (!token) throw new Error('Falta una expresión.');
    if (token.kind === 'number') return make(Number(token.text), token.text);
    if (token.text === '(') { const inside = expression(); expect(')'); return inside; }
    if (token.kind !== 'name') throw new Error('Se esperaba un número, variable o función.');
    if (['a', 'b', 'c'].includes(token.text)) {
      if (!variables[token.text]) variables[token.text] = make(inputs[token.text], token.text);
      return variables[token.text];
    }
    if (!['tanh', 'relu', 'exp', 'log'].includes(token.text)) throw new Error('Nombre no admitido: ' + token.text + '.');
    expect('(');
    const x = expression();
    expect(')');
    if (token.text === 'tanh') {
      const y = Math.tanh(x.data);
      return make(y, 'tanh', [{ node: x, local: 1 - y * y }]);
    }
    if (token.text === 'relu') return make(Math.max(0, x.data), 'ReLU', [{ node: x, local: x.data > 0 ? 1 : 0 }]);
    if (token.text === 'exp') {
      const y = Math.exp(x.data);
      return make(y, 'exp', [{ node: x, local: y }]);
    }
    if (x.data <= 0) throw new Error('log necesita un argumento positivo.');
    return make(Math.log(x.data), 'log', [{ node: x, local: 1 / x.data }]);
  };
  const power = (): Value => {
    const x = atom();
    if (!take('^')) return x;
    const sign = take('-') ? -1 : (take('+'), 1);
    const exponent = tokens[cursor++];
    if (!exponent || exponent.kind !== 'number' || !/^\d+$/.test(exponent.text)) throw new Error('El exponente debe ser un entero constante.');
    const n = sign * Number(exponent.text);
    if (Math.abs(n) > 6) throw new Error('El exponente entero debe estar entre −6 y 6.');
    if (x.data === 0 && n <= 0) throw new Error('Cero no admite exponente cero o negativo en este visor.');
    return make(x.data ** n, '^' + n, [{ node: x, local: n === 0 ? 0 : n * x.data ** (n - 1) }]);
  };
  const unary = (): Value => {
    if (take('+')) return unary();
    if (take('-')) { const x = unary(); return make(-x.data, 'neg', [{ node: x, local: -1 }]); }
    return power();
  };
  const term = (): Value => {
    let left = unary();
    while (peek() === '*' || peek() === '/') {
      const op = tokens[cursor++].text;
      const right = unary();
      if (op === '*') left = make(left.data * right.data, '×', [{ node: left, local: right.data }, { node: right, local: left.data }]);
      else {
        if (right.data === 0) throw new Error('No se puede dividir por cero.');
        left = make(left.data / right.data, '÷', [{ node: left, local: 1 / right.data }, { node: right, local: -left.data / (right.data * right.data) }]);
      }
    }
    return left;
  };
  function expression(): Value {
    let left = term();
    while (peek() === '+' || peek() === '-') {
      const op = tokens[cursor++].text;
      const right = term();
      left = make(op === '+' ? left.data + right.data : left.data - right.data, op, [{ node: left, local: 1 }, { node: right, local: op === '+' ? 1 : -1 }]);
    }
    return left;
  }
  if (!tokens.length) throw new Error('Escribe una expresión.');
  const root = expression();
  if (cursor !== tokens.length) throw new Error('Hay texto inesperado después de la expresión.');
  const nodes: Value[] = [];
  const seen = new Set<Value>();
  const visit = (node: Value) => {
    if (seen.has(node)) return;
    seen.add(node);
    node.parents.forEach((edge) => visit(edge.node));
    nodes.push(node);
  };
  visit(root);
  nodes.forEach((node) => { node.grad = 0; });
  const frames: (number[] | null)[] = [null];
  root.grad = 1;
  frames.push(nodes.map((node) => node.grad));
  for (const node of [...nodes].reverse()) {
    node.backward();
    frames.push(nodes.map((item) => item.grad));
  }
  return { nodes, frames };
}

const short = (x: number) => Math.abs(x) >= 10000 || (Math.abs(x) < 0.001 && x !== 0) ? x.toExponential(2) : num(x, 3);
const shortOp = (op: string) => op.length > 12 ? op.slice(0, 9) + '…' : op;
const depthOf = (node: Value): number => node.parents.length ? Math.max(...node.parents.map((edge) => depthOf(edge.node))) + 1 : 0;

/** Construye y recorre un DAG escalar a partir de una expresión limitada. */
export default function LiveGraphBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [source, setSource] = useState('tanh(a*b+c)');
  const [a, setA] = useState(1);
  const [b, setB] = useState(2);
  const [c, setC] = useState(-1);
  const arrow = useId().replace(/:/g, '');
  const result = useMemo(() => {
    try { return { program: parseExpression(source, { a, b, c }), error: '' }; }
    catch (e) {
      const message = e instanceof Error ? e.message : 'Expresión inválida.';
      const translations: Record<string, string> = {
        'El gradiente supera el límite numérico del visor.': 'The gradient exceeds the viewer’s numeric limit.',
        'Símbolo no admitido en la expresión.': 'Unsupported symbol in the expression.',
        'El grafo supera el límite de 18 nodos.': 'The graph exceeds the 18-node limit.',
        'Valor o derivada local fuera del rango admitido.': 'Value or local derivative outside the allowed range.',
        'Falta una expresión.': 'An expression is missing.',
        'Se esperaba un número, variable o función.': 'Expected a number, variable or function.',
        'log necesita un argumento positivo.': 'log requires a positive argument.',
        'El exponente debe ser un entero constante.': 'The exponent must be a constant integer.',
        'El exponente entero debe estar entre −6 y 6.': 'The integer exponent must be between −6 and 6.',
        'Cero no admite exponente cero o negativo en este visor.': 'Zero cannot have a zero or negative exponent in this viewer.',
        'No se puede dividir por cero.': 'Cannot divide by zero.',
        'Escribe una expresión.': 'Enter an expression.',
        'Hay texto inesperado después de la expresión.': 'Unexpected text after the expression.',
        'Expresión inválida.': 'Invalid expression.',
      };
      return { program: null, error: en ? translations[message] ?? message.replace(/^Se esperaba «(.*)»\.$/, 'Expected “$1”.').replace(/^Nombre no admitido: (.*)\.$/, 'Unsupported name: $1.') : message };
    }
  }, [source, a, b, c, en]);
  const program = result.program;
  const stepper = useStepper(program?.frames.length ?? 2, { interval: 900 });
  const step = Math.min(stepper.step, (program?.frames.length ?? 1) - 1);
  const nodes = program?.nodes ?? [];
  const current = step >= 2 ? nodes[nodes.length - (step - 1)] : undefined;
  const currentIndex = current ? nodes.indexOf(current) : -1;
  const grads = program?.frames[step] ?? null;
  const depths = nodes.map(depthOf);
  const maxDepth = Math.max(0, ...depths);
  const rows = Array.from({ length: maxDepth + 1 }, (_, level) => nodes.map((_, i) => i).filter((i) => depths[i] === level));
  const diagramWidth = Math.max(520, 165 * (maxDepth + 1));
  const diagramHeight = Math.max(130, Math.max(1, ...rows.map((row) => row.length)) * 88 + 22);
  const locations = nodes.map((_, i) => ({ x: 78 + 165 * depths[i], y: 55 + 88 * rows[depths[i]].indexOf(i) }));
  const update = (setter: (v: number) => void, value: number) => { setter(value); stepper.reset(); };

  return (
    <Widget
      layout="bottom"
      hint={en ? 'Write an expression, change the inputs and step through backward. Scroll the graph horizontally if it does not fit.' : 'Escribe una expresión, cambia las entradas y avanza el backward. Desplaza el grafo horizontalmente si no cabe.'}
      onReset={() => { setSource('tanh(a*b+c)'); setA(1); setB(2); setC(-1); stepper.reset(); }}
      controls={<>
        <label style={{ display: 'block', minWidth: 0, color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {en ? 'Expression' : 'Expresión'}
          <input type="text" value={source} maxLength={MAX_SOURCE} onChange={(e) => { setSource(e.target.value); stepper.reset(); }} spellCheck={false} style={{ boxSizing: 'border-box', display: 'block', width: '100%', minWidth: 0, marginTop: '0.3rem', padding: '0.5rem', border: '1px solid var(--line-strong)', borderRadius: '0.35rem', background: 'var(--surface)', color: 'var(--ink)' }} />
        </label>
        <Slider label={en ? 'Input $a$' : 'Entrada $a$'} value={a} min={-3} max={3} step={0.25} onChange={(x) => update(setA, x)} />
        <Slider label={en ? 'Input $b$' : 'Entrada $b$'} value={b} min={-3} max={3} step={0.25} onChange={(x) => update(setB, x)} />
        <Slider label={en ? 'Input $c$' : 'Entrada $c$'} value={c} min={-3} max={3} step={0.25} onChange={(x) => update(setC, x)} />
        {program && <Player stepper={stepper} label={(i) => i === 0 ? (en ? 'Before backward' : 'Sin backward') : i === 1 ? (en ? 'Seed' : 'Semilla') : (en ? 'Visit ' : 'Visita ') + (i - 1) + ' / ' + nodes.length} />}
      </>}
      readouts={<>
        {program && <Readout label={en ? 'Output' : 'Salida'} value={short(nodes[nodes.length - 1].data)} />}
        {program && <Readout label={en ? 'Graph nodes' : 'Nodos del grafo'} value={nodes.length + ' / ' + MAX_NODES} />}
        {current && <Readout label={en ? 'Visited node' : 'Nodo visitado'} value={'#' + (currentIndex + 1) + ' (' + shortOp(current.op) + ')'} />}
      </>}
    >
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginBottom: '0.4rem' }}>
        {en ? 'Decimal numbers, variables a, b, c; +, -, *, /, parentheses and power ^ with a constant integer exponent between -6 and 6. Functions: tanh, relu, exp and log. Maximum 120 characters and 18 nodes; values and local derivatives cannot exceed 10^8 in magnitude, nor gradients 10^12.' : 'Números decimales, variables a, b, c; +, -, *, /, paréntesis y potencia ^ con exponente entero constante entre -6 y 6. Funciones: tanh, relu, exp y log. Máximo 120 caracteres y 18 nodos; el módulo de valores y derivadas locales no puede superar 10^8, ni el de gradientes 10^12.'}
      </div>
      {result.error ? <div role="alert" style={{ color: 'var(--ink)', padding: '0.7rem', border: '1px solid var(--line-strong)', borderRadius: '0.4rem' }}>{result.error}</div> : <>
        <div tabIndex={0} role="region" aria-label={en ? 'Horizontally scrollable graph' : 'Grafo desplazable horizontalmente'} style={{ overflowX: 'auto', maxWidth: '100%', border: '1px solid var(--line)', borderRadius: '0.4rem' }}>
          <svg width={diagramWidth} height={diagramHeight} role="img" aria-label={en ? 'Scalar graph in topological order; scroll horizontally to see all of it' : 'Grafo escalar en orden topológico; desplaza horizontalmente para verlo completo'}>
            <defs><marker id={arrow} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 8 4 L 0 8 z" fill="var(--ink-3)" /></marker></defs>
            {nodes.flatMap((node, i) => node.parents.map((edge, j) => {
              const parent = nodes.indexOf(edge.node);
              const x1 = locations[parent].x + 58, x2 = locations[i].x - 58;
              const y1 = locations[parent].y + (j - (node.parents.length - 1) / 2) * 8, y2 = locations[i].y + (j - (node.parents.length - 1) / 2) * 8;
              const d = 'M ' + r2(x1) + ' ' + r2(y1) + ' C ' + r2((x1 + x2) / 2) + ' ' + r2(y1) + ', ' + r2((x1 + x2) / 2) + ' ' + r2(y2) + ', ' + r2(x2) + ' ' + r2(y2);
              return <path key={i + '-' + j} d={d} fill="none" stroke="var(--ink-3)" strokeWidth="1.3" markerEnd={'url(#' + arrow + ')'} />;
            }))}
            {nodes.map((node, i) => {
              const { x, y } = locations[i];
              const visited = step >= 2 && i >= nodes.length - (step - 1);
              return <g key={i}>
                <title>{node.op}</title>
                <rect x={r2(x - 58)} y={r2(y - 31)} width="116" height="62" rx="6" fill="var(--surface)" stroke={currentIndex === i ? 'var(--viz-1)' : 'var(--line-strong)'} strokeWidth={currentIndex === i ? 2.5 : 1.5} />
                <text x={r2(x)} y={r2(y - 12)} textAnchor="middle" fill="var(--ink)" fontSize="12" fontWeight="600">{'#' + (i + 1) + ' ' + shortOp(node.op)}</text>
                <text x={r2(x)} y={r2(y + 4)} textAnchor="middle" fill="var(--ink-2)" fontSize="11">{(en ? 'value ' : 'valor ') + short(node.data)}</text>
                <text x={r2(x)} y={r2(y + 20)} textAnchor="middle" fill="var(--ink-2)" fontSize="11">{grads ? '∂ ' + short(grads[i]) + (visited ? '' : (en ? ' (partial)' : ' (parcial)')) : (en ? '∂ pending' : '∂ pendiente')}</text>
              </g>;
            })}
          </svg>
        </div>
        <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.45rem' }}>
          {en ? 'The numbers are a forward topological order. Backward seeds 1 at the output and visits nodes in reverse order; gradients not yet visited may be partial.' : 'Los números son un orden topológico del forward. El backward siembra 1 en la salida y visita los nodos en orden inverso; los gradientes todavía no visitados pueden ser parciales.'}
        </div>
        {current && <div style={{ marginTop: '0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
          {current.parents.length ? current.parents.map((edge, i) => <div key={i}>
            {'#' + (currentIndex + 1) + ' → #' + (nodes.indexOf(edge.node) + 1) + (en ? ': local derivative ' : ': derivada local ') + short(edge.local) + (en ? ', contribution ' : ', aporte ') + short(edge.local * (grads?.[currentIndex] ?? 0)) + '.'}
          </div>) : (en ? 'A leaf does not propagate to other nodes.' : 'Una hoja no propaga a más nodos.')}
        </div>}
        <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.4rem' }}>
          <RichText text={en ? 'Repeated references to a variable share a node and each edge adds its contribution. The viewer clears gradients when building each graph; for ReLU at zero it adopts the local convention $0$. Division by zero and nonpositive logarithms are rejected.' : 'Las referencias repetidas a una variable comparten nodo y cada arista suma su aporte. El visor pone a cero los gradientes al construir cada grafo; para ReLU en cero adopta el convenio local $0$. División por cero y logaritmos no positivos se rechazan.'} />
        </div>
      </>}
    </Widget>
  );
}
