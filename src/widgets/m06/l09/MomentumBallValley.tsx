import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  Draggable,
  PointMark,
  Slider,
  Segmented,
  Button,
  Readout,
  Callout,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  num,
  type Vec2,
} from '@/widgets/kit';
import { COL, quadProb, rosenProb, simulate, polyak, nesterovSC, hbRegime, REGIME_TEXT, clamp, type Spec } from './lib';

/*
  Interactivo 1 de m06-l09: la bola en el valle.
  Pregunta: ¿qué cambia la inercia en un valle estrecho y cómo se nota en el número de iteraciones?
  El lector elige un valle elíptico (cuadrática con κ = L/μ) o el de Rosenbrock y ajusta η y β. GD, bola pesada y
  Nesterov parten del mismo punto con los mismos parámetros. Las iteraciones hasta f − f* ≤ 10⁻⁶ (f₀ − f*) se miden
  corriendo cada método, no se calculan con una fórmula. La figura de la derecha es f − f* en escala logarítmica:
  se ve que Nesterov no es monótono y que la bola pesada subamortiguada ondula.
*/

type Prob = 'ellipse' | 'rosen';
const ROSEN_B = 10;
// Hessiana de Rosenbrock en (1, 1) con b = 10: [[82, −40], [−40, 20]]; autovalores (102 ± √10244)/2
const ROSEN_L = (102 + Math.sqrt(102 * 102 - 160)) / 2;
const ROSEN_MU = (102 - Math.sqrt(102 * 102 - 160)) / 2;
const NMAX = 20000;
const START: Record<Prob, Vec2> = { ellipse: [2.4, 0.9], rosen: [-1.2, 1] };
const WIN: Record<Prob, { x: [number, number]; y: [number, number] }> = {
  ellipse: { x: [-3, 3], y: [-1.3, 1.3] },
  rosen: { x: [-1.7, 1.9], y: [-0.7, 2.3] },
};
const METHODS: { id: Spec; name: string; color: string }[] = [
  { id: 'gd', name: 'Descenso por gradiente', color: COL.gd },
  { id: 'hb', name: 'Bola pesada', color: COL.hb },
  { id: 'nag', name: 'Nesterov', color: COL.nag },
];

