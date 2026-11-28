import { useMemo, useState } from 'react';
import {
  Widget, Plot, Curve, FunctionGraph, PointMark, Draggable, Slider,
  Segmented, Button, Readout, Legend, RichText, num, useNarrow, type Vec2,
} from '@/widgets/kit';

type Target = 'smooth' | 'editable';
type Editing = 'nodes' | 'target';
const TARGET = 'var(--viz-1)';
const APPROX = 'var(--viz-2)';
const HANDLE = 'var(--viz-4)';
const TARGET_HANDLE = 'var(--viz-3)';
const smooth = (x: number) => 4 * x * (1 - x);
const TARGET_XS = [0, 0.25, 0.5, 0.75, 1];
const initialTarget = TARGET_XS.map((x) => smooth(x));
const clampY = (y: number) => Math.max(-0.25, Math.min(1.25, y));
const grid = Array.from({ length: 1001 }, (_, i) => i / 1000);

/** La curva editable une linealmente cinco puntos de abscisa fija. */
function targetAt(mode: Target, controls: number[], x: number) {
  if (mode === 'smooth') return smooth(x);
  const k = Math.min(3, Math.max(0, Math.floor(x * 4)));
  const t = (x - TARGET_XS[k]) * 4;
  return controls[k] * (1 - t) + controls[k + 1] * t;
}

function uniformNodes(n: number, target: (x: number) => number): Vec2[] {
  return Array.from({ length: n + 1 }, (_, i) => [i / n, target(i / n)]);
}

function slopes(nodes: Vec2[]) {
  return nodes.slice(0, -1).map((node, i) => (nodes[i + 1][1] - node[1]) / (nodes[i + 1][0] - node[0]));
}

/** Implementa directamente la red con ReLU(x) y una ReLU por codo interior. */
function reluValue(x: number, nodes: Vec2[], s: number[]) {
  let y = nodes[0][1] + s[0] * Math.max(0, x);
  for (let i = 1; i < s.length; i++) y += (s[i] - s[i - 1]) * Math.max(0, x - nodes[i][0]);
  return y;
}

