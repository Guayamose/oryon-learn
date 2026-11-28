import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Segment,
  PointMark,
  Label,
  Slider,
  Button,
  Readout,
  Callout,
  RichText,
  Legend,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  rng,
  ROLE,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { add, fmtRho, nrm, px, scl, sci, solve2, sub } from './lib';

/*
  Interactivo 3 de m06-l17: consenso distribuido.
  Pregunta: ¿cómo se ponen de acuerdo 8 nodos que no comparten sus datos, y qué pasa si uno cae o miente?
  Cada nodo i tiene 10 ejemplos de una regresión lineal en R² cuyas características apuntan casi todas en una
  dirección dᵢ: por sí solo apenas determina w en la dirección perpendicular (su «valle» es casi una recta).
  ADMM de consenso: xᵢ = (AᵢᵀAᵢ + ρI)⁻¹(Aᵢᵀyᵢ + ρ(z − uᵢ)) en paralelo, z = media de xᵢ + uᵢ, uᵢ += xᵢ − z.
  El lector apaga nodos (clic en el diagrama), cambia ρ o mete un sesgo en el nodo 1 y mira el acuerdo y el error.
*/

const N = 8;
const M = 10;
const W_TRUE: Vec2 = [1, -0.5];
const K = 60;

interface NodeData {
  d: Vec2; // dirección que observa
  G: Mat2; // AᵀA
  c0: Vec2; // Aᵀy sin sesgo
  cb: Vec2; // derivada de Aᵀy respecto al sesgo β
}

const DATA: NodeData[] = (() => {
  const R = rng(11);
  const out: NodeData[] = [];
  for (let i = 0; i < N; i++) {
    const th = (Math.PI * i) / N + 0.15 * R.normal();
    const d: Vec2 = [Math.cos(th), Math.sin(th)];
    const p: Vec2 = [-d[1], d[0]];
    const G: Mat2 = [
      [0, 0],
      [0, 0],
    ];
    let c0: Vec2 = [0, 0];
    let cb: Vec2 = [0, 0];
    for (let j = 0; j < M; j++) {
      const t = R.normal(0, 1.2);
      const n = R.normal(0, 0.12);
      const a: Vec2 = [t * d[0] + n * p[0], t * d[1] + n * p[1]];
      const y = a[0] * W_TRUE[0] + a[1] * W_TRUE[1] + R.normal(0, 0.25);
      G[0][0] += a[0] * a[0];
      G[0][1] += a[0] * a[1];
      G[1][0] += a[1] * a[0];
      G[1][1] += a[1] * a[1];
      c0 = add(c0, scl(a, y));
      // sesgo: el nodo ve y + β·t (sus etiquetas crecen de más a lo largo de lo que observa)
      cb = add(cb, scl(a, t));
    }
    out.push({ d, G, c0, cb });
  }
  return out;
})();

const BIASED = 0;
const cOf = (i: number, beta: number): Vec2 => (i === BIASED ? add(DATA[i].c0, scl(DATA[i].cb, beta)) : DATA[i].c0);
const plusRho = (G: Mat2, rho: number): Mat2 => [
  [G[0][0] + rho, G[0][1]],
  [G[1][0], G[1][1] + rho],
];

interface Run {
  xs: Vec2[][]; // xs[k][i]
  zs: Vec2[];
  r: number[];
  s: number[];
  err: number[];
  wStar: Vec2;
}

function simulate(active: boolean[], rho: number, beta: number): Run {
  const idx = active.map((a, i) => (a ? i : -1)).filter((i) => i >= 0);
  let Gs: Mat2 = [
    [0, 0],
    [0, 0],
  ];
  let cs: Vec2 = [0, 0];
  for (const i of idx) {
    Gs = [
      [Gs[0][0] + DATA[i].G[0][0], Gs[0][1] + DATA[i].G[0][1]],
      [Gs[1][0] + DATA[i].G[1][0], Gs[1][1] + DATA[i].G[1][1]],
    ];
    cs = add(cs, cOf(i, beta));
  }
  const wStar = solve2(Gs, cs);
  let z: Vec2 = [0, 0];
  const u: Vec2[] = Array.from({ length: N }, () => [0, 0] as Vec2);
  const out: Run = { xs: [Array.from({ length: N }, () => [0, 0] as Vec2)], zs: [z], r: [NaN], s: [NaN], err: [nrm(sub(z, wStar))], wStar };
  for (let k = 1; k <= K; k++) {
    const x: Vec2[] = Array.from({ length: N }, () => [0, 0] as Vec2);
    for (const i of idx) x[i] = solve2(plusRho(DATA[i].G, rho), add(cOf(i, beta), scl(sub(z, u[i]), rho)));
    let zn: Vec2 = [0, 0];
    for (const i of idx) zn = add(zn, add(x[i], u[i]));
    zn = scl(zn, 1 / idx.length);
    let r2 = 0;
    for (const i of idx) {
      u[i] = add(u[i], sub(x[i], zn));
      const e = sub(x[i], zn);
      r2 += e[0] * e[0] + e[1] * e[1];
    }
    out.s.push(rho * Math.sqrt(idx.length) * nrm(sub(zn, z)));
    z = zn;
    out.xs.push(x);
    out.zs.push(z);
    out.r.push(Math.sqrt(r2));
    out.err.push(nrm(sub(z, wStar)));
  }
  return out;
}

