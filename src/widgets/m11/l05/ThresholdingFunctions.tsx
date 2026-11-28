import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, PointMark, Draggable, Segment, Slider, Readout, Legend, Callout, RichText, useNarrow, num, type Vec2 } from '@/widgets/kit';
import { soft, riskHard, riskSoft, riskRidge } from './lib';
import { PlotText, PanelTitle, TwoPanels, Cell } from './ui';

/*
  Interactivo 3 de m11-l05: hard, soft y ridge en el caso ortonormal.
  Pregunta: ¿qué le hace cada penalización a un coeficiente de mínimos cuadrados z, y cuánto le cuesta en error?
  Modelo explícito: con XᵀX/n = I, cada coeficiente se estima por separado a partir de z = β̂_MCO,j:
    mejor subconjunto (penalización λ²/2·‖β‖₀): z·1{|z| > λ};  lasso (λ‖β‖₁): S(z, λ);  ridge (λ/2·‖β‖²): z/(1 + λ).
  Panel derecho: riesgo cuadrático E[(δ(Z) − θ)²] con Z ~ N(θ, 1) (ruido unitario), en forma cerrada (lib.ts).
  Mínimos cuadrados tiene riesgo 1 para todo θ.
*/

const C_HARD = 'var(--viz-8)';
const C_SOFT = 'var(--viz-1)';
const C_RIDGE = 'var(--viz-3)';
const INIT_LAM = 1;
const INIT_Z = 2.5;

