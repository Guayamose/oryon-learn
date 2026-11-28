import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Polygon,
  Arrow,
  Draggable,
  HeatmapImage,
  PointMark,
  Select,
  Segmented,
  Slider,
  Toggle,
  Readout,
  Legend,
  Callout,
  RichText,
  useThemeTokens,
  useNarrow,
  num,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, diverging, divNum, mixScore, gaussNodes, type F2 } from './lib';
import SafeField from './SafeField';

/*
  Interactivo 3 de m03-l12: lo que sale por el borde.
  Pregunta: ¿por qué el flujo por la frontera de una región es exactamente la integral de la divergencia dentro?
  El lector mueve y redimensiona una región (rectángulo o elipse) en un campo. Se calcula por cuadratura de
  Gauss-Legendre el flujo ∮ F·n ds (flechas normales: rojas si sale, azules si entra) y ∬ div F dA; coinciden. Con
  «celdas» se subdivide el rectángulo: cada celda pierde por sus cuatro lados exactamente div F · área (aprox.) y
  las salidas por las aristas interiores se cancelan por parejas, de modo que la suma de las celdas es el flujo por
  el borde. La fuente puntual (x, y)/|x|² tiene div F = 0 fuera del origen y flujo 2π: el teorema falla si F no es C¹.
*/

type FKey = 'wavy' | 'quad' | 'score' | 'source' | 'rot';
interface FSpec {
  label: string;
  F: F2;
  div: (p: Vec2) => number;
}

const FIELDS: Record<FKey, FSpec> = {
  wavy: {
    label: 'Ondulado: (sen 1.1x + 0.3y, cos 0.9y − 0.2x)',
    F: (p) => [Math.sin(1.1 * p[0]) + 0.3 * p[1], Math.cos(0.9 * p[1]) - 0.2 * p[0]],
    div: (p) => 1.1 * Math.cos(1.1 * p[0]) - 0.9 * Math.sin(0.9 * p[1]),
  },
  quad: {
    label: 'Cuadrático: (0.4x² − 0.2, 0.6xy), div = 1.4x',
    F: (p) => [0.4 * p[0] * p[0] - 0.2, 0.6 * p[0] * p[1]],
    div: (p) => 1.4 * p[0],
  },
  score: {
    label: 'Score de la mezcla gaussiana, ∇log p',
    F: mixScore,
    div: (p) => divNum(mixScore, p, 1e-4),
  },
  rot: {
    label: 'Rotación (−y, x): div = 0',
    F: (p) => [-p[1], p[0]],
    div: () => 0,
  },
  source: {
    label: 'Fuente puntual (x, y)/(x² + y²): div = 0 salvo en el origen',
    F: (p) => {
      const q = Math.max(1e-10, p[0] * p[0] + p[1] * p[1]);
      return [p[0] / q, p[1] / q];
    },
    div: () => 0,
  },
};

const LX = 3.6;
const LY = 2.7;
type Shape = 'rect' | 'ellipse';

const NODES1 = gaussNodes(-1, 1, 8);
const NODES_IN = gaussNodes(-1, 1, 6);
const NODES_T = gaussNodes(0, 2 * Math.PI, 24);
const NODES_R = gaussNodes(0, 1, 3);
const NODES_EDGE = gaussNodes(-1, 1, 2);

/** Flujo saliente de F a través del rectángulo [x0, x1] × [y0, y1]. */
function rectFlux(F: F2, x0: number, x1: number, y0: number, y1: number, nodes = NODES1): number {
  const hx = (x1 - x0) / 2;
  const hy = (y1 - y0) / 2;
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  let s = 0;
  for (const { t, w } of nodes) {
    const x = mx + hx * t;
    const y = my + hy * t;
    s += w * hy * (F([x1, y])[0] - F([x0, y])[0]);
    s += w * hx * (F([x, y1])[1] - F([x, y0])[1]);
  }
  return s;
}

