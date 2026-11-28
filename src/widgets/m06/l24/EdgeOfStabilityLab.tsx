import { useEffect, useRef, useState } from 'react';
import { Widget, LineChart, Slider, Button, Segmented, Select, Readout, Callout, RichText, useAnimationFrame, num, type Series } from '@/widgets/kit';
import { makeProblem, initParams, lossGrad, sharpness, randomUnit, type Problem } from './eos';
import { fmtLoss, useMounted } from './lib';

/*
  Interactivo 2 de m06-l24: el borde de estabilidad.
  Pregunta: ¿qué hace la nitidez λ_max(∇²L) durante GD de lote completo, y qué tiene que ver con 2/η?
  Simulación real en el navegador (eos.ts): MLP tanh 6-16-16-16-1, error cuadrático, 128 ejemplos con etiquetas
  aleatorias. Cada 10 pasos se mide λ_max con 4 iteraciones de la potencia (arranque en caliente) sobre productos
  Hessiano-vector. Se ve el afilamiento progresivo, la saturación en 2/η con pérdida no monótona, el seguimiento de
  la nueva 2/η al dividir η por dos, la catapulta para η algo mayor que 2/λ₀ y la divergencia más allá.
*/

const EVERY = 10;
// 400 y no más: dividir η en el paso 400 lleva la nitidez a la nueva línea 2/η = 20 hacia el paso 1300; en el paso 600,
// con la pérdida ya más baja, el afilamiento es tan lento que no la alcanza en 6000 pasos.
const INTRO = 400;
const MAX_STEPS = 6000;
type Speed = 'slow' | 'normal' | 'fast';
const SPEED: Record<Speed, number> = { slow: 2, normal: 8, fast: 24 };
type Preset = 'edge' | 'small' | 'catapult' | 'diverge';

interface Sim {
  pr: Problem;
  th: Float64Array;
  g: Float64Array;
  v: Float64Array;
  k: number;
  eta: number;
  loss: [number, number][];
  sharp: [number, number][];
  etaChanges: [number, number][]; // (paso, η) a partir del cual rige
  lam0: number;
  L0: number;
  maxEarlyLoss: number;
  diverged: boolean;
}

function newSim(eta: number): Sim {
  const pr = makeProblem(3);
  const th = initParams(pr, 0);
  const v = randomUnit(pr.p, 1);
  const g = new Float64Array(pr.p);
  const lam0 = sharpness(pr, th, v, 30);
  const L0 = lossGrad(pr, th, g);
  return { pr, th, g, v, k: 0, eta, loss: [], sharp: [[0, lam0]], etaChanges: [[0, eta]], lam0, L0, maxEarlyLoss: L0, diverged: false };
}

