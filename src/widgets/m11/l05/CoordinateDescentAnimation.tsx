import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, Contours, Curve, PointMark, Draggable, Segment, FunctionGraph, Slider, Readout, Legend, Callout, RichText, Player, useStepper, useNarrow, num, ROLE, type Vec2 } from '@/widgets/kit';
import { soft, enetSmall } from './lib';
import { PlotText, PanelTitle, TwoPanels, Cell } from './ui';

/*
  Interactivo 2 de m11-l05: descenso por coordenadas paso a paso.
  Pregunta: ¿qué hace exactamente cada actualización del lasso y por qué un coeficiente se queda en cero?
  Modelo explícito: F(β) = ½(β − b)ᵀR(β − b) + λ‖β‖₁ con R = [[1, ρ], [ρ, 1]] (dos variables estandarizadas,
  XᵀX/n = R, b = β̂_MCO), que es (1/2n)‖y − Xβ‖² + λ‖β‖₁ salvo una constante. Fijada la otra coordenada, F es
  ½u² − c_j u + λ|u| + cte, con la correlación parcial c_j = (Rb)_j − Σ_{k≠j} R_jk β_k, y su mínimo es S(c_j, λ).
  Cada paso de la animación actualiza una coordenada (1, 2, 1, 2, ...). El óptimo se calcula aparte por
  enumeración exacta del conjunto activo.
*/

const INIT_B: Vec2 = [1.5, 0];
const INIT_START: Vec2 = [-0.4, 1.6];
const INIT_RHO = 0.6;
const INIT_LAM = 0.45;
const MAXSTEPS = 40;

function trajectory(b: Vec2, start: Vec2, rho: number, lam: number) {
  const Rb: Vec2 = [b[0] + rho * b[1], rho * b[0] + b[1]];
  const pts: Vec2[] = [[start[0], start[1]]];
  const info: { j: number; c: number; nb: number }[] = [];
  const beta: Vec2 = [start[0], start[1]];
  for (let k = 0; k < MAXSTEPS; k++) {
    const j = k % 2;
    const c = Rb[j] - rho * beta[1 - j];
    const nb = soft(c, lam);
    info.push({ j, c, nb });
    beta[j] = nb;
    pts.push([beta[0], beta[1]]);
    // para cuando una pasada completa (dos pasos) no mueve nada
    if (k >= 1) {
      const a = pts[pts.length - 1];
      const z = pts[pts.length - 3];
      if (Math.hypot(a[0] - z[0], a[1] - z[1]) < 1e-6) break;
    }
  }
  return { pts, info };
}