export default function MomentumBallValley() {
  const [prob, setProb] = useState<Prob>('ellipse');
  const [logK, setLogK] = useState(2);
  const [etaL, setEtaL] = useState(1);
  const [beta, setBeta] = useState(0.82);
  const [x0, setX0] = useState<Vec2>(START.ellipse);
  const narrow = useNarrow();

  const kappa = Math.pow(10, logK);
  const L = prob === 'ellipse' ? 1 : ROSEN_L;
  const mu = prob === 'ellipse' ? 1 / kappa : ROSEN_MU;
  const kap = L / mu;
  const eta = etaL / L;
  const problem = useMemo(() => (prob === 'ellipse' ? quadProb(mu, L) : rosenProb(ROSEN_B)), [prob, mu, L]);
  const f0 = problem.f(x0) - problem.fstar;
  const tol = 1e-6 * f0;

  // primera pasada: cuántas iteraciones hacen falta; segunda: lo que se dibuja
  const counts = useMemo(
    () =>
      METHODS.map((m) => {
        const r = simulate(problem, m.id, x0, eta, beta, 0, NMAX, tol);
        return r;
      }),
    [problem, x0, eta, beta, tol],
  );
  const finite = counts.slice(1).map((c) => c.iters).filter((v): v is number => v !== null);
  const K = clamp(Math.ceil(1.3 * (finite.length ? Math.min(...finite) : 150)), 50, 600);
  const runs = useMemo(() => METHODS.map((m) => simulate(problem, m.id, x0, eta, beta, K, K, tol)), [problem, x0, eta, beta, K, tol]);

  const stride = Math.max(1, Math.ceil(K / 120));
  const total = Math.floor(K / stride) + 1;
  const stepper = useStepper(total, { interval: 90, startAtEnd: true });
  const k = Math.min(K, stepper.step * stride);

  const win = WIN[prob];
  const levels = useMemo(() => {
    if (prob === 'rosen') return [0.05, 0.2, 0.6, 1.5, 3, 6, 12];
    return [0.01, 0.03, 0.07, 0.14, 0.25, 0.4, 0.6, 0.8];
  }, [prob]);

  const regL = hbRegime(eta, beta, L);
  const regMu = hbRegime(eta, beta, mu);
  const fmtIt = (c: (typeof counts)[number]) => (c.iters !== null ? String(c.iters) : c.diverged ? 'diverge' : `> ${NMAX}`);

  const setPreset = (p: 'gd' | 'polyak' | 'nag') => {
    if (p === 'gd') {
      setEtaL(2 / (1 + 1 / kap));
      setBeta(0);
    } else if (p === 'polyak') {
      const o = polyak(mu, L);
      setEtaL(o.eta * L);
      setBeta(o.beta);
    } else {
      const o = nesterovSC(mu, L);
      setEtaL(o.eta * L);
      setBeta(o.beta);
    }
  };
  const changeProb = (p: Prob) => {
    setProb(p);
    setX0(START[p]);
    setEtaL(1);
    setBeta(p === 'ellipse' ? 0.82 : 0.9);
  };

  const lineNames = METHODS.map((m) => m.name);
  const series = METHODS.map((m, i) => ({
    name: lineNames[i],
    color: m.color,
    points: runs[i].fs
      .map((v, j) => [j, v / f0] as [number, number])
      .filter(([, v]) => v > 1e-12 && Number.isFinite(v)),
  }));

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  const hbDiv = runs[1].diverged;
  const nagDiv = runs[2].diverged;
  if (hbDiv || nagDiv) {
    status = {
      tone: 'warn',
      text: `${hbDiv && nagDiv ? 'La bola pesada y Nesterov divergen' : hbDiv ? 'La bola pesada diverge' : 'Nesterov diverge'} con este paso. Cada método tiene su propio límite de estabilidad: con $\\beta$ alto, Nesterov tolera un $\\eta$ mucho menor que la bola pesada.`,
    };
  } else if (prob === 'ellipse' && (regMu === 'under' || regMu === 'critical') && (regL === 'under' || regL === 'critical')) {
    status = { tone: 'good', text: 'La bola pesada está subamortiguada (o en amortiguamiento crítico) en todo el espectro $[\\mu, L]$: su tasa es $\\sqrt{\\beta}$, sin importar $\\eta$ ni la dirección.' };
  } else if (prob === 'ellipse' && regMu === 'over') {
    status = { tone: 'info', text: 'En la dirección lenta ($\\lambda = \\mu$) la bola pesada está sobreamortiguada: hay inercia de sobra por usar. Sube $\\beta$ hasta el borde de la zona subamortiguada.' };
  } else if (prob === 'rosen') {
    status = { tone: 'info', text: 'Rosenbrock no es cuadrática: la curvatura cambia a lo largo del valle curvo. Compara la bola pesada y Nesterov con los mismos $\\eta$ y $\\beta$.' };
  } else {
    status = { tone: 'info', text: 'Arrastra el punto de partida y prueba los ajustes. Con $\\beta = 0$ los tres métodos coinciden con el descenso por gradiente.' };
  }

  const reset = () => {
    setProb('ellipse');
    setLogK(2);
    setEtaL(1);
    setBeta(0.82);
    setX0(START.ellipse);
    stepper.setPlaying(false);
    stepper.setStep(total - 1);
  };

  const clampWin = (p: Vec2): Vec2 => [clamp(p[0], win.x[0], win.x[1]), clamp(p[1], win.y[0], win.y[1])];
  const plotH = narrow ? 170 : 300;

  return (
    <Widget
      onReset={reset}
      hint="Arrastra el punto de partida, cambia $\eta$ y $\beta$ o pulsa un ajuste. Reproduce para ver cómo avanza cada método."
      controls={
        <>
          <Segmented<Prob>
            label="Valle"
            value={prob}
            onChange={changeProb}
            options={[
              { value: 'ellipse', label: 'Elipse' },
              { value: 'rosen', label: 'Rosenbrock' },
            ]}
          />
          {prob === 'ellipse' && <Slider label="$\kappa = L/\mu$" value={logK} min={0.7} max={3} step={0.01} onChange={setLogK} format={(v) => num(Math.pow(10, v), 0)} />}
          <Slider label="Paso $\eta L$" value={etaL} min={0.05} max={4} step={0.01} onChange={setEtaL} format={(v) => num(v, 2)} color={COL.gd} />
          <Slider label="Inercia $\beta$" value={beta} min={0} max={0.99} step={0.005} onChange={setBeta} format={(v) => num(v, 3)} color={COL.hb} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button onClick={() => setPreset('gd')} title="Paso 2/(L + μ) sin inercia">GD óptimo</Button>
            <Button onClick={() => setPreset('polyak')} title="Parámetros de Polyak">Polyak</Button>
            <Button onClick={() => setPreset('nag')} title="Paso 1/L y β = (√κ − 1)/(√κ + 1)">Nesterov</Button>
          </div>
          <Player stepper={stepper} label={() => `k = ${k}`} />
        </>
      }
      readouts={
        <>
          {METHODS.map((m, i) => (
            <Readout key={m.id} label={`${m.name}: iteraciones hasta $f - f^\\star \\le 10^{-6}(f_0 - f^\\star)$`} value={fmtIt(counts[i])} color={m.color} emphasis />
          ))}
          <Readout label={prob === 'ellipse' ? '$\\kappa$ y $\\sqrt{\\kappa}$' : '$\\kappa$ y $\\sqrt{\\kappa}$ de la hessiana en el mínimo'} value={`${num(kap, 0)} y ${num(Math.sqrt(kap), 1)}`} />
          <Readout label="Bola pesada en $\lambda = \mu$" value={REGIME_TEXT[regMu]} />
          <Readout label="Bola pesada en $\lambda = L$" value={REGIME_TEXT[regL]} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot x={win.x} y={win.y} height={plotH} grid={false} ticks={false} ariaLabel="Curvas de nivel del valle y trayectorias de los tres métodos">
          <Contours f={(x, y) => problem.f([x, y])} levels={levels} color="var(--viz-4)" width={1.2} />
          {METHODS.map((m, i) => (
            <Curve key={m.id} points={runs[i].pts.slice(0, k + 1)} color={m.color} width={2.25} />
          ))}
          {METHODS.map((m, i) => {
            const p = runs[i].pts[Math.min(k, runs[i].pts.length - 1)];
            return <PointMark key={m.id} at={p} color={m.color} r={4.5} />;
          })}
          <PointMark at={problem.xstar} color="var(--ink-2)" r={5} hollow />
          <Draggable value={x0} onChange={(p) => setX0(clampWin(p))} constrain={clampWin} color="var(--ink-2)" r={7} label="x_0" labelOffset={[0, -16]} name="punto de partida" />
        </Plot>
      </div>
      <div style={{ minWidth: 0, marginTop: '0.5rem' }}>
        <LineChart
          height={narrow ? 210 : 230}
          marker={k}
          series={series}
          x={{ label: 'iteración k', domain: [0, K] }}
          y={{ label: '(f − f*) / (f₀ − f*)', log: true, domain: [1e-7, 2] }}
        />
      </div>
    </Widget>
  );
}
