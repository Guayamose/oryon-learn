import { useRef, useState, type PointerEvent } from 'react';
import { Widget, Slider, Segmented, Select, Button, Readout, Callout, RichText, Legend, useWidth, useNarrow, useAnimationFrame } from '@/widgets/kit';
import { clamp, num, prob, px, softmax, ticksBetween } from './lib';

/*
  Interactivo 2 de m07-l06: «El gradiente de softmax-entropía cruzada».
  Pregunta: ¿qué señal recibe el optimizador cuando el modelo se equivoca con seguridad?
  Tres logits (z_3 = 0 fijo, sin pérdida de generalidad) forman un plano. Campo de −∇ de la pérdida elegida
  (entropía cruzada o error cuadrático sobre probabilidades, misma escala de flechas) y una bola que desciende.
  Abajo, la norma del gradiente al mover el logit de la clase correcta: la de la entropía cruzada se mantiene en ≈ 1
  cuando el modelo se equivoca con seguridad; la del error cuadrático se aplana hacia 0 (saturación).
*/

type Loss = 'ce' | 'mse';
type Start = 'wrong' | 'unsure' | 'almost';
const R = 6;
const GRID = 24;
const ARROWS = 9;

const C_CE = 'var(--viz-1)';
const C_MSE = 'var(--viz-2)';
const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
const title = { font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.1rem 0 0.1rem 0.25rem' } as const;

function onehot(y: number): number[] {
  return [0, 1, 2].map((k) => (k === y ? 1 : 0));
}
function lossVal(z: number[], y: number, kind: Loss): number {
  const q = softmax(z);
  if (kind === 'ce') return -Math.log(Math.max(q[y], 1e-300));
  const t = onehot(y);
  return q.reduce((s, v, k) => s + (v - t[k]) ** 2, 0);
}
function grad(z: number[], y: number, kind: Loss): number[] {
  const q = softmax(z);
  const t = onehot(y);
  if (kind === 'ce') return q.map((v, k) => v - t[k]);
  const s = q.reduce((a, v, k) => a + (v - t[k]) * v, 0);
  return q.map((v, k) => 2 * v * (v - t[k] - s));
}
const gnorm = (g: number[]) => Math.hypot(...g);

function startPoint(kind: Start, y: number): [number, number] {
  if (kind === 'unsure') return [0, 0];
  if (kind === 'wrong') return y === 0 ? [-5, 5] : y === 1 ? [5, -5] : [4.5, -4.5];
  return y === 0 ? [2.5, -1] : y === 1 ? [-1, 2.5] : [-2, -2];
}

export default function SoftmaxGradientField({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [y, setY] = useState(0);
  const [kind, setKind] = useState<Loss>('ce');
  const [start, setStart] = useState<Start>('wrong');
  const [pos, setPos] = useState<[number, number]>([-5, 5]);
  const [trail, setTrail] = useState<[number, number][]>([[-5, 5]]);
  const [eta, setEta] = useState(1);
  const [fast, setFast] = useState<'slow' | 'fast'>('slow');
  const [playing, setPlaying] = useState(false);
  const [steps, setSteps] = useState(0);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const acc = useRef(0);

  const size = Math.min(w, narrow ? w : 430);
  const pad = 30;
  const inner = size - 2 * pad;
  const sx = (v: number) => pad + ((v + R) / (2 * R)) * inner;
  const sy = (v: number) => pad + ((R - v) / (2 * R)) * inner;
  const fromX = (X: number) => clamp(((X - pad) / inner) * 2 * R - R, -R, R);
  const fromY = (Y: number) => clamp(R - ((Y - pad) / inner) * 2 * R, -R, R);

  const z = [pos[0], pos[1], 0];
  const q = softmax(z);
  const gCE = grad(z, y, 'ce');
  const gMSE = grad(z, y, 'mse');
  const lCE = lossVal(z, y, 'ce');
  const lMSE = lossVal(z, y, 'mse');
  const nCE = gnorm(gCE);
  const nMSE = gnorm(gMSE);

  const place = (p: [number, number], resetTrail = true) => {
    setPos(p);
    if (resetTrail) {
      setTrail([p]);
      setSteps(0);
    }
  };
  const chooseStart = (s: Start, yy = y) => {
    setStart(s);
    setPlaying(false);
    place(startPoint(s, yy));
  };

  const fromPointer = (e: PointerEvent<SVGElement>): [number, number] => {
    const r = svgRef.current!.getBoundingClientRect();
    return [Math.round(fromX(e.clientX - r.left) * 10) / 10, Math.round(fromY(e.clientY - r.top) * 10) / 10];
  };
  const onDown = (e: PointerEvent<SVGRectElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = true;
    setPlaying(false);
    place(fromPointer(e));
  };
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    if (dragging.current) place(fromPointer(e));
  };
  const onUp = () => {
    dragging.current = false;
  };

  useAnimationFrame(
    (_t, dt) => {
      acc.current += dt * (fast === 'slow' ? 20 : 200);
      const n = Math.floor(acc.current);
      if (n < 1) return;
      acc.current -= n;
      let cur: [number, number] = pos;
      const pts: [number, number][] = [];
      for (let s = 0; s < n; s++) {
        const g = grad([cur[0], cur[1], 0], y, kind);
        cur = [clamp(cur[0] - eta * g[0], -R, R), clamp(cur[1] - eta * g[1], -R, R)];
        pts.push(cur);
      }
      setPos(cur);
      setTrail((tr) => [...tr, ...pts].slice(-1500));
      setSteps((s) => {
        const next = s + n;
        if (next >= 3000) setPlaying(false);
        return next;
      });
    },
    playing,
  );

  const toggle = () => {
    if (!playing) acc.current = 0;
    setPlaying((v) => !v);
  };
  const reset = () => {
    setY(0);
    setKind('ce');
    setStart('wrong');
    setEta(1);
    setFast('slow');
    setPlaying(false);
    place([-5, 5]);
  };

  // ---------- arrows ----------
  const lossMax = kind === 'ce' ? 6 : 2;
  const cells = Array.from({ length: GRID * GRID }, (_, k) => {
    const i = k % GRID;
    const j = Math.floor(k / GRID);
    const zx = -R + ((i + 0.5) / GRID) * 2 * R;
    const zy = R - ((j + 0.5) / GRID) * 2 * R;
    const v = lossVal([zx, zy, 0], y, kind);
    const x0 = Math.round(pad + (i / GRID) * inner);
    const y0 = Math.round(pad + (j / GRID) * inner);
    return { x: x0, yy: y0, w: Math.round(pad + ((i + 1) / GRID) * inner) - x0, h: Math.round(pad + ((j + 1) / GRID) * inner) - y0, o: Math.min(1, v / lossMax) * 0.5 };
  });
  const spacing = inner / (ARROWS + 1);
  const arrowPts = Array.from({ length: ARROWS * ARROWS }, (_, k) => {
    const i = k % ARROWS;
    const j = Math.floor(k / ARROWS);
    const zx = -R + ((i + 1) / (ARROWS + 1)) * 2 * R;
    const zy = R - ((j + 1) / (ARROWS + 1)) * 2 * R;
    const g = grad([zx, zy, 0], y, kind);
    return { zx, zy, gx: -g[0], gy: -g[1] };
  });
  const arrowColor = kind === 'ce' ? C_CE : C_MSE;

  // ---------- panel B: norma del gradiente al mover z_y ----------
  const HB = narrow ? 170 : 190;
  const mB = { l: 40, r: 12, t: 14, b: 30 };
  const TMIN = -8;
  const TMAX = 8;
  const GMAX = 1.5;
  const bx = (t: number) => mB.l + ((t - TMIN) / (TMAX - TMIN)) * (w - mB.l - mB.r);
  const by = (v: number) => mB.t + ((GMAX - Math.min(v, GMAX)) / GMAX) * (HB - mB.t - mB.b);
  const curve = (k: Loss) => {
    let d = '';
    for (let i = 0; i <= 80; i++) {
      const t = TMIN + ((TMAX - TMIN) * i) / 80;
      const zz = [0, 1, 2].map((m) => (m === y ? t : z[m]));
      d += `${i === 0 ? 'M' : 'L'}${px(bx(t))},${px(by(gnorm(grad(zz, y, k))))}`;
    }
    return d;
  };
  const cur = z[y];
  const curCE = nCE;
  const curMSE = nMSE;

  const stuck = q[y] < 0.05 && kind === 'mse';
  const note = (() => {
    if (q[y] < 0.1)
      return {
        tone: 'warn' as const,
        text: en ? `The model assigns only ${prob(q[y], 3)} to the correct class. Cross-entropy still pushes with $\\lVert\\nabla\\rVert = ${num(nCE, 2)}$; squared error has $${num(nMSE, 3)}$: almost no signal to escape.` : `El modelo da solo ${prob(q[y], 3)} a la clase correcta. La entropía cruzada sigue empujando con $\\lVert\\nabla\\rVert = ${num(nCE, 2)}$; el error cuadrático, con $${num(nMSE, 3)}$: casi no hay señal para salir.`,
      };
    if (q[y] > 0.95) return { tone: 'good' as const, text: en ? `It is now correct with $q_y = ${num(q[y], 3)}$ and both gradients are small. With a hard label cross-entropy never reaches 0, but pushes less and less.` : `Ya acierta con $q_y = ${num(q[y], 3)}$ y los dos gradientes son pequeños. Con etiqueta dura la entropía cruzada nunca llega a 0, pero cada vez empuja menos.` };
    return { tone: 'info' as const, text: en ? 'Near indecision both gradients point the same way. The difference is at the edges: drag the ball to a confidently wrong region and compare.' : 'Cerca de la indecisión los dos gradientes apuntan al mismo sitio. La diferencia está en los bordes: arrastra la bola a una zona de error seguro y compara.' };
  })();
  const classNames = ['1', '2', '3'];
  const corner = y === 0 ? { x: R - 0.4, y: 0, anchor: 'end' as const } : y === 1 ? { x: 0, y: R - 0.9, anchor: 'middle' as const } : { x: -R + 0.4, y: -R + 0.6, anchor: 'start' as const };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Drag the ball across the logit plane (or choose a starting point) and press Descend. Change the loss and compare the arrows in the confidently wrong region.' : 'Arrastra la bola por el plano de logits (o elige un punto de partida) y pulsa «Descender». Cambia de pérdida y compara lo que hace el campo de flechas en la zona «seguro y equivocado».'}
      controls={
        <>
          <Segmented
            label={en ? 'Correct class' : 'Clase correcta'}
            value={String(y)}
            onChange={(v) => {
              const yy = Number(v);
              setY(yy);
              setPlaying(false);
              place(startPoint(start, yy));
            }}
            options={[
              { value: '0', label: '1' },
              { value: '1', label: '2' },
              { value: '2', label: '3' },
            ]}
          />
          <Segmented
            label={en ? 'Loss to minimize' : 'Pérdida que se minimiza'}
            value={kind}
            onChange={(v) => {
              setKind(v);
              setPlaying(false);
              place(pos);
            }}
            options={[
              { value: 'ce', label: en ? 'Cross-entropy' : 'Entropía cruzada' },
              { value: 'mse', label: en ? 'Squared error' : 'Error cuadrático' },
            ]}
          />
          <Select
            label={en ? 'Starting point' : 'Punto de partida'}
            value={start}
            options={[
              { value: 'wrong', label: en ? 'Confident and wrong' : 'Seguro y equivocado' },
              { value: 'unsure', label: en ? 'Undecided (0, 0)' : 'Indeciso (0, 0)' },
              { value: 'almost', label: en ? 'Partly correct' : 'Acierta a medias' },
            ]}
            onChange={(s) => chooseStart(s)}
          />
          <Slider label={en ? 'Learning rate $\\eta$' : 'Tasa de aprendizaje $\\eta$'} value={eta} min={0.1} max={3} step={0.1} onChange={setEta} />
          <Segmented
            label={en ? 'Speed' : 'Velocidad'}
            value={fast}
            onChange={setFast}
            options={[
              { value: 'slow', label: en ? '20 steps/s' : '20 pasos/s' },
              { value: 'fast', label: en ? '200 steps/s' : '200 pasos/s' },
            ]}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={toggle}>
              {playing ? (en ? 'Pause' : 'Pausa') : (en ? 'Descend' : 'Descender')}
            </Button>
            <Button onClick={() => chooseStart(start)}>{en ? 'Return to start' : 'Volver al inicio'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="Logits $(z_1, z_2, z_3)$" value={`(${num(z[0], 1)}, ${num(z[1], 1)}, 0)`} />
          <Readout label={`$q_${classNames[y]}$ (${en ? 'correct class' : 'clase correcta'})`} value={prob(q[y], 4)} emphasis />
          <Readout label="$\lVert\nabla_z\,\text{CE}\rVert$" value={num(nCE, 3)} color={C_CE} />
          <Readout label={en ? '$\\lVert\\nabla_z\\,\\text{MSE}\\rVert$' : '$\\lVert\\nabla_z\\,\\text{ECM}\\rVert$'} value={num(nMSE, 4)} color={C_MSE} />
          <Readout label={en ? 'Loss CE / MSE' : 'Pérdida CE / ECM'} value={`${num(lCE, 3)} / ${num(lMSE, 3)}`} />
          <Readout label={en ? 'Steps' : 'Pasos'} value={`${steps}${stuck && steps > 200 ? (en ? ' (stuck)' : ' (atascado)') : ''}`} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={title}>
          <RichText text={en ? 'Plane $(z_1, z_2)$ with $z_3 = 0$: color = loss, arrows = $-\\nabla$ (same scale for both losses)' : 'Plano $(z_1, z_2)$ con $z_3 = 0$: color = pérdida, flechas = $-\\nabla$ (misma escala en las dos pérdidas)'} />
        </div>
        <svg ref={svgRef} width={size} height={size} role="group" aria-label={en ? 'Logit plane with negative gradient field' : 'Plano de logits con el campo del gradiente negativo'} style={{ display: 'block', touchAction: 'none', maxWidth: '100%', margin: '0 auto' }}>
          {cells.map((c, k) => (
            <rect key={k} x={c.x} y={c.yy} width={c.w} height={c.h} fill="var(--viz-8)" opacity={px(c.o)} shapeRendering="crispEdges" />
          ))}
          {ticksBetween(-R, R, 2).map((t) => (
            <g key={t}>
              <line x1={px(sx(t))} x2={px(sx(t))} y1={pad} y2={size - pad} stroke="var(--viz-grid)" strokeWidth={t === 0 ? 1.5 : 1} opacity={0.8} />
              <line x1={pad} x2={size - pad} y1={px(sy(t))} y2={px(sy(t))} stroke="var(--viz-grid)" strokeWidth={t === 0 ? 1.5 : 1} opacity={0.8} />
              <text x={px(sx(t))} y={size - pad + 15} textAnchor="middle" style={txt}>
                {num(t, 0)}
              </text>
              <text x={pad - 6} y={px(sy(t))} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(t, 0)}
              </text>
            </g>
          ))}
          <text x={size - pad} y={size - 4} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            z₁
          </text>
          <text x={6} y={pad - 10} style={{ ...txt, fontStyle: 'italic' }}>
            z₂
          </text>
          <rect x={pad} y={pad} width={inner} height={inner} fill="none" stroke="var(--line)" />
          <text x={px(sx(corner.x))} y={px(sy(corner.y))} textAnchor={corner.anchor} style={{ ...txt, fill: 'var(--ink-2)', fontWeight: 600, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 4, strokeLinejoin: 'round' }}>
            {en ? `class ${y + 1} correct` : `acierta la clase ${y + 1}`}
          </text>
          {arrowPts.map((a, k) => {
            const len = Math.hypot(a.gx, a.gy) * spacing * 0.85;
            if (len < 1.2) return null;
            const ux = a.gx / Math.hypot(a.gx, a.gy);
            const uy = -a.gy / Math.hypot(a.gx, a.gy); // y de pantalla hacia abajo
            const x0 = sx(a.zx) - (ux * len) / 2;
            const y0 = sy(a.zy) - (uy * len) / 2;
            const x1 = x0 + ux * len;
            const y1 = y0 + uy * len;
            const h = Math.min(5, len * 0.45);
            const hx = (s: number) => x1 - ux * h + -uy * h * 0.55 * s;
            const hy = (s: number) => y1 - uy * h + ux * h * 0.55 * s;
            return (
              <g key={k} stroke={arrowColor} strokeWidth={1.6} strokeLinecap="round" fill="none">
                <line x1={px(x0)} y1={px(y0)} x2={px(x1)} y2={px(y1)} />
                <path d={`M${px(hx(1))},${px(hy(1))}L${px(x1)},${px(y1)}L${px(hx(-1))},${px(hy(-1))}`} />
              </g>
            );
          })}
          {trail.length > 1 && <polyline points={trail.map((t) => `${px(sx(t[0]))},${px(sy(t[1]))}`).join(' ')} fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round" opacity={0.85} />}
          <circle cx={px(sx(pos[0]))} cy={px(sy(pos[1]))} r={7} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={2.5} />
          <rect x={pad} y={pad} width={inner} height={inner} fill="transparent" style={{ cursor: 'crosshair' }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
        </svg>

        <div style={{ ...title, marginTop: '0.5rem' }}>
          <RichText text={en ? 'Gradient norm as correct-class logit $z_y$ moves (others fixed)' : 'Norma del gradiente al mover el logit de la clase correcta $z_y$ (los otros, fijos)'} />
        </div>
        <svg width={w} height={HB} role="img" aria-label={en ? 'Gradient norm versus correct-class logit' : 'Norma del gradiente frente al logit de la clase correcta'} style={{ display: 'block', maxWidth: '100%' }}>
          {[0, 0.5, 1, 1.5].map((v) => (
            <g key={v}>
              <line x1={mB.l} x2={w - mB.r} y1={px(by(v))} y2={px(by(v))} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={mB.l - 6} y={px(by(v))} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(v, 1)}
              </text>
            </g>
          ))}
          {ticksBetween(TMIN, TMAX, 4).map((t) => (
            <text key={t} x={px(bx(t))} y={HB - 12} textAnchor="middle" style={txt}>
              {num(t, 0)}
            </text>
          ))}
          <text x={w - mB.r} y={HB - 1} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'correct-class logit, z_y' : 'logit de la clase correcta, z_y'}
          </text>
          <rect x={px(bx(TMIN))} y={mB.t} width={px(bx(-3) - bx(TMIN))} height={HB - mB.t - mB.b} fill="var(--viz-8)" opacity={0.07} />
          <text x={px(bx(TMIN) + 6)} y={px(by(0.7))} style={{ ...txt, fill: 'var(--ink-2)' }}>
            {en ? 'confident and wrong' : 'seguro y equivocado'}
          </text>
          <path d={curve('mse')} fill="none" stroke={C_MSE} strokeWidth={2.5} strokeDasharray="7 4" strokeLinejoin="round" />
          <path d={curve('ce')} fill="none" stroke={C_CE} strokeWidth={2.75} strokeLinejoin="round" />
          <line x1={px(bx(clamp(cur, TMIN, TMAX)))} x2={px(bx(clamp(cur, TMIN, TMAX)))} y1={mB.t} y2={HB - mB.b} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 3" />
          <circle cx={px(bx(clamp(cur, TMIN, TMAX)))} cy={px(by(curCE))} r={4.5} fill="var(--viz-surface)" stroke={C_CE} strokeWidth={2} />
          <circle cx={px(bx(clamp(cur, TMIN, TMAX)))} cy={px(by(curMSE))} r={4.5} fill="var(--viz-surface)" stroke={C_MSE} strokeWidth={2} />
        </svg>
        <Legend
          items={[
            { label: en ? 'cross-entropy' : 'entropía cruzada', color: C_CE, kind: 'line' },
            { label: en ? 'squared error on probabilities' : 'error cuadrático sobre probabilidades', color: C_MSE, kind: 'dash' },
            { label: en ? 'ball (current position)' : 'bola (posición actual)', color: 'var(--viz-5)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
