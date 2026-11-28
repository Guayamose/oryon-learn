import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  PointMark,
  Slider,
  Segmented,
  Toggle,
  Button,
  Readout,
  Callout,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  num,
} from '@/widgets/kit';
import { OPTS, SURFACES, bowlSurface, runOnSurface, clamp, type OptId, type SurfaceId, type Surface, type Run } from './lib';

/*
  Interactivo 1 de m06-l20: la carrera de optimizadores.
  Pregunta: ¿qué cambia dividir cada coordenada por la raíz de su historia de gradientes, y cuándo deja de ayudar?
  Seis métodos parten del mismo punto sobre una superficie 2D (cuenco girado, Rosenbrock, Beale, silla entre dos pozos)
  con los pasos y las inercias que el lector fija. Se puede añadir ruido al gradiente, girar el cuenco (para que su mal
  condicionamiento deje de estar alineado con los ejes) y afinar el paso de cada método con una búsqueda en rejilla,
  que es la comparación justa. Todo se calcula ejecutando los métodos, no con fórmulas.
*/

const K = 600;
const SEED = 11;
const SURF_OPTIONS: { value: SurfaceId; label: string }[] = [
  { value: 'rosen', label: 'Rosenbrock' },
  { value: 'bowl', label: 'Cuenco' },
  { value: 'beale', label: 'Beale' },
  { value: 'well', label: 'Silla' },
];

const fmtF = (v: number) => {
  if (!Number.isFinite(v)) return 'diverge';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 0.01 && a < 1000) return num(v, a < 1 ? 3 : 2);
  const e = Math.floor(Math.log10(a));
  return `${num(v / Math.pow(10, e), 1)}e${e < 0 ? '−' : ''}${Math.abs(e)}`;
};

