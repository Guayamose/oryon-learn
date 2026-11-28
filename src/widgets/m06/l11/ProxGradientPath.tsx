import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  PointMark,
  Segment,
  Arrow,
  Draggable,
  Slider,
  Segmented,
  Toggle,
  Readout,
  Callout,
  Legend,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { COL, makeQuad2, runProx2, star2, F2, f, sci, panelTitle, PlotText } from './lib';

/*
  Interactivo 3 de m06-l11: el paso proximal en 2D.
  Pregunta: ¿qué hace ISTA con F = f + λ‖x‖₁ y qué aporta FISTA?
  f es una cuadrática mal condicionada (autovalores L = 1 y 1/κ) y g = λ‖·‖₁. En cada paso se ve el sub-paso de gradiente
  (flecha discontinua hasta el punto hueco) y el proximal (flecha continua hasta el eje: el cero exacto).
  El usuario arrastra el punto inicial, cambia λ, κ y el paso η (L = 1) y compara ISTA con FISTA (con o sin reinicio).
*/

type Mode = 'both' | 'ista' | 'fista';
const N = 60;
const CEN: Vec2 = [1.2, 0.5];
const X0: Vec2 = [-1.2, 0.9]; // el primer paso de gradiente (hasta ≈ (0.49, 1.80)) queda dentro del encuadre

