import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Arrow, Segment, PointMark, Slider, Select, Button, Readout, Callout, Legend, RichText, useAnimationFrame, type Vec2 } from '@/widgets/kit';
import { PlotText, PlotDot, AxisTicks, tickStyle, unitCircle, normInv, cAbs, cArg, num, useNarrow, range } from './lib';

/*
  Interactivo 2 de m04-l13: la función característica como centro de masas.
  Pregunta: ¿qué es φ(t) = E[e^{itX}]? Cada átomo x de la ley se dibuja como el punto e^{itx} de la circunferencia unidad
  con una masa igual a su peso; φ(t) es el centro de masas de esa nube. Al subir t los puntos giran con velocidades
  distintas (la del átomo x es x). Si todos los átomos son enteros, a t = 2π vuelven todos a la vez y |φ| = 1 (ley reticular);
  si la ley es continua, la nube se reparte por la circunferencia y el centro se hunde hacia 0 (Riemann-Lebesgue).
  Para las leyes continuas se dibujan átomos de masas iguales colocados en los cuantiles (solo para ver la nube) y el
  centro de masas se calcula con la fórmula exacta de φ.
*/

type LawId = 'moneda' | 'dado' | 'poisson' | 'irracional' | 'uniforme' | 'normal' | 'cauchy';

interface Law {
  plain: string;
  atoms: { x: number; w: number }[];
  /** φ exacta */
  phi: (t: number) => Vec2;
  note: string;
  discrete: boolean;
  /** ventana de t (por defecto 4π) */
  tMax?: number;
}

const T_MAX = 4 * Math.PI;
const mk = (xs: number[], ws: number[]) => xs.map((x, i) => ({ x, w: ws[i] }));

function quantileAtoms(inv: (u: number) => number, n: number) {
  return range(n).map((j) => ({ x: inv((j + 0.5) / n), w: 1 / n }));
}

function discretePhi(atoms: { x: number; w: number }[]) {
  return (t: number): Vec2 => {
    let re = 0;
    let im = 0;
    for (const a of atoms) {
      re += a.w * Math.cos(t * a.x);
      im += a.w * Math.sin(t * a.x);
    }
    return [re, im];
  };
}

function buildLaws(): Record<LawId, Law> {
  const dado = mk([1, 2, 3, 4, 5, 6], [1, 1, 1, 1, 1, 1].map((v) => v / 6));
  const lam = 2;
  const pk: number[] = [];
  let acc = Math.exp(-lam);
  let tot = 0;
  for (let k = 0; k <= 14; k++) {
    pk.push(acc);
    tot += acc;
    acc = (acc * lam) / (k + 1);
  }
  const poisson = mk(range(15), pk.map((v) => v / tot));
  const irr = mk([0, 1, Math.SQRT2], [1 / 3, 1 / 3, 1 / 3]);
  const moneda = mk([-1, 1], [0.5, 0.5]);
  const NQ = 160;
  return {
    moneda: { plain: 'Moneda ±1', atoms: moneda, phi: discretePhi(moneda), discrete: true, note: '$\\varphi(t) = \\cos t$: reticular de paso $2$, vuelve al borde en $t = \\pi$.' },
    dado: { plain: 'Dado, enteros 1 a 6', atoms: dado, phi: discretePhi(dado), discrete: true, note: 'Reticular de paso $1$: a $t = 2\\pi$ todos los puntos vuelven a la vez, $\\abs{\\varphi} = 1$.' },
    poisson: { plain: 'Poisson(2)', atoms: poisson, phi: discretePhi(poisson), discrete: true, note: 'Reticular de paso $1$, con infinitos átomos: aquí truncada en $14$, cuya masa restante es menor que $10^{-8}$.' },
    irracional: { plain: 'Átomos 0, 1, √2', atoms: irr, phi: discretePhi(irr), discrete: true, tMax: 26 * Math.PI, note: 'No reticular: como $1$ y $\\sqrt{2}$ son inconmensurables, $\\abs{\\varphi(t)} = 1$ solo en $t = 0$. Vuelve cerca de $1$ cuando $t/2\\pi$ es casi entero y $t\\sqrt2/2\\pi$ también: $0.99$ en $t \\approx 31.2$ ($5\\sqrt2 \\approx 7.07$) y $0.998$ en $t \\approx 75.5$ ($12\\sqrt2 \\approx 16.97$), pero nunca llega. Por eso la ventana de $t$ es aquí más larga.' },
    uniforme: {
      plain: 'Uniforme (−1, 1)',
      atoms: quantileAtoms((u) => 2 * u - 1, NQ),
      phi: (t) => [Math.abs(t) < 1e-9 ? 1 : Math.sin(t) / t, 0],
      discrete: false,
      note: '$\\varphi(t) = \\sin t / t$ es real (la ley es simétrica) y decae como $1/t$; sus ceros son los $t$ donde el centro cruza el origen.',
    },
    normal: {
      plain: 'Normal N(0, 1)',
      atoms: quantileAtoms(normInv, NQ),
      phi: (t) => [Math.exp(-t * t / 2), 0],
      discrete: false,
      note: '$\\varphi(t) = e^{-t^2/2}$: el centro se hunde en el origen y no vuelve jamás, como cabe en una ley con densidad.',
    },
    cauchy: {
      plain: 'Cauchy',
      atoms: quantileAtoms((u) => Math.tan(Math.PI * (u - 0.5)), NQ),
      phi: (t) => [Math.exp(-Math.abs(t)), 0],
      discrete: false,
      note: '$\\varphi(t) = e^{-\\abs{t}}$: no es derivable en $0$ (no hay media) y los átomos extremos giran a velocidades enormes.',
    },
  };
}