export default function OptimizerRace({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [sid, setSid] = useState<SurfaceId>('rosen');
  const [logK, setLogK] = useState(4);
  const [theta, setTheta] = useState(0);
  const [logEtaC, setLogEtaC] = useState(Math.log10(SURFACES.rosen.etaC));
  const [logEtaA, setLogEtaA] = useState(Math.log10(SURFACES.rosen.etaA));
  const [beta1, setBeta1] = useState(0.9);
  const [beta2, setBeta2] = useState(0.99);
  const [sigma, setSigma] = useState(0);
  const [shown, setShown] = useState<Record<OptId, boolean>>({ sgd: true, mom: true, nag: false, adagrad: true, rmsprop: true, adam: true });
  const [tuned, setTuned] = useState<Record<OptId, number> | null>(null);
  const narrow = useNarrow();

  const surf: Surface = useMemo(() => (sid === 'bowl' ? bowlSurface(Math.pow(10, logK), theta) : SURFACES[sid]), [sid, logK, theta]);
  const etaC = Math.pow(10, logEtaC);
  const etaA = Math.pow(10, logEtaA);

  const etaOf = (id: OptId) => {
    if (tuned) return tuned[id];
    return OPTS.find((o) => o.id === id)!.adaptive ? etaA : etaC;
  };

  const runs: Record<OptId, Run> = useMemo(() => {
    const out = {} as Record<OptId, Run>;
    for (const o of OPTS) {
      const eta = tuned ? tuned[o.id] : o.adaptive ? etaA : etaC;
      out[o.id] = runOnSurface(surf, o.id, { etaC: eta, etaA: eta, beta1, beta2, eps: 1e-8 }, K, sigma, SEED);
    }
    return out;
  }, [surf, tuned, etaC, etaA, beta1, beta2, sigma]);

  const stride = 5;
  const total = K / stride + 1;
  const stepper = useStepper(total, { interval: 55, startAtEnd: true });
  const k = Math.min(K, stepper.step * stride);

  const setSurface = (s: SurfaceId) => {
    setSid(s);
    const d = s === 'bowl' ? bowlSurface(1e4, 0) : SURFACES[s];
    setLogEtaC(Math.log10(d.etaC));
    setLogEtaA(Math.log10(d.etaA));
    setSigma(0);
    setTuned(null);
    stepper.setStep(total - 1);
  };

  const tune = () => {
    const best = {} as Record<OptId, number>;
    for (const o of OPTS) {
      let bf = Infinity;
      let be = o.adaptive ? etaA : etaC;
      for (let j = -18; j <= 4; j++) {
        const eta = Math.pow(10, j / 4);
        const r = runOnSurface(surf, o.id, { etaC: eta, etaA: eta, beta1, beta2, eps: 1e-8 }, K, sigma, SEED);
        if (r.divergedAt !== null) continue;
        const tail = r.fs.slice(-30);
        const score = tail.reduce((a, b) => a + b, 0) / tail.length;
        if (score < bf) {
          bf = score;
          be = eta;
        }
      }
      best[o.id] = be;
    }
    setTuned(best);
    stepper.setStep(total - 1);
  };

  const reset = () => {
    setSid('rosen');
    setLogK(4);
    setTheta(0);
    setLogEtaC(Math.log10(SURFACES.rosen.etaC));
    setLogEtaA(Math.log10(SURFACES.rosen.etaA));
    setBeta1(0.9);
    setBeta2(0.99);
    setSigma(0);
    setShown({ sgd: true, mom: true, nag: false, adagrad: true, rmsprop: true, adam: true });
    setTuned(null);
    stepper.setPlaying(false);
    stepper.setStep(total - 1);
  };

  const visible = OPTS.filter((o) => shown[o.id]);
  const f0 = surf.f(surf.start[0], surf.start[1]);
  const series = visible.map((o) => ({
    name: o.name,
    color: o.color,
    points: runs[o.id].fs
      .map((v, j) => [j, v] as [number, number])
      .filter(([, v]) => v > 1e-12 && Number.isFinite(v)),
  }));

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  const div = visible.filter((o) => runs[o.id].divergedAt !== null).map((o) => o.name);
  if (en) {
  if (div.length) {
    status = { tone: 'warn', text: `${div.join(' and ')} ${div.length > 1 ? 'diverge' : 'diverges'} with this step (the method stops at its last finite point). Classical methods have a maximum $\\eta$ that depends on curvature; adaptive methods depend on parameter scale.` };
  } else if (tuned) {
    status = { tone: 'good', text: 'Each method uses its best step from a logarithmic grid ($f$ is measured after 600 steps). Compare the steps selected by each family.' };
  } else if (sid === 'bowl' && Math.abs(theta) > 5) {
    status = { tone: 'info', text: 'With a rotated bowl, the slow direction no longer aligns with an axis: dividing each coordinate by its own scale does not undo ill-conditioning. Watch AdaGrad and RMSProp.' };
  } else if (sigma > 0) {
    status = { tone: 'info', text: 'With noise, methods with momentum or a short second-moment window do not stay still: they orbit the minimum at a distance set by $\\eta$.' };
  } else {
    status = { tone: 'info', text: ({bowl: 'Quadratic bowl with curvatures $1/\\kappa$ and $1$, rotated by angle $\\theta$.', rosen: 'Rosenbrock curved valley, $f = (1-x)^2 + 100(y - x^2)^2$.', beale: 'Beale function: minimum at $(3, 0.5)$ at the bottom of a long, nearly flat valley.', well: 'Saddle at the origin between two wells, $f = 0.1(x^2 - 1)^2 + y^2/2$: the gradient is tiny near the ridge.'} as Record<SurfaceId, string>)[sid] };
  }
  } else {
  if (div.length) {
    status = { tone: 'warn', text: `${div.join(' y ')} ${div.length > 1 ? 'divergen' : 'diverge'} con este paso (el método se detiene en el último punto finito). Los métodos clásicos tienen un $\\eta$ máximo que depende de la curvatura; los adaptativos, de la escala de los parámetros.` };
  } else if (tuned) {
    status = { tone: 'good', text: 'Cada método usa su mejor paso de una rejilla logarítmica (se mide $f$ al final de 600 pasos). Es la comparación justa: compara qué pasos eligió cada familia.' };
  } else if (sid === 'bowl' && Math.abs(theta) > 5) {
    status = { tone: 'info', text: 'Con el cuenco girado, la dirección lenta ya no coincide con un eje: dividir cada coordenada por su propia escala no deshace la mala condición. Fíjate en AdaGrad y RMSProp.' };
  } else if (sigma > 0) {
    status = { tone: 'info', text: 'Con ruido, los métodos con inercia o con segundo momento de ventana corta no se quedan quietos: orbitan el mínimo a una distancia que fija $\\eta$.' };
  } else {
    status = { tone: 'info', text: surf.note };
  }
  }

  const winH = narrow ? 220 : 320;
  const chartH = narrow ? 190 : 210;
  const yTop = Math.pow(10, Math.ceil(Math.log10(Math.max(f0, 1e-3) * 3)));

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Change the surface and step sizes, add noise, or press “Tune η” to give each method its best step. Play to watch them advance." : "Cambia la superficie y los pasos, añade ruido, o pulsa «Afinar η» para dar a cada método su mejor paso. Reproduce para verlos avanzar."}
      controls={
        <>
          <Segmented<SurfaceId> label={en ? "Surface" : "Superficie"} value={sid} onChange={setSurface} options={en ? [{value: 'rosen', label: 'Rosenbrock'}, {value: 'bowl', label: 'Bowl'}, {value: 'beale', label: 'Beale'}, {value: 'well', label: 'Saddle'}] : SURF_OPTIONS} />
          {sid === 'bowl' && (
            <>
              <Slider label={en ? "Condition number $\\kappa$" : "Mal condicionamiento $\\kappa$"} value={logK} min={0.5} max={4} step={0.01} onChange={(v) => { setLogK(v); setTuned(null); }} format={(v) => num(Math.pow(10, v), 0)} />
              <Slider label={en ? "Rotation $\\theta$ (degrees)" : "Giro $\\theta$ (grados)"} value={theta} min={0} max={90} step={1} onChange={(v) => { setTheta(v); setTuned(null); }} format={(v) => `${num(v, 0)}°`} />
            </>
          )}
          <Slider label={en ? "Step $\\eta$ for SGD, momentum and Nesterov" : "Paso $\\eta$ de SGD, momentum y Nesterov"} value={logEtaC} min={-4.5} max={1} step={0.01} onChange={(v) => { setLogEtaC(v); setTuned(null); }} format={(v) => num(Math.pow(10, v), 4)} color="var(--viz-1)" />
          <Slider label={en ? "Step $\\eta$ for AdaGrad, RMSProp and Adam" : "Paso $\\eta$ de AdaGrad, RMSProp y Adam"} value={logEtaA} min={-4.5} max={1} step={0.01} onChange={(v) => { setLogEtaA(v); setTuned(null); }} format={(v) => num(Math.pow(10, v), 4)} color="var(--viz-2)" />
          <Slider label="$\beta_1$ (momentum, Nesterov, Adam)" value={beta1} min={0} max={0.99} step={0.005} onChange={(v) => { setBeta1(v); setTuned(null); }} format={(v) => num(v, 3)} />
          <Slider label="$\beta_2$ (RMSProp, Adam)" value={beta2} min={0.5} max={0.9995} step={0.0005} onChange={(v) => { setBeta2(v); setTuned(null); }} format={(v) => num(v, 4)} />
          <Slider label={en ? "Gradient noise $\\sigma$" : "Ruido del gradiente $\\sigma$"} value={sigma} min={0} max={1.5} step={0.01} onChange={setSigma} format={(v) => num(v, 2)} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem 0.9rem' }}>
            {OPTS.map((o) => (
              <Toggle key={o.id} label={o.name} checked={shown[o.id]} color={o.color} onChange={(c) => setShown((s) => ({ ...s, [o.id]: c }))} />
            ))}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button onClick={tune} variant="primary" title={en ? "Find the best finishing step for each method" : "Busca para cada método el paso que mejor termina"}>{en ? 'Tune η' : 'Afinar η'}</Button>
            <Button onClick={() => { setTuned(null); setLogEtaC(Math.log10(surf.etaC)); setLogEtaA(Math.log10(surf.etaA)); }} title={en ? "Default surface steps" : "Pasos por defecto de la superficie"}>{en ? 'Default steps' : 'Pasos por defecto'}</Button>
          </div>
          <Player locale={locale} stepper={stepper} label={() => `k = ${k}`} />
        </>
      }
      readouts={
        <>
          {visible.map((o) => (
            <Readout
              key={o.id}
              label={`${o.name} ($\\eta = ${num(etaOf(o.id), 4)}$): $f$ ${en ? 'at' : 'en'} $k$`}
              value={runs[o.id].divergedAt !== null && runs[o.id].divergedAt! <= k ? (en ? 'diverges' : 'diverge') : fmtF(runs[o.id].fs[k])}
              color={o.color}
              emphasis
            />
          ))}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot x={surf.win.x} y={surf.win.y} height={winH} grid={false} ticks={false} ariaLabel={en ? "Surface contours and method trajectories" : "Curvas de nivel de la superficie y trayectorias de los métodos"}>
          <Contours f={surf.f} levels={surf.levels} color="var(--ink-3)" width={0.9} />
          {visible.map((o) => (
            <Curve key={o.id} points={runs[o.id].pts.slice(0, k + 1).map((p) => [clamp(p[0], -50, 50), clamp(p[1], -50, 50)] as [number, number])} color={o.color} width={2.1} />
          ))}
          {visible.map((o) => {
            const p = runs[o.id].pts[k];
            return <PointMark key={o.id} at={[clamp(p[0], -50, 50), clamp(p[1], -50, 50)]} color={o.color} r={4.5} />;
          })}
          {surf.minima.map((m, i) => (
            <PointMark key={i} at={m} color="var(--ink-2)" r={5} hollow />
          ))}
          <PointMark at={surf.start} color="var(--ink)" r={3.5} />
        </Plot>
      </div>
      <div style={{ minWidth: 0, marginTop: '0.5rem' }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
          <RichText text={en ? "$f - f^\\star$ on a logarithmic scale" : "$f - f^\\star$ en escala logarítmica"} />
        </div>
        <LineChart
          height={chartH}
          marker={k}
          series={series}
          x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, K] }}
          y={{ log: true, domain: [1e-9, yTop] }}
        />
      </div>
    </Widget>
  );
}
