import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend, ControlGroup, useWidth, r2, num } from '@/widgets/kit';
import { skiCost, skiOpt, predBuyDay, worstRatioWithError, pskBound } from './lib';

/*
  Interactivo 2 de m08-l33: consistencia frente a robustez en el alquiler de esquís con predicciones.
  Pregunta: ¿cuánto hay que confiar en una predicción de la duración de la temporada?
  El lector fija la confianza λ y una instancia concreta (duración real D y predicción y). Arriba, el peor cociente
  ALG/OPT que puede forzar un adversario cuando el error de la predicción es como mucho η, calculado exactamente
  recorriendo todas las duraciones; con λ pequeño la curva empieza cerca de 1 y sube hasta 1 + 1/λ; con λ = 1 es
  plana; seguir la predicción a ciegas no tiene techo. Abajo, el plano consistencia-robustez con la frontera
  (1 + λ, 1 + 1/λ), que ningún algoritmo determinista puede cruzar. B = 100 (alquilar cuesta 1 al día).
*/

const B = 100;
const C_ALG = 'var(--viz-1)';
const C_BLIND = 'var(--viz-8)';
const C_CLASSIC = 'var(--ink-2)';
const C_INST = 'var(--viz-5)';
const C_FRONT = 'var(--viz-3)';
const ETAS = Array.from({ length: 81 }, (_, i) => (i / 80) * 2 * B);
const Y_MAX = 6;
const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' as const };