const DOM_X: [number, number] = [-1.4, 3.2];
const DOM_Y: [number, number] = [-2.9, 1.7];
const inView = (p: Vec2): Vec2 => [Math.min(DOM_X[1] - 0.05, Math.max(DOM_X[0] + 0.05, p[0])), Math.min(DOM_Y[1] - 0.05, Math.max(DOM_Y[0] + 0.05, p[1]))];

function NetworkDiagram({ active, onToggle, disagreement, k, locale }: { active: boolean[]; onToggle: (i: number) => void; disagreement: number[]; k: number; locale: Locale }) {
  const en = locale === 'en';
  const W = 240;
  const cx = W / 2;
  const R = 86;
  const maxD = Math.max(1e-9, ...disagreement);
  return (
    <svg viewBox={`0 0 ${W} ${W}`} style={{ display: 'block', width: '100%', maxWidth: 260, margin: '0 auto' }} role="group" aria-label={en ? 'Node network: click a node to turn it off or on' : 'Red de nodos: pulsa un nodo para apagarlo o encenderlo'}>
      {DATA.map((nd, i) => {
        const ang = -Math.PI / 2 + (2 * Math.PI * i) / N;
        const x = px(cx + R * Math.cos(ang));
        const y = px(cx + R * Math.sin(ang));
        const on = active[i];
        const col = i === BIASED ? ROLE.v : ROLE.u;
        const w = on && k > 0 ? 0.6 + 4 * Math.sqrt(disagreement[i] / maxD) : 0;
        const dx = px(13 * nd.d[0]);
        const dy = px(-13 * nd.d[1]);
        return (
          <g key={i}>
            {on && <line x1={cx} y1={cx} x2={x} y2={y} stroke={ROLE.w} strokeWidth={px(w)} strokeOpacity={0.55} strokeLinecap="round" />}
            {!on && <line x1={cx} y1={cx} x2={x} y2={y} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 4" strokeOpacity={0.6} />}
            <g
              role="button"
              tabIndex={0}
              aria-pressed={on}
              aria-label={`${en ? 'Node' : 'Nodo'} ${i + 1}${on ? (en ? ' active' : ' activo') : (en ? ' off' : ' apagado')}`}
              onClick={() => onToggle(i)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onToggle(i);
                }
              }}
              style={{ cursor: 'pointer' }}
            >
              <circle cx={x} cy={y} r={17} fill={on ? col : 'var(--viz-surface)'} fillOpacity={on ? 0.16 : 1} stroke={on ? col : 'var(--ink-3)'} strokeWidth={on ? 2 : 1.25} strokeDasharray={on ? undefined : '3 3'} />
              <line x1={px(x - dx)} y1={px(y - dy)} x2={px(x + dx)} y2={px(y + dy)} stroke={on ? col : 'var(--ink-3)'} strokeWidth={2.25} strokeLinecap="round" opacity={on ? 1 : 0.5} />
              <text x={px(x + (Math.cos(ang) >= 0 ? 21 : -21))} y={px(y + (Math.sin(ang) > 0.5 ? 16 : Math.sin(ang) < -0.5 ? -10 : 4))} textAnchor={Math.abs(Math.cos(ang)) < 0.2 ? 'middle' : Math.cos(ang) > 0 ? 'start' : 'end'} style={{ font: '600 11px var(--font-sans)', fill: 'var(--viz-text)' }}>
                {i + 1}
              </text>
            </g>
          </g>
        );
      })}
      <circle cx={cx} cy={cx} r={15} fill={ROLE.w} fillOpacity={0.9} stroke="var(--viz-surface)" strokeWidth={2} />
      <text x={cx} y={cx + 4.5} textAnchor="middle" style={{ font: 'italic 700 13px var(--font-serif, serif)', fill: 'var(--viz-surface)' }}>
        z
      </text>
    </svg>
  );
}

