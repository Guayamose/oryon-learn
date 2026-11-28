import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Slider, Segmented, Readout, Legend, Callout, RichText, useNarrow, num, pct, rng, ROLE, type Vec2 } from '@/widgets/kit';
import { enetSmall, irrepC, chol3, standardize, enetPath } from './lib';
import { PanelTitle, XTicks, PlotText } from './ui';

/*
  Interactivo 5 de m11-l05: la condición de irrepresentabilidad.
  Pregunta: ¿puede el lasso fallar al seleccionar variables incluso sin ruido y con todos los λ?
  Modelo explícito: XᵀX/n = C con x₁ ⟂ x₂ y corr(x₃, x₁) = corr(x₃, x₂) = ρ (definida positiva si ρ < 1/√2);
  β* = (1, ±1, 0), soporte S = {1, 2}. Panel superior: camino poblacional (sin ruido, Xᵀy/n = Cβ*), calculado
  con la solución exacta por enumeración del conjunto activo (lib.ts, enetSmall) en 301 valores de λ.
  La cantidad de irrepresentabilidad es |C_{3S} C_SS⁻¹ sign(β*_S)| = ρ|1 ± 1|.
  Lectura inferior: 200 muestras con n = 100 filas gaussianas de covarianza C y ruido σ = 1; para cada una, camino
  del lasso en 80 valores de λ (de λ_max a λ_max/1000) y se comprueba si algún λ da exactamente el soporte con signos.
*/

const COLORS = [ROLE.e1, ROLE.e2, 'var(--viz-8)'];
const NL = 301;
const REPS = 200;
const INIT = { rho: 0.6, sign: 'pp' as 'pp' | 'pm' };

