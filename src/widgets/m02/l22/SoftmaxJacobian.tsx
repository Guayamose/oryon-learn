import { useMemo, useState } from 'react';
import { Widget, Plot, Arrow, Polygon, Curve, Draggable, Label, Legend, Slider, ControlGroup, Readout, Callout, Button, RichText, Tex, type Vec2 } from '@/widgets/kit';
import { softmax, softmaxJacobian, symEig, divColor, num } from './lib';

/*
  Interactivo 2 de m02-l22: el jacobiano de softmax.
  Tres logits (o el punto p arrastrado en el símplex) y una temperatura. A la izquierda, p en el símplex con las tres
  columnas del jacobiano dibujadas como velocidades; a la derecha, J = (diag(p) − ppᵀ)/τ como mapa de calor.
*/

const CLASS_COLORS = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];
// vértices del símplex: triángulo equilátero de lado 2 centrado en el origen
const V: Vec2[] = [
  [-1, -0.57735],
  [1, -0.57735],
  [0, 1.1547],
];
const Z_MAX = 8;
const DEFAULT_Z = [1.5, 0.5, -1];
const ARROW_SCALE = 2.5;
const ARROW_CAP = 1.3;
// la punta de cada flecha se mantiene dentro de este marco (el del Plot, con margen para la cabeza)
const BOX_X = 1.27;
const BOX_Y: [number, number] = [-0.84, 1.34];

const toPlot = (p: number[]): Vec2 => [p[0] * V[0][0] + p[1] * V[1][0] + p[2] * V[2][0], p[0] * V[0][1] + p[1] * V[1][1] + p[2] * V[2][1]];

/** Coordenadas baricéntricas de un punto del plano, recortadas al interior del símplex. */
function toBary(q: Vec2): number[] {
  const [x1, y1] = V[0];
  const [x2, y2] = V[1];
  const [x3, y3] = V[2];
  const det = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
  const l1 = ((y2 - y3) * (q[0] - x3) + (x3 - x2) * (q[1] - y3)) / det;
  const l2 = ((y3 - y1) * (q[0] - x3) + (x1 - x3) * (q[1] - y3)) / det;
  const raw = [l1, l2, 1 - l1 - l2].map((v) => Math.max(0.004, v));
  const s = raw.reduce((a, b) => a + b, 0);
  return raw.map((v) => v / s);
}

const clampZ = (v: number) => Math.max(-Z_MAX, Math.min(Z_MAX, v));

function Heatmap({ J, english }: { J: number[][]; english: boolean }) {
  const c = 50;
  const lab = 22;
  const sumW = 46;
  const W = lab + 3 * c + 10 + sumW;
  const H = lab + 3 * c + 4;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 300, display: 'block', margin: '0 auto' }} role="img" aria-label={english ? 'Softmax Jacobian heat map with row sums' : 'Mapa de calor del jacobiano de softmax con las sumas por filas'}>
      {[0, 1, 2].map((k) => (
        <g key={`l${k}`}>
          <text x={lab + k * c + c / 2} y={14} textAnchor="middle" fontSize={12} fontWeight={700} fill={CLASS_COLORS[k]}>
            {`z${'₁₂₃'[k]}`}
          </text>
          <text x={10} y={lab + k * c + c / 2 + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill={CLASS_COLORS[k]}>
            {`p${'₁₂₃'[k]}`}
          </text>
        </g>
      ))}
      {J.map((row, i) =>
        row.map((v, j) => (
          <g key={`${i}-${j}`}>
            <rect x={lab + j * c + 1} y={lab + i * c + 1} width={c - 2} height={c - 2} rx={4} fill={divColor(v, 0.5)} stroke="var(--line)" strokeWidth={0.8} />
            <text x={lab + j * c + c / 2} y={lab + i * c + c / 2 + 4} textAnchor="middle" fontSize={11.5} fontFamily="var(--font-mono)" fill="var(--ink)">
              {num(v, 3)}
            </text>
          </g>
        )),
      )}
      <text x={lab + 3 * c + 10 + sumW / 2} y={14} textAnchor="middle" fontSize={12} fill="var(--ink-2)">
        {english ? 'Σ row' : 'Σ fila'}
      </text>
      {J.map((row, i) => (
        <text key={`s${i}`} x={lab + 3 * c + 10 + sumW / 2} y={lab + i * c + c / 2 + 4} textAnchor="middle" fontSize={11.5} fontFamily="var(--font-mono)" fill="var(--ink-2)">
          {num(row.reduce((a, b) => a + b, 0), 3)}
        </text>
      ))}
    </svg>
  );
}

