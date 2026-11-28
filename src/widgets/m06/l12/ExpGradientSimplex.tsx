import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  Polygon,
  PointMark,
  Draggable,
  Label,
  Slider,
  Segmented,
  ControlGroup,
  Readout,
  Callout,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  rng,
  num,
  type Vec2,
} from '@/widgets/kit';
import { COL, TRI, ClipToPolygon, toXY, toBary, clampToTri, projSimplexArr, projSimplexInto, sci, type Vec3 } from './lib';

/*
  Interactivo 3 de m06-l12: pesos multiplicativos en el triángulo.
  Pregunta: ¿en qué se diferencia el gradiente exponenciado del gradiente proyectado y por qué gana en dimensión alta?
  Arriba, las dos trayectorias sobre el símplex de tres componentes para una función lineal (óptimo en un vértice) o
  cuadrática (óptimo en una arista): el gradiente proyectado llega al borde y se desliza por él; el exponenciado se
  acerca al borde geométricamente sin tocarlo nunca. Abajo, el problema de los expertos con pérdidas aleatorias en
  dimensión n = 2…1000: con los pasos que dicta la teoría (multiplicados por un factor común) se mide el error del
  promedio de los iterados tras K pasos y se compara con las cotas √(n/K) y √(2 log n / K).
*/

type Prob = 'lineal' | 'cuadratica';
const KT = 60;
const C_LIN: Vec3 = [0.3, 0.55, 0.85];
const Q_QUAD: Vec3 = [0.7, 0.55, -0.25];
const XSTAR: Record<Prob, Vec3> = { lineal: [1, 0, 0], cuadratica: projSimplexArr(Q_QUAD) as Vec3 };
const X0: Vec3 = [0.12, 0.2, 0.68];
const ETA0 = Math.log10(0.5);

const fOf = (p: Prob, x: ArrayLike<number>) =>
  p === 'lineal' ? C_LIN[0] * x[0] + C_LIN[1] * x[1] + C_LIN[2] * x[2] : 0.5 * ((x[0] - Q_QUAD[0]) ** 2 + (x[1] - Q_QUAD[1]) ** 2 + (x[2] - Q_QUAD[2]) ** 2);
const gOf = (p: Prob, x: ArrayLike<number>): Vec3 => (p === 'lineal' ? [...C_LIN] : [x[0] - Q_QUAD[0], x[1] - Q_QUAD[1], x[2] - Q_QUAD[2]]);

function runTri(p: Prob, x0: Vec3, eta: number) {
  const pg: Vec3[] = [x0];
  const eg: Vec3[] = [x0];
  let x = x0;
  let w = x0.map((v) => Math.log(v));
  for (let k = 0; k < KT; k++) {
    const g = gOf(p, x);
    x = projSimplexArr(x.map((v, i) => v - eta * g[i])) as Vec3;
    pg.push(x);
    const xe = eg[eg.length - 1];
    const ge = gOf(p, xe);
    w = w.map((v, i) => v - eta * ge[i]);
    const m = Math.max(...w);
    const e = w.map((v) => Math.exp(v - m));
    const s = e[0] + e[1] + e[2];
    eg.push(e.map((v) => v / s) as Vec3);
  }
  return { pg, eg };
}

/* ---------- problema de los expertos en dimensión n ---------- */
const N_LIST = [2, 3, 5, 10, 20, 50, 100, 200, 500, 1000];
const DELTA = 0.2;
const SEEDS = 4;