export default function PredictionsTradeoff({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [lam, setLam] = useState(0.3);
  const [D, setD] = useState(60);
  const [y, setY] = useState(150);
  const [ref, W] = useWidth<HTMLDivElement>(600, 280);

  const curve = useMemo(() => ETAS.map((e) => worstRatioWithError(e, lam, B)), [lam]);
  const blind = useMemo(() => ETAS.map((e) => worstRatioWithError(e, 1, B, true)), []);
  const classic = 2 - 1 / B;
  const consist = curve[0];
  const robust = worstRatioWithError(10 * B, lam, B);

  const k = predBuyDay(y, B, lam);
  const alg = skiCost(k, D, B);
  const opt = skiOpt(D, B);
  const eta = Math.abs(y - D);
  const ratio = alg / opt;
  const bound = pskBound(eta, lam, opt);

  // ---------- geometría ----------
  const mL = 34;
  const mR = 12;
  const iw = W - mL - mR;
  const h1 = W < 420 ? 170 : 220;
  const top1 = 20;
  const xs = (e: number) => mL + (e / (2 * B)) * iw;
  const ys = (r: number) => top1 + h1 - ((Math.min(r, Y_MAX) - 1) / (Y_MAX - 1)) * h1;
  const top2 = top1 + h1 + 52;
  const h2 = W < 420 ? 150 : 170;
  const w2 = Math.min(iw, 360);
  const left2 = mL;
  const cx = (c: number) => left2 + ((c - 1) / 1.1) * w2;
  const ry = (r: number) => top2 + h2 - ((Math.min(r, 11) - 1) / 10) * h2;
  const H = top2 + h2 + 30;

  const pathOf = (pts: [number, number][]) => pts.map(([a, b], i) => `${i ? 'L' : 'M'} ${r2(a)} ${r2(b)}`).join(' ');
  const lams = Array.from({ length: 60 }, (_, i) => 0.09 + (0.91 * i) / 59);
  const frontier = lams.map((l) => [cx(1 + l), ry(1 + 1 / l)] as [number, number]);

  const status = (() => {
    if (lam >= 0.999) return { tone: 'info' as const, text: en ? `With $\\lambda = 1$ both purchase days equal $B$: the prediction is ignored and you get $2 - 1/B$ regardless.` : `Con $\\lambda = 1$ los dos días de compra coinciden con $B$: ignoras la predicción y obtienes $2 - 1/B$ pase lo que pase.` };
    if (eta === 0) return { tone: 'good' as const, text: en ? `Exact prediction: the ratio is ${num(ratio, 3)}, within the consistency bound $1 + \\lambda = ${num(1 + lam, 2)}$.` : `Predicción exacta: el cociente es ${num(ratio, 3)}, dentro de la consistencia $1 + \\lambda = ${num(1 + lam, 2)}$.` };
    if (ratio > classic) return { tone: 'warn' as const, text: en ? `The prediction misses by ${eta} days and you pay ${num(ratio, 2)} times the optimum, more than the guarantee without prediction (${num(classic, 2)}). Still, the ratio stays within robustness $1 + 1/\\lambda = ${num(1 + 1 / lam, 2)}$.` : `La predicción falla por ${eta} días y pagas ${num(ratio, 2)} veces el óptimo, más que la garantía del algoritmo sin predicción (${num(classic, 2)}). Aun así no pasas de la robustez $1 + 1/\\lambda = ${num(1 + 1 / lam, 2)}$.` };
    return { tone: 'good' as const, text: en ? `With an error of ${eta} days the ratio is ${num(ratio, 2)}: the bound $\\min\\{(1 + \\lambda)/\\lambda,\\ 1 + \\lambda + \\eta/((1 - \\lambda)\\mathrm{OPT})\\}$ is ${num(bound, 2)}.` : `Con un error de ${eta} días el cociente es ${num(ratio, 2)}: la cota $\\min\\{(1 + \\lambda)/\\lambda,\\ 1 + \\lambda + \\eta/((1 - \\lambda)\\mathrm{OPT})\\}$ vale ${num(bound, 2)}.` };
  })();

  return (
    <Widget
      onReset={() => {
        setLam(0.3);
        setD(60);
        setY(150);
      }}
      hint={en ? "Lower $\\lambda$ and watch the blue curve start lower but end higher. Then move the instance prediction $y$ to either side of $B = 100$." : "Baja $\\lambda$ y mira cómo la curva azul empieza más abajo pero termina más arriba. Después mueve la predicción $y$ de la instancia a ambos lados de $B = 100$."}
      controls={
        <>
          <Slider label={en ? "Trust $\\lambda$" : "Confianza $\\lambda$"} value={lam} min={0.05} max={1} step={0.05} onChange={setLam} format={(v) => num(v, 2)} color={C_ALG} />
          <ControlGroup title={en ? "One instance" : "Una instancia"}>
            <Slider label={en ? "Actual duration $D$" : "Duración real $D$"} value={D} min={1} max={300} step={1} onChange={setD} format={(v) => `${v} ${en ? 'days' : 'días'}`} color={C_INST} />
            <Slider label={en ? "Prediction $y$" : "Predicción $y$"} value={y} min={1} max={300} step={1} onChange={setY} format={(v) => `${v} ${en ? 'days' : 'días'}`} color={C_INST} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Purchase day" : "Día de compra"} value={k > 300 ? `${k} (${en ? 'not reached' : 'no llega'})` : String(k)} />
          <Readout label="ALG / OPT" value={`${alg} / ${opt} = ${num(ratio, 3)}`} color={C_INST} emphasis />
          <Readout label="Error $\eta = \abs{y - D}$" value={String(eta)} />
          <Readout label={en ? "Theoretical bound" : "Cota de la teoría"} value={num(bound, 3)} />
          <Readout label={en ? "Measured consistency" : "Consistencia medida"} value={num(consist, 3)} color={C_ALG} />
          <Readout label={en ? "Measured robustness" : "Robustez medida"} value={num(robust, 3)} color={C_ALG} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? "Worst competitive ratio versus prediction error and consistency-robustness frontier" : "Peor cociente competitivo frente al error de la predicción y frontera de consistencia y robustez"} style={{ display: 'block', maxWidth: '100%' }}>
          {/* ---- panel 1: peor cociente frente al error ---- */}
          <text x={mL} y={12} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {en ? 'Worst ALG/OPT with prediction error ≤ η' : 'Peor ALG/OPT con error de predicción ≤ η'}
          </text>
          {[1, 2, 3, 4, 5, 6].map((v) => (
            <g key={v}>
              <line x1={mL} x2={W - mR} y1={r2(ys(v))} y2={r2(ys(v))} stroke="var(--viz-grid)" />
              <text x={mL - 5} y={r2(ys(v) + 3.5)} textAnchor="end" style={txt}>
                {v === 6 ? '≥ 6' : v}
              </text>
            </g>
          ))}
          {[0, 0.5, 1, 1.5, 2].map((f) => (
            <text key={f} x={r2(xs(f * B))} y={r2(top1 + h1 + 14)} textAnchor="middle" style={txt}>
              {f === 0 ? '0' : f === 1 ? 'B' : `${f}B`}
            </text>
          ))}
          <text x={r2(W - mR)} y={r2(top1 + h1 + 28)} textAnchor="end" style={txt}>
            {en ? 'maximum error η' : 'error máximo η'}
          </text>
          {lam < 1 && (
            <>
              <line x1={mL} x2={W - mR} y1={r2(ys(1 + lam))} y2={r2(ys(1 + lam))} stroke={C_ALG} strokeDasharray="2 3" opacity={0.7} />
              <line x1={mL} x2={W - mR} y1={r2(ys(1 + 1 / lam))} y2={r2(ys(1 + 1 / lam))} stroke={C_ALG} strokeDasharray="2 3" opacity={0.7} />
              <text x={r2(W - mR - 2)} y={r2(ys(1 + lam) - 4)} textAnchor="end" style={{ ...txt, fill: C_ALG }}>
                1 + λ
              </text>
              {1 + 1 / lam <= Y_MAX && (
                <text x={r2(W - mR - 2)} y={r2(ys(1 + 1 / lam) - 4)} textAnchor="end" style={{ ...txt, fill: C_ALG }}>
                  1 + 1/λ
                </text>
              )}
            </>
          )}
          <line x1={mL} x2={W - mR} y1={r2(ys(classic))} y2={r2(ys(classic))} stroke={C_CLASSIC} strokeWidth={1.6} strokeDasharray="6 4" />
          <path d={pathOf(ETAS.map((e, i) => [xs(e), ys(blind[i])]))} fill="none" stroke={C_BLIND} strokeWidth={2} />
          <path d={pathOf(ETAS.map((e, i) => [xs(e), ys(curve[i])]))} fill="none" stroke={C_ALG} strokeWidth={2.6} strokeLinejoin="round" />
          {eta <= 2 * B && <circle cx={r2(xs(eta))} cy={r2(ys(ratio))} r={5.5} fill={C_INST} stroke="var(--viz-surface)" strokeWidth={1.5} />}

          {/* ---- panel 2: frontera consistencia-robustez ---- */}
          <text x={left2} y={r2(top2 - 10)} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {en ? 'Consistency versus robustness' : 'Consistencia frente a robustez'}
          </text>
          {[1, 3, 5, 7, 9, 11].map((v) => (
            <g key={v}>
              <line x1={left2} x2={r2(left2 + w2)} y1={r2(ry(v))} y2={r2(ry(v))} stroke="var(--viz-grid)" />
              <text x={left2 - 5} y={r2(ry(v) + 3.5)} textAnchor="end" style={txt}>
                {v}
              </text>
            </g>
          ))}
          {[1, 1.25, 1.5, 1.75, 2].map((v) => (
            <text key={v} x={r2(cx(v))} y={r2(top2 + h2 + 14)} textAnchor="middle" style={txt}>
              {v}
            </text>
          ))}
          <path d={`${pathOf([[cx(1), ry(11)], ...frontier])} L ${r2(cx(2))} ${r2(ry(1))} L ${r2(cx(1))} ${r2(ry(1))} Z`} fill="var(--ink-3)" opacity={0.12} />
          <text x={r2(cx(1.04))} y={r2(ry(1.6))} style={{ ...txt, fill: 'var(--ink-2)' }}>
            {en ? 'impossible for deterministic algorithms' : 'imposible para deterministas'}
          </text>
          <path d={pathOf(frontier)} fill="none" stroke={C_FRONT} strokeWidth={2.2} />
          <circle cx={r2(cx(2))} cy={r2(ry(2))} r={4.5} fill={C_CLASSIC} />
          <circle cx={r2(cx(Math.min(2.1, consist)))} cy={r2(ry(robust))} r={6} fill={C_ALG} stroke="var(--viz-surface)" strokeWidth={1.5} />
          <text x={r2(cx(Math.min(2.1, consist)) + 9)} y={r2(ry(robust) - 6)} style={{ ...txt, fill: C_ALG, fontWeight: 600 }}>
            λ = {num(lam, 2)}
          </text>
          <text x={r2(left2 + w2)} y={r2(top2 + h2 + 28)} textAnchor="end" style={txt}>
            {en ? 'consistency (ratio at η = 0)' : 'consistencia (cociente con η = 0)'}
          </text>
        </svg>
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: en ? 'with prediction and trust $\\lambda$' : 'con predicción y confianza $\\lambda$', color: C_ALG, kind: 'line' },
              { label: en ? 'follow prediction blindly' : 'seguir la predicción a ciegas', color: C_BLIND, kind: 'line' },
              { label: en ? 'without prediction: $2 - 1/B$' : 'sin predicción: $2 - 1/B$', color: C_CLASSIC, kind: 'dash' },
              { label: en ? 'your instance' : 'tu instancia', color: C_INST, kind: 'dot' },
              { label: en ? 'frontier $(1 + \\lambda,\\ 1 + 1/\\lambda)$' : 'frontera $(1 + \\lambda,\\ 1 + 1/\\lambda)$', color: C_FRONT, kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
