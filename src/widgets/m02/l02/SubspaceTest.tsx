import { useEffect, useState, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import {
  Widget,
  Plot,
  Arrow,
  Segment,
  InfiniteLine,
  Polygon,
  PointMark,
  DraggableVector,
  Label,
  Slider,
  Select,
  Button,
  Callout,
  Legend,
  RichText,
  ROLE,
  fmt,
  type Vec2,
} from '@/widgets/kit';

/*
  ¿Es un subespacio?
  El usuario elige un conjunto S del plano y arrastra dos de sus elementos u, w (restringidos a S) y un escalar λ.
  Se dibujan u + w y λu: si salen de S se marcan en rojo, lo que revela qué condición del criterio de subespacio falla.
*/

type SetId = 'line0' | 'line1' | 'union' | 'half' | 'disk';

const norm = (v: Vec2): Vec2 => {
  const n = Math.hypot(v[0], v[1]);
  return [v[0] / n, v[1] / n];
};
const D1 = norm([2, 1]);
const D2 = norm([-1, 1.6]);
const Q: Vec2 = [0, 1.5];
const R = 2;
const TOL = 1e-6;

const onLine = (p: Vec2, q: Vec2, d: Vec2) => Math.abs((p[0] - q[0]) * d[1] - (p[1] - q[1]) * d[0]) < TOL * (1 + Math.hypot(...p));
const projLine = (p: Vec2, q: Vec2, d: Vec2): Vec2 => {
  const t = (p[0] - q[0]) * d[0] + (p[1] - q[1]) * d[1];
  return [q[0] + t * d[0], q[1] + t * d[1]];
};
const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

interface SetSpec {
  label: string;
  tex: string;
  contains: (p: Vec2) => boolean;
  project: (p: Vec2) => Vec2;
  subspace: boolean;
  verdict: string;
  start: { u: Vec2; w: Vec2; lambda: number };
  counter?: { u: Vec2; w: Vec2; lambda: number };
}

const SETS: Record<SetId, SetSpec> = {
  line0: {
    label: 'Recta por el origen',
    tex: 'S = \\{t(2, 1)\\}',
    contains: (p) => onLine(p, [0, 0], D1),
    project: (p) => projLine(p, [0, 0], D1),
    subspace: true,
    verdict: 'Es un subespacio: contiene $\\vb{0}$ y cualquier combinación $a\\vb{u} + b\\vb{w}$ de vectores de la recta sigue en ella. No busques contraejemplo: no lo hay.',
    start: { u: projLine([1.8, 0.9], [0, 0], D1), w: projLine([-0.8, -0.4], [0, 0], D1), lambda: 1.5 },
  },
  line1: {
    label: 'Recta desplazada',
    tex: 'S = \\{(0, 1.5) + t(2, 1)\\}',
    contains: (p) => onLine(p, Q, D1),
    project: (p) => projLine(p, Q, D1),
    subspace: false,
    verdict: 'No es un subespacio: no contiene $\\vb{0}$, y la suma de dos de sus puntos cae en la paralela desplazada el doble (en rojo). Es un subespacio **afín**: un subespacio trasladado.',
    start: { u: projLine([1.5, 2.2], Q, D1), w: projLine([-2.2, 0.4], Q, D1), lambda: 1.5 },
    counter: { u: projLine([1.5, 2.2], Q, D1), w: projLine([-1.2, 1.0], Q, D1), lambda: 0 },
  },
  union: {
    label: 'Unión de dos rectas',
    tex: 'S = \\{t(2, 1)\\} \\cup \\{t(-1, 1.6)\\}',
    contains: (p) => onLine(p, [0, 0], D1) || onLine(p, [0, 0], D2),
    project: (p) => {
      const a = projLine(p, [0, 0], D1);
      const b = projLine(p, [0, 0], D2);
      return dist(a, p) <= dist(b, p) ? a : b;
    },
    subspace: false,
    verdict: 'No es un subespacio: es cerrado por escalares, pero la suma de dos vectores de rectas distintas se sale de ambas.',
    start: { u: projLine([1.6, 0.8], [0, 0], D1), w: projLine([0.6, 0.3], [0, 0], D1), lambda: -1 },
    counter: { u: projLine([1.6, 0.8], [0, 0], D1), w: projLine([-0.9, 1.44], [0, 0], D2), lambda: -1 },
  },
  half: {
    label: 'Semiplano $y \\ge 0$',
    tex: 'S = \\{(x, y) : y \\ge 0\\}',
    contains: (p) => p[1] >= -TOL,
    project: (p) => [p[0], Math.max(0, p[1])],
    subspace: false,
    verdict: 'No es un subespacio: es cerrado por la suma y por escalares $\\lambda \\ge 0$ (es un **cono convexo**), pero no por escalares negativos.',
    start: { u: [1.2, 1.4], w: [-2, 0.6], lambda: 1.8 },
    counter: { u: [1.2, 1.4], w: [-2, 0.6], lambda: -1 },
  },
  disk: {
    label: 'Disco de radio 2',
    tex: 'S = \\{\\vb{x} : \\norm{\\vb{x}} \\le 2\\}',
    contains: (p) => Math.hypot(...p) <= R + TOL,
    project: (p) => {
      const n = Math.hypot(...p);
      return n > R ? [(p[0] * R) / n, (p[1] * R) / n] : p;
    },
    subspace: false,
    verdict: 'No es un subespacio: un subespacio distinto de $\\{\\vb{0}\\}$ nunca está acotado, porque contiene $\\lambda\\vb{u}$ para todo $\\lambda$.',
    start: { u: [0.8, 0.5], w: [-0.3, 0.7], lambda: 1.5 },
    counter: { u: [1.4, 0.7], w: [0.6, 1.3], lambda: 2.5 },
  },
};

const OPTIONS = (Object.keys(SETS) as SetId[]).map((id) => ({ value: id, label: SETS[id].label.replace('$y \\ge 0$', 'y ≥ 0') }));

function SetShape({ id }: { id: SetId }) {
  const fill = 'var(--ink-3)';
  const lineBand = (q: Vec2, d: Vec2, key: string) => (
    <g key={key}>
      <InfiniteLine point={q} direction={d} color={fill} width={9} opacity={0.14} />
      <InfiniteLine point={q} direction={d} color={fill} width={1.6} opacity={0.75} />
    </g>
  );
  if (id === 'line0') return lineBand([0, 0], D1, 'a');
  if (id === 'line1') return lineBand(Q, D1, 'a');
  if (id === 'union') return <g>{[lineBand([0, 0], D1, 'a'), lineBand([0, 0], D2, 'b')]}</g>;
  if (id === 'half')
    return (
      <g>
        <Polygon points={[[-20, 0], [20, 0], [20, 20], [-20, 20]]} fill={fill} fillOpacity={0.12} width={0} stroke="none" />
        <InfiniteLine point={[0, 0]} direction={[1, 0]} color={fill} width={1.6} opacity={0.75} />
      </g>
    );
  const pts: Vec2[] = Array.from({ length: 121 }, (_, i) => [R * Math.cos((2 * Math.PI * i) / 120), R * Math.sin((2 * Math.PI * i) / 120)]);
  return <Polygon points={pts} fill={fill} fillOpacity={0.12} stroke={fill} width={1.6} />;
}

function Check1({ ok, label, locale }: { ok: boolean; label: string; locale: 'es' | 'en' }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--ink)' }}>
      <span
        style={{
          display: 'inline-grid',
          placeItems: 'center',
          width: 20,
          height: 20,
          borderRadius: '50%',
          flex: 'none',
          background: ok ? 'color-mix(in srgb, var(--status-good) 16%, transparent)' : 'color-mix(in srgb, var(--status-critical) 16%, transparent)',
          color: ok ? 'var(--success-ink)' : 'var(--danger-ink)',
        }}
        aria-hidden="true"
      >
        {ok ? <Check size={13} strokeWidth={3} /> : <X size={13} strokeWidth={3} />}
      </span>
      <RichText text={label} />
      <span style={{ marginLeft: 'auto', fontSize: 'var(--text-xs)', fontWeight: 600, color: ok ? 'var(--success-ink)' : 'var(--danger-ink)' }}>{ok ? (locale === 'en' ? 'yes' : 'sí') : 'no'}</span>
    </div>
  );
}

