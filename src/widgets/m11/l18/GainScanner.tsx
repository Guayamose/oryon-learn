import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { useNarrow, useWidth, num, Frame, SvgText, scaleOf, linearTicks, panelTitle, pathOf, sigmoid, logit, splitGain, firstOrderGain } from './lib';

/*
  Interactivo 2 de m11-l18: barrido de ganancia de segundo orden.
  Pregunta: ¿qué corte elige la ganancia de XGBoost y en qué se diferencia del criterio de primer orden?
  Modelo explícito (descrito en el texto): 40 puntos en x = 0.125, 0.375, ..., 9.875 con etiquetas fijas: en x < 4,
  tres unos de dieciséis; en 4 ≤ x < 7, unos y ceros alternos; en x ≥ 7, diez unos de doce. Pérdida logística.
  Estado del modelo: «inicio» (margen 0, p = 0.5 para todos) o «confiado» (el modelo anterior predice p = 0.05 en
  x < 4 y p = 0.5 en el resto). Con g_i = p_i − y_i y h_i = p_i(1 − p_i), el barrido acumula G_L y H_L y calcula
  la ganancia ½[G_L²/(H_L+λ) + G_R²/(H_R+λ) − G²/(H+λ)] en cada umbral; se compara con la reducción de la suma de
  cuadrados de los pseudo-residuos (primer orden), reescalada a la misma altura máxima. γ dibuja el listón y
  min_child_weight anula los umbrales con H_L o H_R por debajo.
*/

const N = 40;
const XS = Array.from({ length: N }, (_, i) => (i + 0.5) / 4);
const YS = XS.map((_, i) => {
  if (i < 16) return [3, 9, 13].includes(i) ? 1 : 0;
  if (i < 28) return i % 2 === 0 ? 1 : 0;
  return i === 30 || i === 35 ? 0 : 1;
});
const THR = Array.from({ length: N - 1 }, (_, k) => (XS[k] + XS[k + 1]) / 2);

type State = 'conf' | 'start';
const margin0 = (s: State, x: number) => (s === 'conf' && x < 4 ? logit(0.05) : 0);

