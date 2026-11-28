import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Polygon,
  Arrow,
  Draggable,
  HeatmapImage,
  PointMark,
  Segmented,
  Slider,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  usePlot,
  useThemeTokens,
  useNarrow,
  num,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, mix, shoelace, windingNumber, resampleClosed, sample } from './lib';

/*
  Interactivo 4 de m03-l12: el planímetro de Green.
  Pregunta: ¿por qué una integral de línea mide un área, y por qué el signo depende del sentido de giro?
  El lector dibuja a mano una curva cerrada (o elige una). El área sale como ½∮(x dy − y dx): suma de los
  triángulos con signo que barre el radio vector desde un punto O, que se puede arrastrar. Cambia el barrido y los
  colores, pero la suma no: es independiente de O. Con la curva recorrida en sentido horario el área sale negativa,
  y en una curva que se cruza cada región cuenta tantas veces como su número de vueltas. Se contrasta con el
  conteo ∬ n(x) dA sobre una rejilla de celdas.
*/

const LX = 4;
const LY = 3;
const N_DEFAULT = 72;

type PresetKey = 'ccw' | 'cw' | 'square' | 'star' | 'limacon';

function build(k: PresetKey): Vec2[] {
  switch (k) {
    case 'ccw':
      return sample((t) => [0.6 + 1.3 * Math.cos(t), 0.3 + 1.3 * Math.sin(t)], N_DEFAULT);
    case 'cw':
      return sample((t) => [0.6 + 1.3 * Math.cos(-t), 0.3 + 1.3 * Math.sin(-t)], N_DEFAULT);
    case 'square':
      return resampleClosed(
        [
          [-0.8, -0.9],
          [1.6, -0.9],
          [1.6, 1.5],
          [-0.8, 1.5],
        ],
        N_DEFAULT,
      );
    case 'star':
      return Array.from({ length: 10 }, (_, i) => {
        const rr = i % 2 === 0 ? 1.8 : 0.75;
        const a = Math.PI / 2 + (Math.PI * i) / 5;
        return [0.4 + rr * Math.cos(a), 0.1 + rr * Math.sin(a)] as Vec2;
      });
    case 'limacon':
      return sample((t) => {
        const rr = 0.55 * (1 + 2 * Math.cos(t));
        return [0.5 + rr * Math.cos(t), 0.1 + rr * Math.sin(t)];
      }, 140);
  }
}

const PRESET_LABEL: Record<PresetKey, string> = {
  ccw: 'Círculo antihorario',
  cw: 'Círculo horario',
  square: 'Cuadrado',
  star: 'Estrella',
  limacon: 'Lazo interior (se cruza)',
};

function DrawSurface({ onLive, onEnd }: { onLive: (p: Vec2[] | null) => void; onEnd: (p: Vec2[]) => void }) {
  const { svg, invert, width, height } = usePlot();
  const pts = useRef<Vec2[]>([]);
  const active = useRef(false);
  const toMath = (e: RPointerEvent): Vec2 => {
    const r = svg!.getBoundingClientRect();
    return invert(((e.clientX - r.left) * width) / r.width, ((e.clientY - r.top) * height) / r.height);
  };
  return (
    <rect
      x={0}
      y={0}
      width={width}
      height={height}
      fill="transparent"
      style={{ touchAction: 'none', cursor: 'crosshair' }}
      onPointerDown={(e) => {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        active.current = true;
        pts.current = [toMath(e)];
        onLive([...pts.current]);
      }}
      onPointerMove={(e) => {
        if (!active.current) return;
        const p = toMath(e);
        const last = pts.current[pts.current.length - 1];
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.06) {
          pts.current.push(p);
          onLive([...pts.current]);
        }
      }}
      onPointerUp={() => {
        if (!active.current) return;
        active.current = false;
        const q = pts.current;
        onLive(null);
        if (q.length >= 8) onEnd(q);
      }}
      onPointerCancel={() => {
        active.current = false;
        onLive(null);
      }}
    />
  );
}