/** Criterio de subespacio en el plano: ¿se queda dentro del conjunto la suma de dos elementos y un múltiplo? */
export default function SubspaceTest({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [id, setId] = useState<SetId>('half');
  const spec = SETS[id];
  const [u, setU] = useState<Vec2>(spec.start.u);
  const [w, setW] = useState<Vec2>(spec.start.w);
  const [lambda, setLambda] = useState(spec.start.lambda);

  const [revealed, setRevealed] = useState(false);
  const choose = (nid: SetId) => {
    setId(nid);
    setU(SETS[nid].start.u);
    setW(SETS[nid].start.w);
    setLambda(SETS[nid].start.lambda);
    setRevealed(false);
  };
  const sum: Vec2 = [u[0] + w[0], u[1] + w[1]];
  const mult: Vec2 = [lambda * u[0], lambda * u[1]];
  const zeroIn = spec.contains([0, 0]);
  const sumIn = spec.contains(sum);
  const multIn = spec.contains(mult);
  const failing = !zeroIn || !sumIn || !multIn;
  useEffect(() => {
    if (failing) setRevealed(true);
  }, [failing]);
  const good = 'var(--viz-5)';
  const gridSnap = id === 'half' || id === 'disk' ? 0.05 : undefined;
  const bad = 'var(--status-critical)';

  // un resultado casi nulo no lleva etiqueta: se montaría sobre la del origen
  const result = (p: Vec2, ok: boolean, tex: string, off: Vec2): ReactNode => (
    <g>
      <Arrow to={p} color={ok ? good : bad} width={2.5} dashed={!ok} label={Math.hypot(p[0], p[1]) < 0.2 ? undefined : tex} labelOffset={off} />
      {!ok && <PointMark at={p} r={6} color={bad} hollow />}
    </g>
  );

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag $\\vb{u}$ and $\\vb{w}$ (they stay in $S$) and change $\\lambda$. Can you move $\\vb{u} + \\vb{w}$ or $\\lambda\\vb{u}$ outside $S$?" : "Arrastra $\\vb{u}$ y $\\vb{w}$ (se mueven dentro de $S$) y cambia $\\lambda$. ¿Puedes sacar $\\vb{u} + \\vb{w}$ o $\\lambda\\vb{u}$ de $S$?"}
      onReset={() => choose('half')}
      controls={
        <>
          <Select label={en ? "Set $S$" : "Conjunto $S$"} value={id} onChange={choose} options={en ? [{ value: 'line0', label: 'Line through origin' }, { value: 'line1', label: 'Offset line' }, { value: 'union', label: 'Union of two lines' }, { value: 'half', label: 'Half-plane y ≥ 0' }, { value: 'disk', label: 'Disk of radius 2' }] : OPTIONS} />
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)', marginTop: -4 }}>
            <RichText text={`$${spec.tex}$`} />
          </div>
          <Slider label={en ? "Scalar $\\lambda$" : "Escalar $\\lambda$"} value={lambda} min={-2.5} max={2.5} step={0.1} onChange={setLambda} format={(v) => fmt(v, 1)} />
          <div>
            <Button
              onClick={() => {
                setRevealed(true);
                if (!spec.counter) return;
                setU(spec.counter.u);
                setW(spec.counter.w);
                setLambda(spec.counter.lambda);
              }}
            >
              {spec.counter ? (en ? 'Show a counterexample' : 'Mostrar un contraejemplo') : (en ? 'Show the answer' : 'Ver la respuesta')}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Check1 locale={locale} ok={zeroIn} label="$\vb{0} \in S$" />
          <Check1 locale={locale} ok={sumIn} label="$\vb{u} + \vb{w} \in S$" />
          <Check1 locale={locale} ok={multIn} label="$\lambda\vb{u} \in S$" />
          {revealed ? (
            <Callout tone={spec.subspace ? 'good' : 'warn'}>
              <RichText text={en ? ({
line0: 'This is a subspace: it contains $\\vb{0}$ and every combination $a\\vb{u} + b\\vb{w}$ of vectors on the line remains on it. There is no counterexample.',
line1: 'Not a subspace: it excludes $\\vb{0}$, and the sum of two points lies on a parallel line displaced twice as far (red). It is an **affine** subspace: a translated subspace.',
union: 'Not a subspace: scalar multiplication is closed, but the sum of vectors from different lines lies on neither.',
half: 'Not a subspace: it is closed under addition and scalars $\\lambda \\ge 0$ (a **convex cone**) but not under negative scalars.',
disk: 'Not a subspace: a subspace other than $\\{\\vb{0}\\}$ is never bounded, since it contains $\\lambda\\vb{u}$ for every $\\lambda$.',
})[id] : spec.verdict} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={en ? "Find $\\vb{u}, \\vb{w} \\in S$ and a $\\lambda$ that move the result outside $S$, or convince yourself none exist." : "Busca $\\vb{u}, \\vb{w} \\in S$ y un $\\lambda$ que saquen el resultado de $S$, o convéncete de que no existen."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '0 2px 8px' }}>
        <Legend
          items={[
            { label: (en ? 'set $S$' : 'conjunto $S$'), color: 'var(--ink-3)', kind: 'area' },
            { label: '$\\vb{u}$', color: ROLE.u, kind: 'arrow' },
            { label: '$\\vb{w}$', color: 'var(--viz-2)', kind: 'arrow' },
            { label: (en ? 'result in $S$' : 'resultado en $S$'), color: good, kind: 'arrow' },
            { label: (en ? 'result outside $S$' : 'resultado fuera de $S$'), color: bad, kind: 'dash' },
          ]}
        />
      </div>
      <Plot x={[-4.5, 4.5]} y={[-3.2, 3.8]} ariaLabel={en ? "Set S in the plane, two elements, their sum and a scalar multiple" : "Conjunto S del plano, dos de sus elementos, su suma y un múltiplo"}>
        <SetShape id={id} />
        {id === 'line1' && !sumIn && <InfiniteLine point={[2 * Q[0], 2 * Q[1]]} direction={D1} color={bad} width={1.2} opacity={0.45} />}
        <Segment from={u} to={sum} color="var(--ink-3)" width={1.2} dashed />
        <Segment from={w} to={sum} color="var(--ink-3)" width={1.2} dashed />
        {result(sum, sumIn, '\\vb{u}+\\vb{w}', [16, -12])}
        {result(mult, multIn, '\\lambda\\vb{u}', [20, 10])}
        {zeroIn ? <PointMark at={[0, 0]} r={3.5} color="var(--ink-2)" /> : <PointMark at={[0, 0]} r={5} color={bad} hollow />}
        {!zeroIn && <Label at={[0, 0]} tex={Math.hypot(mult[0], mult[1]) < 0.2 ? '\\lambda\\vb{u} = \\vb{0} \\notin S' : '\\vb{0} \\notin S'} offset={[0, 18]} />}
        {/* en las rectas no se redondea: el redondeo deshacía la proyección y las flechas del teclado no avanzaban */}
        <DraggableVector value={u} onChange={(p) => setU(spec.project(p))} color={ROLE.u} label="\vb{u}" snap={gridSnap} name="u" />
        <DraggableVector value={w} onChange={(p) => setW(spec.project(p))} color="var(--viz-2)" label="\vb{w}" snap={gridSnap} name="w" />
      </Plot>
    </Widget>
  );
}
