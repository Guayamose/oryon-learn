import { useId, useState } from 'react';
import {
  Widget, Slider, Readout, Player, useStepper, RichText, num, r2, useWidth,
} from '@/widgets/kit';

type Name = 'a' | 'b' | 'c' | 'u' | 'v' | 'r' | 'f';
type Edge = { from: Name; to: Name; local: number; contribution: number; step: number };
const LABELS: Record<Name, string> = {
  a: 'a', b: 'b', c: 'c', u: 'u = a·b', v: 'v = u+c', r: 'r = ReLU(a)', f: 'f = v·r',
};
const CAPTIONS = [
  'Entradas disponibles', 'Forward: calcula u', 'Forward: calcula v', 'Forward: calcula r',
  'Forward: calcula f', 'Backward: siembra ∂f/∂f = 1', 'Backward: propaga f',
  'Backward: propaga v', 'Backward: propaga r hacia a', 'Backward: propaga u y acumula en a',
];

/** Propagación directa y reversa, con sumas explícitas en la bifurcación de a. */
export default function GraphBackprop({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const captions = en ? ['Inputs available', 'Forward: compute u', 'Forward: compute v', 'Forward: compute r', 'Forward: compute f', 'Backward: seed ∂f/∂f = 1', 'Backward: propagate f', 'Backward: propagate v', 'Backward: propagate r to a', 'Backward: propagate u and accumulate at a'] : CAPTIONS;
  const [a, setA] = useState(2);
  const [b, setB] = useState(-3);
  const [c, setC] = useState(4);
  const stepper = useStepper(CAPTIONS.length, { interval: 1000 });
  const [ref, width] = useWidth<HTMLDivElement>(700, 300);
  const markerId = useId().replace(/:/g, '');
  const step = stepper.step;
  const u = a * b;
  const v = u + c;
  const r = Math.max(0, a);
  const f = v * r;
  const gate = a > 0 ? 1 : 0;
  const values: Record<Name, number> = { a, b, c, u, v, r, f };
  const ready: Record<Name, boolean> = { a: true, b: true, c: true, u: step >= 1, v: step >= 2, r: step >= 3, f: step >= 4 };
  const gradients: Partial<Record<Name, number>> = {
    ...(step >= 5 ? { f: 1 } : {}),
    ...(step >= 6 ? { v: r, r: v } : {}),
    ...(step >= 7 ? { u: r, c: r } : {}),
    ...(step >= 8 ? { a: v * gate } : {}),
    ...(step >= 9 ? { a: v * gate + r * b, b: r * a } : {}),
  };
  const edges: Edge[] = [
    { from: 'f', to: 'v', local: r, contribution: r, step: 6 },
    { from: 'f', to: 'r', local: v, contribution: v, step: 6 },
    { from: 'v', to: 'u', local: 1, contribution: r, step: 7 },
    { from: 'v', to: 'c', local: 1, contribution: r, step: 7 },
    { from: 'r', to: 'a', local: gate, contribution: v * gate, step: 8 },
    { from: 'u', to: 'a', local: b, contribution: r * b, step: 9 },
    { from: 'u', to: 'b', local: a, contribution: r * a, step: 9 },
  ];
  const active: Name | null = [null, 'u', 'v', 'r', 'f', 'f', 'f', 'v', 'r', 'u'][step] as Name | null;
  const boxWidth = Math.min(110, width * 0.2);
  const boxHeight = 58;
  const positions: Record<Name, [number, number]> = {
    a: [width * 0.12, 45], b: [width * 0.12, 165], c: [width * 0.12, 285],
    u: [width * 0.38, 105], r: [width * 0.38, 270], v: [width * 0.63, 155], f: [width * 0.88, 215],
  };
  const links: [Name, Name][] = [['a', 'u'], ['b', 'u'], ['u', 'v'], ['c', 'v'], ['a', 'r'], ['v', 'f'], ['r', 'f']];
  const path = (from: Name, to: Name) => {
    const [x1, y1] = positions[from];
    const [x2, y2] = positions[to];
    const left = x1 + boxWidth / 2;
    const right = x2 - boxWidth / 2;
    const mid = (left + right) / 2;
    return `M ${r2(left)} ${r2(y1)} C ${r2(mid)} ${r2(y1)}, ${r2(mid)} ${r2(y2)}, ${r2(right)} ${r2(y2)}`;
  };
  const update = (setter: (x: number) => void, value: number) => { setter(value); stepper.reset(); };

  return (
    <Widget
      layout="bottom"
      hint={en ? 'Change a, b or c and advance from the forward pass. In the backward pass, follow contributions until they are summed at a.' : 'Cambia a, b o c y avanza desde el forward. En el backward sigue las contribuciones hasta su suma en a.'}
      onReset={() => { setA(2); setB(-3); setC(4); stepper.reset(); }}
      controls={<>
        <Slider label={en ? 'Input $a$' : 'Entrada $a$'} value={a} min={-5} max={5} step={0.25} onChange={(x) => update(setA, x)} />
        <Slider label={en ? 'Input $b$' : 'Entrada $b$'} value={b} min={-5} max={5} step={0.25} onChange={(x) => update(setB, x)} />
        <Slider label={en ? 'Input $c$' : 'Entrada $c$'} value={c} min={-5} max={5} step={0.25} onChange={(x) => update(setC, x)} />
        <Player stepper={stepper} label={(i) => `${i} / ${CAPTIONS.length - 1}`} />
      </>}
      readouts={<>
        <Readout label={en ? 'Step' : 'Paso'} value={captions[step]} />
        {step >= 8 && <Readout label={en ? 'Contribution to $a$ via ReLU' : 'Aporte a $a$ vía ReLU'} value={num(v * gate, 3)} />}
        {step >= 9 && <Readout label={en ? 'Contribution to $a$ via product' : 'Aporte a $a$ vía producto'} value={num(r * b, 3)} />}
        {step >= 9 && <Readout label={en ? 'Total gradient at $a$' : 'Gradiente total en $a$'} value={num(v * gate + r * b, 3)} emphasis />}
      </>}
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width="100%" height="330" viewBox={`0 0 ${width} 330`} role="img" aria-label={en ? 'Graph of f equal to a times b plus c, multiplied by ReLU of a' : 'Grafo de f igual a a por b más c, multiplicado por ReLU de a'}>
          <defs><marker id={markerId} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 8 4 L 0 8 z" fill="var(--ink-3)" /></marker></defs>
          {links.map(([from, to]) => <path key={`${from}-${to}`} d={path(from, to)} fill="none" stroke="var(--ink-3)" strokeWidth="1.5" markerEnd={`url(#${markerId})`} />)}
          {(Object.keys(positions) as Name[]).map((name) => {
            const [x, y] = positions[name];
            const grad = gradients[name];
            return <g key={name}>
              <rect x={r2(x - boxWidth / 2)} y={y - boxHeight / 2} width={r2(boxWidth)} height={boxHeight} rx="7" fill="var(--surface)" stroke={active === name ? 'var(--viz-1)' : 'var(--line-strong)'} strokeWidth={active === name ? 2.5 : 1.5} />
              <text x={r2(x)} y={y - 12} textAnchor="middle" fill="var(--ink)" fontSize={width < 430 ? 10 : 12} fontWeight="600">{LABELS[name]}</text>
              <text x={r2(x)} y={y + 5} textAnchor="middle" fill="var(--ink-2)" fontSize={width < 430 ? 10 : 11}>{ready[name] ? num(values[name], 2) : (en ? 'pending' : 'pendiente')}</text>
              <text x={r2(x)} y={y + 21} textAnchor="middle" fill="var(--ink-2)" fontSize={width < 430 ? 10 : 11}>{grad === undefined ? (en ? '∂: pending' : '∂: pendiente') : `∂: ${num(grad, 2)}${name === 'a' && step === 8 ? '*' : ''}`}</text>
            </g>;
          })}
        </svg>
      </div>
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.15rem 0 0.5rem' }}>
        {en ? 'Each box shows the value and accumulated gradient of f with respect to that node. The asterisk indicates a still partial sum.' : 'Cada caja muestra valor y gradiente acumulado de f respecto a ese nodo. El asterisco indica una suma todavía parcial.'}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 13rem), 1fr))', gap: '0.35rem' }}>
        {edges.map((edge) => <div key={`${edge.from}-${edge.to}`} style={{ minWidth: 0, padding: '0.35rem 0.45rem', border: `1px solid ${step === edge.step ? 'var(--viz-1)' : 'var(--line)'}`, borderRadius: '0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
          <span style={{ color: 'var(--ink)', fontWeight: 600 }}>{edge.from} → {edge.to}</span>
          {' · local: '}{step >= 4 ? num(edge.local, 2) : (en ? 'pending' : 'pendiente')}
          {en ? ' · contribution: ' : ' · aporte: '}{step >= edge.step ? num(edge.contribution, 2) : (en ? 'pending' : 'pendiente')}
        </div>)}
      </div>
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.5rem' }}>
        <RichText text={en ? 'Each contribution multiplies the accumulated gradient at the output node by the local derivative of the edge. At $a=0$, ReLU has no ordinary derivative: here we use the local convention $0$. For other values, its derivative is $1$ if $a>0$ and $0$ if $a<0$.' : 'Cada aporte multiplica el gradiente acumulado del nodo de salida por la derivada local de la arista. En $a=0$, ReLU no tiene derivada ordinaria: aquí usamos el convenio local $0$. Para otros valores, su derivada es $1$ si $a>0$ y $0$ si $a<0$.'} />
      </div>
    </Widget>
  );
}