export default function GainScanner({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, wpx] = useWidth<HTMLDivElement>(640, 260);
  const [st, setSt] = useState<State>('conf');
  const [lam, setLam] = useState(1);
  const [gamma, setGamma] = useState(0);
  const [mcw, setMcw] = useState(0);

  const data = useMemo(() => {
    const p = XS.map((x) => sigmoid(margin0(st, x)));
    const g = p.map((pi, i) => pi - YS[i]);
    const h = p.map((pi) => pi * (1 - pi));
    const G = g.reduce((a, b) => a + b, 0);
    const H = h.reduce((a, b) => a + b, 0);
    const GL: number[] = [];
    const HL: number[] = [];
    let ag = 0;
    let ah = 0;
    for (let k = 0; k < N - 1; k++) {
      ag += g[k];
      ah += h[k];
      GL.push(ag);
      HL.push(ah);
    }
    const gain2 = GL.map((gl, k) => splitGain(gl, HL[k], G - gl, H - HL[k], lam));
    const gain1 = GL.map((gl, k) => firstOrderGain(gl, k + 1, G - gl, N - k - 1));
    const valid = HL.map((hl) => hl >= mcw && H - hl >= mcw);
    let b2 = -1;
    let b1 = 0;
    for (let k = 0; k < N - 1; k++) {
      if (valid[k] && (b2 < 0 || gain2[k] > gain2[b2] + 1e-12)) b2 = k;
      if (gain1[k] > gain1[b1] + 1e-12) b1 = k;
    }
    return { p, g, h, G, H, GL, HL, gain2, gain1, valid, b2, b1 };
  }, [st, lam, mcw]);

  const stepper = useStepper(N - 1, { interval: 260 });
  const { step, setStep } = stepper;
  // estado inicial: el cursor sobre el mejor corte de segundo orden
  useEffect(() => {
    if (data.b2 >= 0) setStep(data.b2);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const k = Math.min(step, N - 2);
  const GLk = data.GL[k];
  const HLk = data.HL[k];
  const GRk = data.G - GLk;
  const HRk = data.H - HLk;
  const gk = data.gain2[k] - gamma;
  const best = data.b2 >= 0 ? data.gain2[data.b2] : -Infinity;
  const accepted = data.b2 >= 0 && best > gamma;

  // ---------- geometría ----------
  const W = Math.max(270, wpx);
  const mg = { l: 46, r: 12, t: 8, b: 32 };
  const bandA = { top: 18, bot: narrow ? 104 : 116 };
  const bandB = { top: bandA.bot + 26, bot: bandA.bot + (narrow ? 96 : 106) };
  const bandC = { top: bandB.bot + 30, bot: bandB.bot + (narrow ? 200 : 230) };
  const Htot = bandC.bot + mg.b;
  const sx = scaleOf(0, 10, mg.l, W - mg.r);
  const syP = scaleOf(0, 1, bandA.bot, bandA.top);
  const midB = (bandB.top + bandB.bot) / 2;
  const syB = scaleOf(-1, 1, bandB.bot, bandB.top);
  const gMax = Math.max(gamma * 1.15, ...data.gain2, 0.02);
  const gMin = Math.min(0, ...data.gain2);
  const cLo = gMin < 0 ? gMin - 0.06 * (gMax - gMin) : 0;
  const syC = scaleOf(cLo, gMax * 1.12, bandC.bot, bandC.top);
  const g1Max = Math.max(...data.gain1) || 1;
  const scale1 = Math.max(...data.gain2, 0.02) / g1Max;
  const xT = sx(THR[k]);

  const pathP = pathOf(
    XS.flatMap((x, i) => {
      const xa = i === 0 ? 0 : (XS[i - 1] + x) / 2;
      const xb = i === N - 1 ? 10 : (x + XS[i + 1]) / 2;
      return [
        [sx(xa), syP(data.p[i])],
        [sx(xb), syP(data.p[i])],
      ] as [number, number][];
    }),
  );
  const curve2 = pathOf(THR.map((t, j) => [sx(t), syC(data.gain2[j])] as [number, number]));
  const curve2Done = pathOf(THR.slice(0, k + 1).map((t, j) => [sx(t), syC(data.gain2[j])] as [number, number]));
  const curve1 = pathOf(THR.map((t, j) => [sx(t), syC(data.gain1[j] * scale1)] as [number, number]));

  const msg = (() => {
    if (data.b2 < 0) return (en ? 'No threshold leaves at least min_child_weight Hessian on each side: the node cannot be split.' : 'Ningún umbral deja al menos min_child_weight de hessiana a cada lado: el nodo no se puede partir.');
    const t2 = THR[data.b2];
    const t1 = THR[data.b1];
    const same = Math.abs(t2 - t1) < 1e-9;
    const head = !accepted ? (en ? `The best split gains ${num(best, 3)}, less than $\\gamma$: it is rejected and the node remains a leaf. ` : `El mejor corte gana ${num(best, 3)}, menos que $\\gamma$: se descarta y el nodo queda como hoja. `) : '';
    if (st === 'start' && same) return head + (en ? 'With $p_i = 0.5$ all Hessians are $0.25$: second-order gain is first-order gain with a different denominator, and they choose the same threshold.' : 'Con $p_i = 0.5$ todas las hessianas valen $0.25$: la ganancia de segundo orden es la de primer orden con otro denominador y eligen el mismo umbral.');
    if (same) return head + (en ? `Both criteria choose $x < ${num(t2, 2)}$.` : `Los dos criterios eligen $x < ${num(t2, 2)}$.`);
    return head + (en ? `Second order: $x < ${num(t2, 2)}$. First order: $x < ${num(t1, 2)}$. At $x < 4$ the model predicts $p = 0.05$: three ones there are large surprises on the logit scale despite modest probability residuals.` : `Segundo orden: $x < ${num(t2, 2)}$. Primer orden: $x < ${num(t1, 2)}$. En $x < 4$ el modelo predice $p = 0.05$: tres unos allí son sorpresas grandes en escala logit aunque sus residuos en probabilidad sean modestos.`);
  })();

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setSt('conf');
        setLam(1);
        setGamma(0);
        setMcw(0);
        stepper.setPlaying(false);
        setStep(16);
      }}
      hint={en ? "Play the sweep or drag the step. Compare the two model states and change $\\lambda$, $\\gamma$ and min_child_weight." : "Reproduce el barrido o arrastra el paso. Compara los dos estados del modelo y mueve $\\lambda$, $\\gamma$ y min_child_weight."}
      controls={
        <>
          <Segmented
            label={en ? "Model state" : "Estado del modelo"}
            value={st}
            onChange={setSt}
            options={[
              { value: 'conf', label: en ? 'Confident at $x < 4$' : 'Confiado en $x < 4$' },
              { value: 'start', label: en ? 'Start: $p = 0.5$' : 'Inicio: $p = 0.5$' },
            ]}
          />
          <Slider label="$\lambda$" value={lam} min={0} max={3} step={0.05} onChange={setLam} format={(v) => num(v, 2)} color="var(--viz-5)" />
          <Slider label={en ? "$\\gamma$ (paper scale)" : "$\\gamma$ (escala del artículo)"} value={gamma} min={0} max={3} step={0.01} onChange={setGamma} format={(v) => num(v, 2)} color="var(--viz-8)" />
          <Slider label="min_child_weight" value={mcw} min={0} max={3} step={0.05} onChange={setMcw} format={(v) => num(v, 2)} />
          <Player stepper={stepper} label={(s) => `${en ? 'threshold' : 'umbral'} x < ${num(THR[Math.min(s, N - 2)], 3)}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Left: $G_L$, $H_L$" : "Izquierda: $G_L$, $H_L$"} value={`${num(GLk, 3)},  ${num(HLk, 3)}`} />
          <Readout label={en ? "Right: $G_R$, $H_R$" : "Derecha: $G_R$, $H_R$"} value={`${num(GRk, 3)},  ${num(HRk, 3)}`} />
          <Readout label={en ? "Gain − γ at cursor" : "Ganancia − γ en el cursor"} value={data.valid[k] ? num(gk, 3) : (en ? 'invalid (min_child_weight)' : 'no válido (min_child_weight)')} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Best second-order split" : "Mejor corte de segundo orden"} value={data.b2 >= 0 ? `x < ${num(THR[data.b2], 3)}` : (en ? 'none' : 'ninguno')} color="var(--viz-5)" />
          <Readout label={en ? "Best first-order split" : "Mejor corte de primer orden"} value={`x < ${num(THR[data.b1], 3)}`} color="var(--viz-3)" />
          <Readout label={en ? "Split the node?" : "¿Se parte el nodo?"} value={accepted ? (en ? 'yes' : 'sí') : 'no'} />
          <Callout tone={accepted ? 'info' : 'warn'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={W} height={Htot} m={mg} sx={sx} sy={syC} xTicks={linearTicks(0, 10, narrow ? 5 : 10)} yTicks={[]} grid={false} clip={false} xLabel="x" ariaLabel={en ? "Threshold sweep with second-order gain" : "Barrido de umbrales con la ganancia de segundo orden"}>
          {/* banda A: datos y probabilidad actual */}
          <SvgText x={mg.l} y={bandA.top - 6} weight={600} size={11}>
            {narrow ? 'datos y p(x) actual' : 'datos (y = 1 arriba, y = 0 abajo) y probabilidad actual p(x)'}
          </SvgText>
          {st === 'conf' && <rect x={sx(0)} y={bandA.top} width={sx(4) - sx(0)} height={bandA.bot - bandA.top} fill="var(--viz-2)" opacity={0.08} />}
          <line x1={sx(0)} x2={sx(10)} y1={syP(0.5)} y2={syP(0.5)} stroke="var(--viz-grid)" />
          <path d={pathP} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} />
          {XS.map((x, i) => (
            <circle key={i} cx={sx(x)} cy={YS[i] === 1 ? syP(0.94) : syP(0.06)} r={narrow ? 3 : 3.8} fill={i <= k ? (YS[i] === 1 ? 'var(--viz-1)' : 'var(--viz-2)') : 'var(--viz-surface)'} stroke={YS[i] === 1 ? 'var(--viz-1)' : 'var(--viz-2)'} strokeWidth={1.5} />
          ))}
          <SvgText x={mg.l - 6} y={syP(1) + 4} anchor="end" weight={400} size={10.5}>
            1
          </SvgText>
          <SvgText x={mg.l - 6} y={syP(0) + 4} anchor="end" weight={400} size={10.5}>
            0
          </SvgText>
          {/* banda B: pseudo-residuos y hessianas */}
          <SvgText x={mg.l} y={bandB.top - 8} weight={600} size={11}>
            {narrow ? '−gᵢ (barras) y 4hᵢ (rombos)' : 'pseudo-residuo −gᵢ (barras) y hessiana hᵢ (rombos, escala ×4)'}
          </SvgText>
          <line x1={sx(0)} x2={sx(10)} y1={midB} y2={midB} stroke="var(--viz-axis)" />
          {XS.map((x, i) => {
            const r = -data.g[i];
            return (
              <g key={i}>
                <line x1={sx(x)} x2={sx(x)} y1={syB(0)} y2={syB(r)} stroke={r > 0 ? 'var(--viz-1)' : 'var(--viz-2)'} strokeWidth={narrow ? 2.5 : 3.5} opacity={i <= k ? 0.95 : 0.4} />
                <path d={`M${sx(x)},${syB(4 * data.h[i]) - 3}l3,3l-3,3l-3,-3z`} fill="var(--viz-7)" opacity={0.85} />
              </g>
            );
          })}
          {/* banda C: ganancias */}
          <SvgText x={mg.l} y={bandC.top - 10} weight={600} size={11}>
            ganancia de cada umbral
          </SvgText>
          {linearTicks(cLo, gMax * 1.12, 4).map((t) => (
            <g key={t.v}>
              <line x1={sx(0)} x2={sx(10)} y1={syC(t.v)} y2={syC(t.v)} stroke="var(--viz-grid)" />
              <SvgText x={mg.l - 6} y={syC(t.v) + 4} anchor="end" weight={400} size={10.5}>
                {t.label}
              </SvgText>
            </g>
          ))}
          {THR.map((t, j) =>
            data.valid[j] ? null : <rect key={j} x={sx(t) - (sx(0.25) - sx(0)) / 2} y={bandC.top} width={sx(0.25) - sx(0)} height={bandC.bot - bandC.top} fill="var(--ink-3)" opacity={0.12} />,
          )}
          <line x1={sx(0)} x2={sx(10)} y1={syC(0)} y2={syC(0)} stroke="var(--viz-axis)" />
          <path d={curve1} fill="none" stroke="var(--viz-3)" strokeWidth={1.8} strokeDasharray="5 4" />
          <path d={curve2} fill="none" stroke="var(--viz-5)" strokeWidth={1.4} opacity={0.35} />
          <path d={curve2Done} fill="none" stroke="var(--viz-5)" strokeWidth={2.6} />
          {gamma > 0 && (
            <>
              <line x1={sx(0)} x2={sx(10)} y1={syC(gamma)} y2={syC(gamma)} stroke="var(--viz-8)" strokeWidth={1.6} strokeDasharray="6 4" />
              <SvgText x={sx(10) - 2} y={syC(gamma) - 5} anchor="end" color="var(--viz-8)" size={10.5}>
                γ
              </SvgText>
            </>
          )}
          {data.b2 >= 0 && <circle cx={sx(THR[data.b2])} cy={syC(data.gain2[data.b2])} r={5.5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={2} />}
          <circle cx={sx(THR[data.b1])} cy={syC(data.gain1[data.b1] * scale1)} r={5} fill="var(--viz-surface)" stroke="var(--viz-3)" strokeWidth={2} />
          {/* cursor */}
          <line x1={xT} x2={xT} y1={bandA.top} y2={bandC.bot} stroke="var(--accent)" strokeWidth={1.5} opacity={0.8} />
        </Frame>
        <Legend
          items={[
            { label: en ? 'second-order gain (XGBoost)' : 'ganancia de segundo orden (XGBoost)', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'first order, rescaled to same height' : 'primer orden, reescalada a la misma altura', color: 'var(--viz-3)', kind: 'dash' },
            { label: en ? 'threshold $\\gamma$' : 'umbral $\\gamma$', color: 'var(--viz-8)', kind: 'dash' },
            { label: en ? 'thresholds rejected by min_child_weight' : 'umbrales vetados por min_child_weight', color: 'var(--ink-3)', kind: 'area' },
          ]}
        />
      </div>
      <div style={{ ...panelTitle, marginTop: 4, fontWeight: 400 }}>
        <RichText text={en ? `Cursor: $x < ${num(THR[k], 3)}$, ${k + 1} samples on the left.` : `Cursor: $x < ${num(THR[k], 3)}$, a la izquierda ${k + 1} muestras.`} />
      </div>
    </Widget>
  );
}
