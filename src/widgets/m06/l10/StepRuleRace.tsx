import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  PointMark,
  Contours,
  LineChart,
  Slider,
  Segmented,
  Readout,
  Callout,
  Legend,
  RichText,
  ControlGroup,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, fnum, l1Problem, logIndices, runRule, W0, type RuleKey } from './lib';

/*
  Interactivo 3 de m06-l10: carrera de reglas de paso.
  Pregunta: en una regresión ℓ1 (200 puntos, 40 atípicos) con el método del subgradiente, ¿qué regla de paso gana y por qué?
  Cuatro reglas (constante, c/√(k+1), c/(k+1) y Polyak con estimación f̂* = ρ f*) parten del mismo punto. A la izquierda,
  las trayectorias sobre las curvas de nivel de f (poliedral) en el plano (pendiente, ordenada); a la derecha, el mejor
  valor encontrado (o el valor actual) menos f*, en escala log-log, junto a la referencia para el paso constante ajustado al horizonte R·G/√k. El óptimo exacto
  se calcula enumerando los vértices. El lector ajusta la constante de cada regla, la estimación de f* en Polyak y
  la iteración mostrada.
*/

const KMAX = 3000;
const COLORS: Record<RuleKey, string> = {
  const: 'var(--viz-2)',
  sqrt: 'var(--viz-1)',
  inv: 'var(--viz-7)',
  polyak: 'var(--viz-5)',
};
const NAMES: Record<RuleKey, string> = {
  const: 'paso constante $\\eta$',
  sqrt: '$c/\\sqrt{k+1}$',
  inv: '$c/(k+1)$',
  polyak: 'Polyak',
};
const D = { cc: 1, cs: 1, ci: 2, rho: 1, u: 0.58 };
const FLOOR = 1e-9;