export default function GreenPlanimeter({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [pts, setPts] = useState<Vec2[]>(() => build('ccw'));
  const [O, setO] = useState<Vec2>([-1.9, -1.1]);
  const [frac, setFrac] = useState(1);
  const [view, setView] = useState<'fan' | 'turns'>('fan');
  const [live, setLive] = useState<Vec2[] | null>(null);
  const tk = useThemeTokens();
  const narrow = useNarrow();
  const n = pts.length;

  const res = useMemo(() => {
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      cx += ((a[0] + b[0]) / 2) * (b[1] - a[1]);
      cy += -((a[1] + b[1]) / 2) * (b[0] - a[0]);
    }
    // conteo sobre una rejilla de celdas de 0.1 × 0.1: ∬ n(x) dA
    const h = 0.1;
    let count = 0;
    let wmax = 0;
    let wmin = 0;
    for (let x = -LX + h / 2; x < LX; x += h)
      for (let y = -LY + h / 2; y < LY; y += h) {
        const w = windingNumber(pts, [x, y]);
        count += w;
        if (w > wmax) wmax = w;
        if (w < wmin) wmin = w;
      }
    return { xdy: cx, ydx: cy, grid: count * h * h, wmax, wmin, total0: shoelace(pts) };
  }, [pts]); // eslint-disable-line react-hooks/exhaustive-deps

  const A = shoelace(pts, O);
  const m = Math.floor(frac * n + 1e-9);
  const tri = useMemo(
    () =>
      pts.map((p, i) => {
        const q = pts[(i + 1) % n];
        const s = 0.5 * ((p[0] - O[0]) * (q[1] - O[1]) - (q[0] - O[0]) * (p[1] - O[1]));
        return { p, q, s };
      }),
    [pts, O, n],
  );
  let partial = 0;
  for (let i = 0; i < Math.min(m, n); i++) partial += tri[i].s;

  const heat = useMemo(
    () => (v: number) => {
      const w = Math.round(v);
      if (w === 0) return tk.surface;
      return w > 0 ? mix(tk.surface, tk.viz[0], Math.min(1, 0.28 * w)) : mix(tk.surface, tk.viz[7], Math.min(1, 0.28 * -w));
    },
    [tk.surface, tk.viz],
  );
  const heatF = useMemo(() => (x: number, y: number) => windingNumber(pts, [x, y]), [pts]);

  const orient = Math.abs(res.total0) < 1e-6 ? (en ? 'zero' : 'nula') : res.total0 > 0 ? (en ? 'counterclockwise (positive)' : 'antihorario (positiva)') : (en ? 'clockwise (negative)' : 'horario (negativa)');

  let note: string;
  if (res.wmax >= 2 || res.wmin <= -2)
    note = en ? `The curve crosses itself: some regions have winding number ${res.wmax >= 2 ? res.wmax : res.wmin}, and count that many times. The line integral measures $\\iint n(\\vb{x})\\,\\dd A$, not geometric area.` : `La curva se cruza: hay regiones con número de vueltas ${res.wmax >= 2 ? res.wmax : res.wmin}, y cuentan esas veces. La integral de línea mide $\\iint n(\\vb{x})\\,\\dd A$, no el área geométrica.`;
  else if (res.wmax >= 1 && res.wmin <= -1) note = (en ? 'Some lobes are traversed in opposite directions: their areas subtract. This is Green’s cancellation principle.' : 'Hay lóbulos recorridos en sentidos opuestos: sus áreas se restan. Es el principio de cancelación de Green.');
  else if (res.total0 < 0) note = (en ? 'Traversed clockwise, the area is negative: orientation matters. Reversing direction changes the sign of every line integral.' : 'Recorrida en sentido horario, el área sale negativa: la orientación importa. Invertir el sentido cambia el signo de toda integral de línea.');
  else note = (en ? 'Move $O$: the signed triangles change completely, but their sum does not. This is the shoelace formula.' : 'Mueve $O$: los triángulos con signo cambian por completo, pero su suma no. Es la fórmula del cordón.');

  const setShape = (k: PresetKey) => {
    setPts(build(k));
  };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setPts(build('ccw'));
        setO([-1.9, -1.1]);
        setFrac(1);
        setView('fan');
      }}
      hint={en ? "Draw a closed curve by dragging on the canvas (it closes automatically). Drag point $O$ and observe that the area does not change." : "Dibuja una curva cerrada arrastrando sobre el lienzo (se cierra sola). Arrastra el punto $O$ y observa que el área no cambia."}
      controls={
        <>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {(Object.keys(PRESET_LABEL) as PresetKey[]).map((k) => (
              <Button key={k} onClick={() => setShape(k)}>
                {en ? ({ ccw: 'Counterclockwise circle', cw: 'Clockwise circle', square: 'Square', star: 'Star', limacon: 'Inner loop (self-intersecting)' } as const)[k] : PRESET_LABEL[k]}
              </Button>
            ))}
          </div>
          <Segmented
            label={en ? "View" : "Vista"}
            value={view}
            options={[
              { value: 'fan', label: en ? 'Sweep from $O$' : 'Barrido desde $O$' },
              { value: 'turns', label: en ? 'Winding number' : 'Número de vueltas' },
            ]}
            onChange={setView}
          />
          <Slider label={en ? "Curve traversal" : "Recorrido de la curva"} value={frac} min={0} max={1} step={0.01} onChange={setFrac} format={(v) => `${Math.round(v * 100)} %`} disabled={view !== 'fan'} />
        </>
      }
      readouts={
        <>
          <Readout label={'$A = \\tfrac12\\oint (x\\,\\dd y - y\\,\\dd x)$'} value={num(A, 4)} emphasis />
          <Readout label={'$\\oint x\\,\\dd y$'} value={num(res.xdy, 4)} />
          <Readout label={'$-\\oint y\\,\\dd x$'} value={num(res.ydx, 4)} />
          <Readout label={(en ? '$\\iint n\\,\\dd A$ (cell count)' : '$\\iint n\\,\\dd A$ (conteo de celdas)')} value={num(res.grid, 3)} />
          <Readout label={en ? "Orientation" : "Sentido"} value={orient} />
          {view === 'fan' && <Readout label={(en ? 'Partial sweep sum' : 'Suma parcial del barrido')} value={num(partial, 3)} />}
          <Callout tone={res.total0 < 0 ? 'warn' : 'info'}>
            <RichText text={note} />
          </Callout>
        </>
      }
    >
      <Plot x={[-LX, LX]} y={[-LY, LY]} ticks={false} grid={false} axes={false} ariaLabel={en ? "Hand-drawn closed curve and its signed area" : "Curva cerrada dibujada a mano y su área con signo"}>
        {view === 'turns' && <HeatmapImage f={heatF} color={heat} resolution={narrow ? 70 : 110} opacity={0.95} />}
        <DrawSurface
          onLive={setLive}
          onEnd={(q) => {
            setPts(resampleClosed(q, N_DEFAULT));
            setFrac(1);
          }}
        />
        {view === 'fan' && (
          <g style={{ pointerEvents: 'none' }}>
            {tri.slice(0, m).map((t, i) => (
              <Polygon key={i} points={[O, t.p, t.q]} fill={t.s >= 0 ? 'var(--viz-1)' : 'var(--viz-8)'} fillOpacity={0.14} stroke="none" width={0} />
            ))}
          </g>
        )}
        <g style={{ pointerEvents: 'none' }}>
          <Curve points={pts} closed color="var(--ink)" width={2.6} />
          {n > 3 && <Arrow from={pts[0]} to={pts[Math.min(3, n - 1)]} color="var(--ink)" width={2.6} headSize={11} />}
          {live && <Curve points={live} color="var(--viz-5)" width={2.6} />}
        </g>
        <PlotText at={[LX - 0.1, LY - 0.25]} anchor="end" style={{ fontSize: 11 }}>
          {en ? 'draw here' : 'dibuja aquí'}
        </PlotText>
        <PointMark at={[0, 0]} color="var(--ink-3)" r={2.5} />
        <Draggable value={O} onChange={(p) => setO([Math.max(-LX + 0.2, Math.min(LX - 0.2, p[0])), Math.max(-LY + 0.2, Math.min(LY - 0.2, p[1]))])} color="var(--viz-5)" r={7} label="O" labelOffset={[-14, -14]} name={en ? "Sweep point O" : "Punto O del barrido"} snap={0.05} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={
            view === 'fan'
              ? [
                  { label: en ? 'triangle $(O, \\vb{r}_i, \\vb{r}_{i+1})$ with area $> 0$' : 'triángulo $(O, \\vb{r}_i, \\vb{r}_{i+1})$ con área $> 0$', color: 'var(--viz-1)', kind: 'area' },
                  { label: en ? 'with area $< 0$' : 'con área $< 0$', color: 'var(--viz-8)', kind: 'area' },
                  { label: en ? 'arrow: traversal direction' : 'flecha: sentido de recorrido', color: 'var(--ink)', kind: 'arrow' },
                ]
              : [
                  { label: en ? 'winding number $n > 0$' : 'número de vueltas $n > 0$', color: 'var(--viz-1)', kind: 'area' },
                  { label: '$n < 0$', color: 'var(--viz-8)', kind: 'area' },
                  { label: en ? 'arrow: traversal direction' : 'flecha: sentido de recorrido', color: 'var(--ink)', kind: 'arrow' },
                ]
          }
        />
      </div>
    </Widget>
  );
}
