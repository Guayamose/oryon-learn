import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Draggable,
  HeatmapImage,
  Slider,
  Segmented,
  Readout,
  Legend,
  Callout,
  RichText,
  usePlot,
  useThemeTokens,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { harmCoef, harmU, harmG, diverging, clamp, r2, sci, type Harm } from './lib';

/*
  Interactivo 6 de m03-l19: funciones armónicas en el disco.
  Pregunta: ¿qué significa Delta u = 0? Con los datos de contorno elegidos por el usuario (8 valores, interpolados por una
  serie trigonométrica), u = a0 + sum r^n (a_n cos n theta + b_n sin n theta) es la única solución armónica. Se comprueba
  la propiedad del valor medio en cualquier círculo contenido en el disco, el principio del máximo y, como contraste,
  qué pasa con una función que no es armónica (x²): la media sobre el círculo supera al valor en el centro en r² Delta u / 4.
*/

const VMAX = 1.7;
const N_B = 8;
const THETAS = Array.from({ length: N_B }, (_, k) => (2 * Math.PI * k) / N_B);

const initVals = THETAS.map((th) => 0.2 + 0.9 * Math.cos(th) + 0.6 * Math.sin(2 * th) - 0.4 * Math.cos(3 * th));

function Dots({ pts, f, colorOf }: { pts: Vec2[]; f: (p: Vec2) => number; colorOf: (v: number) => string }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map((p, i) => (
        <circle key={i} cx={r2(sx(p[0]))} cy={r2(sy(p[1]))} r={4.2} fill={colorOf(f(p))} stroke="var(--ink)" strokeWidth={1.2} />
      ))}
    </g>
  );
}