export default function CoordinateDescentAnimation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [b, setB] = useState<Vec2>(INIT_B);
  const [start, setStart] = useState<Vec2>(INIT_START);
  const [rho, setRho] = useState(INIT_RHO);
  const [lam, setLam] = useState(INIT_LAM);
  const narrow = useNarrow();

  const { pts, info } = useMemo(() => trajectory(b, start, rho, lam), [b, start, rho, lam]);
  const stepper = useStepper(pts.length, { interval: 900 });
  const { step, reset: resetStepper } = stepper;
  useEffect(() => {
    resetStepper();
  }, [b, start, rho, lam]); // eslint-disable-line react-hooks/exhaustive-deps

  const C = [
    [1, rho],
    [rho, 1],
  ];
  const Rb = [b[0] + rho * b[1], rho * b[0] + b[1]];
  const opt = useMemo(() => enetSmall(C, Rb, lam, 1) as Vec2, [b, rho, lam]); // eslint-disable-line react-hooks/exhaustive-deps
  const F = (x: number, y: number) => {
    const d0 = x - b[0];
    const d1 = y - b[1];
    return 0.5 * (d0 * d0 + 2 * rho * d0 * d1 + d1 * d1) + lam * (Math.abs(x) + Math.abs(y));
  };
  const Fopt = F(opt[0], opt[1]);
  const cur = pts[Math.min(step, pts.length - 1)];
  const gap = F(cur[0], cur[1]) - Fopt;
  const levels = [0.02, 0.1, 0.3, 0.6, 1, 1.6, 2.4, 3.4].map((l) => Fopt + l);

  // paso que se muestra abajo: el que lleva al punto actual (o el primero si aún no se ha dado ninguno)
  const kInfo = Math.max(0, Math.min(step, info.length) - 1);
  const shown = info[kInfo];
  const done = step >= 1;
  const j = shown.j;
  const cj = shown.c;
  const other = pts[kInfo][1 - j];
  // perfil unidimensional ½u² − c u + λ|u| (constante elegida para que su mínimo valga 0)
  const prof = (u: number) => 0.5 * u * u - cj * u + lam * Math.abs(u);
  const profMin = prof(shown.nb);
  const killed = done && shown.nb === 0;

  const reset = () => {
    setB(INIT_B);
    setStart(INIT_START);
    setRho(INIT_RHO);
    setLam(INIT_LAM);
    resetStepper();
  };

  const zeroed = done && Math.abs(cur[0]) < 1e-12 ? 1 : done && Math.abs(cur[1]) < 1e-12 ? 2 : 0;
  const finished = step >= pts.length - 1;

  const uDom: [number, number] = [-2.4, 2.4];
  const yTop = 2.2; // fijo: deja ver el pico de λ|u| cerca del mínimo

  return (
    <Widget
      onReset={reset}
      hint={en ? "Play step by step. Each step moves the point parallel to an axis to the coordinate minimum. Drag the starting point or $\\hat{\\vb{\\beta}}_{\\text{MCO}}$, and increase $\\lambda$." : "Reproduce paso a paso. Cada paso mueve el punto en paralelo a un eje hasta el mínimo en esa coordenada. Arrastra el punto de partida o $\\hat{\\vb{\\beta}}_{\\text{MCO}}$, y sube $\\lambda$."}
      controls={
        <>
          <Player stepper={stepper} label={(s) => (s === 0 ? (en ? 'start' : 'inicio') : `${en ? 'step' : 'paso'} ${s} ${en ? 'of' : 'de'} ${pts.length - 1}`)} />
          <Slider label="$\lambda$" value={lam} min={0} max={1.6} step={0.01} onChange={setLam} format={(v) => num(v, 2)} />
          <Slider label={en ? "Correlation $\\rho$" : "Correlación $\\rho$"} value={rho} min={-0.9} max={0.9} step={0.05} onChange={setRho} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Updated coordinate" : "Coordenada actualizada"} value={done ? `β${j === 0 ? '₁' : '₂'}` : (en ? '(none yet)' : '(ninguna aún)')} color={j === 0 ? ROLE.e1 : ROLE.e2} />
          <Readout label={`${en ? 'Partial correlation' : 'Correlación parcial'} $c_${j + 1}$`} value={num(cj, 3)} />
          <Readout label={`${en ? 'New' : 'Nuevo'} $\\beta_${j + 1} = S(c_${j + 1}, \\lambda)$`} value={num(shown.nb, 3)} emphasis={killed} />
          <Readout label={en ? "Current $\\vb{\\beta}$" : "$\\vb{\\beta}$ actual"} value={`(${num(cur[0], 3)}, ${num(cur[1], 3)})`} color={ROLE.u} />
          <Readout label="$F(\vb{\beta}) - F(\hat{\vb{\beta}})$" value={gap < 1e-12 ? '0' : gap >= 1e-3 ? num(gap, 4) : `${num(gap / 10 ** Math.floor(Math.log10(gap)), 2)}·10^${Math.floor(Math.log10(gap))}`.replace('-', '−')} />
          <Readout label={en ? "Optimum $\\hat{\\vb{\\beta}}$" : "Óptimo $\\hat{\\vb{\\beta}}$"} value={`(${num(opt[0], 3)}, ${num(opt[1], 3)})`} color={ROLE.w} />
          {done && (
            <Callout tone={killed ? 'good' : 'info'}>
              <RichText
                text={
                  killed
                    ? (en ? `$\\abs{c_${j + 1}} = ${num(Math.abs(cj), 3)} \\le \\lambda = ${num(lam, 2)}$: the profile minimum lies at the cusp of $\\lambda\\abs{u}$ and $\\beta_${j + 1}$ becomes exactly zero.` : `$\\abs{c_${j + 1}} = ${num(Math.abs(cj), 3)} \\le \\lambda = ${num(lam, 2)}$: el mínimo del perfil está en el pico de $\\lambda\\abs{u}$ y $\\beta_${j + 1}$ queda en cero exactamente.`)
                    : (en ? `$\\abs{c_${j + 1}} = ${num(Math.abs(cj), 3)} > \\lambda$: the new value is the partial correlation shifted $\\lambda$ toward zero.` : `$\\abs{c_${j + 1}} = ${num(Math.abs(cj), 3)} > \\lambda$: el nuevo valor es la correlación parcial desplazada $\\lambda$ hacia el cero.`)
                }
              />
            </Callout>
          )}
          {finished && zeroed > 0 && (
            <Callout tone="good">
              <RichText text={en ? `Converged in ${pts.length - 1} steps with $\\beta_${zeroed} = 0$ exactly: coordinate descent reaches zero in finitely many steps.` : `Convergido en ${pts.length - 1} pasos con $\\beta_${zeroed} = 0$ exacto: el descenso por coordenadas llega al cero en un número finito de pasos.`} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-1.6, 2.6]} y={[-1.4, 2.2]} height={narrow ? 300 : 360} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? "Lasso objective contours and coordinate descent path" : "Curvas de nivel del objetivo del lasso y trayectoria del descenso por coordenadas"}>
        <Contours f={F} levels={levels} color="var(--ink-3)" width={1} />
        <Segment from={[-6, 0]} to={[6, 0]} color={ROLE.e1} width={1.25} opacity={0.5} />
        <Segment from={[0, -6]} to={[0, 6]} color={ROLE.e2} width={1.25} opacity={0.5} />
        <Curve points={pts.slice(0, step + 1)} color={ROLE.u} width={2.25} />
        {pts.slice(1, step + 1).map((p, i) => (
          <PointMark key={i} at={p} color={ROLE.u} r={3} />
        ))}
        <PointMark at={opt} color={ROLE.w} r={7} hollow />
        <PlotText at={opt} offset={[-4, -16]} style={{ fill: 'var(--viz-5)' }}>
          {en ? 'optimum' : 'óptimo'}
        </PlotText>
        <Draggable value={b} onChange={(p) => setB([Math.max(-1.4, Math.min(2.4, p[0])), Math.max(-1.2, Math.min(2, p[1]))])} color="var(--ink-2)" r={6} label="\hat{\vb{\beta}}_{\text{MCO}}" labelOffset={[10, -20]} name={en ? "least-squares solution" : "solución de mínimos cuadrados"} />
        <Draggable value={start} onChange={(p) => setStart([Math.max(-1.4, Math.min(2.4, p[0])), Math.max(-1.2, Math.min(2, p[1]))])} color={ROLE.u} r={7} label="\vb{\beta}^{(0)}" labelOffset={[10, -18]} name={en ? "starting point" : "punto de partida"} />
        {step > 0 && <PointMark at={cur} color={ROLE.u} r={6} />}
      </Plot>
      <TwoPanels narrow={narrow}>
        <Cell>
          <PanelTitle text={`${en ? 'Profile in' : 'Perfil en'} $\\beta_${j + 1}$ con $\\beta_${2 - j} = ${num(other, 2)}$ ${en ? 'fixed' : 'fijo'}: $\\tfrac12 u^2 - c_${j + 1}u + \\lambda\\abs{u}$`} />
          <Plot x={uDom} y={[-0.25, yTop]} equal={false} height={narrow ? 150 : 170} grid={false} ticks xStep={1} yStep={1} ariaLabel={en ? "One-dimensional objective profile for the updated coordinate" : "Perfil unidimensional del objetivo en la coordenada actualizada"}>
            <FunctionGraph f={(u) => 0.5 * u * u - cj * u - profMin} color="var(--ink-3)" width={1.25} dashed />
            <FunctionGraph f={(u) => prof(u) - profMin} color={j === 0 ? ROLE.e1 : ROLE.e2} width={2.25} />
            <PointMark at={[shown.nb, 0]} color={ROLE.w} r={5} />
            <PointMark at={[cj, 0.5 * cj * cj - cj * cj - profMin]} color="var(--ink-3)" r={4} hollow />
          </Plot>
        </Cell>
        <Cell>
          <PanelTitle text={`${en ? 'Soft threshold' : 'Umbral suave'} $S(c, \\lambda)$ ${en ? 'and' : 'y la'} $c_${j + 1}$ ${en ? 'of this step' : 'de este paso'}`} />
          <Plot x={[-2.4, 2.4]} y={[-1.6, 1.6]} equal={false} height={narrow ? 150 : 170} grid={false} ticks xStep={1} yStep={1} ariaLabel={en ? "Soft-threshold function with the current partial correlation" : "Función umbral suave con la correlación parcial actual"}>
            <Segment from={[-lam, -1.6]} to={[-lam, 1.6]} color="var(--ink-3)" width={1} dashed />
            <Segment from={[lam, -1.6]} to={[lam, 1.6]} color="var(--ink-3)" width={1} dashed />
            <FunctionGraph f={(c) => c} color="var(--ink-3)" width={1} opacity={0.5} />
            <FunctionGraph f={(c) => soft(c, lam)} color={ROLE.u} width={2.25} />
            <PointMark at={[cj, soft(cj, lam)]} color={ROLE.w} r={5} />
          </Plot>
        </Cell>
      </TwoPanels>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'coordinate path' : 'trayectoria por coordenadas', color: ROLE.u, kind: 'line' },
            { label: en ? 'exact optimum' : 'óptimo exacto', color: ROLE.w, kind: 'dot' },
            { label: en ? 'profile without penalty (its minimum is $c_j$)' : 'perfil sin la penalización (su mínimo es $c_j$)', color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? 'thresholds $\\pm\\lambda$' : 'umbrales $\\pm\\lambda$', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