/** Construye una red ReLU de una capa a partir de sus cambios de pendiente. */
export default function ReLUBumpBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Target>('smooth');
  const [editing, setEditing] = useState<Editing>('nodes');
  const [controls, setControls] = useState<number[]>(initialTarget);
  const [nodes, setNodes] = useState<Vec2[]>(() => uniformNodes(4, smooth));
  const [chosen, setChosen] = useState(1);
  const narrow = useNarrow();
  const n = nodes.length - 1;
  const target = (x: number) => targetAt(mode, controls, x);
  const s = useMemo(() => slopes(nodes), [nodes]);
  const errors = grid.map((x) => Math.abs(reluValue(x, nodes, s) - target(x)));
  const maxError = Math.max(...errors);
  const largest = errors.indexOf(maxError);
  const isUniform = nodes.every(([x], i) => Math.abs(x - i / n) < 1e-8);
  const interpolates = nodes.every(([x, y]) => Math.abs(y - target(x)) < 1e-8);
  const boundApplies = mode === 'smooth' && isUniform && interpolates;
  const activeNeurons = (Math.abs(s[0]) > 1e-10 ? 1 : 0) + s.slice(1).filter((v, i) => Math.abs(v - s[i]) > 1e-10).length;
  const k = n > 1 ? Math.min(chosen, n - 1) : 0;

  const placeUniform = (count: number) => {
    setNodes(uniformNodes(count, target));
    setChosen(Math.min(chosen, Math.max(1, count - 1)));
  };
  const moveNode = (i: number, p: Vec2) => {
    setNodes((old) => old.map((node, j) => {
      if (j !== i) return node;
      const x = i === 0 ? 0 : i === old.length - 1 ? 1 : Math.max(old[i - 1][0] + 0.02, Math.min(old[i + 1][0] - 0.02, p[0]));
      return [x, clampY(p[1])];
    }));
  };
  const changeMode = (m: Target) => {
    setMode(m);
    setEditing('nodes');
    setNodes(uniformNodes(n, (x) => targetAt(m, controls, x)));
  };

  return (
    <Widget
      layout="bottom"
      hint={en ? 'Drag the bends and their heights. Interpolate again or place equally spaced bends; you can also edit the target by points.' : 'Arrastra los codos y sus alturas. Interpola de nuevo o coloca codos equiespaciados; también puedes editar el objetivo por puntos.'}
      onReset={() => { setMode('smooth'); setEditing('nodes'); setControls(initialTarget); setNodes(uniformNodes(4, smooth)); setChosen(1); }}
      controls={<>
        <Segmented label={en ? 'Target' : 'Objetivo'} value={mode} onChange={changeMode} options={[{ value: 'smooth', label: en ? 'Smooth parabola' : 'Parábola suave' }, { value: 'editable', label: en ? 'Editable target' : 'Objetivo editable' }]} />
        {mode === 'editable' && <Segmented label={en ? 'Drag' : 'Arrastrar'} value={editing} onChange={setEditing} options={[{ value: 'nodes', label: en ? 'Network bends' : 'Codos de la red' }, { value: 'target', label: en ? 'Target points' : 'Puntos del objetivo' }]} />}
        <Slider label={en ? 'Number of intervals $n$' : 'Número de intervalos $n$'} value={n} min={1} max={12} step={1} onChange={placeUniform} format={(v) => num(v, 0)} />
        {n > 2 && <Slider label={en ? 'Selected interior bend' : 'Codo interior seleccionado'} value={k} min={1} max={n - 1} step={1} onChange={setChosen} format={(v) => num(v, 0)} color={HANDLE} />}
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Button onClick={() => setNodes((old) => old.map(([x]): Vec2 => [x, target(x)]))}>{en ? 'Interpolate at these bends' : 'Interpolar en estos codos'}</Button>
          <Button onClick={() => placeUniform(n)}>{en ? 'Equally spaced bends' : 'Codos equiespaciados'}</Button>
        </div>
      </>}
      readouts={<>
        <Readout label={en ? 'Maximum error on 1001-point grid' : 'Error máximo en malla de 1001 puntos'} value={num(maxError, 5)} emphasis />
        <Readout label={en ? 'Location of grid maximum' : 'Lugar del máximo en la malla'} value={num(grid[largest], 3)} />
        <Readout label={en ? 'ReLU neurons' : 'Neuronas ReLU'} value={en ? `${n} at most` : `${n} como máximo`} />
        <Readout label={en ? 'Nonzero coefficients' : 'Coeficientes no nulos'} value={en ? `${activeNeurons} of ${n}` : `${activeNeurons} de ${n}`} />
        <Readout label={en ? 'Initial slope $s_0$' : 'Pendiente inicial $s_0$'} value={num(s[0], 3)} />
        {k > 0 && <Readout label={en ? `Bend ${k}: position and slope change` : `Codo ${k}: posición y cambio de pendiente`} value={`${num(nodes[k][0], 3)}; ${num(s[k] - s[k - 1], 3)}`} />}
        {boundApplies && <Readout label={en ? 'Continuous bound $1/n^2$' : 'Cota continua $1/n^2$'} value={num(1 / (n * n), 5)} />}
      </>}
    >
      <Plot x={[-0.08, 1.08]} y={[-0.3, 1.3]} equal={false} height={narrow ? 300 : 360} grid="major" xLabel="x" ariaLabel={en ? 'Target function and approximation with a ReLU network' : 'Función objetivo y aproximación con una red ReLU'}>
        <FunctionGraph f={target} domain={[0, 1]} color={TARGET} width={2.5} />
        <Curve points={nodes} color={APPROX} width={2.5} />
        <PointMark at={[grid[largest], reluValue(grid[largest], nodes, s)]} color="var(--ink-2)" r={4} hollow />
        {k > 0 && <PointMark at={nodes[k]} color={HANDLE} r={10} hollow />}
        {nodes.map((p, i) => editing === 'nodes'
          ? <Draggable key={i} value={p} onChange={(point) => moveNode(i, point)} color={HANDLE} r={6} name={en ? `network node ${i}` : `nodo ${i} de la red`} />
          : <PointMark key={i} at={p} color={HANDLE} r={5} />)}
        {mode === 'editable' && editing === 'target' && TARGET_XS.map((x, i) => <Draggable key={`target-${i}`} value={[x, controls[i]]} onChange={(p) => setControls((old) => old.map((v, j) => i === j ? clampY(p[1]) : v))} color={TARGET_HANDLE} r={7} name={en ? `target point ${i}` : `punto ${i} del objetivo`} />)}
      </Plot>
      <Legend items={[
        { label: en ? 'Target' : 'Objetivo', color: TARGET, kind: 'line' },
        { label: en ? 'ReLU network' : 'Red ReLU', color: APPROX, kind: 'line' },
        { label: en ? 'Network nodes' : 'Nodos de la red', color: HANDLE, kind: 'dot' },
        ...(mode === 'editable' && editing === 'target' ? [{ label: en ? 'Target points' : 'Puntos del objetivo', color: TARGET_HANDLE, kind: 'dot' as const }] : []),
        { label: en ? 'Grid maximum' : 'Máximo en la malla', color: 'var(--ink-2)', kind: 'dot' },
      ]} />
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.5rem' }}>
        <RichText text={en ? String.raw`The network exactly represents the orange curve on $[0,1]$: $y_0+s_0\operatorname{ReLU}(x)+\sum_{i=1}^{n-1}(s_i-s_{i-1})\operatorname{ReLU}(x-t_i)$. The first weight gives the initial slope and each bend changes it. Output weights with magnitude greater than $10^{-10}$ count as nonzero. The editable target is linear between five points; after changing it, interpolate again if you want it to match at the nodes.` : String.raw`La red representa exactamente el trazado naranja en $[0,1]$: $y_0+s_0\operatorname{ReLU}(x)+\sum_{i=1}^{n-1}(s_i-s_{i-1})\operatorname{ReLU}(x-t_i)$. El primer peso da la pendiente inicial y cada codo cambia la pendiente. Se cuentan como no nulos los pesos de salida de magnitud mayor que $10^{-10}$. El objetivo editable es lineal entre cinco puntos; al modificarlo, interpola otra vez si quieres que coincida en los nodos.`} />
        <div style={{ marginTop: '0.35rem' }}><RichText text={en ? String.raw`For $f(x)=4x(1-x)$, we have $\sup|f''|=8$. If equally spaced nodes interpolate the parabola, the error over all of $[0,1]$ is at most $8/(8n^2)=1/n^2$. The displayed maximum is calculated only on a grid and may be less than the continuous error.` : String.raw`Para $f(x)=4x(1-x)$ se cumple $\sup|f''|=8$. Si los nodos equiespaciados interpolan la parábola, el error en todo $[0,1]$ es como máximo $8/(8n^2)=1/n^2$. El máximo mostrado se calcula solo sobre una malla y puede ser menor que el error continuo.`} /></div>
      </div>
    </Widget>
  );
}