export default function HarmonicDisk({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [vals, setVals] = useState<number[]>(initVals);
  const [kind, setKind] = useState<'harm' | 'x2'>('harm');
  const [p, setP] = useState<Vec2>([0.25, -0.15]);
  const [rho, setRho] = useState(0.55);
  const tk = useThemeTokens();

  const h: Harm = useMemo(() => harmCoef(vals), [vals]);
  const f = useMemo(() => (kind === 'harm' ? (x: number, y: number) => harmU(h, x, y) : (x: number, y: number) => x * x - 0.2), [h, kind]);
  const vmax = kind === 'harm' ? VMAX : 1.2;
  const colorOf = useMemo(() => (v: number) => diverging(tk.divNeg, tk.divMid, tk.divPos, clamp(v / vmax, -1, 1)), [tk.divNeg, tk.divMid, tk.divPos, vmax]);
  const heatColor = useMemo(() => (v: number) => (Number.isNaN(v) ? 'rgba(0,0,0,0)' : colorOf(v)), [colorOf]);
  const heatF = useMemo(() => (x: number, y: number) => (x * x + y * y <= 1 ? f(x, y) : NaN), [f]);

  const pn = Math.sqrt(p[0] * p[0] + p[1] * p[1]);
  const rEff = Math.max(0.02, Math.min(rho, 1 - pn - 0.005));
  const NC = 64;
  const circle: Vec2[] = useMemo(
    () => Array.from({ length: NC + 1 }, (_, i) => [p[0] + rEff * Math.cos((2 * Math.PI * i) / NC), p[1] + rEff * Math.sin((2 * Math.PI * i) / NC)] as Vec2),
    [p, rEff],
  );
  const dots: Vec2[] = useMemo(() => circle.filter((_, i) => i % 8 === 0 && i < NC), [circle]);
  const avg = circle.slice(0, NC).reduce((s, q) => s + f(q[0], q[1]), 0) / NC;
  const up = f(p[0], p[1]);
  const hh = 0.01;
  // diferencias centradas de cuarto orden: exactas (salvo redondeo) para los polinomios de grado <= 5 que dibuja el widget
  const d2 = (g: (s: number) => number) => (-g(2 * hh) + 16 * g(hh) - 30 * g(0) + 16 * g(-hh) - g(-2 * hh)) / (12 * hh * hh);
  const lap = d2((s) => f(p[0] + s, p[1])) + d2((s) => f(p[0], p[1] + s));

  const ring: Vec2[] = useMemo(() => Array.from({ length: 181 }, (_, i) => [Math.cos((2 * Math.PI * i) / 180), Math.sin((2 * Math.PI * i) / 180)] as Vec2), []);
  const ext = useMemo(() => {
    let bmax = -Infinity;
    let bmin = Infinity;
    for (let i = 0; i < 360; i++) {
      const v = f(Math.cos((2 * Math.PI * i) / 360), Math.sin((2 * Math.PI * i) / 360));
      bmax = Math.max(bmax, v);
      bmin = Math.min(bmin, v);
    }
    let imax = -Infinity;
    let imin = Infinity;
    for (let i = -20; i <= 20; i++)
      for (let j = -20; j <= 20; j++) {
        const x = i / 20;
        const y = j / 20;
        if (x * x + y * y < 0.9999) {
          const v = f(x, y);
          imax = Math.max(imax, v);
          imin = Math.min(imin, v);
        }
      }
    return { bmax, bmin, imax, imin };
  }, [f]);

  const gCurve: Vec2[] = useMemo(() => Array.from({ length: 241 }, (_, i) => [(2 * Math.PI * i) / 240, kind === 'harm' ? harmG(h, (2 * Math.PI * i) / 240) : Math.cos((2 * Math.PI * i) / 240) ** 2 - 0.2] as Vec2), [h, kind]);

  const reset = () => {
    setVals(initVals);
    setKind('harm');
    setP([0.25, -0.15]);
    setRho(0.55);
  };

  const harmonic = kind === 'harm';
  const note = harmonic
    ? en ? `The average of $u$ over a circle of radius ${num(rEff, 2)} equals $u$ at its center, for every circle. Thus $u$ cannot have an interior maximum: its center would exceed its average. Max in disk: ${num(ext.imax, 3)}; max on boundary: ${num(ext.bmax, 3)}.` : `La media de $u$ sobre el círculo de radio ${num(rEff, 2)} coincide con $u$ en su centro, sea cual sea el círculo. Por eso $u$ no puede tener un máximo en el interior: el centro de un máximo sería mayor que su media. Máx. en el disco: ${num(ext.imax, 3)}; máx. en la frontera: ${num(ext.bmax, 3)}.`
    : en ? `Here $\\Delta u = 2$: the circle average exceeds the center value by $r^2\\,\\Delta u / 4 = ${num((rEff * rEff * 2) / 4, 4)}$. The Laplacian measures this difference to first order in $r^2$; for a degree-2 polynomial like this, the formula is exact.` : `Aquí $\\Delta u = 2$: la media sobre el círculo supera al valor en el centro en $r^2\\,\\Delta u / 4 = ${num((rEff * rEff * 2) / 4, 4)}$. El laplaciano mide esa diferencia a primer orden en $r^2$; para un polinomio de grado 2 como este, la fórmula es exacta.`;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Drag the points in the graph below to change the temperature on the disk boundary. Move the probe and change its radius: the circle average always equals the center." : "Arrastra los puntos de la gráfica de abajo para cambiar la temperatura en el borde del disco. Mueve la sonda y cambia el radio: la media sobre el círculo siempre iguala al centro."}
      controls={
        <>
          <Segmented<'harm' | 'x2'>
            label={en ? "Function" : "Función"}
            value={kind}
            onChange={setKind}
            options={[
              { value: 'harm', label: en ? 'Harmonic (your data)' : 'Armónica (tus datos)' },
              { value: 'x2', label: en ? 'Nonharmonic: $x^2 - 0.2$' : 'No armónica: $x^2 - 0.2$' },
            ]}
          />
          <Slider label={(en ? 'Circle radius $r$' : 'Radio $r$ del círculo')} value={rho} min={0.05} max={0.9} step={0.01} onChange={setRho} format={(v) => num(v, 2)} color="var(--viz-4)" />
        </>
      }
      readouts={
        <>
          <Readout label={(en ? '$u$ at the center' : '$u$ en el centro')} value={num(up, 5)} color="var(--viz-4)" />
          <Readout label={(en ? 'Average of $u$ on the circle' : 'Media de $u$ sobre el círculo')} value={num(avg, 5)} color="var(--viz-4)" />
          <Readout label={(en ? 'Average $-$ center' : 'Media $-$ centro')} value={sci(avg - up, 1)} emphasis />
          <Readout label={(en ? '$\\Delta u$ at the center (finite differences)' : '$\\Delta u$ en el centro (diferencias finitas)')} value={Math.abs(lap) < 1e-6 ? sci(lap, 0) : num(lap, 3)} />
          <Readout label={(en ? 'Max / min in the interior' : 'Máx. / mín. en el interior')} value={`${num(ext.imax, 3)} / ${num(ext.imin, 3)}`} />
          <Readout label={(en ? 'Max / min on the boundary' : 'Máx. / mín. en la frontera')} value={`${num(ext.bmax, 3)} / ${num(ext.bmin, 3)}`} />
          <Callout tone={harmonic ? 'good' : 'warn'}>
            <RichText text={note} />
          </Callout>
        </>
      }
    >
      <Plot x={[-1.2, 1.2]} y={[-1.2, 1.2]} height={330} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 8, right: 8, top: 8 }} ariaLabel={en ? "Steady-state temperature in a disk" : "Temperatura estacionaria en un disco"}>
        <HeatmapImage f={heatF} color={heatColor} resolution={170} />
        <Curve points={ring} color="var(--ink)" width={2.4} />
        <Curve points={circle} color="var(--ink)" width={1.6} dashed />
        <Dots pts={dots} f={(q) => f(q[0], q[1])} colorOf={colorOf} />
        <Draggable
          value={p}
          onChange={(q) => {
            const n = Math.hypot(q[0], q[1]);
            setP(n > 0.97 ? [(q[0] / n) * 0.97, (q[1] / n) * 0.97] : q);
          }}
          color="var(--viz-4)"
          r={7}
          name={en ? "Circle center" : "Centro del círculo"}
        />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Plot x={[0, 2 * Math.PI]} y={[-1.9, 1.9]} equal={false} height={170} xStep={1} yStep={1} margin={{ left: 44, bottom: 24, right: 12, top: 8 }} ariaLabel={en ? "Boundary data" : "Datos de contorno"}>
          <Curve points={gCurve} color={ROLE.u} width={2.6} />
          {harmonic &&
            THETAS.map((th, k) => (
              <Draggable
                key={k}
                value={[th, vals[k]]}
                onChange={(q) => setVals((v) => v.map((x, i) => (i === k ? clamp(q[1], -1.7, 1.7) : x)))}
                constrain={(q) => [th, clamp(q[1], -1.7, 1.7)]}
                color={ROLE.e1}
                r={5.5}
                name={`${en ? 'Boundary value' : 'Dato de contorno'} ${k + 1}`}
              />
            ))}
        </Plot>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'red: $u > 0$ (warm), blue: $u < 0$ (cold)' : 'rojo: $u > 0$ (cálido), azul: $u < 0$ (frío)', color: 'var(--div-pos)', kind: 'area' },
            { label: en ? 'probe circle and its sample points' : 'círculo de la sonda y sus puntos de muestreo', color: 'var(--ink)', kind: 'dash' },
            { label: en ? 'boundary data $g(\\theta)$ versus angle $\\theta \\in [0, 2\\pi]$ (draggable points)' : 'dato de contorno $g(\\theta)$ frente al ángulo $\\theta \\in [0, 2\\pi]$ (puntos arrastrables)', color: ROLE.u, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