function expertsRun(n: number, K: number, mult: number) {
  const p = new Float64Array(n).fill(0.5);
  p[0] = 0.5 - DELTA;
  const etaP = mult / Math.sqrt(n * K);
  const etaE = mult * Math.sqrt((2 * Math.log(n)) / K);
  let errP = 0;
  let errE = 0;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const work = new Float64Array(n);
  const w = new Float64Array(n);
  const xe = new Float64Array(n);
  const avgP = new Float64Array(n);
  const avgE = new Float64Array(n);
  const loss = new Float64Array(n);
  for (let s = 0; s < SEEDS; s++) {
    const r = rng(7919 * (s + 1) + n);
    x.fill(1 / n);
    w.fill(0);
    xe.fill(1 / n);
    avgP.fill(0);
    avgE.fill(0);
    for (let t = 0; t < K; t++) {
      for (let i = 0; i < n; i++) {
        avgP[i] += x[i];
        avgE[i] += xe[i];
        loss[i] = r.uniform() < p[i] ? 1 : 0;
      }
      for (let i = 0; i < n; i++) y[i] = x[i] - etaP * loss[i];
      projSimplexInto(y, x, work);
      let m = -Infinity;
      for (let i = 0; i < n; i++) {
        w[i] -= etaE * loss[i];
        if (w[i] > m) m = w[i];
      }
      let z = 0;
      for (let i = 0; i < n; i++) {
        xe[i] = Math.exp(w[i] - m);
        z += xe[i];
      }
      for (let i = 0; i < n; i++) xe[i] /= z;
    }
    let fp = 0;
    let fe = 0;
    for (let i = 0; i < n; i++) {
      fp += (avgP[i] / K) * p[i];
      fe += (avgE[i] / K) * p[i];
    }
    errP += fp - p[0];
    errE += fe - p[0];
  }
  return { pgd: errP / SEEDS, eg: errE / SEEDS };
}

const VLAB: { tex: string; off: Vec2 }[] = [
  { tex: '\\vb{e}_1', off: [-26, 6] },
  { tex: '\\vb{e}_2', off: [8, 6] },
  { tex: '\\vb{e}_3', off: [-9, -30] },
];
const YMAX = 0.24;