export default function SoftmaxJacobian({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [z, setZ] = useState<number[]>(DEFAULT_Z);
  const [tau, setTau] = useState(1);
  const p = useMemo(() => softmax(z, tau), [z, tau]);
  const J = useMemo(() => softmaxJacobian(p, tau), [p, tau]);
  const eig = useMemo(() => symEig(J), [J]);
  const P = toPlot(p);
  const pmax = Math.max(...p);
  const bound = Math.min(0.5, 2 * (1 - pmax)) / tau;
  const fro = Math.sqrt(J.flat().reduce((a, v) => a + v * v, 0));

  // camino de la temperatura: softmax(z / t) para t de 0.05 a 40
  const path = useMemo(() => {
    const pts: Vec2[] = [];
    for (let k = 0; k <= 80; k++) {
      const t = 0.05 * Math.pow(800, k / 80);
      pts.push(toPlot(softmax(z, t)));
    }
    return pts;
  }, [z]);

  const onDrag = (q: Vec2) => {
    const pb = toBary(q);
    const logs = pb.map(Math.log);
    const mean = logs.reduce((a, b) => a + b, 0) / 3;
    setZ(logs.map((l) => clampZ(Number((tau * (l - mean)).toFixed(3)))));
  };

  const cols = [0, 1, 2].map((k) => {
    // columna k del jacobiano, dibujada como velocidad de p cuando sube z_k
    const col = [J[0][k], J[1][k], J[2][k]];
    let d = toPlot(col);
    d = [d[0] * ARROW_SCALE, d[1] * ARROW_SCALE];
    const len = Math.hypot(d[0], d[1]);
    // recorte: longitud máxima y, además, que la punta no se salga del marco del dibujo
    let t = len > ARROW_CAP ? ARROW_CAP / len : 1;
    const fit = (p0: number, dv: number, lo: number, hi: number) => (dv > 1e-12 ? (hi - p0) / dv : dv < -1e-12 ? (lo - p0) / dv : Infinity);
    t = Math.min(t, fit(P[0], d[0], -BOX_X, BOX_X), fit(P[1], d[1], BOX_Y[0], BOX_Y[1]));
    const capped = t < 1 - 1e-9;
    if (capped) d = [d[0] * t, d[1] * t];
    return { to: [P[0] + d[0], P[1] + d[1]] as Vec2, capped, len };
  });

  const saturated = pmax > 0.97;

  return (
    <Widget
      layout="bottom"
      hint={english ? String.raw`Drag $\vb{p}$ around the simplex or adjust logits and temperature. Press “Add 1 to all”: $\vb{p}$ does not move.` : String.raw`Arrastra $\vb{p}$ por el símplex o mueve los logits y la temperatura. Pulsa «Sumar 1 a todos»: $\vb{p}$ no se mueve.`}
      onReset={() => {
        setZ(DEFAULT_Z);
        setTau(1);
      }}
      controls={
        <>
          <ControlGroup title="Logits">
            {[0, 1, 2].map((k) => (
              <Slider key={k} label={`$z_${k + 1}$`} value={z[k]} min={-Z_MAX} max={Z_MAX} step={0.05} color={CLASS_COLORS[k]} format={(v) => num(v, 2)} onChange={(v) => setZ(z.map((x, i) => (i === k ? v : x)))} />
            ))}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              <Button
                onClick={() => {
                  // si el mayor se saldría del rango, se desplaza todo un poco menos: sigue siendo una constante común
                  const shift = Math.min(1, Z_MAX - Math.max(...z));
                  setZ(z.map((x) => clampZ(Number((x + shift).toFixed(3)))));
                }}
              >
                {english ? 'Add 1 to all' : 'Sumar 1 a todos'}
              </Button>
            </div>
          </ControlGroup>
          <ControlGroup title={english ? 'Temperature and examples' : 'Temperatura y ejemplos'}>
            <Slider label="$\tau$" value={tau} min={0.25} max={3} step={0.05} format={(v) => v.toFixed(2)} onChange={setTau} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              <Button onClick={() => { setZ([0, 0, 0]); setTau(1); }}>{english ? 'Uniform' : 'Uniforme'}</Button>
              <Button onClick={() => { setZ([2, 2, -3]); setTau(1); }}>{english ? 'Two tied' : 'Dos empatan'}</Button>
              <Button onClick={() => { setZ([6, 0, -1]); setTau(1); }}>{english ? 'One logit dominates' : 'Un logit domina'}</Button>
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="$\vb{p}$" value={`(${p.map((v) => num(v, 3)).join(', ')})`} />
          <Readout label={english ? String.raw`Eigenvalues of $\mat{J}$` : String.raw`Autovalores de $\mat{J}$`} value={eig.map((v) => num(v, 3)).join(String.raw`, `)} emphasis />
          <Readout label={english ? String.raw`Bound $\min(\tfrac12,\, 2(1 - p_{\max}))/\tau$` : String.raw`Cota $\min(\tfrac12,\, 2(1 - p_{\max}))/\tau$`} value={num(bound, 3)} />
          <Readout label="$\norm{\mat{J}}_F$" value={num(fro, 3)} />
          {saturated ? (
            <Callout tone="warn">
              <RichText text={english ? `Saturation: $p_{\\max} = ${num(pmax, 3)}$ and the Jacobian nearly vanishes. A gradient arriving at $\\vb{p}$ barely reaches the logits.` : `Saturación: $p_{\\max} = ${num(pmax, 3)}$ y el jacobiano casi se anula. Un gradiente que llegue a $\\vb{p}$ apenas pasa a los logits.`} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={english ? String.raw`Rows sum to zero: $\mat{J}\vb{1} = \vb{0}$. Raising every logit together does not change $\vb{p}$.` : String.raw`Las filas suman cero: $\mat{J}\vb{1} = \vb{0}$. Subir todos los logits a la vez no cambia $\vb{p}$.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '0.5rem 1.25rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-1.35, 1.35]} y={[-0.92, 1.42]} grid={false} axes={false} ariaLabel={english ? 'Probability simplex with point p and Jacobian columns' : 'Símplex de probabilidades con el punto p y las columnas del jacobiano'}>
            <Polygon points={V} fill="var(--ink-3)" fillOpacity={0.05} stroke="var(--line-strong)" width={1.2} />
            <Curve points={path} color="var(--ink-3)" width={1.3} dashed />
            {cols.map((c, k) => (
              <Arrow key={k} from={P} to={c.to} color={CLASS_COLORS[k]} width={2.4} dashed={c.capped} headSize={9} />
            ))}
            <Draggable value={P} onChange={onDrag} color="var(--viz-1)" r={7} name={english ? 'Simplex point p' : 'Punto p del símplex'} />
            <Label at={V[0]} text={english ? 'class 1' : 'clase 1'} offset={[-8, 24]} color={CLASS_COLORS[0]} />
            <Label at={V[1]} text={english ? 'class 2' : 'clase 2'} offset={[-40, 24]} color={CLASS_COLORS[1]} />
            <Label at={V[2]} text={english ? 'class 3' : 'clase 3'} offset={[-22, -24]} color={CLASS_COLORS[2]} />
            <Label at={P} tex="\vb{p}" offset={[-22, -24]} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ textAlign: 'center', marginBottom: '0.35rem', overflowX: 'auto' }}>
            <Tex>{String.raw`\mat{J} = \tfrac{1}{\tau}\big(\diag(\vb{p}) - \vb{p}\vb{p}\T\big)`}</Tex>
          </div>
          <Heatmap J={J} english={english} />
          <div style={{ marginTop: '0.5rem' }}>
            <Legend
              items={[
                { label: english ? 'column $k$: $\\partial\\vb{p}/\\partial z_k$ (×2.5)' : 'columna $k$: $\\partial\\vb{p}/\\partial z_k$ (×2.5)', color: 'var(--viz-2)', kind: 'arrow' },
                { label: english ? 'path as $\\tau$ varies' : 'camino al variar $\\tau$', color: 'var(--ink-3)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', padding: '0.35rem 0.25rem 0' }}>
        <RichText text={english ? `Each arrow is the velocity of $\\vb{p}$ as a logit rises, and all three sum to $\\vb{0}$.${cols.some((c) => c.capped) ? ' Dashed arrows are clipped to fit.' : ''}` : `Cada flecha es la velocidad de $\\vb{p}$ al subir un logit, y las tres suman $\\vb{0}$.${cols.some((c) => c.capped) ? ' Las discontinuas están recortadas para que quepan.' : ''}`} />
      </div>
    </Widget>
  );
}