export default function StepRuleRace({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const P = useMemo(() => l1Problem(), []);
  const [lc, setLc] = useState(Math.log10(D.cc));
  const [ls, setLs] = useState(Math.log10(D.cs));
  const [li, setLi] = useState(Math.log10(D.ci));
  const [rho, setRho] = useState(D.rho);
  const [u, setU] = useState(D.u);
  const [view, setView] = useState<'best' | 'cur'>('best');

  const cc = 10 ** lc;
  const cs = 10 ** ls;
  const ci = 10 ** li;
  const kShow = Math.max(1, Math.round(KMAX ** u));

  const rC = useMemo(() => runRule(P, 'const', { c: cc, rho: 1 }, KMAX), [P, cc]);
  const rS = useMemo(() => runRule(P, 'sqrt', { c: cs, rho: 1 }, KMAX), [P, cs]);
  const rI = useMemo(() => runRule(P, 'inv', { c: ci, rho: 1 }, KMAX), [P, ci]);
  const rP = useMemo(() => runRule(P, 'polyak', { c: 0, rho }, KMAX), [P, rho]);
  const runs: Record<RuleKey, ReturnType<typeof runRule>> = { const: rC, sqrt: rS, inv: rI, polyak: rP };

  const R = Math.hypot(W0[0] - P.wstar[0], W0[1] - P.wstar[1]);
  const bound = (k: number) => (R * P.G) / Math.sqrt(k);

  const idx = useMemo(() => logIndices(KMAX, 150).filter((i) => i >= 1), []);
  const gapAt = (r: ReturnType<typeof runRule>, i: number) => Math.max(FLOOR, (view === 'best' ? r.best[i] : r.fvals[i]) - P.fstar);
  const series = (['const', 'sqrt', 'inv', 'polyak'] as RuleKey[]).map((key) => ({
    name: en && key === 'const' ? String.raw`constant step $\eta$` : NAMES[key],
    color: COLORS[key],
    points: idx.map((i) => [i, gapAt(runs[key], i)] as [number, number]),
  }));
  series.push({ name: en ? 'tuned-step reference $RG/\\sqrt{k}$' : 'referencia de paso ajustado $RG/\\sqrt{k}$', color: 'var(--ink-2)', points: idx.map((i) => [i, bound(i)] as [number, number]) });

  const contourF = useMemo(() => (a: number, b: number) => P.f([a, b]), [P]);
  const levels = useMemo(() => [0.02, 0.05, 0.1, 0.2, 0.4, 0.8, 1.4, 2.2, 3.2].map((d) => P.fstar + d), [P]);

  const dens = (r: ReturnType<typeof runRule>): Vec2[] => {
    const out: Vec2[] = [];
    for (let i = 0; i <= kShow; i++) if (i < 120 || i % 3 === 0 || i === kShow) out.push(r.path[i]);
    return out;
  };

  const gC = gapAt(rC, kShow);
  const gS = gapAt(rS, kShow);
  const gI = gapAt(rI, kShow);
  const gP = gapAt(rP, kShow);
  const gapShow = (v: number) => (v <= FLOOR * 1.0001 ? '< 10⁻⁹' : fnum(v, 3));

  // mensaje según el estado
  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg: string;
  const stall = (r: ReturnType<typeof runRule>) => r.best[KMAX] - P.fstar > 0.3 * (r.best[Math.round(KMAX / 10)] - P.fstar) && r.best[KMAX] - P.fstar > 1e-4;
  if (en) {
  if (Math.abs(rho - 1) > 0.02) {
    tone = 'warn';
    msg =
      rho < 1
        ? `With $\\hat f^\\star = ${fnum(rho, 2)}\\,f^\\star$ (below the optimum) Polyak steps are too long: the method no longer converges to $f^\\star$, but oscillates at a distance that increases with estimation error.`
        : `Con $\\hat f^\\star = ${fnum(rho, 2)}\\,f^\\star$ (above the optimum) the step vanishes as soon as $f(\\vb{x}_k) \\le \\hat f^\\star$: Polyak stops at $\\hat f^\\star$, without reaching $f^\\star$.`;
  } else if (stall(rC)) {
    msg = `The constant step stalls: the best value stops improving at a level that grows with $\\eta$ (here $\\eta = ${fnum(cc, 2)}$). Con $\\eta$ a smaller value decreases further but takes longer to get there.`;
  } else if (gI > 1e-3 && kShow > 100) {
    msg = `Con $c = ${fnum(ci, 2)}$ the step $c/(k+1)$ is too short: the sum of steps grows as $c\\ln k$ and has not yet covered the distance to the optimum. Raising $c$ fixes this; the rule is very sensitive to the constant.`;
  } else {
    tone = 'good';
    msg = `The $RG/\\sqrt{k}$ line is a reference for a horizon-tuned constant step or exact Polyak, not a bound for every shown trajectory. Here the minimum is **sharp** (a vertex). With Polyak and $f^\\star$ exact, the error falls to zero in a few dozen steps.`;
  }
  } else {
  if (Math.abs(rho - 1) > 0.02) {
    tone = 'warn';
    msg =
      rho < 1
        ? `Con $\\hat f^\\star = ${fnum(rho, 2)}\\,f^\\star$ (por debajo del óptimo) los pasos de Polyak salen demasiado largos: el método ya no converge a $f^\\star$, sino que se queda oscilando a una distancia que crece con el error de la estimación.`
        : `Con $\\hat f^\\star = ${fnum(rho, 2)}\\,f^\\star$ (por encima del óptimo) el paso se anula en cuanto $f(\\vb{x}_k) \\le \\hat f^\\star$: Polyak se detiene en $\\hat f^\\star$, sin llegar a $f^\\star$.`;
  } else if (stall(rC)) {
    msg = `El paso constante se estanca: el mejor valor deja de mejorar en un nivel que crece con $\\eta$ (aquí $\\eta = ${fnum(cc, 2)}$). Con $\\eta$ menor baja más, pero tarda más en llegar.`;
  } else if (gI > 1e-3 && kShow > 100) {
    msg = `Con $c = ${fnum(ci, 2)}$ el paso $c/(k+1)$ es demasiado corto: la suma de los pasos crece como $c\\ln k$ y no ha alcanzado aún la distancia al óptimo. Subir $c$ lo arregla; la regla es muy sensible a la constante.`;
  } else {
    tone = 'good';
    msg = `La línea $RG/\\sqrt{k}$ es una referencia para un paso constante ajustado al horizonte o Polyak exacto, no una cota para cada trayectoria mostrada. Aquí el mínimo es **agudo** (un vértice). Con Polyak y $f^\\star$ exacta, el error cae a cero en unas decenas de pasos.`;
  }
  }

  const hMain = narrow ? 250 : 300;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setLc(Math.log10(D.cc));
        setLs(Math.log10(D.cs));
        setLi(Math.log10(D.ci));
        setRho(D.rho);
        setU(D.u);
        setView('best');
      }}
      hint={en ? "Change the displayed iteration and constants. Lower the fixed step to see its stall level fall; lower the $c/(k+1)$ constant to see its sensitivity; and alter Polyak’s estimate of $f^\\star$." : "Mueve la iteración mostrada y las constantes. Baja la constante del paso fijo y mira cómo baja su nivel de estancamiento; baja la de $c/(k+1)$ para ver lo frágil que es; y desajusta la estimación de $f^\\star$ de Polyak."}
      controls={
        <>
          <Slider label={en ? "Displayed iteration $k$" : "Iteración mostrada $k$"} value={u} min={0} max={1} step={0.005} onChange={setU} format={() => String(kShow)} />
          <ControlGroup title={en ? "Step constants" : "Constantes de paso"}>
            <Slider label={en ? "Constant $\\eta$" : "Constante $\\eta$"} value={lc} min={-2} max={0.7} step={0.01} onChange={setLc} format={(v) => fnum(10 ** v, 2)} color={COLORS.const} />
            <Slider label={en ? "Scale $c$ of $c/\\sqrt{k+1}$" : "Escala $c$ de $c/\\sqrt{k+1}$"} value={ls} min={-2} max={0.7} step={0.01} onChange={setLs} format={(v) => fnum(10 ** v, 2)} color={COLORS.sqrt} />
            <Slider label={en ? "Scale $c$ of $c/(k+1)$" : "Escala $c$ de $c/(k+1)$"} value={li} min={-2} max={1.2} step={0.01} onChange={setLi} format={(v) => fnum(10 ** v, 2)} color={COLORS.inv} />
          </ControlGroup>
          <Slider label={en ? "Polyak estimate $\\hat f^\\star / f^\\star$" : "Estimación $\\hat f^\\star / f^\\star$ en Polyak"} value={rho} min={0} max={1.5} step={0.01} onChange={setRho} format={(v) => fnum(v, 2)} color={COLORS.polyak} />
          <Segmented<'best' | 'cur'>
            label={en ? "Display" : "Se dibuja"}
            value={view}
            onChange={setView}
            options={[
              { value: 'best', label: en ? 'best value' : 'mejor valor' },
              { value: 'cur', label: en ? 'current value' : 'valor actual' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$f^\\star$ (exact optimum)" : "$f^\\star$ (óptimo exacto)"} value={fnum(P.fstar, 4)} />
          <Readout label={view === 'best' ? (en ? 'best error, constante' : 'error del mejor, constante') : (en ? 'current error, constante' : 'error actual, constante')} value={gapShow(gC)} color={COLORS.const} />
          <Readout label={view === 'best' ? (en ? 'best error, $c/\\sqrt{k+1}$' : 'error del mejor, $c/\\sqrt{k+1}$') : (en ? 'current error, $c/\\sqrt{k+1}$' : 'error actual, $c/\\sqrt{k+1}$')} value={gapShow(gS)} color={COLORS.sqrt} />
          <Readout label={view === 'best' ? (en ? 'best error, $c/(k+1)$' : 'error del mejor, $c/(k+1)$') : (en ? 'current error, $c/(k+1)$' : 'error actual, $c/(k+1)$')} value={gapShow(gI)} color={COLORS.inv} />
          <Readout label={view === 'best' ? (en ? 'best error, Polyak' : 'error del mejor, Polyak') : (en ? 'current error, Polyak' : 'error actual, Polyak')} value={gapShow(gP)} color={COLORS.polyak} />
          <Readout label={`${en ? 'tuned-step reference' : 'referencia de paso ajustado'} $RG/\\sqrt{k}$ ${en ? 'with' : 'con'} $R = ${fnum(R, 3)}$, $G = ${fnum(P.G, 3)}$`} value={fnum(bound(kShow), 3)} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '0.7rem' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-2.2, 2.2]} y={[-3, 2.2]} equal={false} height={hMain} grid={false} margin={{ left: 34, bottom: 26, top: 6, right: 8 }} xLabel={en ? "slope a" : "pendiente a"} yLabel={en ? "intercept b" : "ordenada b"} ariaLabel={en ? "Trajectories of the four rules on the contours" : "Trayectorias de las cuatro reglas sobre las curvas de nivel"}>
            <Contours f={contourF} levels={levels} color="var(--ink-3)" width={1} resolution={90} />
            {(['const', 'sqrt', 'inv', 'polyak'] as RuleKey[]).map((key) => (
              <Curve key={key} points={dens(runs[key])} color={COLORS[key]} width={key === 'polyak' ? 2.4 : 1.8} opacity={0.9} />
            ))}
            {(['const', 'sqrt', 'inv', 'polyak'] as RuleKey[]).map((key) => (
              <PointMark key={`d-${key}`} at={runs[key].path[kShow]} color={COLORS[key]} r={5} />
            ))}
            <PointMark at={W0} color="var(--ink)" r={4} />
            <PointMark at={P.wstar} color="var(--ink)" r={6} hollow />
            <PlotText at={W0} anchor="start" offset={[8, 12]}>
              {en ? 'start' : 'inicio'}
            </PlotText>
            <PlotText at={P.wstar} anchor="end" offset={[-10, -12]}>
              {en ? 'optimum' : 'óptimo'}
            </PlotText>
          </Plot>
          <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: 'var(--ink-3)' }}>
            <RichText text={en ? "Each point $(a, b)$ represents a line $y = a x + b$. The contours of $f$ are nearly polygonal and the minimum is a vertex." : "Cada punto $(a, b)$ es una recta $y = a x + b$. Las curvas de nivel de $f$ son casi poligonales y el mínimo es un vértice."} />
          </p>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            series={series}
            x={{ label: en ? 'iteration k' : 'iteración k', log: true, domain: [1, KMAX] }}
            y={{ label: view === 'best' ? (en ? 'best error (f − f*)' : 'mejor error (f − f*)') : (en ? 'current error (f − f*)' : 'error actual (f − f*)'), log: true, domain: [1e-9, 10] }}
            height={hMain + 6}
            marker={kShow}
            endDots={false}
          />
        </div>
      </div>
    </Widget>
  );
}