export default function ExpGradientSimplex({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [prob, setProb] = useState<Prob>('lineal');
  const [x0, setX0] = useState<Vec3>(X0);
  const [logEta, setLogEta] = useState(ETA0);
  const [K, setK] = useState<'300' | '1000'>('1000');
  const [logMult, setLogMult] = useState(0);
  const [dim, setDim] = useState<{ key: string; pgd: number[]; eg: number[] } | null>(null);
  const narrow = useNarrow();

  const eta = Math.pow(10, logEta);
  const runs = useMemo(() => runTri(prob, x0, eta), [prob, x0, eta]);
  const stepper = useStepper(KT + 1, { interval: 160, startAtEnd: true });
  const k = Math.min(stepper.step, KT);
  const fstar = fOf(prob, XSTAR[prob]);
  const fTri = useMemo(() => (x: number, y: number) => fOf(prob, toBary([x, y])), [prob]);
  const levels = prob === 'lineal' ? [0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8] : [0.07, 0.1, 0.14, 0.19, 0.25, 0.32, 0.4, 0.5, 0.62];

  const Kn = Number(K);
  const mult = Math.pow(2, logMult);
  const key = `${K}|${logMult}`;
  useEffect(() => {
    const id = window.setTimeout(() => {
      const res = N_LIST.map((n) => expertsRun(n, Kn, mult));
      setDim({ key, pgd: res.map((r) => r.pgd), eg: res.map((r) => r.eg) });
    }, 60);
    return () => window.clearTimeout(id);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const NFINE = useMemo(() => Array.from({ length: 60 }, (_, i) => Math.pow(10, Math.log10(2) + (i * (3 - Math.log10(2))) / 59)), []);
  const clipPts = (pts: [number, number][]) => pts.filter(([, v]) => v <= YMAX);
  const series = [
    { name: en ? 'Projected gradient bound, √(n/K)' : 'Cota del gradiente proyectado, √(n/K)', color: COL.pgd, dashed: true, points: clipPts(NFINE.map((n) => [n, Math.sqrt(n / Kn)] as [number, number])) },
    { name: en ? 'Exponentiated gradient bound, √(2 log n / K)' : 'Cota del gradiente exponenciado, √(2 log n / K)', color: COL.eg, dashed: true, points: clipPts(NFINE.map((n) => [n, Math.sqrt((2 * Math.log(n)) / Kn)] as [number, number])) },
    { name: en ? 'No learning (uniform)' : 'Sin aprender nada (uniforme)', color: 'var(--ink-3)', dashed: true, points: NFINE.map((n) => [n, DELTA * (1 - 1 / n)] as [number, number]) },
    ...(dim
      ? [
          { name: en ? 'Projected gradient (measured)' : 'Gradiente proyectado (medido)', color: COL.pgd, points: N_LIST.map((n, i) => [n, dim.pgd[i]] as [number, number]) },
          { name: en ? 'Exponentiated gradient (measured)' : 'Gradiente exponenciado (medido)', color: COL.eg, points: N_LIST.map((n, i) => [n, dim.eg[i]] as [number, number]) },
        ]
      : []),
  ];
  const stale = !dim || dim.key !== key;
  const last = N_LIST.length - 1;

  const xp = runs.pg[k];
  const xe = runs.eg[k];
  const zerosP = xp.filter((v) => v <= 1e-12).length;

  const reset = () => {
    setProb('lineal');
    setX0(X0);
    setLogEta(ETA0);
    setK('1000');
    setLogMult(0);
    stepper.setPlaying(false);
    stepper.setStep(KT);
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Drag the starting point and change the step. Below, increase the step factor and compare the measured curves at n = 1000." : "Arrastra el punto de partida y cambia el paso. Abajo, sube el factor de los pasos y compara las dos curvas medidas en n = 1000."}
      controls={
        <>
          <ControlGroup title={en ? "Triangle" : "Triángulo"}>
            <Segmented<Prob>
              label={en ? "Function" : "Función"}
              value={prob}
              onChange={setProb}
              options={[
                { value: 'lineal', label: en ? 'Linear' : 'Lineal' },
                { value: 'cuadratica', label: en ? 'Quadratic' : 'Cuadrática' },
              ]}
            />
            <Slider label={en ? "Step $\\eta$" : "Paso $\\eta$"} value={logEta} min={-1.3} max={0.4} step={0.01} onChange={setLogEta} format={(v) => num(Math.pow(10, v), 2)} />
            <Player locale={locale} stepper={stepper} label={() => `k = ${k}`} />
          </ControlGroup>
          <ControlGroup title={en ? "Dimension" : "Dimensión"}>
            <Segmented<'300' | '1000'>
              label={en ? "Iterations $K$" : "Iteraciones $K$"}
              value={K}
              onChange={setK}
              options={[
                { value: '300', label: '300' },
                { value: '1000', label: '1000' },
              ]}
            />
            <Slider label={en ? "Factor on theoretical step sizes" : "Factor sobre los pasos teóricos"} value={logMult} min={-2} max={4} step={0.5} onChange={setLogMult} format={(v) => `× ${num(Math.pow(2, v), v < 0 ? 2 : 0)}`} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? 'Projected at' : 'Proyectado en'} k = ${k}: $f - f^\\star$`} value={sci(Math.max(0, fOf(prob, xp) - fstar))} color={COL.pgd} emphasis />
          <Readout label={en ? "Projected: exactly zero coordinates" : "Proyectado: coordenadas exactamente nulas"} value={String(zerosP)} color={COL.pgd} />
          <Readout label={`${en ? 'Exponentiated at' : 'Exponenciado en'} k = ${k}: $f - f^\\star$`} value={sci(Math.max(0, fOf(prob, xe) - fstar))} color={COL.eg} emphasis />
          <Readout label={en ? "Exponentiated: smallest coordinate" : "Exponenciado: coordenada más pequeña"} value={sci(Math.min(...xe))} color={COL.eg} />
          <Readout label={en ? "Experts, $n = 1000$: projected" : "Expertos, $n = 1000$: proyectado"} value={dim && !stale ? num(dim.pgd[last], 3) : '…'} color={COL.pgd} emphasis />
          <Readout label={en ? "Experts, $n = 1000$: exponentiated" : "Expertos, $n = 1000$: exponenciado"} value={dim && !stale ? num(dim.eg[last], 3) : '…'} color={COL.eg} emphasis />
          <Callout tone="info">
            <RichText
              text={
                zerosP > 0
                  ? (en ? 'Projected gradient has reached the boundary: some coordinates are exactly zero. Exponentiated gradient multiplies each weight by $e^{-\\eta g_i}$, which is never zero: it approaches the boundary geometrically without touching it.' : 'El gradiente proyectado ha llegado al borde: tiene coordenadas exactamente nulas. El exponenciado multiplica cada peso por $e^{-\\eta g_i}$, que nunca es cero: se acerca al borde de forma geométrica sin tocarlo.')
                  : (en ? 'At this step projected gradient has not yet touched the boundary. Increase $\\eta$ or play to the end.' : 'Con este paso el gradiente proyectado aún no ha tocado el borde. Sube $\\eta$ o reproduce hasta el final.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot x={[-0.14, 1.14]} y={[-0.1, 0.96]} height={narrow ? 280 : 340} grid={false} ticks={false} axes={false} ariaLabel={en ? "Projected and exponentiated gradient trajectories on the simplex" : "Trayectorias del gradiente proyectado y del exponenciado sobre el símplex"}>
          <Polygon points={TRI} fill={COL.set} fillOpacity={0.07} stroke="none" width={0} />
          <ClipToPolygon poly={TRI}>
            <Contours f={fTri} levels={levels} color={COL.level} width={1} resolution={110} />
          </ClipToPolygon>
          <Polygon points={TRI} fill="none" fillOpacity={0} stroke="var(--ink-2)" width={1.6} />
          {TRI.map((v, i) => (
            <Label key={i} at={v} tex={VLAB[i].tex} offset={VLAB[i].off} />
          ))}
          <Curve points={runs.pg.slice(0, k + 1).map(toXY)} color={COL.pgd} width={2.2} />
          <Curve points={runs.eg.slice(0, k + 1).map(toXY)} color={COL.eg} width={2.2} />
          {runs.pg.slice(1, k + 1).map((p, i) => (
            <PointMark key={`p${i}`} at={toXY(p)} color={COL.pgd} r={2} />
          ))}
          {runs.eg.slice(1, k + 1).map((p, i) => (
            <PointMark key={`e${i}`} at={toXY(p)} color={COL.eg} r={2} />
          ))}
          <PointMark at={toXY(XSTAR[prob])} color="var(--ink-2)" r={5.5} hollow />
          <PointMark at={toXY(xp)} color={COL.pgd} r={4.5} />
          <PointMark at={toXY(xe)} color={COL.eg} r={4.5} />
          <Draggable
            value={toXY(x0)}
            onChange={(p) => setX0(toBary(clampToTri(p, 0.02)))}
            constrain={(p) => clampToTri(p, 0.02)}
            color="var(--ink)"
            r={6}
            label="\vb{x}_0"
            labelOffset={[10, -16]}
            name={en ? "starting point" : "punto de partida"}
          />
        </Plot>
      </div>
      <div style={{ minWidth: 0, marginTop: '0.6rem', opacity: stale ? 0.55 : 1, transition: 'opacity 0.2s' }}>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', margin: '0 0 0.25rem 0.25rem' }}>
          <RichText text={`${en ? 'Experts with random losses: error' : 'Expertos con pérdidas aleatorias: error'} $f(\\bar{\\vb{x}}_K) - f^\\star$ ${en ? 'versus dimension' : 'frente a la dimensión'} $n$ (${en ? 'mean over' : 'media de'} ${SEEDS} ${en ? 'seeds' : 'semillas'}).`} />
        </div>
        <LineChart height={narrow ? 230 : 260} series={series} endDots={false} x={{ label: en ? 'dimension n' : 'dimensión n', log: true, domain: [2, 1000] }} y={{ label: 'f(x̄) − f*', domain: [0, YMAX] }} />
      </div>
    </Widget>
  );
}