export default function EdgeOfStabilityLab({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const mounted = useMounted();
  const sim = useRef<Sim | null>(null);
  const [, setTick] = useState(0);
  const [running, setRunning] = useState(false);
  const [eta, setEta] = useState(0.2);
  const [speed, setSpeed] = useState<Speed>('normal');
  const [preset, setPreset] = useState<Preset>('edge');
  // al aparecer, corre sola los primeros INTRO pasos para que el estado inicial ya enseñe el borde
  const intro = useRef(true);
  const halted = useRef(false);
  const play = (on: boolean) => {
    halted.current = !on;
    setRunning(on);
  };

  useEffect(() => {
    if (!mounted) return;
    sim.current = newSim(eta);
    setTick((t) => t + 1);
    setRunning(true);
  }, [mounted]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeEta = (e: number) => {
    setEta(e);
    const s = sim.current;
    if (!s) return;
    s.eta = e;
    const last = s.etaChanges[s.etaChanges.length - 1];
    if (last[0] === s.k) last[1] = e;
    else s.etaChanges.push([s.k, e]);
    setTick((t) => t + 1);
  };

  const restart = (e = eta) => {
    intro.current = false;
    sim.current = newSim(e);
    setEta(e);
    setTick((t) => t + 1);
  };

  const applyPreset = (p: Preset) => {
    setPreset(p);
    const lam0 = sim.current?.lam0 ?? 3.5;
    const e = p === 'edge' ? 0.2 : p === 'small' ? 0.02 : p === 'catapult' ? Math.round((2.6 / lam0) * 1000) / 1000 : Math.round((4 / lam0) * 1000) / 1000;
    restart(e);
    play(true);
  };

  useAnimationFrame(() => {
    const s = sim.current;
    if (!s) return;
    if (s.diverged || s.k >= MAX_STEPS) {
      setRunning(false);
      return;
    }
    if (halted.current) return;
    if (intro.current && s.k >= INTRO) {
      intro.current = false;
      halted.current = true; // evita que los fotogramas anteriores al nuevo render sigan avanzando
      setRunning(false);
      return;
    }
    const n = intro.current ? Math.min(SPEED.fast, INTRO - s.k) : SPEED[speed];
    for (let it = 0; it < n; it++) {
      const L = lossGrad(s.pr, s.th, s.g);
      if (!Number.isFinite(L) || L > 1e4) {
        s.diverged = true;
        s.loss.push([s.k, 1e4]);
        break;
      }
      if (s.k % 2 === 0) s.loss.push([s.k, L]);
      if (s.k < 200) s.maxEarlyLoss = Math.max(s.maxEarlyLoss, L);
      if (s.k % EVERY === 0 && s.k > 0) s.sharp.push([s.k, sharpness(s.pr, s.th, s.v, 4)]);
      const e = s.eta;
      for (let i = 0; i < s.pr.p; i++) s.th[i] -= e * s.g[i];
      s.k++;
    }
    setTick((t) => t + 1);
  }, running && mounted);

  const s = sim.current;
  const k = s?.k ?? 0;
  const Snow = s ? s.sharp[s.sharp.length - 1][1] : NaN;
  const Lnow = s && s.loss.length ? s.loss[s.loss.length - 1][1] : s?.L0 ?? NaN;
  const ratio = (eta * Snow) / 2;

  // línea 2/η escalonada
  const etaLine: [number, number][] = [];
  if (s) {
    s.etaChanges.forEach(([k0, e], i) => {
      const k1 = i + 1 < s.etaChanges.length ? s.etaChanges[i + 1][0] : Math.max(k, 1);
      etaLine.push([k0, 2 / e], [k1, 2 / e]);
    });
  }
  const lossPts: [number, number][] = s && s.loss.length ? s.loss.map(([x, y]) => [x, Math.min(20, Math.max(1e-4, y))]) : [[0, s?.L0 ?? 0.5]];
  const lossSeries: Series[] = [{ name: en ? 'loss' : 'pérdida', points: lossPts, color: 'var(--viz-3)' }];
  const xMax = Math.max(200, Math.ceil(k / 200) * 200);
  const yS = Math.min(150, Math.max(...(s ? s.sharp.map((p) => p[1]).filter(Number.isFinite) : [1]), ...etaLine.map((p) => p[1]), 5) * 1.1);
  const sharpPts: [number, number][] = s ? s.sharp.filter((p) => Number.isFinite(p[1])).map(([x, y]) => [x, Math.min(yS, Math.max(0, y))]) : [];
  const sharpSeries: Series[] = [
    { name: en ? 'sharpness $\\lambda_{\\max}$' : 'nitidez $\\lambda_{\\max}$', points: sharpPts, color: 'var(--viz-1)' },
    { name: '$2/\\eta$', points: etaLine.map(([x, y]) => [x, Math.min(yS, y)] as [number, number]), color: 'var(--viz-8)', dashed: true },
  ];

  const statusEn = (() => {
    if (!s) return null;
    if (s.diverged) return { tone: 'warn' as const, text: `Divergence: with $\\eta = ${num(eta, 3)}$ the first step already multiplies the highest-curvature component by $\\abs{1 - \\eta\\lambda_0} = ${num(Math.abs(1 - eta * s.lam0), 2)}$ and the network does not find a sufficiently flat region in time.` };
    if (k < 10) return { tone: 'info' as const, text: `Initially, $\\lambda_0 = ${num(s.lam0, 2)}$, so $2/\\lambda_0 = ${num(2 / s.lam0, 3)}$. Press “Play”.` };
    if (s.lam0 * s.etaChanges[0][1] > 2 && s.maxEarlyLoss > 1.05 * s.L0 && k > 40)
      return { tone: 'good' as const, text: `Catapult: you started with $\\eta\\lambda_0 = ${num(s.etaChanges[0][1] * s.lam0, 2)} > 2$. Loss rose (maximum ${fmtLoss(s.maxEarlyLoss)}) while the network moved to a less curved region than the initial one, with $\\lambda_{\\max}$ around $2/\\eta = ${num(2 / s.etaChanges[0][1], 2)}$; then it falls.` };
    if (ratio < 0.85) return { tone: 'info' as const, text: `Progressive sharpening: $\\eta\\lambda_{\\max}/2 = ${num(ratio, 2)} < 1$. GD is stable in all directions, yet curvature keeps growing.` };
    if (ratio <= 1.15) return { tone: 'good' as const, text: `At the edge of stability: $\\eta\\lambda_{\\max}/2 = ${num(ratio, 2)}$. Sharpness stays near $2/\\eta$ and loss falls unevenly. Try «$\\eta \\div 2$».` };
    return { tone: 'warn' as const, text: `Above the edge: $\\eta\\lambda_{\\max}/2 = ${num(ratio, 2)} > 1$. The steepest direction is unstable, oscillation grows and pushes the network into a less curved region (self-stabilization).` };
  })();
  const status = (() => {
    if (!s) return null;
    if (s.diverged) return { tone: 'warn' as const, text: `Divergencia: con $\\eta = ${num(eta, 3)}$ el primer paso ya multiplica la componente de máxima curvatura por $\\abs{1 - \\eta\\lambda_0} = ${num(Math.abs(1 - eta * s.lam0), 2)}$ y la red no encuentra una zona lo bastante plana a tiempo.` };
    if (k < 10) return { tone: 'info' as const, text: `Al empezar, $\\lambda_0 = ${num(s.lam0, 2)}$, así que $2/\\lambda_0 = ${num(2 / s.lam0, 3)}$. Pulsa «Reproducir».` };
    if (s.lam0 * s.etaChanges[0][1] > 2 && s.maxEarlyLoss > 1.05 * s.L0 && k > 40)
      return { tone: 'good' as const, text: `Catapulta: empezaste con $\\eta\\lambda_0 = ${num(s.etaChanges[0][1] * s.lam0, 2)} > 2$. La pérdida subió (máximo ${fmtLoss(s.maxEarlyLoss)}) mientras la red se movía a una región menos curva que la inicial, con $\\lambda_{\\max}$ en torno a $2/\\eta = ${num(2 / s.etaChanges[0][1], 2)}$; después baja.` };
    if (ratio < 0.85) return { tone: 'info' as const, text: `Afilamiento progresivo: $\\eta\\lambda_{\\max}/2 = ${num(ratio, 2)} < 1$. GD es estable en todas las direcciones y, aun así, la curvatura no para de crecer.` };
    if (ratio <= 1.15) return { tone: 'good' as const, text: `En el borde de estabilidad: $\\eta\\lambda_{\\max}/2 = ${num(ratio, 2)}$. La nitidez se queda pegada a $2/\\eta$ y la pérdida baja a trompicones. Prueba «$\\eta \\div 2$».` };
    return { tone: 'warn' as const, text: `Por encima del borde: $\\eta\\lambda_{\\max}/2 = ${num(ratio, 2)} > 1$. La dirección más curva es inestable, la oscilación crece y empuja a la red hacia una zona menos curva (autoestabilización).` };
  })();

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        play(false);
        setPreset('edge');
        setSpeed('normal');
        restart(0.2);
      }}
      hint={en ? "The first 400 steps run automatically. Halve $\\eta$ and press “Play”: the dashed $2/\\eta$ line jumps and sharpness follows it. You can change $\\eta$ at any time." : "Los primeros 400 pasos corren solos. Divide $\\eta$ por dos y pulsa «Reproducir»: la línea discontinua $2/\\eta$ salta y la nitidez la sigue. Puedes mover $\\eta$ en cualquier momento."}
      controls={
        <>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <Button variant="primary" onClick={() => play(!running)} disabled={!s || s.diverged || k >= MAX_STEPS}>
              {running ? (en ? 'Pause' : 'Pausar') : (en ? 'Play' : 'Reproducir')}
            </Button>
            <Button onClick={() => changeEta(Math.round((eta / 2) * 10000) / 10000)} disabled={!s}>
              η ÷ 2
            </Button>
            <Button onClick={() => restart()} disabled={!s}>
              {en ? 'Restart with this η' : 'Reiniciar con este η'}
            </Button>
          </div>
          <Slider label={en ? "Learning rate $\\eta$" : "Tasa de aprendizaje $\\eta$"} value={eta} min={0.02} max={1.4} step={0.005} onChange={changeEta} format={(x) => num(x, 3)} />
          <Select<Preset>
            label={en ? "Scenario" : "Escenario"}
            value={preset}
            onChange={applyPreset}
            options={[
              { value: 'edge', label: en ? 'Edge: η = 0.2' : 'Borde: η = 0.2' },
              { value: 'small', label: en ? 'small η: 0.02' : 'η pequeña: 0.02' },
              { value: 'catapult', label: en ? 'Catapult: η = 2.6/λ₀' : 'Catapulta: η = 2.6/λ₀' },
              { value: 'diverge', label: en ? 'Divergence: η = 4/λ₀' : 'Divergencia: η = 4/λ₀' },
            ]}
          />
          <Segmented<Speed> label={en ? "Speed" : "Velocidad"} value={speed} onChange={setSpeed} options={[{ value: 'slow', label: en ? 'slow' : 'lenta' }, { value: 'normal', label: 'normal' }, { value: 'fast', label: en ? 'fast' : 'rápida' }]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Step" : "Paso"} value={String(k)} />
          <Readout label="$2/\eta$" value={num(2 / eta, 2)} />
          <Readout label={en ? "Sharpness $\\lambda_{\\max}$" : "Nitidez $\\lambda_{\\max}$"} value={Number.isFinite(Snow) ? num(Snow, 2) : (en ? 'calculating' : 'calculando')} emphasis />
          <Readout label="$\eta\lambda_{\max}/2$" value={Number.isFinite(ratio) ? num(ratio, 3) : '…'} emphasis />
          <Readout label={en ? "Loss" : "Pérdida"} value={fmtLoss(Lnow)} />
          {(en ? statusEn : status) && (
            <Callout tone={(en ? statusEn : status)!.tone}>
              <RichText text={(en ? statusEn : status)!.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>{en ? 'Sharpness and stability threshold' : 'Nitidez y umbral de estabilidad'}</div>
          <LineChart series={sharpSeries} x={{ label: en ? 'step' : 'paso', domain: [0, xMax] }} y={{ label: 'λ_max', domain: [0, yS] }} height={250} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>{en ? 'Training loss (log scale)' : 'Pérdida de entrenamiento (escala log)'}</div>
          <LineChart series={lossSeries} x={{ label: en ? 'step' : 'paso', domain: [0, xMax] }} y={{ label: en ? 'loss' : 'pérdida', log: true, domain: [1e-4, 20] }} height={250} endDots={false} />
        </div>
      </div>
    </Widget>
  );
}