const COL = 'var(--viz-5)';

export default function CharacteristicCentroid({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const notesEn: Record<string, string> = {"$\\varphi(t) = \\cos t$: reticular de paso $2$, vuelve al borde en $t = \\pi$.":"$\\varphi(t) = \\cos t$: lattice with spacing $2$, returns to the edge at $t = \\pi$.","Reticular de paso $1$: a $t = 2\\pi$ todos los puntos vuelven a la vez, $\\abs{\\varphi} = 1$.":"Lattice with spacing $1$: at $t = 2\\pi$ all points return together, $\\abs{\\varphi} = 1$.","Reticular de paso $1$, con infinitos átomos: aquí truncada en $14$, cuya masa restante es menor que $10^{-8}$.":"Lattice with spacing $1$ and infinitely many atoms: truncated here at $14$, with remaining mass below $10^{-8}$.","No reticular: como $1$ y $\\sqrt{2}$ son inconmensurables, $\\abs{\\varphi(t)} = 1$ solo en $t = 0$. Vuelve cerca de $1$ cuando $t/2\\pi$ es casi entero y $t\\sqrt2/2\\pi$ también: $0.99$ en $t \\approx 31.2$ ($5\\sqrt2 \\approx 7.07$) y $0.998$ en $t \\approx 75.5$ ($12\\sqrt2 \\approx 16.97$), pero nunca llega. Por eso la ventana de $t$ es aquí más larga.":"Non-lattice: because $1$ and $\\sqrt{2}$ are incommensurable, $\\abs{\\varphi(t)} = 1$ only at $t = 0$. It returns near $1$ when both $t/2\\pi$ and $t\\sqrt2/2\\pi$ are nearly integers: $0.99$ at $t \\approx 31.2$ ($5\\sqrt2 \\approx 7.07$) and $0.998$ at $t \\approx 75.5$ ($12\\sqrt2 \\approx 16.97$), but never reaches it. Hence the longer $t$ window.","$\\varphi(t) = \\sin t / t$ es real (la ley es simétrica) y decae como $1/t$; sus ceros son los $t$ donde el centro cruza el origen.":"$\\varphi(t) = \\sin t / t$ is real (the law is symmetric) and decays as $1/t$; its zeros are values of $t$ where the center crosses the origin.","$\\varphi(t) = e^{-t^2/2}$: el centro se hunde en el origen y no vuelve jamás, como cabe en una ley con densidad.":"$\\varphi(t) = e^{-t^2/2}$: the center sinks toward the origin and never returns, as expected for a law with density.","$\\varphi(t) = e^{-\\abs{t}}$: no es derivable en $0$ (no hay media) y los átomos extremos giran a velocidades enormes.":"$\\varphi(t) = e^{-\\abs{t}}$: it is not differentiable at $0$ (there is no mean), and extreme atoms rotate at enormous speeds."};
  const labelsEn: Record<string, string> = {"Moneda ±1":"Coin ±1","Dado, enteros 1 a 6":"Die, integers 1 to 6","Átomos 0, 1, √2":"Atoms 0, 1, √2","Uniforme (−1, 1)":"Uniform (−1, 1)"};
  const laws = useMemo(buildLaws, []);
  const [id, setId] = useState<LawId>('dado');
  const [t, setT] = useState(1.0);
  const [playing, setPlaying] = useState(false);
  const [trail, setTrail] = useState(true);
  const narrow = useNarrow();
  const law = laws[id];
  const tMax = law.tMax ?? T_MAX;
  const long = tMax > T_MAX + 1e-9;

  useAnimationFrame((_, dt) => {
    setT((v) => {
      const nv = v + 0.9 * dt * (tMax / T_MAX);
      return nv > tMax ? nv - tMax : nv;
    });
  }, playing);

  const circle = useMemo(() => unitCircle(), []);
  const trailPts = useMemo(() => {
    const n = Math.max(2, Math.round((t / tMax) * (long ? 700 : 220)));
    return range(n + 1).map((i) => law.phi((t * i) / n));
  }, [law, t, tMax, long]);
  const modCurve = useMemo(() => {
    const n = long ? 1600 : 300;
    return range(n + 1).map((i) => [(tMax * i) / n, cAbs(law.phi((tMax * i) / n))] as Vec2);
  }, [law, tMax, long]);
  const phi = law.phi(t);
  const mod = cAbs(phi);
  const arg = cArg(phi);
  const R = (w: number) => 2.2 + 17 * Math.sqrt(w);
  const nearOne = law.discrete && mod > 0.9999;

  const reset = () => {
    setId('dado');
    setT(1.0);
    setPlaying(false);
    setTrail(true);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Sube $t$ (o pulsa Reproducir) y mira girar los puntos $e^{itx}$. Cambia de ley: con átomos enteros el centro vuelve al borde; con una densidad se hunde.", "Increase $t$ (or press Play) and watch the points $e^{itx}$ rotate. Change laws: with integer atoms the center returns to the edge; with a density it sinks.")}
      controls={
        <>
          <Select<LawId>
            label={tr("Ley de $X$", "Law of $X$")}
            value={id}
            onChange={(v) => {
              setId(v);
              setT(0.001);
            }}
            options={(Object.keys(laws) as LawId[]).map((k) => ({ value: k, label: tr(laws[k].plain, labelsEn[laws[k].plain] ?? laws[k].plain) }))}
          />
          <Slider label={tr("Parámetro $t$", "Parameter $t$")} value={t} min={0} max={tMax} step={0.01} onChange={(v) => { setPlaying(false); setT(v); }} format={(v) => v.toFixed(2)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setPlaying((p) => !p)} variant="primary">
              {playing ? tr("Pausar", "Pause") : tr("Reproducir", "Play")}
            </Button>
            <Button onClick={() => setTrail((v) => !v)}>{trail ? tr("Ocultar trayectoria", "Hide trail") : tr("Mostrar trayectoria", "Show trail")}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\varphi(t)$" value={`${num(phi[0], 3)} ${phi[1] < 0 ? '−' : '+'} ${num(Math.abs(phi[1]), 3)} i`} emphasis color={COL} />
          <Readout label="$\abs{\varphi(t)}$" value={num(mod, 4)} />
          <Readout label="$\arg\varphi(t)$" value={`${num(arg, 3)} rad`} />
          <Callout tone={nearOne ? 'good' : 'info'}>
            <RichText text={nearOne ? (locale === 'en' ? `At this $t$ all atoms coincide modulo $2\\pi$: $\\abs{\\varphi(t)} = 1$. ${tr(law.note, notesEn[law.note] ?? law.note)}` : `En este $t$ todos los átomos coinciden módulo $2\\pi$: $\\abs{\\varphi(t)} = 1$. ${tr(law.note, notesEn[law.note] ?? law.note)}`) : tr(law.note, notesEn[law.note] ?? law.note)} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-1.3, 1.3]} y={[-1.3, 1.3]} height={narrow ? 300 : 330} grid={false} axes={false} ariaLabel={tr("Átomos e^{itx} sobre la circunferencia unidad y su centro de masas", "Atoms e^{itx} on the unit circle and their center of mass")}>
            <Curve points={[[-1.3, 0], [1.3, 0]]} color="var(--viz-grid)" width={1} />
            <Curve points={[[0, -1.3], [0, 1.3]]} color="var(--viz-grid)" width={1} />
            <Curve points={circle} color="var(--ink-3)" width={1.2} dashed opacity={0.8} />
            {trail && <Curve points={trailPts} color={COL} width={1.4} opacity={0.55} />}
            {law.atoms.map((a, i) => (
              <PlotDot key={i} at={[Math.cos(t * a.x), Math.sin(t * a.x)]} r={R(a.w)} fill="var(--viz-1)" opacity={law.discrete ? 0.55 : 0.5} stroke="var(--viz-1)" strokeWidth={law.discrete ? 1 : 0} />
            ))}
            <Segment from={[0, 0]} to={phi} color={COL} width={2.4} />
            <PointMark at={phi} color={COL} r={7.5} />
            <PlotText at={[1.3, 0.09]} anchor="end" style={tickStyle}>
              Re
            </PlotText>
            <PlotText at={[0.05, 1.24]} anchor="start" style={tickStyle}>
              Im
            </PlotText>
          </Plot>
          <Legend
            items={[
              { label: tr("átomo $x$ en $e^{itx}$, tamaño según su peso", "atom $x$ at $e^{itx}$, size by weight"), color: 'var(--viz-1)', kind: 'dot' },
              { label: tr("centro de masas $\\varphi(t)$", "center of mass $\\varphi(t)$"), color: COL, kind: 'dot' },
              { label: tr("trayectoria de $\\varphi$ de $0$ a $t$", "path of $\\varphi$ from $0$ to $t$"), color: COL, kind: 'line' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <Plot x={[0, tMax]} y={[-0.08, 1.12]} equal={false} height={narrow ? 230 : 250} grid={false} axes={false} margin={{ bottom: 24, right: 14, left: 12 }} ariaLabel={tr("Módulo de la función característica en función de t", "Characteristic-function modulus as a function of t")}>
            {[0, 0.5, 1].map((v) => (
              <g key={v}>
                <Segment from={[0, v]} to={[tMax, v]} color={v === 1 ? 'var(--ink-3)' : 'var(--viz-grid)'} width={1} dashed={v === 1} />
                <PlotText at={[0, v]} anchor="start" offset={[3, -8]} style={tickStyle}>
                  {String(v)}
                </PlotText>
              </g>
            ))}
            {(long ? [0, 10, 20] : [0, 1, 2, 3, 4]).map((k) => (
              <Segment key={k} from={[k * Math.PI, -0.08]} to={[k * Math.PI, -0.03]} color="var(--ink-3)" width={1} />
            ))}
            <AxisTicks xs={(long ? [0, 10, 20] : [0, 1, 2, 3, 4]).map((k) => [k * Math.PI, k === 0 ? '0' : k === 1 ? 'π' : `${k}π`] as [number, string])} />
            <Curve points={modCurve} color={COL} width={2.2} />
            <Segment from={[t, 0]} to={[t, mod]} color="var(--ink-2)" width={1.2} dashed />
            <PointMark at={[t, mod]} color={COL} r={6} />
          </Plot>
          <div style={{ font: '500 0.74rem var(--font-sans)', color: 'var(--ink-3)', marginTop: 2 }}>
            <RichText text={(locale === 'en' ? `Modulus $\\abs{\\varphi(t)}$ for $t \\in [0, ${long ? '26' : '4'}\\pi]$. The dashed line is the edge of the circle.` : `Módulo $\\abs{\\varphi(t)}$ para $t \\in [0, ${long ? '26' : '4'}\\pi]$. La línea discontinua es el borde de la circunferencia.`)} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
