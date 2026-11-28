import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Polygon,
  InfiniteLine,
  Segment,
  Curve,
  PointMark,
  Label,
  Segmented,
  Slider,
  Readout,
  Callout,
  Legend,
  RichText,
  useNarrow,
} from '@/widgets/kit';
import { LP, solveLp, priceCurve, regimeAt, nf } from './lib';

/*
  Interactivo 3 de m06-l06: precios sombra.
  Pregunta: ¿cuánto vale una unidad más de un recurso, y hasta dónde?
  LP de producción: max 5x + 4y con 6x + 4y ≤ b₁ (materia prima) y x + 2y ≤ b₂ (horas de máquina). El lector
  desliza la disponibilidad de un recurso: el beneficio óptimo p*(b) es una poligonal cóncava cuya pendiente es el
  multiplicador λ*. La pendiente salta cuando cambia el conjunto de restricciones activas (cambio de base).
*/

const B0 = LP.b0;

export default function ShadowPriceSlider({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [b1, setB1] = useState(B0[0]);
  const [b2, setB2] = useState(B0[1]);
  const [idx, setIdx] = useState<'0' | '1'>('0');
  const narrow = useNarrow();

  const i = Number(idx) as 0 | 1;
  const b: [number, number] = [b1, b2];
  const cur = b[i];
  const other = b[1 - i];
  const sol = solveLp(b);
  const curve = useMemo(() => priceCurve(i, other), [i, other]);
  const reg = regimeAt(curve, cur);

  const h = 1e-4;
  const mk = (v: number): [number, number] => (i === 0 ? [v, other] : [other, v]);
  const sL = (sol.obj - solveLp(mk(Math.max(0, cur - h))).obj) / (cur - Math.max(0, cur - h) || 1);
  const sR = (solveLp(mk(cur + h)).obj - sol.obj) / h;
  const kink = Math.abs(sL - sR) > 1e-6;
  const lam = sol.lam[i];

  const pMax = Math.max(...curve.p) * 1.12 + 1;
  const bMax = LP.bMax[i];
  const pts = curve.grid.map((g, k): [number, number] => [g, curve.p[k]]);
  const regPts = pts.filter(([g]) => g >= reg.lo - 1e-9 && g <= reg.hi + 1e-9);

  const lineDir = (a: [number, number]): [number, number] => [a[1], -a[0]];
  const arrowScale = 0.32;

  const reset = () => {
    setB1(B0[0]);
    setB2(B0[1]);
    setIdx('0');
  };

  return (
    <Widget
      onReset={reset}
      hint={en ? String.raw`Adjust resource availability: optimal profit rises with slope $\lambda^\star$ while the active constraints remain unchanged. Cross a basis change and the slope jumps.` : String.raw`Desliza la disponibilidad del recurso: el beneficio óptimo crece con pendiente $\lambda^\star$ mientras el conjunto de restricciones activas no cambie. Cruza un cambio de base y la pendiente salta.`}
      controls={
        <>
          <Segmented
            label={en ? 'Resource shown in curve' : 'Recurso cuya curva se dibuja'}
            value={idx}
            options={[
              { value: '0', label: en ? 'Raw material' : 'Materia prima' },
              { value: '1', label: en ? 'Machine hours' : 'Horas de máquina' },
            ]}
            onChange={setIdx}
          />
          <Slider label={en ? 'Raw material $b_1$' : 'Materia prima $b_1$'} value={b1} min={0} max={LP.bMax[0]} step={0.25} onChange={setB1} color="var(--viz-2)" />
          <Slider label={en ? 'Machine hours $b_2$' : 'Horas de máquina $b_2$'} value={b2} min={0} max={LP.bMax[1]} step={0.25} onChange={setB2} color="var(--viz-3)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'optimal production $(x, y)$' : 'producción óptima $(x, y)$'} value={`(${nf(sol.x[0], 2)}, ${nf(sol.x[1], 2)})`} />
          <Readout label={en ? String.raw`optimal profit $p^\star$` : String.raw`beneficio óptimo $p^\star$`} value={nf(sol.obj, 2)} emphasis />
          <Readout label={en ? String.raw`shadow price $\lambda_1$ (raw material)` : String.raw`precio sombra $\lambda_1$ (materia prima)`} value={nf(sol.lam[0], 2)} color="var(--viz-2)" emphasis={i === 0} />
          <Readout label={en ? String.raw`shadow price $\lambda_2$ (machine hours)` : String.raw`precio sombra $\lambda_2$ (horas de máquina)`} value={nf(sol.lam[1], 2)} color="var(--viz-3)" emphasis={i === 1} />
          <Readout label={en ? String.raw`$b_1\lambda_1 + b_2\lambda_2$ (dual objective)` : String.raw`$b_1\lambda_1 + b_2\lambda_2$ (objetivo dual)`} value={nf(b1 * sol.lam[0] + b2 * sol.lam[1], 2)} />
          <Readout label={en ? String.raw`linear segment of $p^\star$` : String.raw`tramo lineal de $p^\star$`} value={`[${nf(reg.lo, 1)}, ${nf(reg.hi, 1)}]`} />
          {kink ? (
            <Callout tone="warn">
              <RichText text={en ? `Basis change at $b = ${nf(cur, 2)}$: the derivative does not exist. Slope $${nf(sL, 2).replace('−', '-')}$ on the left and $${nf(sR, 2).replace('−', '-')}$ on the right; any $\\lambda$ between them is dual optimal.` : `Cambio de base en $b = ${nf(cur, 2)}$: la derivada no existe. Pendiente $${nf(sL, 2).replace('−', '-')}$ a la izquierda y $${nf(sR, 2).replace('−', '-')}$ a la derecha; cualquier $\\lambda$ entre ambas es dual óptimo.`} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText
                text={
                  lam > 1e-9
                    ? en ? `One more unit of ${i === 0 ? 'raw material' : 'machine hours'} is worth $${nf(lam, 2).replace('−', '-')}$ in profit, only up to $b = ${nf(reg.hi, 1)}$ (or down to $${nf(reg.lo, 1)}$ if reduced). Outside this interval the price changes.` : `Una unidad más de ${LP.resources[i]} vale $${nf(lam, 2).replace('−', '-')}$ de beneficio, y eso solo hasta $b = ${nf(reg.hi, 1)}$ (o hasta $${nf(reg.lo, 1)}$ si se reduce). Fuera de ese tramo el precio es otro.`
                    : en ? `There is excess ${i === 0 ? 'raw material' : 'machine capacity'}: the shadow price is $0$ and one more unit adds nothing.` : `Sobra ${LP.resources[i]}: el precio sombra es $0$ y una unidad más no aporta nada.`
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-0.5, 9]} y={[-0.4, 7.6]} height={narrow ? 250 : 340} grid={false} xLabel={en ? 'product A (x)' : 'producto A (x)'} yLabel={en ? 'product B (y)' : 'producto B (y)'} margin={{ left: 34, bottom: 30, top: 8, right: 10 }} ariaLabel={en ? 'Feasible production region, constraints and optimum' : 'Región factible de producción, restricciones y óptimo'}>
        <Polygon points={sol.polygon} fill="var(--viz-1)" fillOpacity={0.13} />
        <InfiniteLine point={[0, b1 / 4]} direction={lineDir(LP.A[0])} color="var(--viz-2)" width={2.25} />
        <InfiniteLine point={[0, b2 / 2]} direction={lineDir(LP.A[1])} color="var(--viz-3)" width={2.25} />
        <InfiniteLine point={sol.x} direction={lineDir(LP.c)} color="var(--ink-2)" width={1.5} dashed />
        <Arrow from={sol.x} to={[sol.x[0] + arrowScale * LP.A[0][0], sol.x[1] + arrowScale * LP.A[0][1]]} color="var(--viz-2)" width={2} label="a_1" labelOffset={[6, 8]} />
        <Arrow from={sol.x} to={[sol.x[0] + arrowScale * LP.A[1][0], sol.x[1] + arrowScale * LP.A[1][1]]} color="var(--viz-3)" width={2} label="a_2" labelOffset={[6, -10]} />
        <Arrow from={sol.x} to={[sol.x[0] + arrowScale * LP.c[0], sol.x[1] + arrowScale * LP.c[1]]} color="var(--viz-5)" width={3} label="c" labelOffset={[6, -6]} />
        <PointMark at={sol.x} color="var(--ink)" r={6.5} />
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: '$6x + 4y \\le b_1$', color: 'var(--viz-2)', kind: 'line' },
            { label: '$x + 2y \\le b_2$', color: 'var(--viz-3)', kind: 'line' },
            { label: en ? 'profit level curve' : 'curva de nivel del beneficio', color: 'var(--ink-2)', kind: 'dash' },
            { label: '$\\vb{c} = \\lambda_1\\vb{a}_1 + \\lambda_2\\vb{a}_2$', color: 'var(--viz-5)', kind: 'arrow' },
          ]}
        />
      </div>
      <div style={{ fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.25rem' }}>
        <RichText text={en ? `Optimal profit $p^\\star$ versus ${i === 0 ? '$b_1$' : '$b_2$'} (the other availability is fixed)` : `Beneficio óptimo $p^\\star$ en función de ${i === 0 ? '$b_1$' : '$b_2$'} (la otra disponibilidad queda fija)`} />
      </div>
      <Plot x={[0, bMax]} y={[0, pMax]} equal={false} height={narrow ? 190 : 210} grid={false} xLabel={i === 0 ? 'b₁' : 'b₂'} margin={{ left: 34, bottom: 28, top: 8, right: 10 }} ariaLabel={en ? 'Optimal value versus resource availability' : 'Valor óptimo en función de la disponibilidad del recurso'}>
        <Curve points={pts} color="var(--ink)" width={2.25} />
        <Curve points={regPts} color={i === 0 ? 'var(--viz-2)' : 'var(--viz-3)'} width={5} />
        {curve.breaks.map((g) => (
          <PointMark key={g} at={[g, curve.p[Math.round(g / 0.25)]]} color="var(--ink-3)" r={4} hollow />
        ))}
        {!kink && lam > 1e-9 && (
          <InfiniteLine point={[cur, sol.obj]} direction={[1, lam]} color="var(--viz-5)" width={1.5} dashed />
        )}
        <Segment from={[cur, 0]} to={[cur, sol.obj]} color="var(--ink-3)" width={1} dashed />
        <PointMark at={[cur, sol.obj]} color="var(--ink)" r={6} />
      </Plot>
    </Widget>
  );
}