export default function ConsensusNetwork({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [active, setActive] = useState<boolean[]>(() => Array(N).fill(true));
  const [logRho, setLogRho] = useState(0);
  const [beta, setBeta] = useState(0);
  const stepper = useStepper(K + 1, { interval: 260, startAtEnd: true });
  const narrow = useNarrow();
  const rho = 10 ** logRho;
  const k = stepper.step;
  const nActive = active.filter(Boolean).length;

  const sim = useMemo(() => simulate(active, rho, beta), [active, rho, beta]);
  const local = useMemo(() => DATA.map((_, i) => solve2(DATA[i].G, cOf(i, beta))), [beta]);

  const toggle = (i: number) => {
    setActive((prev) => {
      if (prev[i] && prev.filter(Boolean).length <= 2) return prev; // al menos dos nodos
      const next = [...prev];
      next[i] = !next[i];
      return next;
    });
  };

  const z = sim.zs[k];
  const xs = sim.xs[k];
  const disagreement = DATA.map((_, i) => (active[i] && k > 0 ? nrm(sub(xs[i], z)) : 0));
  const series = [
    { name: en ? 'primal ‖r‖ (disagreement)' : 'primal ‖r‖ (desacuerdo)', points: sim.r.slice(1).map((v, i) => [i + 1, Math.max(1e-10, v)] as [number, number]), color: ROLE.w },
    { name: 'dual ‖s‖', points: sim.s.slice(1).map((v, i) => [i + 1, Math.max(1e-10, v)] as [number, number]), color: ROLE.e2 },
    { name: '‖zᵏ − w*‖', points: sim.err.slice(1).map((v, i) => [i + 1, Math.max(1e-10, v)] as [number, number]), color: 'var(--ink-2)', dashed: true },
  ];
  const biasErr = nrm(sub(sim.wStar, W_TRUE));

  const status = (() => {
    if (nActive < N && nActive <= 3) return { tone: 'warn' as const, text: en ? `Only ${nActive} nodes: if their directions are similar, $\\vb{w}^\\star$ is poorly determined perpendicular to them and consensus converges to a high-variance result.` : `Solo ${nActive} nodos: si sus direcciones son parecidas, $\\vb{w}^\\star$ queda mal determinado en la perpendicular y el consenso converge a algo con mucha varianza.` };
    if (beta > 0.4 && active[BIASED]) return { tone: 'warn' as const, text: en ? 'ADMM faithfully solves the global problem, bias included: consensus $\\vb{w}^\\star$ moves away from $\\vb{w}_{\\text{true}}$ in the direction observed by node 1. Turn it off and compare.' : 'ADMM resuelve fielmente el problema global, sesgo incluido: el consenso $\\vb{w}^\\star$ se aparta de $\\vb{w}_{\\text{verdad}}$ en la dirección que observa el nodo 1. Apágalo y compara.' };
    if (rho > 30) return { tone: 'info' as const, text: en ? 'Large $\\rho$: nodes agree quickly (small primal residual) but that agreement moves slowly toward $\\vb{w}^\\star$.' : '$\\rho$ grande: los nodos se ponen de acuerdo enseguida (residuo primal pequeño) pero el acuerdo avanza muy despacio hacia $\\vb{w}^\\star$.' };
    if (rho < 0.1) return { tone: 'info' as const, text: en ? 'Small $\\rho$: each node stays near its local solution and disagreement takes longer to close.' : '$\\rho$ pequeño: cada nodo se queda cerca de su solución local y el desacuerdo tarda en cerrarse.' };
    return null;
  })();

  const valley = (i: number): [Vec2, Vec2] => {
    const p: Vec2 = [-DATA[i].d[1], DATA[i].d[0]];
    return [sub(local[i], scl(p, 6)), add(local[i], scl(p, 6))];
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setActive(Array(N).fill(true));
        setLogRho(0);
        setBeta(0);
        stepper.setPlaying(false);
        stepper.setStep(K);
      }}
      hint={en ? "Click a node in the diagram to turn it off. Play from the start to see disagreement close." : "Pulsa un nodo del diagrama para apagarlo. Reproduce desde el principio para ver cómo se cierra el desacuerdo."}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(st) => `k = ${st}`} />
          <Slider label={en ? "$\\rho$ (logarithmic scale)" : "$\\rho$ (escala logarítmica)"} value={logRho} min={-1.3} max={2} step={0.05} onChange={setLogRho} format={(v) => fmtRho(10 ** v)} color={ROLE.w} />
          <Slider label={en ? "Bias $\\beta$ of node 1" : "Sesgo $\\beta$ del nodo 1"} value={beta} min={0} max={1.5} step={0.05} onChange={setBeta} format={(v) => v.toFixed(2)} color={ROLE.v} />
          <Button onClick={() => setActive(Array(N).fill(true))} disabled={nActive === N}>
            {en ? 'Turn on all nodes' : 'Encender todos los nodos'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Active nodes" : "Nodos activos"} value={`${nActive} ${en ? 'of' : 'de'} ${N}`} />
          <Readout label={en ? "Disagreement $\\|\\vb{r}^k\\|$" : "Desacuerdo $\\|\\vb{r}^k\\|$"} value={k > 0 ? sci(sim.r[k], 2) : '·'} color={ROLE.w} />
          <Readout label={en ? "Dual residual $\\|\\vb{s}^k\\|$" : "Residuo dual $\\|\\vb{s}^k\\|$"} value={k > 0 ? sci(sim.s[k], 2) : '·'} color={ROLE.e2} />
          <Readout label={en ? "Global error $\\|\\vb{z}^k - \\vb{w}^\\star\\|$" : "Error global $\\|\\vb{z}^k - \\vb{w}^\\star\\|$"} value={sci(sim.err[k], 2)} emphasis />
          <Readout label={en ? "$\\|\\vb{w}^\\star - \\vb{w}_{\\text{true}}\\|$" : "$\\|\\vb{w}^\\star - \\vb{w}_{\\text{verdad}}\\|$"} value={sci(biasErr, 2)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 0.9fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={DOM_X} y={DOM_Y} height={narrow ? 320 : 400} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? "Parameter space: local solutions, node estimates and consensus" : "Espacio de parámetros: soluciones locales, estimaciones de cada nodo y consenso"}>
            {DATA.map((_, i) =>
              active[i] ? <Segment key={`v${i}`} from={valley(i)[0]} to={valley(i)[1]} color={i === BIASED ? ROLE.v : ROLE.u} width={1} opacity={0.22} /> : null,
            )}
            {DATA.map((_, i) => (active[i] ? <PointMark key={`l${i}`} at={inView(local[i])} color={i === BIASED ? ROLE.v : ROLE.u} r={3.5} hollow /> : null))}
            {k > 0 &&
              DATA.map((_, i) => (active[i] ? <Segment key={`s${i}`} from={inView(xs[i])} to={z} color={ROLE.w} width={1} opacity={0.5} /> : null))}
            {k > 0 && DATA.map((_, i) => (active[i] ? <PointMark key={`x${i}`} at={inView(xs[i])} color={i === BIASED ? ROLE.v : ROLE.u} r={4.5} /> : null))}
            <PointMark at={W_TRUE} color="var(--ink-3)" r={6} hollow />
            <Label at={W_TRUE} tex={en ? "\\vb{w}_{\\text{true}}" : "\\vb{w}_{\\text{verdad}}"} offset={[-62, 10]} color="var(--ink-3)" size={12} />
            <PointMark at={sim.wStar} color="var(--ink)" r={4} />
            <Label at={sim.wStar} tex="\vb{w}^\star" offset={[8, 4]} />
            <PointMark at={inView(z)} color={ROLE.w} r={6.5} />
            <Label at={inView(z)} tex="\vb{z}^k" offset={[8, -26]} color={ROLE.w} />
          </Plot>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: en ? "each node’s valley (hollow circle: local solution)" : "valle de cada nodo (círculo hueco: su solución local)", color: ROLE.u, kind: 'line' },
                { label: en ? "estimate $\\\\vb{x}_i^k$" : "estimación $\\\\vb{x}_i^k$", color: ROLE.u, kind: 'dot' },
                { label: en ? "consensus $\\\\vb{z}^k$" : "consenso $\\\\vb{z}^k$", color: ROLE.w, kind: 'dot' },
                { label: en ? "node 1 (biasable)" : "nodo 1 (sesgable)", color: ROLE.v, kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.5rem' }}>
          <NetworkDiagram locale={locale} active={active} onToggle={toggle} disagreement={disagreement} k={k} />
          <LineChart height={narrow ? 210 : 220} marker={k > 0 ? k : undefined} series={series} x={{ label: en ? 'iteration k' : 'iteración k', domain: [1, K] }} y={{ log: true, domain: [1e-10, 10] }} />
        </div>
      </div>
    </Widget>
  );
}