export default function IrrepresentableCondition({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [rho, setRho] = useState(INIT.rho);
  const [sign, setSign] = useState<'pp' | 'pm'>(INIT.sign);
  const narrow = useNarrow();
  const s2 = sign === 'pp' ? 1 : -1;
  const bstar = [1, s2, 0];

  const pop = useMemo(() => {
    const C = irrepC(rho);
    const c = C.map((row) => row[0] * bstar[0] + row[1] * bstar[1] + row[2] * bstar[2]);
    const lmax = Math.max(...c.map(Math.abs));
    const coefs: number[][] = [];
    let exact = false;
    let enter3 = 0;
    for (let k = 0; k < NL; k++) {
      const lam = lmax * (1 - k / (NL - 1));
      const be = k === NL - 1 ? bstar.slice() : enetSmall(C, c, lam, 1);
      coefs.push(be);
      if (k > 0 && k < NL - 1 && Math.sign(be[0]) === 1 && Math.sign(be[1]) === s2 && be[2] === 0) exact = true;
      // último λ de la rejilla con β̂₃ = 0 antes de que se active (el nodo exacto está entre ese y el siguiente)
      if (!enter3 && Math.abs(be[2]) > 1e-12) enter3 = k > 0 ? 1 - (k - 1) / (NL - 1) : 1;
    }
    return { coefs, lmax, exact, enter3 };
  }, [rho, sign]); // eslint-disable-line react-hooks/exhaustive-deps

  const sample = useMemo(() => {
    const L = chol3(irrepC(rho));
    const g = rng(7);
    let ok = 0;
    for (let r = 0; r < REPS; r++) {
      const n = 100;
      const X = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
      const y = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const z = [g.normal(), g.normal(), g.normal()];
        for (let a = 0; a < 3; a++) X[a][i] = L[a][0] * z[0] + L[a][1] * z[1] + L[a][2] * z[2];
        y[i] = X[0][i] * bstar[0] + X[1][i] * bstar[1] + g.normal();
      }
      const P = standardize(X, y);
      const path = enetPath(P, 1, 80, 3, 1e-9);
      if (path.coefs.some((b) => b[0] > 0 && Math.sign(b[1]) === s2 && b[2] === 0)) ok++;
    }
    return ok / REPS;
  }, [rho, sign]); // eslint-disable-line react-hooks/exhaustive-deps

  const irr = rho * Math.abs(1 + s2);
  const xs = Array.from({ length: NL }, (_, k) => k / (NL - 1));
  const curves = [0, 1, 2].map((j) => pop.coefs.map((c, k): Vec2 => [xs[k], c[j]]));
  const yr: [number, number] = [-1.2, 1.25];

  const reset = () => {
    setRho(INIT.rho);
    setSign(INIT.sign);
  };

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((u) => ({ at: u, text: u === 0 ? 'λ/λmax = 1' : num(1 - u, 2) }));

  return (
    <Widget
      onReset={reset}
      hint={en ? "Raise $\\rho$ above 0.5 with equal signs: $x_3$, which has no effect, enters first and stays. Change the signs of $\\vb{\\beta}^*$ at the same $\\rho$." : "Sube $\\rho$ por encima de 0.5 con signos iguales: $x_3$, que no tiene efecto, entra la primera y ya no sale. Cambia los signos de $\\vb{\\beta}^*$ con la misma $\\rho$."}
      controls={
        <>
          <Slider label={en ? "Correlation $\\rho$ of $x_3$ with $x_1$ and $x_2$" : "Correlación $\\rho$ de $x_3$ con $x_1$ y con $x_2$"} value={rho} min={0} max={0.7} step={0.01} onChange={setRho} format={(v) => num(v, 2)} />
          <Segmented
            label={en ? "True coefficients $\\vb{\\beta}^*$" : "Coeficientes verdaderos $\\vb{\\beta}^*$"}
            value={sign}
            onChange={setSign}
            options={[
              { value: 'pp', label: '(1, 1, 0)' },
              { value: 'pm', label: '(1, −1, 0)' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label="$\abs{\mat{C}_{3S}\mat{C}_{SS}^{-1}\operatorname{sign}(\vb{\beta}^*_S)}$" value={num(irr, 3)} emphasis color={irr <= 1 + 1e-9 ? ROLE.e2 : 'var(--viz-8)'} />
          <Readout label={en ? "Population: does any $\\lambda > 0$ give exact support?" : "Población: ¿algún $\\lambda > 0$ da el soporte exacto?"} value={pop.exact ? (en ? 'yes' : 'sí') : 'no'} emphasis />
          <Readout label={en ? "Population: $x_3$ enters at $\\lambda/\\lambda_{\\max}$" : "Población: $x_3$ entra en $\\lambda/\\lambda_{\\max}$"} value={pop.enter3 ? num(pop.enter3, 3) : (en ? 'never' : 'nunca')} color="var(--viz-8)" />
          <Readout label={en ? "200 samples ($n = 100$, $\\sigma = 1$): exact support at some $\\lambda$" : "200 muestras ($n = 100$, $\\sigma = 1$): soporte exacto en algún $\\lambda$"} value={pct(sample, 0)} />
          <Callout tone={irr <= 1 + 1e-9 ? 'good' : 'warn'}>
            <RichText
              text={
                irr <= 1 + 1e-9
                  ? (en ? `The condition holds ($${num(irr, 2)} \\le 1$): without noise, the path has correct support for every $\\lambda$ between $0$ and $\\lambda_{\\max}$.` : `La condición se cumple ($${num(irr, 2)} \\le 1$): sin ruido, el camino tiene el soporte correcto para todo $\\lambda$ entre $0$ y $\\lambda_{\\max}$.`)
                  : (en ? `The condition fails ($${num(irr, 2)} > 1$): with no noise and infinite data, no $\\lambda > 0$ gives the correct support. $x_3$ “represents” both $x_1$ and $x_2$.` : `La condición falla ($${num(irr, 2)} > 1$): sin ruido y con infinitos datos, ningún $\\lambda > 0$ da el soporte correcto. $x_3$ «representa» a la vez a $x_1$ y $x_2$.`)
              }
            />
          </Callout>
        </>
      }
    >
      <PanelTitle text={en ? "Population lasso path (no noise): $\\hat\\beta_j(\\lambda)$ with $\\lambda$ decreasing to the right" : "Camino poblacional del lasso (sin ruido): $\\hat\\beta_j(\\lambda)$ con $\\lambda$ decreciente hacia la derecha"} />
      <Plot x={[-0.16, 1.04]} y={[yr[0] - 0.3, yr[1]]} equal={false} height={narrow ? 260 : 330} grid={false} ticks={false} axes={false} ariaLabel={en ? "Population lasso path in the irrepresentability example" : "Camino poblacional del lasso en el ejemplo de la condición de irrepresentabilidad"}>
        {[0, 0.25, 0.5, 0.75, 1].map((u) => (
          <Segment key={u} from={[u, yr[0]]} to={[u, yr[1]]} color="var(--viz-grid)" width={1} />
        ))}
        {[-1, -0.5, 0, 0.5, 1].map((v) => (
          <g key={`h${v}`}>
            <Segment from={[-0.02, v]} to={[1.03, v]} color={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} width={1} />
            <PlotText at={[-0.035, v]} anchor="end" style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
              {num(v, 1)}
            </PlotText>
          </g>
        ))}
        {/* β̂₁ y β̂₂ coinciden cuando β* = (1, 1, 0): β̂₁ ancho y translúcido debajo, β̂₂ discontinuo encima */}
        <Curve points={curves[0]} color={COLORS[0]} width={5} opacity={0.55} />
        <Curve points={curves[1]} color={COLORS[1]} width={2.25} dashed />
        <Curve points={curves[2]} color={COLORS[2]} width={2.75} />
        <XTicks ticks={ticks} y={yr[0] - 0.16} />
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? '$\\hat\\beta_1$ (true 1)' : '$\\hat\\beta_1$ (verdadero 1)', color: COLORS[0], kind: 'line' },
            { label: `$\\hat\\beta_2$ (${en ? 'true' : 'verdadero'} ${s2 > 0 ? '1' : '−1'})`, color: COLORS[1], kind: 'line' },
            { label: en ? '$\\hat\\beta_3$ (true 0)' : '$\\hat\\beta_3$ (verdadero 0)', color: COLORS[2], kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