export default function ProxGradientPath({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [lam, setLam] = useState(0.1);
  const [logK, setLogK] = useState(1.78);
  const [eta, setEta] = useState(1);
  const [x0, setX0] = useState<Vec2>(X0);
  const [mode, setMode] = useState<Mode>('both');
  const [restart, setRestart] = useState(false);
  const stepper = useStepper(N + 1, { interval: 420, startAtEnd: true });
  const narrow = useNarrow();
  const k = stepper.step;

  const kappa = Math.pow(10, logK);
  const q = useMemo(() => makeQuad2(kappa, 0.5, CEN), [kappa]);
  const star = useMemo(() => star2(q, lam), [q, lam]);
  const ista = useMemo(() => runProx2(q, lam, eta, x0, 'ista', false, N), [q, lam, eta, x0]);
  const fista = useMemo(() => runProx2(q, lam, eta, x0, 'fista', restart, N), [q, lam, eta, x0, restart]);
  const showI = mode !== 'fista';
  const showF = mode !== 'ista';

  const gapSeries = (F: number[]) => F.map((v, i) => [i, v - star.F] as [number, number]).filter(([, v]) => Number.isFinite(v) && v > 1e-10 && v < 10);
  const series = [
    ...(showI ? [{ name: 'ISTA', color: COL.ista, points: gapSeries(ista.F) }] : []),
    ...(showF ? [{ name: restart ? (en ? 'FISTA with restart' : 'FISTA con reinicio') : 'FISTA', color: COL.fista, points: gapSeries(fista.F) }] : []),
  ].filter((s) => s.points.length > 1);

  const levels = [0.01, 0.04, 0.1, 0.22, 0.4, 0.7, 1.1, 1.7, 2.5].map((d) => star.F + d);
  const focus = showI ? ista : fista;
  const focusColor = showI ? COL.ista : COL.fista;
  const s = k; // pasos hechos
  const from: Vec2 = s > 0 ? focus.ys[s - 1] : x0;
  const z: Vec2 | null = s > 0 ? focus.zs[s - 1] : null;
  const to: Vec2 = focus.xs[s];

  const rises = (() => {
    let c = 0;
    for (let j = 0; j < k; j++) if (fista.F[j + 1] > fista.F[j] + 1e-13) c++;
    return c;
  })();
  const zeroTxt = (p: Vec2) => (p[1] === 0 ? (en ? 'yes (exact)' : 'sí (exacto)') : 'no');

  let note: { tone: 'info' | 'good' | 'warn'; text: string };
  if (en) {
  if (eta > 2) {
    note = { tone: 'warn', text: 'With $\\eta > 2/L$ the gradient step **amplifies** the steepest direction (factor $\\abs{1 - \\eta L} > 1$) and ISTA diverges: even the proximal cannot prevent it.' };
  } else if (eta > 1.05) {
    note = { tone: 'warn', text: 'Between $1/L$ and $2/L$ ISTA still converges (the factor is $\\abs{1 - \\eta L} < 1$), but the descent-lemma bound requires $\\eta \\le 1/L$, and FISTA, which is more fragile, can fail to converge.' };
  } else if (restart && showF) {
    note = { tone: 'good', text: 'With function restart, momentum resets whenever $F$ rises: FISTA ripples disappear and the curve becomes monotone.' };
  } else if (Math.abs(star.x[1]) < 1e-9) {
    note = { tone: 'info', text: 'The minimum lies on the axis $x_2 = 0$: the proximal **lands** exactly there (soft thresholding), whereas gradient descent on $f + \\lambda\\norm{x}_1$ would only bounce around it.' };
  } else {
    note = { tone: 'info', text: 'With small $\\lambda$ the minimum is no longer on an axis: both coordinates are nonzero and the proximal only shrinks them slightly.' };
  }
  } else {
  if (eta > 2) {
    note = { tone: 'warn', text: 'Con $\\eta > 2/L$ el paso de gradiente **amplifica** la dirección más empinada (factor $\\abs{1 - \\eta L} > 1$) y ISTA diverge: ni el proximal puede evitarlo.' };
  } else if (eta > 1.05) {
    note = { tone: 'warn', text: 'Entre $1/L$ y $2/L$ ISTA aún converge (el factor es $\\abs{1 - \\eta L} < 1$), pero la cota del lema de descenso exige $\\eta \\le 1/L$, y FISTA, más frágil, puede dejar de converger.' };
  } else if (restart && showF) {
    note = { tone: 'good', text: 'Con reinicio por función, cada vez que $F$ sube se anula el momento: las ondulaciones de FISTA desaparecen y la curva se vuelve monótona.' };
  } else if (Math.abs(star.x[1]) < 1e-9) {
    note = { tone: 'info', text: 'El mínimo está sobre el eje $x_2 = 0$: el proximal **aterriza** exactamente ahí (umbral suave), cosa que un descenso por gradiente sobre $f + \\lambda\\norm{x}_1$ solo conseguiría rebotando a su alrededor.' };
  } else {
    note = { tone: 'info', text: 'Con $\\lambda$ pequeño el mínimo ya no está sobre un eje: las dos coordenadas son no nulas y el proximal solo contrae un poco.' };
  }
  }

  const h = narrow ? 290 : 350;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setLam(0.1);
        setLogK(1.78);
        setEta(1);
        setX0(X0);
        setMode('both');
        setRestart(false);
        stepper.setPlaying(false);
        stepper.setStep(N);
      }}
      hint={en ? "Drag the starting point (violet). Press play and watch each step: first the gradient (dashed arrow), then the proximal (solid arrow). Then increase $\\eta L$ above 1 and 2." : "Arrastra el punto inicial (violeta). Pulsa reproducir y fíjate en cada paso: primero el gradiente (flecha discontinua), luego el proximal (flecha continua). Después sube $\\eta L$ por encima de 1 y de 2."}
      controls={
        <>
          <Slider label={en ? "Weight $\\lambda$ of $\\lambda\\norm{x}_1$" : "Peso $\\lambda$ de $\\lambda\\norm{x}_1$"} value={lam} min={0} max={0.5} step={0.01} onChange={setLam} format={(v) => f(v)} color={COL.res} />
          <Slider label={en ? "Condition number $\\kappa = L/\\mu$" : "Condición $\\kappa = L/\\mu$"} value={logK} min={0.3} max={2.3} step={0.01} onChange={setLogK} format={(v) => f(Math.pow(10, v), 0)} />
          <Slider label={en ? "Step $\\eta L$" : "Paso $\\eta L$"} value={eta} min={0.1} max={2.3} step={0.05} onChange={setEta} format={(v) => f(v)} color={COL.ista} />
          <Segmented<Mode>
            label={en ? "Method" : "Método"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'both', label: en ? 'Both' : 'Ambos' },
              { value: 'ista', label: 'ISTA' },
              { value: 'fista', label: 'FISTA' },
            ]}
          />
          <Toggle label={en ? "FISTA with restart" : "FISTA con reinicio"} checked={restart} onChange={setRestart} color={COL.fista} />
          <Player locale={locale} stepper={stepper} label={() => `${en ? 'iteration' : 'iteración'} k = ${k}`} />
        </>
      }
      readouts={
        <>
          {showI && <Readout label="$F(\vb{x}_k) - F^\star$, ISTA" value={sci(ista.F[k] - star.F)} color={COL.ista} emphasis />}
          {showF && <Readout label="$F(\vb{x}_k) - F^\star$, FISTA" value={sci(fista.F[k] - star.F)} color={COL.fista} emphasis />}
          {showI && <Readout label={en ? "Exact $x_2 = 0$ in ISTA" : "$x_2 = 0$ exacto en ISTA"} value={zeroTxt(ista.xs[k])} />}
          {showF && <Readout label={en ? "Exact $x_2 = 0$ in FISTA" : "$x_2 = 0$ exacto en FISTA"} value={zeroTxt(fista.xs[k])} />}
          {showF && <Readout label={en ? "Iterations where FISTA increases $F$" : "Iteraciones en que FISTA sube $F$"} value={String(rises)} />}
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text={en ? "Contours of $F = f + \\lambda\\norm{x}_1$" : "Curvas de nivel de $F = f + \\lambda\\norm{x}_1$"} /></div>
          <Plot x={[-1.5, 2.6]} y={[-0.9, 2.0]} height={h} grid={false} ticks={false} ariaLabel={en ? "ISTA and FISTA trajectories on contours" : "Trayectorias de ISTA y FISTA sobre las curvas de nivel"}>
            <Contours f={(a, b) => F2(q, lam, [a, b])} levels={levels} color="var(--viz-4)" width={1} />
            {showI && <Curve points={ista.xs.slice(0, k + 1)} color={COL.ista} width={2} />}
            {showF && <Curve points={fista.xs.slice(0, k + 1)} color={COL.fista} width={2} />}
            {showI && ista.xs.slice(0, k + 1).map((p, i) => <PointMark key={`i${i}`} at={p} color={COL.ista} r={2.6} />)}
            {showF && fista.xs.slice(0, k + 1).map((p, i) => <PointMark key={`f${i}`} at={p} color={COL.fista} r={2.6} />)}
            {s > 0 && z && (
              <>
                <Segment from={from} to={z} color={focusColor} width={1.5} dashed />
                <PointMark at={z} color={focusColor} r={4.5} hollow />
                <Arrow from={z} to={to} color={focusColor} width={2.25} headSize={8} />
              </>
            )}
            <PointMark at={star.x} color="var(--ink)" r={6} hollow />
            <PlotText at={star.x} offset={[16, -12]} color="var(--ink)">x*</PlotText>
            <Draggable value={x0} onChange={(v) => { stepper.setPlaying(false); setX0([Math.max(-1.45, Math.min(2.55, v[0])), Math.max(-0.85, Math.min(1.95, v[1]))]); }} color={COL.cursor} r={7} label="x₀" labelOffset={[-8, -14]} name={en ? "Starting point" : "Punto inicial"} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text={en ? "$F(\\vb{x}_k) - F^\\star$ (logarithmic scale)" : "$F(\\vb{x}_k) - F^\\star$ (escala logarítmica)"} /></div>
          <LineChart
            height={h}
            marker={k}
            series={series}
            x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, N] }}
            y={{ label: 'F − F*', log: true, domain: [1e-10, 10] }}
          />
        </div>
      </div>
      <Legend
        items={[
          { label: 'ISTA', color: COL.ista },
          { label: 'FISTA', color: COL.fista },
          { label: en ? 'gradient step (hollow point)' : 'paso de gradiente (punto hueco)', color: focusColor, kind: 'dash' },
          { label: en ? 'minimum $x^\\star$' : 'mínimo $x^\\star$', color: 'var(--ink)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
