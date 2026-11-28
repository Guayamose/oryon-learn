import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Segmented, Select, Button, Readout, Callout, RichText, ControlGroup, useAnimationFrame, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { GROWTH, X_MAX, frontier, crossover, sciFromLog10, r2, type GrowthKey } from './lib';

/*
  Interactivo 1 de m08-l01: la carrera de los crecimientos.
  Pregunta: dado un presupuesto de tiempo, ¿hasta qué tamaño de entrada llega cada función de coste?
  El lector elige funciones, constantes, velocidad de máquina y presupuesto; cada pista es el eje log10 n y la barra
  llega hasta el mayor n que cabe en el presupuesto. Con «Máquina ×1000» ve cuánto gana cada clase: las polinómicas
  multiplican su frontera, las exponenciales solo la desplazan.
*/

const BUDGETS = {
  sec: { label: '1 segundo', s: 1, short: '1 s' },
  day: { label: '1 día', s: 86400, short: '1 día' },
  year: { label: '1 año', s: 31557600, short: '1 año' },
} as const;
type BudgetKey = keyof typeof BUDGETS;

const COLOR: Record<GrowthKey, string> = {
  log: VIZ(3),
  lin: VIZ(1),
  nlogn: VIZ(7),
  quad: VIZ(2),
  exp: VIZ(8),
  fact: VIZ(5),
};

const INIT_C: Record<GrowthKey, number> = { log: 0, lin: 0, nlogn: 2, quad: 0, exp: 0, fact: 0 }; // log10 de la constante
const ALL: GrowthKey[] = ['log', 'lin', 'nlogn', 'quad', 'exp', 'fact'];
const TICKS = [0, 3, 6, 9, 12, 15, 18];
const sup = (e: number) => (e === 0 ? '1' : `10${String(e).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d])}`);

/** n en texto: entero si es pequeño, científica si no. */
const nText = (x: number, capped: boolean, english: boolean) => (capped ? `${english ? 'over' : 'más de'} 10${String(X_MAX).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d])}` : x < 5 ? String(Math.floor(10 ** x + 1e-9)) : sciFromLog10(x, 1));