export default function DivergenceRegion({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fk, setFk] = useState<FKey>('wavy');
  const [shape, setShape] = useState<Shape>('rect');
  const [c, setC] = useState<Vec2>([0.4, 0.2]);
  const [ab, setAb] = useState<Vec2>([1.2, 0.9]);
  const [cells, setCells] = useState(false);
  const [k, setK] = useState(4);
  const tk = useThemeTokens();
  const narrow = useNarrow();
  const spec = FIELDS[fk];
  const [a, b] = ab;

  const res = useMemo(() => {
    const F = spec.F;
    let flux = 0;
    let inner = 0;
    if (shape === 'rect') {
      flux = rectFlux(F, c[0] - a, c[0] + a, c[1] - b, c[1] + b);
      for (const u of NODES_IN) for (const v of NODES_IN) inner += u.w * v.w * a * b * spec.div([c[0] + a * u.t, c[1] + b * v.t]);
    } else {
      for (const { t, w } of NODES_T) flux += w * (F([c[0] + a * Math.cos(t), c[1] + b * Math.sin(t)])[0] * b * Math.cos(t) + F([c[0] + a * Math.cos(t), c[1] + b * Math.sin(t)])[1] * a * Math.sin(t));
      for (const r of NODES_R) for (const th of NODES_T) inner += r.w * th.w * a * b * r.t * spec.div([c[0] + a * r.t * Math.cos(th.t), c[1] + b * r.t * Math.sin(th.t)]);
    }
    const area = shape === 'rect' ? 4 * a * b : Math.PI * a * b;
    // celdas (solo rectángulo)
    const cellData: { x0: number; x1: number; y0: number; y1: number; out: number }[] = [];
    let cellSum = 0;
    if (shape === 'rect' && cells) {
      for (let i = 0; i < k; i++)
        for (let j = 0; j < k; j++) {
          const x0 = c[0] - a + (2 * a * i) / k;
          const x1 = c[0] - a + (2 * a * (i + 1)) / k;
          const y0 = c[1] - b + (2 * b * j) / k;
          const y1 = c[1] - b + (2 * b * (j + 1)) / k;
          const out = rectFlux(F, x0, x1, y0, y1, NODES_EDGE);
          cellData.push({ x0, x1, y0, y1, out });
          cellSum += out;
        }
    }
    // flechas normales sobre el borde
    const normals: { p: Vec2; n: Vec2; fn: number }[] = [];
    if (shape === 'rect') {
      const per = 6;
      for (let i = 0; i < per; i++) {
        const u = -1 + (2 * (i + 0.5)) / per;
        normals.push({ p: [c[0] + a, c[1] + b * u], n: [1, 0], fn: F([c[0] + a, c[1] + b * u])[0] });
        normals.push({ p: [c[0] - a, c[1] + b * u], n: [-1, 0], fn: -F([c[0] - a, c[1] + b * u])[0] });
        normals.push({ p: [c[0] + a * u, c[1] + b], n: [0, 1], fn: F([c[0] + a * u, c[1] + b])[1] });
        normals.push({ p: [c[0] + a * u, c[1] - b], n: [0, -1], fn: -F([c[0] + a * u, c[1] - b])[1] });
      }
    } else {
      const m = 28;
      for (let i = 0; i < m; i++) {
        const t = (2 * Math.PI * (i + 0.5)) / m;
        const p: Vec2 = [c[0] + a * Math.cos(t), c[1] + b * Math.sin(t)];
        const nn: Vec2 = [Math.cos(t) / a, Math.sin(t) / b];
        const nl = Math.hypot(nn[0], nn[1]);
        const n: Vec2 = [nn[0] / nl, nn[1] / nl];
        const f = F(p);
        normals.push({ p, n, fn: f[0] * n[0] + f[1] * n[1] });
      }
    }
    return { flux, inner, area, cellData, cellSum, normals };
  }, [fk, shape, c, ab, cells, k]); // eslint-disable-line react-hooks/exhaustive-deps

  const heat = useMemo(() => (v: number) => diverging(tk.divNeg, tk.surface, tk.divPos, 0.5 * Math.tanh(v / 1.6)), [tk.divNeg, tk.surface, tk.divPos]);
  const heatF = useMemo(() => (x: number, y: number) => spec.div([x, y]), [spec]);

  const inside = shape === 'rect' ? Math.abs(c[0]) < a && Math.abs(c[1]) < b : (c[0] / a) ** 2 + (c[1] / b) ** 2 < 1;
  const diff = res.flux - res.inner;
  const sing = fk === 'source' && inside;

  const rectPts: Vec2[] = [
    [c[0] - a, c[1] - b],
    [c[0] + a, c[1] - b],
    [c[0] + a, c[1] + b],
    [c[0] - a, c[1] + b],
  ];
  const ellPts: Vec2[] = Array.from({ length: 97 }, (_, i) => [c[0] + a * Math.cos((2 * Math.PI * i) / 96), c[1] + b * Math.sin((2 * Math.PI * i) / 96)] as Vec2);

  const lenScale = 0.5;
  const clampLen = (fn: number) => Math.max(-1.1, Math.min(1.1, lenScale * fn));

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setFk('wavy');
        setShape('rect');
        setC([0.4, 0.2]);
        setAb([1.2, 0.9]);
        setCells(false);
        setK(4);
      }}
      hint={en ? "Drag the center and corner of the region. For the rectangle, turn on cells. Try the point source: move the origin inside and outside." : "Arrastra el centro y la esquina de la región. Con el rectángulo, activa las celdas. Prueba la fuente puntual: lleva el origen dentro y fuera."}
      controls={
        <>
          <Select label={en ? "Field" : "Campo"} value={fk} options={(Object.keys(FIELDS) as FKey[]).map((q) => ({ value: q, label: en ? ({ wavy: 'Wavy: (sin 1.1x + 0.3y, cos 0.9y − 0.2x)', quad: 'Quadratic: (0.4x² − 0.2, 0.6xy), div = 1.4x', score: 'Gaussian mixture score, ∇log p', rot: 'Rotation (−y, x): div = 0', source: 'Point source (x, y)/(x² + y²): div = 0 except at origin' } as const)[q] : FIELDS[q].label }))} onChange={setFk} />
          <Segmented
            label={en ? "Region" : "Región"}
            value={shape}
            options={[
              { value: 'rect', label: en ? 'Rectangle' : 'Rectángulo' },
              { value: 'ellipse', label: en ? 'Ellipse' : 'Elipse' },
            ]}
            onChange={(v) => {
              setShape(v);
              if (v === 'ellipse') setCells(false);
            }}
          />
          <Toggle label={en ? "Subdivide into cells" : "Subdividir en celdas"} checked={cells && shape === 'rect'} disabled={shape !== 'rect'} onChange={setCells} />
          <Slider label={en ? "Cells per side" : "Celdas por lado"} value={k} min={2} max={8} step={1} onChange={setK} disabled={!(cells && shape === 'rect')} format={(v) => `${v} × ${v}`} />
        </>
      }
      readouts={
        <>
          <Readout label={(en ? 'Flux $\\oint_{\\partial\\Omega} \\vb{F}\\cdot\\vb{n}\\,\\dd s$' : 'Flujo $\\oint_{\\partial\\Omega} \\vb{F}\\cdot\\vb{n}\\,\\dd s$')} value={num(res.flux, 5)} emphasis />
          <Readout label={'$\\iint_{\\Omega} \\operatorname{div}\\vb{F}\\,\\dd A$'} value={num(res.inner, 5)} emphasis />
          <Readout label={en ? "Difference" : "Diferencia"} value={num(diff, 5)} />
          <Readout label={(en ? 'Area of $\\Omega$' : 'Área de $\\Omega$')} value={num(res.area, 3)} />
          <Readout label={(en ? 'Mean $\\operatorname{div}\\vb{F}$ (flux / area)' : '$\\operatorname{div}\\vb{F}$ medio (flujo / área)')} value={num(res.flux / res.area, 3)} />
          {cells && shape === 'rect' && <Readout label={(en ? '$\\sum$ of cell outflows' : '$\\sum$ de las salidas de las celdas')} value={num(res.cellSum, 5)} />}
          <Callout tone={sing ? 'warn' : 'good'}>
            <RichText
              text={
                sing
                  ? (en ? 'The origin is inside: $\\operatorname{div}\\vb{F} = 0$ wherever $\\vb{F}$ is defined, but the flux is $2\\pi$. The field is not $C^1$ at the origin and the theorem does not apply. Move it outside the region and the two values agree again.' : 'El origen está dentro: $\\operatorname{div}\\vb{F} = 0$ en todos los puntos donde $\\vb{F}$ está definido, pero el flujo es $2\\pi$. El campo no es $C^1$ en el origen y el teorema no se aplica. Si lo sacas de la región, las dos cifras vuelven a coincidir.')
                  : (en ? 'The values agree: what exits through the boundary is exactly what is created inside.' : 'Las dos cifras coinciden: lo que sale por el borde es exactamente lo que se crea dentro.')
              }
            />
          </Callout>
        </>
      }
    >
      <Plot x={[-LX, LX]} y={[-LY, LY]} ticks={false} grid={false} axes={false} ariaLabel={en ? "Region in a vector field with flux normals" : "Región en un campo vectorial con las normales de flujo"}>
        <HeatmapImage f={heatF} color={heat} resolution={narrow ? 70 : 100} opacity={0.6} />
        <SafeField f={FIELDS[fk].F} step={0.72} scale={0.4} color="var(--ink-3)" />
        {shape === 'rect' && !cells && <Polygon points={rectPts} fill="var(--viz-surface)" fillOpacity={0.18} stroke="var(--ink)" width={2.5} />}
        {shape === 'ellipse' && <Polygon points={ellPts} fill="var(--viz-surface)" fillOpacity={0.18} stroke="var(--ink)" width={2.5} />}
        {cells &&
          shape === 'rect' &&
          res.cellData.map((q, i) => {
            const ar = (q.x1 - q.x0) * (q.y1 - q.y0);
            return <Polygon key={i} points={[[q.x0, q.y0], [q.x1, q.y0], [q.x1, q.y1], [q.x0, q.y1]]} fill={diverging(tk.divNeg, tk.surface, tk.divPos, 0.55 * Math.tanh(q.out / ar / 1.4))} fillOpacity={0.8} stroke="var(--ink-2)" width={1} />;
          })}
        {cells && shape === 'rect' && k <= 4 && res.cellData.map((q, i) => (
          <PlotText key={`t${i}`} at={[(q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2]} style={{ fontSize: 10.5 }}>
            {num(q.out, 2)}
          </PlotText>
        ))}
        {cells && shape === 'rect' && <Polygon points={rectPts} fill="none" fillOpacity={0} stroke="var(--ink)" width={2.5} />}
        {res.normals.map((q, i) => {
          const len = clampLen(q.fn);
          if (Math.abs(len) < 0.04) return null;
          return <Arrow key={i} from={q.p} to={[q.p[0] + q.n[0] * len, q.p[1] + q.n[1] * len]} color={q.fn > 0 ? 'var(--div-pos)' : 'var(--div-neg)'} width={2.4} headSize={7} />;
        })}
        {fk === 'source' && <PointMark at={[0, 0]} color="var(--ink)" r={4.5} />}
        <Draggable value={c} onChange={(p) => setC([Math.max(-LX + a, Math.min(LX - a, p[0])), Math.max(-LY + b, Math.min(LY - b, p[1]))])} color="var(--ink)" r={7} name={en ? "Region center" : "Centro de la región"} snap={0.05} />
        <Draggable
          value={[c[0] + a, c[1] + b]}
          onChange={(p) => setAb([Math.max(0.3, Math.min(LX - Math.abs(c[0]), p[0] - c[0])), Math.max(0.3, Math.min(LY - Math.abs(c[1]), p[1] - c[1]))])}
          color="var(--viz-1)"
          r={6}
          name={en ? "Region corner" : "Esquina de la región"}
          snap={0.05}
        />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'red arrow: outward ($\\vb{F}\\cdot\\vb{n} > 0$)' : 'flecha roja: sale ($\\vb{F}\\cdot\\vb{n} > 0$)', color: 'var(--div-pos)', kind: 'arrow' },
            { label: en ? 'blue arrow: inward' : 'flecha azul: entra', color: 'var(--div-neg)', kind: 'arrow' },
            { label: en ? 'background: $\\operatorname{div}\\vb{F}$' : 'fondo: $\\operatorname{div}\\vb{F}$', color: 'var(--div-pos)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
