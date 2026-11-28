import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, linePath, areaPath, f2, pctf, Phi, phi } from './lib';

/*
  Interactivo 4 de m05-l12: un mismo efecto con distintas escalas.
  Pregunta: ¿cómo cambia la lectura de «el efecto» según lo expreses como diferencia, razón, odds ratio o d de Cohen?
  Modo binario: tasa base p₀ y odds ratio OR. Se muestran dos filas de 100 personas (control y tratamiento), la diferencia de riesgos,
  el riesgo relativo, el odds ratio y el NNT. El panel derecho dibuja p₁ frente a p₀ para el OR elegido: con el mismo OR la brecha
  vertical (la diferencia de riesgos) cambia mucho con la tasa base.
  Modo continuo: diferencia de medias δ en unidades originales y desviación típica σ. Se muestran las dos poblaciones normales,
  d = δ/σ, la probabilidad de superioridad Φ(d/√2) y el solapamiento; el panel derecho muestra d frente a σ para el δ elegido y las
  etiquetas convencionales de Cohen (0.2, 0.5, 0.8), que no tienen ninguna relevancia práctica universal.
*/

const C_CTRL = 'var(--viz-2)';
const C_TRT = 'var(--viz-1)';

export default function EffectScales({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [mode, setMode] = useState<'bin' | 'cont'>('bin');
  const [p0, setP0] = useState(0.05);
  const [logOr, setLogOr] = useState(Math.log(1.5));
  const [delta, setDelta] = useState(5);
  const [sigma, setSigma] = useState(10);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);

  const OR = Math.exp(logOr);
  const odds1 = (p0 / (1 - p0)) * OR;
  const p1 = odds1 / (1 + odds1);
  const rd = p1 - p0;
  const rr = p1 / p0;
  const nnt = rd !== 0 ? 1 / Math.abs(rd) : Infinity;
  const h = 2 * Math.asin(Math.sqrt(p1)) - 2 * Math.asin(Math.sqrt(p0));
  const dC = delta / sigma;
  const psup = Phi(dC / Math.SQRT2);
  const ovl = 2 * Phi(-Math.abs(dC) / 2);

  const reset = () => {
    setMode('bin');
    setP0(0.05);
    setLogOr(Math.log(1.5));
    setDelta(5);
    setSigma(10);
  };

  const hA = narrow ? 250 : 290;
  const hB = narrow ? 250 : 290;

  /* ---------- modo binario ---------- */
  const people = (p: number, color: string, y0: number, label: string, w: number) => {
    const cols = 20;
    const cell = Math.min(22, (w - 20) / cols);
    const k = Math.round(p * 100);
    return (
      <g>
        <SvgText x={10} y={y0 - 8} color="var(--ink-2)" size={11.5}>
          {en ? `${label}: ${f2(p * 100, 1)} in 100` : `${label}: ${f2(p * 100, 1)} de cada 100`}
        </SvgText>
        {Array.from({ length: 100 }, (_, i) => {
          const r = Math.floor(i / cols);
          const c = i % cols;
          const on = i < k;
          return <circle key={i} cx={Math.round((10 + c * cell + cell / 2) * 100) / 100} cy={Math.round((y0 + r * cell + cell / 2) * 100) / 100} r={Math.round(cell * 0.36 * 100) / 100} fill={on ? color : 'var(--viz-grid)'} fillOpacity={on ? 0.95 : 0.9} />;
        })}
      </g>
    );
  };

  const mBm = { l: 40, r: 14, t: 14, b: 38 };
  const sxR = scaleOf(0, 0.8, mBm.l, wB - mBm.r);
  const syR = scaleOf(0, 1, hB - mBm.b, mBm.t);
  const xs = Array.from({ length: 81 }, (_, i) => (0.8 * i) / 80 + 1e-6);
  const p1c = xs.map((x) => {
    const o = (x / (1 - x)) * OR;
    return o / (1 + o);
  });
  const rdMax = Math.max(...xs.map((x, i) => p1c[i] - x));

  /* ---------- modo continuo ---------- */
  const XLO = -30;
  const XHI = 60;
  const sxC = scaleOf(XLO, XHI, 14, wA - 14);
  const gx = Array.from({ length: 361 }, (_, i) => XLO + ((XHI - XLO) * i) / 360);
  const dens = (mu: number) => gx.map((x) => phi((x - mu) / sigma) / sigma);
  const g0 = dens(0);
  const g1 = dens(delta);
  const pk = Math.max(...g0, ...g1);
  const syC = scaleOf(0, pk * 1.15, hA - 38, 14);

  const sigs = Array.from({ length: 77 }, (_, i) => 2 + (38 * i) / 76);
  const ds = sigs.map((s) => delta / s);
  const sxS = scaleOf(2, 40, 40, wB - 14);
  const dMaxPlot = 2.5;
  const syS = scaleOf(0, dMaxPlot, hB - 38, 14);

  const bandLabel = dC < 0.1 ? 'trivial' : dC < 0.35 ? (en ? 'small' : 'pequeño') : dC < 0.65 ? (en ? 'medium' : 'mediano') : dC < 1.0 ? (en ? 'large' : 'grande') : (en ? 'very large' : 'muy grande');

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={mode === 'bin' ? (en ? 'Keep the odds ratio fixed and change the baseline rate: with OR = 1.5, the risk difference ranges from half a point (1% baseline) to about ten points (near 45%).' : 'Mantén el odds ratio y cambia la tasa base: con OR = 1.5, la diferencia de riesgos va de medio punto (tasa base del 1 %) a unos diez puntos (hacia el 45 %).') : (en ? 'Keep the difference $\\delta$ fixed and change $\\sigma$: the same effect in points goes from small to large depending on population spread.' : 'Mantén la diferencia $\\delta$ y cambia $\\sigma$: el mismo efecto en puntos pasa de «pequeño» a «grande» según la dispersión de la población.')}
      controls={
        <>
          <Segmented label={en ? "Outcome type" : "Tipo de resultado"} value={mode} options={[{ value: 'bin', label: en ? 'Binary (yes or no)' : 'Binario (sí o no)' }, { value: 'cont', label: en ? 'Continuous' : 'Continuo' }]} onChange={(v) => setMode(v as 'bin' | 'cont')} />
          {mode === 'bin' ? (
            <>
              <Slider label={en ? "Baseline rate $p_0$ (control)" : "Tasa base $p_0$ (control)"} value={p0} min={0.01} max={0.8} step={0.01} onChange={setP0} format={(v) => pctf(v, 0)} />
              <Slider label="Odds ratio" value={logOr} min={Math.log(0.4)} max={Math.log(4)} step={0.01} onChange={setLogOr} format={(v) => f2(Math.exp(v), 2)} />
            </>
          ) : (
            <>
              <Slider label={en ? "Difference in means $\\delta$ (points)" : "Diferencia de medias $\\delta$ (puntos)"} value={delta} min={0} max={30} step={0.5} onChange={setDelta} format={(v) => f2(v, 1)} />
              <Slider label={en ? "Standard deviation $\\sigma$ (points)" : "Desviación típica $\\sigma$ (puntos)"} value={sigma} min={2} max={40} step={1} onChange={setSigma} format={(v) => f2(v, 0)} />
            </>
          )}
        </>
      }
      readouts={
        mode === 'bin' ? (
          <>
            <Readout label={en ? "Risk difference" : "Diferencia de riesgos"} value={`${f2(rd * 100, 2)} pp`} emphasis color={C_TRT} />
            <Readout label={en ? "Relative risk" : "Riesgo relativo"} value={f2(rr, 2)} />
            <Readout label="Odds ratio" value={f2(OR, 2)} />
            <Readout label={en ? "NNT (1 / risk difference)" : "NNT (1 / diferencia de riesgos)"} value={Number.isFinite(nnt) ? f2(nnt, 0) : '∞'} />
            <Readout label={en ? "Cohen's $h$ (arcsine)" : "$h$ de Cohen (arcsen)"} value={f2(h, 3)} />
            <Callout tone="info">
              <RichText text={en ? `With $p_0 = ${Math.round(p0 * 100)}\\,\\%$ and OR $= ${f2(OR, 2)}$, risk changes from ${pctf(p0, 1)} to ${pctf(p1, 1)}: RR $= ${f2(rr, 2)}$, which resembles OR only for rare events.` : `Con $p_0 = ${Math.round(p0 * 100)}\\,\\%$ y OR $= ${f2(OR, 2)}$, el riesgo pasa de ${pctf(p0, 1)} a ${pctf(p1, 1)}: RR $= ${f2(rr, 2)}$, que solo se parece al OR cuando el suceso es raro.`} />
            </Callout>
          </>
        ) : (
          <>
            <Readout label={en ? "Cohen's $d = \\delta/\\sigma$" : "$d = \\delta/\\sigma$ de Cohen"} value={f2(dC, 2)} emphasis color={C_TRT} />
            <Readout label={en ? "Conventional label" : "Etiqueta convencional"} value={bandLabel} />
            <Readout label={en ? "Probability of superiority $\\Phi(d/\\sqrt 2)$" : "Probabilidad de superioridad $\\Phi(d/\\sqrt 2)$"} value={pctf(psup, 1)} />
            <Readout label={en ? "Overlap $2\\Phi(-|d|/2)$" : "Solapamiento $2\\Phi(-|d|/2)$"} value={pctf(ovl, 0)} />
            <Callout tone="info">
              <RichText text={en ? `$\\delta = ${f2(delta, 1)}$ points is always the same effect in original units; $d = ${f2(dC, 2)}$ depends on the spread of the population measured.` : `$\\delta = ${f2(delta, 1)}$ puntos es siempre el mismo efecto en unidades originales; $d = ${f2(dC, 2)}$ depende de lo dispersa que sea la población en la que se mide.`} />
            </Callout>
          </>
        )
      }
    >
      <div style={twoCols(narrow, 1.2)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={mode === 'bin' ? (en ? 'Two groups of 100 people: how many experience the event' : 'Dos grupos de 100 personas: cuántas tienen el suceso') : (en ? 'The two populations: control and treatment' : 'Las dos poblaciones: control y tratamiento')} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            {mode === 'bin' ? (
              <svg viewBox={`0 0 ${wA} ${hA}`} width={wA} height={hA} role="img" aria-label={en ? "Two grids of one hundred people showing event rates in control and treatment" : "Dos matrices de cien personas con la proporción que presenta el suceso en control y tratamiento"} style={{ display: 'block', maxWidth: '100%' }}>
                {people(p0, C_CTRL, 28, 'Control', wA)}
                {people(p1, C_TRT, 62 + 5 * Math.min(22, (wA - 20) / 20), en ? 'Treatment' : 'Tratamiento', wA)}
              </svg>
            ) : (
              <Frame width={wA} height={hA} m={{ l: 14, r: 14, t: 14, b: 38 }} sx={sxC} sy={syC} xTicks={linearTicks(XLO, XHI, 6)} yTicks={[]} xLabel={en ? "score" : "puntuación"} ariaLabel={en ? "Normal densities for control and treatment separated by the difference in means" : "Densidades normales de control y tratamiento separadas por la diferencia de medias"}>
                <path d={areaPath(gx, g0, XLO, XHI, sxC, syC)} fill={C_CTRL} fillOpacity={0.28} />
                <path d={areaPath(gx, g1, XLO, XHI, sxC, syC)} fill={C_TRT} fillOpacity={0.28} />
                <path d={linePath(gx, g0, sxC, syC)} fill="none" stroke={C_CTRL} strokeWidth={2.2} />
                <path d={linePath(gx, g1, sxC, syC)} fill="none" stroke={C_TRT} strokeWidth={2.2} />
                <line x1={sxC(0)} x2={sxC(delta)} y1={syC(pk * 1.05)} y2={syC(pk * 1.05)} stroke="var(--ink)" strokeWidth={1.6} />
                <SvgText x={(sxC(0) + sxC(delta)) / 2} y={syC(pk * 1.05) - 6} anchor="middle" color="var(--ink)" size={11}>
                  {`δ = ${f2(delta, 1)}`}
                </SvgText>
              </Frame>
            )}
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend items={[{ label: 'control', color: C_CTRL, kind: 'area' }, { label: en ? 'treatment' : 'tratamiento', color: C_TRT, kind: 'area' }]} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={mode === 'bin' ? (en ? `Treatment risk versus baseline risk with fixed OR $= ${f2(OR, 2)}$` : `Riesgo con tratamiento frente a riesgo base, con OR $= ${f2(OR, 2)}$ fijo`) : (en ? `$d = \\delta/\\sigma$ versus $\\sigma$ with fixed $\\delta = ${f2(delta, 1)}$` : `$d = \\delta/\\sigma$ frente a $\\sigma$ con $\\delta = ${f2(delta, 1)}$ fijo`)} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            {mode === 'bin' ? (
              <Frame width={wB} height={hB} m={mBm} sx={sxR} sy={syR} xTicks={linearTicks(0, 0.8, 4).map((t) => ({ ...t, label: `${Math.round(t.v * 100)} %` }))} yTicks={linearTicks(0, 1, 5).map((t) => ({ ...t, label: `${Math.round(t.v * 100)} %` }))} xLabel={en ? "baseline risk p₀" : "riesgo base p₀"} ariaLabel={en ? "Treatment risk versus baseline risk for a fixed odds ratio" : "Riesgo con tratamiento frente al riesgo base para un odds ratio fijo"}>
                <line x1={sxR(0)} x2={sxR(0.8)} y1={syR(0)} y2={syR(0.8)} stroke="var(--ink-2)" strokeDasharray="4 3" />
                <path d={linePath(xs, p1c, sxR, syR)} fill="none" stroke={C_TRT} strokeWidth={2.4} />
                <line x1={sxR(p0)} x2={sxR(p0)} y1={syR(p0)} y2={syR(p1)} stroke="var(--viz-5)" strokeWidth={3} />
                <circle cx={sxR(p0)} cy={syR(p1)} r={5.5} fill={C_TRT} stroke="var(--viz-surface)" strokeWidth={1.4} />
                <circle cx={sxR(p0)} cy={syR(p0)} r={4.5} fill={C_CTRL} stroke="var(--viz-surface)" strokeWidth={1.4} />
                <SvgText x={sxR(p0) + 8} y={(syR(p0) + syR(p1)) / 2 + 4} color="var(--viz-5)" size={10.5}>
                  {`${f2(rd * 100, 1)} pp`}
                </SvgText>
                <SvgText x={mBm.l + 8} y={mBm.t + 14} color="var(--ink-2)" size={10.5}>
                  {en ? `maximum gap ${f2(rdMax * 100, 0)} pp` : `brecha máxima ${f2(rdMax * 100, 0)} pp`}
                </SvgText>
              </Frame>
            ) : (
              <Frame width={wB} height={hB} m={{ l: 40, r: 14, t: 14, b: 38 }} sx={sxS} sy={syS} xTicks={linearTicks(2, 40, 5)} yTicks={[0, 0.5, 1, 1.5, 2, 2.5].map((v) => ({ v, label: String(v) }))} xLabel={en ? "standard deviation σ" : "desviación típica σ"} ariaLabel={en ? "Cohen's d versus standard deviation for a fixed difference in means" : "d de Cohen frente a la desviación típica para una diferencia de medias fija"}>
                {[0.2, 0.5, 0.8].map((v) => (
                  <g key={v}>
                    <line x1={sxS(2)} x2={sxS(40)} y1={syS(v)} y2={syS(v)} stroke="var(--viz-6)" strokeDasharray="4 3" strokeOpacity={0.85} />
                    <SvgText x={sxS(40) - 3} y={syS(v) - 4} anchor="end" color="var(--viz-6)" size={10}>
                      {en ? (v === 0.2 ? '0.2 small' : v === 0.5 ? '0.5 medium' : '0.8 large') : (v === 0.2 ? '0.2 pequeño' : v === 0.5 ? '0.5 mediano' : '0.8 grande')}
                    </SvgText>
                  </g>
                ))}
                <path d={linePath(sigs, ds.map((v) => Math.min(dMaxPlot * 1.05, v)), sxS, syS)} fill="none" stroke={C_TRT} strokeWidth={2.4} />
                <line x1={sxS(sigma)} x2={sxS(sigma)} y1={14} y2={hB - 38} stroke="var(--ink)" strokeOpacity={0.4} />
                <circle cx={sxS(sigma)} cy={syS(Math.min(dMaxPlot, dC))} r={6} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              </Frame>
            )}
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={
                mode === 'bin'
                  ? [
                      { label: en ? 'treatment risk' : 'riesgo con tratamiento', color: C_TRT, kind: 'line' },
                      { label: en ? 'no effect (OR = 1)' : 'sin efecto (OR = 1)', color: 'var(--ink-2)', kind: 'dash' },
                      { label: en ? 'risk difference' : 'diferencia de riesgos', color: 'var(--viz-5)', kind: 'line' },
                    ]
                  : [
                      { label: en ? "Cohen's d" : 'd de Cohen', color: C_TRT, kind: 'line' },
                      { label: en ? "Cohen's thresholds" : 'umbrales de Cohen', color: 'var(--viz-6)', kind: 'dash' },
                      { label: en ? 'selected σ' : 'σ elegida', color: 'var(--viz-5)', kind: 'line' },
                    ]
              }
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