export default function GrowthRace({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const budgetLabels = { sec: '1 second', day: '1 day', year: '1 year' };
  const growthLabels: Record<GrowthKey, string> = { log: 'logarithmic', lin: 'linear', nlogn: 'near-linear', quad: 'quadratic', exp: 'exponential', fact: 'factorial' };
  const [budget, setBudget] = useState<BudgetKey>('day');
  const [speed, setSpeed] = useState(9); // log10 de operaciones por segundo
  const [on, setOn] = useState<Record<GrowthKey, boolean>>({ log: true, lin: true, nlogn: true, quad: true, exp: true, fact: true });
  const [cexp, setCexp] = useState<Record<GrowthKey, number>>(INIT_C);
  const [pick, setPick] = useState<GrowthKey>('nlogn');
  const [fast, setFast] = useState(false);
  const [p, setP] = useState(1); // progreso de la animación, 0 a 1
  const [running, setRunning] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>(560, 240);
  const narrow = useNarrow();

  const startRace = () => {
    setP(0);
    setRunning(true);
  };
  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reduce) startRace();
  }, []);
  useAnimationFrame((_t, dt) => {
    setP((q) => {
      const nq = q + dt / 2.2;
      if (nq >= 1) {
        setRunning(false);
        return 1;
      }
      return nq;
    });
  }, running);

  const B = Math.log10(BUDGETS[budget].s) + speed; // log10 del número de operaciones que caben
  const B2 = B + 3;
  const rows = useMemo(
    () =>
      GROWTH.filter((g) => on[g.key]).map((g) => {
        const c = 10 ** cexp[g.key];
        return { ...g, c, f1: frontier(g.key, c, B), f2: frontier(g.key, c, B2) };
      }),
    [on, cexp, B, B2],
  );

  const bothOn = on.nlogn && on.quad;
  const cross = bothOn ? crossover('quad', 10 ** cexp.quad, 'nlogn', 10 ** cexp.nlogn) : null;
  const trackW = Math.max(120, width - (narrow ? 78 : 106));
  const sx = (x: number) => r2((x / X_MAX) * (trackW - 14) + 7);
  const rowH = 46;
  const svgH = rows.length * rowH + 26;
  const cLabel = (g: { key: GrowthKey; tex: string }) => (cexp[g.key] === 0 ? g.tex : `${10 ** cexp[g.key] >= 10 ? Math.round(10 ** cexp[g.key]) : (10 ** cexp[g.key]).toFixed(1)}\\,${g.tex}`);

  const reset = () => {
    setBudget('day');
    setSpeed(9);
    setOn({ log: true, lin: true, nlogn: true, quad: true, exp: true, fact: true });
    setCexp(INIT_C);
    setPick('nlogn');
    setFast(false);
    startRace();
  };

  const exp1 = rows.find((r) => r.key === 'exp');
  const quad1 = rows.find((r) => r.key === 'quad');
  const nlogn1 = rows.find((r) => r.key === 'nlogn');

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={english ? 'Each track shows input size $n$ on a logarithmic scale. Try “Machine ×1000” and compare how far $n^2$ and $2^n$ advance.' : 'Cada pista es el tamaño de entrada $n$ en escala logarítmica. Prueba «Máquina ×1000»: compara cuánto avanza $n^2$ y cuánto $2^n$.'}
      controls={
        <>
          <Segmented<BudgetKey> label={english ? 'Time budget' : 'Presupuesto de tiempo'} value={budget} onChange={setBudget} options={(Object.keys(BUDGETS) as BudgetKey[]).map((k) => ({ value: k, label: english ? budgetLabels[k] : BUDGETS[k].label }))} />
          <Slider label={english ? 'Speed (operations per second)' : 'Velocidad (operaciones por segundo)'} value={speed} min={6} max={12} step={0.1} onChange={setSpeed} format={(v) => `10^${v.toFixed(1)}`} />
          <ControlGroup title={english ? 'Multiplicative constant' : 'Constante multiplicativa'}>
            <Select<GrowthKey> label={english ? 'Function' : 'Función'} value={pick} onChange={setPick} options={GROWTH.map((g) => ({ value: g.key, label: english ? growthLabels[g.key] : g.name }))} />
            <Slider label={english ? 'Operations per step' : 'Operaciones por paso'} value={cexp[pick]} min={0} max={4} step={0.05} onChange={(v) => setCexp({ ...cexp, [pick]: v })} format={(v) => `×${v < 1 ? (10 ** v).toFixed(1) : Math.round(10 ** v)}`} color={COLOR[pick]} />
          </ControlGroup>
          <div style={{ gridColumn: '1 / -1' }}>
            <ControlGroup title={english ? 'Functions' : 'Funciones'}>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${narrow ? 3 : 6}, minmax(0, 1fr))`, gap: '0.35rem 0.5rem' }}>
                {GROWTH.map((g) => (
                  <Toggle key={g.key} label={`$${g.tex}$`} checked={on[g.key]} onChange={(v) => setOn({ ...on, [g.key]: v })} color={COLOR[g.key]} />
                ))}
              </div>
            </ControlGroup>
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <Button variant="primary" onClick={startRace} disabled={running}>
              {english ? 'Run' : 'Correr'}
            </Button>
            <Toggle label={english ? 'Machine ×1000' : 'Máquina ×1000'} checked={fast} onChange={setFast} />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Operations within budget' : 'Operaciones que caben'} value={sciFromLog10(B, 1)} emphasis />
          {fast && <Readout label={english ? 'With machine ×1000' : 'Con la máquina ×1000'} value={sciFromLog10(B2, 1)} />}
          {bothOn && cross !== null && <Readout label={english ? '$n^2$ exceeds $n\\log n$ from' : '$n^2$ supera a $n\\log n$ desde'} value={`n = ${cross}`} />}
          {quad1?.f1 && !quad1.f1.capped && quad1.f2 && <Readout label={english ? '$n^2$ with ×1000' : '$n^2$ con ×1000'} value={`n ×${(10 ** (quad1.f2.x - quad1.f1.x)).toFixed(1)}`} />}
          {exp1?.f1 && exp1.f2 && !exp1.f2.capped && <Readout label={english ? '$2^n$ with ×1000' : '$2^n$ con ×1000'} value={`n + ${(10 ** exp1.f2.x - 10 ** exp1.f1.x).toFixed(1)}`} />}
          {nlogn1 && bothOn && cross !== null && cexp.nlogn > cexp.quad && (
            <Callout tone="info">
              <RichText text={english
                ? `Even though $n\\log n$ costs ×${Math.round(10 ** (cexp.nlogn - cexp.quad))} per step, from $n = ${cross}$ it beats $n^2$ by a growing margin.`
                : `Aunque $n\\log n$ pague ×${Math.round(10 ** (cexp.nlogn - cexp.quad))} por paso, a partir de $n = ${cross}$ gana a $n^2$ y cada vez por más.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        {rows.length === 0 ? (
          <div style={{ padding: '2rem 0', color: 'var(--ink-3)', textAlign: 'center' }}>{english ? 'Enable at least one function.' : 'Activa al menos una función.'}</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: `${narrow ? 4.4 : 6.2}rem minmax(0, 1fr)`, alignItems: 'start', columnGap: '0.5rem' }}>
            <div>
              {rows.map((r) => (
                <div key={r.key} style={{ height: rowH, display: 'flex', alignItems: 'flex-end', paddingBottom: 3, fontSize: narrow ? '0.8rem' : '0.9rem', color: 'var(--ink)', lineHeight: 1 }}>
                  <RichText text={`$${cLabel(r)}$`} />
                </div>
              ))}
            </div>
            <svg viewBox={`0 0 ${trackW} ${svgH}`} width={trackW} height={svgH} style={{ display: 'block', width: '100%', height: 'auto', overflow: 'visible' }} role="img" aria-label={english ? 'Largest input size solvable by each cost function within the chosen budget' : 'Mayor tamaño de entrada resoluble por cada función de coste en el presupuesto elegido'}>
              {TICKS.map((t) => (
                <g key={t}>
                  <line x1={sx(t)} x2={sx(t)} y1={0} y2={rows.length * rowH} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={sx(t)} y={rows.length * rowH + 16} textAnchor="middle" style={{ fontSize: 11, fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)' }}>
                    {sup(t)}
                  </text>
                </g>
              ))}
              {rows.map((r, i) => {
                const y = i * rowH + 31;
                const col = COLOR[r.key];
                const shown = r.f1 ? Math.min(r.f1.x, p * X_MAX * 1.02) : 0;
                const reached = r.f1 ? p * X_MAX * 1.02 >= r.f1.x : true;
                const end = r.f1 ? sx(shown) : sx(0);
                const label = r.f1 ? (r.f1.capped ? `${nText(r.f1.x, true, english)}` : `n ≈ ${nText(r.f1.x, false, english)}`) : (english ? 'not even n = 2' : 'ni n = 2');
                const anchor = end > trackW - 120 ? 'end' : 'start';
                const lx = anchor === 'end' ? end - 8 : end + 8;
                return (
                  <g key={r.key}>
                    <line x1={sx(0)} x2={sx(X_MAX)} y1={y} y2={y} stroke="var(--viz-axis)" strokeWidth={1} opacity={0.6} />
                    {fast && r.f2 && r.f1 && (
                      <line x1={sx(r.f1.x)} x2={sx(r.f2.x)} y1={y} y2={y} stroke={col} strokeWidth={7} strokeLinecap="round" opacity={0.28} />
                    )}
                    {fast && r.f2 && <circle cx={sx(r.f2.x)} cy={y} r={4} fill="var(--viz-surface)" stroke={col} strokeWidth={2} />}
                    <line x1={sx(0)} x2={end} y1={y} y2={y} stroke={col} strokeWidth={7} strokeLinecap="round" />
                    {r.f1 && <circle cx={end} cy={y} r={6} fill={col} stroke="var(--viz-surface)" strokeWidth={2} />}
                    {reached && (
                      <text x={lx} y={y - 12} textAnchor={anchor} style={{ fontSize: 12, fontWeight: 600, fill: 'var(--ink)', fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                        {label}
                        {fast && r.f2 && r.f1 && !r.f1.capped && !r.f2.capped ? `  →  ${nText(r.f2.x, false, english)}` : ''}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        )}
        <div style={{ marginTop: 4, fontSize: '0.78rem', color: 'var(--ink-3)' }}>
          <RichText text={english
            ? `Axis: $n$ on a logarithmic scale from 1 to $10^{18}$. Available time: ${budgetLabels[budget]}; ${sciFromLog10(B, 1)} operations.`
            : `Eje: $n$ en escala logarítmica, de 1 a $10^{18}$. Tiempo disponible: ${BUDGETS[budget].short}; ${sciFromLog10(B, 1)} operaciones.`} />
        </div>
      </div>
    </Widget>
  );
}