export default function ThresholdingFunctions({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [lam, setLam] = useState(INIT_LAM);
  const [z, setZ] = useState(INIT_Z);
  const narrow = useNarrow();

  const hard = (u: number) => (Math.abs(u) > lam ? u : 0);
  const sft = (u: number) => soft(u, lam);
  const rdg = (u: number) => u / (1 + lam);

  const TH = 5;
  const stats = useMemo(() => {
    let maxH = 0;
    let argH = 0;
    for (let k = 0; k <= 1000; k++) {
      const th = (TH * k) / 1000;
      const r = riskHard(th, lam);
      if (r > maxH) {
        maxH = r;
        argH = th;
      }
    }
    return { maxH, argH, soft0: riskSoft(0, lam), hard0: riskHard(0, lam), ridge0: riskRidge(0, lam), softInf: 1 + lam * lam };
  }, [lam]);
  const yMax = Math.max(2.2, Math.min(4, stats.maxH * 1.15, (1 + lam * lam) * 1.15));

  const reset = () => {
    setLam(INIT_LAM);
    setZ(INIT_Z);
  };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Move $\\lambda$ and drag $z = \\hat\\beta_{\\text{MCO}}$ along the axis. At right, mean squared error of each rule versus true coefficient $\\theta$." : "Mueve $\\lambda$ y arrastra $z = \\hat\\beta_{\\text{MCO}}$ por el eje. A la derecha, el error cuadrático medio de cada regla según el coeficiente verdadero $\\theta$."}
      controls={
        <>
          <Slider label="$\lambda$" value={lam} min={0} max={3} step={0.05} onChange={setLam} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label="$z = \hat\beta_{\text{MCO}}$" value={num(z, 2)} />
          <Readout label={en ? "Best subset (hard)" : "Mejor subconjunto (hard)"} value={num(hard(z), 3)} color={C_HARD} />
          <Readout label="Lasso (soft)" value={num(sft(z), 3)} color={C_SOFT} />
          <Readout label="Ridge" value={num(rdg(z), 3)} color={C_RIDGE} />
          <Readout label={en ? "Hard risk at $\\theta = 0$" : "Riesgo de hard en $\\theta = 0$"} value={num(stats.hard0, 3)} color={C_HARD} />
          <Readout label={en ? "Soft risk at $\\theta = 0$" : "Riesgo de soft en $\\theta = 0$"} value={num(stats.soft0, 3)} color={C_SOFT} />
          <Readout label={en ? "Ridge risk at $\\theta = 0$" : "Riesgo de ridge en $\\theta = 0$"} value={num(stats.ridge0, 3)} color={C_RIDGE} />
          <Readout label={en ? "Maximum hard risk (at $\\theta$)" : "Riesgo máximo de hard (en $\\theta$)"} value={`${num(stats.maxH, 3)} (${num(stats.argH, 2)})`} color={C_HARD} />
          <Readout label={en ? "Soft risk as $\\theta \\to \\infty$" : "Riesgo de soft cuando $\\theta \\to \\infty$"} value={num(stats.softInf, 3)} color={C_SOFT} />
          <Callout tone="info">
            <RichText text={en ? `For large coefficients, hard has no bias, soft always subtracts $\\lambda = ${num(lam, 2)}$ and ridge subtracts a fraction $\\lambda/(1+\\lambda) = ${num(lam / (1 + lam), 2)}$ of the value: its error grows without bound with $\\theta$.` : `Para coeficientes grandes, hard no tiene sesgo, soft resta siempre $\\lambda = ${num(lam, 2)}$ y ridge resta una fracción $\\lambda/(1+\\lambda) = ${num(lam / (1 + lam), 2)}$ del valor: su error crece sin límite con $\\theta$.`} />
          </Callout>
        </>
      }
    >
      <TwoPanels narrow={narrow}>
        <Cell>
          <PanelTitle text={en ? "Estimate versus $z = \\hat\\beta_{\\text{MCO}}$ (orthonormal design)" : "Estimación frente a $z = \\hat\\beta_{\\text{MCO}}$ (diseño ortonormal)"} />
          <Plot x={[-4, 4]} y={[-4, 4]} height={narrow ? 300 : 330} grid="major" xStep={1} yStep={1} ticks ariaLabel={en ? "Hard thresholding, soft thresholding and ridge functions" : "Funciones de umbral duro, suave y de ridge"}>
            <FunctionGraph f={(u) => u} color="var(--ink-3)" width={1} dashed />
            <Segment from={[-lam, -4]} to={[-lam, 4]} color="var(--ink-3)" width={1} dashed opacity={0.6} />
            <Segment from={[lam, -4]} to={[lam, 4]} color="var(--ink-3)" width={1} dashed opacity={0.6} />
            <FunctionGraph f={rdg} color={C_RIDGE} width={2.25} />
            <FunctionGraph f={(u) => u} domain={[-4, -lam - 1e-9]} color={C_HARD} width={2.25} />
            <FunctionGraph f={() => 0} domain={[-lam, lam]} color={C_HARD} width={2.25} />
            <FunctionGraph f={(u) => u} domain={[lam + 1e-9, 4]} color={C_HARD} width={2.25} />
            <FunctionGraph f={sft} color={C_SOFT} width={2.25} />
            <Segment from={[z, 0]} to={[z, hard(z)]} color="var(--ink-3)" width={1} opacity={0.7} />
            <PointMark at={[z, hard(z)]} color={C_HARD} r={4.5} />
            <PointMark at={[z, sft(z)]} color={C_SOFT} r={4.5} />
            <PointMark at={[z, rdg(z)]} color={C_RIDGE} r={4.5} />
            <PlotText at={[3.3, 3.6]} anchor="end" style={{ fontWeight: 400 }}>
              {en ? 'identity (OLS)' : 'identidad (MCO)'}
            </PlotText>
            <Draggable value={[z, 0] as Vec2} onChange={(p) => setZ(Math.max(-3.9, Math.min(3.9, p[0])))} constrain={(p) => [p[0], 0]} color="var(--ink-2)" r={6} label="z" labelOffset={[8, 16]} name={en ? "least-squares coefficient" : "coeficiente de mínimos cuadrados"} />
          </Plot>
        </Cell>
        <Cell>
          <PanelTitle text={en ? "Risk $\\E[(\\hat\\beta - \\theta)^2]$ with $\\hat\\beta_{\\text{MCO}} \\sim \\Normal(\\theta, 1)$" : "Riesgo $\\E[(\\hat\\beta - \\theta)^2]$ con $\\hat\\beta_{\\text{MCO}} \\sim \\Normal(\\theta, 1)$"} />
          <Plot x={[0, TH]} y={[0, yMax]} equal={false} height={narrow ? 240 : 330} grid="major" xStep={1} yStep={0.5} ticks margin={{ left: 30, bottom: 22 }} ariaLabel={en ? "Squared risk of the three rules versus true coefficient" : "Riesgo cuadrático de las tres reglas en función del coeficiente verdadero"}>
            <Segment from={[0, 1]} to={[TH, 1]} color="var(--ink-3)" width={1.25} dashed />
            <FunctionGraph f={(th) => riskRidge(th, lam)} color={C_RIDGE} width={2.25} />
            <FunctionGraph f={(th) => riskHard(th, lam)} color={C_HARD} width={2.25} />
            <FunctionGraph f={(th) => riskSoft(th, lam)} color={C_SOFT} width={2.25} />
            <PlotText at={[TH - 0.1, 1]} anchor="end" offset={[0, -9]} style={{ fontWeight: 400 }}>
              {en ? 'OLS' : 'MCO'}
            </PlotText>
            <PlotText at={[TH - 0.1, 0.12]} anchor="end" style={{ fontWeight: 400 }}>
              θ
            </PlotText>
          </Plot>
        </Cell>
      </TwoPanels>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'best subset (hard threshold)' : 'mejor subconjunto (umbral duro)', color: C_HARD, kind: 'line' },
            { label: en ? 'lasso (soft threshold)' : 'lasso (umbral suave)', color: C_SOFT, kind: 'line' },
            { label: en ? 'ridge (proportional shrinkage)' : 'ridge (encogimiento proporcional)', color: C_RIDGE, kind: 'line' },
            { label: en ? 'least squares' : 'mínimos cuadrados', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
