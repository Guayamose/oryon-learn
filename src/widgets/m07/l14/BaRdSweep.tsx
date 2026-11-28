import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segment, Label, Select, Slider, Readout, Callout, RichText, LineChart, Legend, Player, MatrixInput, useStepper, useNarrow, num, type Vec2 } from '@/widgets/kit';
import { baRD, ent, logspace, px } from './lib';

/*
  Interactivo 3 de m07-l14: Blahut-Arimoto recorriendo β.
  Pregunta: ¿cómo se traza la curva R(D) entera, y qué le pasa al canal de prueba por el camino?
  Para cada β, Blahut-Arimoto minimiza I(X; X̂) + β E[d] y devuelve un punto de la curva con pendiente −β
  (la recta de apoyo). El canal de prueba Q(x̂ | x) pasa de aplastarlo todo en un símbolo a la identidad, y la
  gráfica de q(x̂) frente a β muestra los desdoblamientos de los símbolos de reproducción.
*/

const NB = 81;
const BETAS = logspace(0.02, 20, NB);
const START = 38;
const MAXIT = 8000;
const COLS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];
const sq = (pos: number[]) => pos.map((a) => pos.map((b) => Math.round((a - b) ** 2 * 100) / 100));
const ham = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => (i === j ? 0 : 1)));

type Key = 'recta' | 'grupos' | 'hamming' | 'hammingNU';
const PRESETS: Record<Key, { label: string; p: number[]; d: number[][] }> = {
  recta: { label: 'Recta, cuadrática', p: [0.4, 0.1, 0.2, 0.3], d: sq([0, 1, 2, 3]) },
  grupos: { label: 'Dos grupos', p: [0.35, 0.15, 0.2, 0.3], d: sq([0, 1, 3.5, 4.5]) },
  hamming: { label: 'Hamming, uniforme', p: [0.25, 0.25, 0.25, 0.25], d: ham },
  hammingNU: { label: 'Hamming, sesgada', p: [0.5, 0.25, 0.15, 0.1], d: ham },
};

// mapa del canal (unidades del viewBox)
const MW = 300;
const MH = 270;
const MX0 = 62;
const MY0 = 52;
const CS = 50;

export default function BaRdSweep({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('recta');
  const [p, setP] = useState<number[]>(PRESETS.recta.p);
  const [d, setD] = useState<number[][]>(PRESETS.recta.d);
  const stepper = useStepper(NB, { interval: 220 });
  useEffect(() => stepper.setStep(START), []); // eslint-disable-line react-hooks/exhaustive-deps
  const k = stepper.step;
  const beta = BETAS[k];

  const sweep = useMemo(() => BETAS.map((b) => baRD(p, d, b, 1e-7, MAXIT)), [p, d]);
  const cur = sweep[k];
  const Hp = ent(p);
  const Dmax = Math.min(...[0, 1, 2, 3].map((j) => p.reduce((s, v, x) => s + v * d[x][j], 0)));
  const xTop = Math.max(0.05, Dmax * 1.06);
  const yTop = Math.max(0.2, Hp * 1.08);
  const curve: Vec2[] = sweep.map((r) => [r.D, r.R]);
  const active = cur.q.filter((v) => v > 1e-3).length;
  const c0 = cur.R + beta * cur.D;
  // recta R = c0 − β D recortada a la ventana
  const xa = Math.max(0, (c0 - yTop) / beta);
  const xb = Math.min(xTop, c0 / beta);
  const lineA: Vec2 = [xa, c0 - beta * xa];
  const lineB: Vec2 = [xb, c0 - beta * xb];

  const qSeries = [0, 1, 2, 3].map((j) => ({ name: `x̂${j + 1}`, color: COLS[j], points: sweep.map((r, i) => [BETAS[i], r.q[j]] as [number, number]) }));
  const itSeries = [{ name: en ? 'iterations' : 'iteraciones', color: 'var(--ink-2)', points: sweep.map((r, i) => [BETAS[i], r.it] as [number, number]) }];

  const choose = (kk: Key) => {
    setKey(kk);
    setP(PRESETS[kk].p);
    setD(PRESETS[kk].d);
  };
  const changeD = (next: number[][]) => setD(next.map((row) => row.map((v) => Math.max(0, v))));
  const changeP = (next: number[][]) => {
    const raw = next[0].map((v) => Math.max(0.01, v));
    const s = raw.reduce((a, b) => a + b, 0);
    setP(raw.map((v) => Math.round((v / s) * 1000) / 1000));
  };
  const reset = () => {
    choose('recta');
    stepper.setPlaying(false);
    stepper.setStep(START);
  };

  const note =
    cur.R < 1e-4
      ? { tone: 'info' as const, text: en ? `With $\\beta$ this small distortion barely weighs: everything is reproduced by the symbol minimizing $\\E[d]$ and rate is 0 ($D = D_{\\max} = ${num(Dmax, 3)}$).` : `Con $\\beta$ tan pequeño la distorsión apenas pesa: todo se reproduce con el símbolo que minimiza $\\E[d]$ y la tasa es 0 ($D = D_{\\max} = ${num(Dmax, 3)}$).` }
      : cur.it >= MAXIT
        ? { tone: 'warn' as const, text: en ? `Blahut-Arimoto did not close the gap in ${MAXIT} iterations: near a split convergence becomes very slow.` : `Blahut-Arimoto no ha cerrado la brecha en ${MAXIT} iteraciones: cerca de un desdoblamiento la convergencia se vuelve muy lenta.` }
        : active < 4
          ? { tone: 'info' as const, text: en ? `${active} of 4 reproduction symbols are used. Increase $\\beta$ and watch one split: a curve leaves zero in the $q(\\hat x)$ plot.` : `Se usan ${active} de los 4 símbolos de reproducción. Sube $\\beta$ y observa cuándo se desdobla uno: en la gráfica de $q(\\hat x)$, una curva que despega de cero.` }
          : { tone: 'good' as const, text: en ? `All 4 symbols are used and the channel approaches identity: as $\\beta \\to \\infty$, $D \\to 0$ and $R \\to H(X) = ${num(Hp, 3)}$ bits.` : `Los 4 símbolos se usan y el canal se acerca a la identidad: con $\\beta \\to \\infty$, $D \\to 0$ y $R \\to H(X) = ${num(Hp, 3)}$ bits.` };

  // mapa del canal Q(x̂ | x)
  const cell = (x: number, j: number) => {
    const v = cur.Q[x][j];
    return (
      <g key={`${x}-${j}`}>
        <rect x={MX0 + j * CS} y={MY0 + x * CS} width={CS - 3} height={CS - 3} rx={3} fill="var(--viz-1)" opacity={px(0.08 + 0.85 * v)} />
        <text x={MX0 + j * CS + (CS - 3) / 2} y={MY0 + x * CS + CS / 2 + 2} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--ink)">
          {num(v, 2)}
        </text>
      </g>
    );
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? String.raw`Press ▶ to sweep $\beta$ from low to high, or move it with the control. Edit the distortion matrix or source and the curve recalculates.` : String.raw`Pulsa ▶ para recorrer $\beta$ de menor a mayor, o muévelo con el control. Edita la matriz de distorsión o la fuente y la curva se recalcula.`}
      controls={
        <>
          <Select label={en ? 'Source and distortion' : 'Fuente y distorsión'} value={key} options={(Object.keys(PRESETS) as Key[]).map((kk) => ({ value: kk, label: en ? ({recta:'Line, quadratic', grupos:'Two groups', hamming:'Hamming, uniform', hammingNU:'Hamming, biased'} as const)[kk] : PRESETS[kk].label }))} onChange={choose} />
          <Slider label={en ? String.raw`Multiplier $\beta$ (logarithmic scale)` : String.raw`Multiplicador $\beta$ (escala logarítmica)`} value={k} min={0} max={NB - 1} step={1} onChange={(v) => stepper.setStep(Math.round(v))} format={() => num(beta, beta < 1 ? 3 : 2)} color="var(--viz-5)" />
        </>
      }
      readouts={
        <>
          <Readout label="$\beta$" value={num(beta, beta < 1 ? 3 : 2)} color="var(--viz-5)" />
          <Readout label={en ? String.raw`Distortion $D_\beta = \E[d(X, \hat X)]$` : String.raw`Distorsión $D_\beta = \E[d(X, \hat X)]$`} value={num(cur.D, 4)} />
          <Readout label={en ? String.raw`Rate $R(D_\beta) = I(X; \hat X)$` : String.raw`Tasa $R(D_\beta) = I(X; \hat X)$`} value={`${num(cur.R, 4)} bits`} emphasis color="var(--viz-1)" />
          <Readout label={en ? 'Blahut lower bound' : 'Cota inferior de Blahut'} value={`${num(cur.L, 4)} bits`} />
          <Readout label={en ? 'Iterations to gap $< 10^{-7}$' : 'Iteraciones hasta brecha $< 10^{-7}$'} value={cur.it >= MAXIT ? `${en ? 'over' : 'más de'} ${MAXIT}` : `${cur.it}`} emphasis />
          <Readout label={en ? 'Reproduction symbols used' : 'Símbolos de reproducción usados'} value={en ? `${active} of 4` : `${active} de 4`} />
          <Readout label="$H(X)$, $D_{\max}$" value={`${num(Hp, 3)} bits, ${num(Dmax, 3)}`} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem', textAlign: 'center' }}>
            <RichText text={en ? String.raw`The $R(D)$ curve and supporting line of slope $-\beta$` : String.raw`La curva $R(D)$ y la recta de apoyo de pendiente $-\beta$`} />
          </div>
          <Plot x={[0, xTop]} y={[0, yTop]} equal={false} height={narrow ? 230 : 260} grid="major" margin={{ left: 40, bottom: 34, top: 8, right: 10 }} xLabel="D" yLabel="bits" ariaLabel={en ? 'Rate-distortion curve traced by Blahut-Arimoto with current multiplier supporting line' : 'Curva tasa-distorsión trazada por Blahut-Arimoto con la recta de apoyo del multiplicador actual'}>
            <Segment from={lineA} to={lineB} color="var(--viz-5)" width={1.5} dashed />
            <Curve points={curve} color="var(--viz-1)" width={3} />
            <PointMark at={[cur.D, cur.R]} color="var(--viz-5)" r={6.5} />
            <Label at={[Math.min(cur.D, xTop * 0.7), Math.min(cur.R, yTop * 0.85)]} tex={`R + ${num(beta, 2)}\\,D = ${num(c0, 2)}`} offset={[10, -26]} color="var(--viz-5)" size={12} />
          </Plot>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem', textAlign: 'center' }}>
            <RichText text={en ? String.raw`Iterations to convergence versus $\beta$` : String.raw`Iteraciones hasta converger, según $\beta$`} />
          </div>
          <LineChart series={itSeries} x={{ domain: [BETAS[0], BETAS[NB - 1]], log: true, label: 'β' }} y={{ domain: [1, MAXIT * 1.2], log: true }} height={narrow ? 140 : 150} marker={beta} endDots={false} hover={false} />
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.5rem' }}>
          <div>
            <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem', textAlign: 'center' }}>
              <RichText text={en ? String.raw`Test channel $Q(\hat x \mid x)$ and its marginal $q(\hat x)$` : String.raw`Canal de prueba $Q(\hat x \mid x)$ y su marginal $q(\hat x)$`} />
            </div>
            <svg viewBox={`0 0 ${MW} ${MH}`} style={{ display: 'block', width: '100%', maxWidth: 360, height: 'auto', margin: '0 auto' }} role="img" aria-label={en ? 'Test-channel heatmap with source rows and reproduction columns' : 'Mapa de calor del canal de prueba, con filas para la fuente y columnas para la reproducción'}>
              {[0, 1, 2, 3].map((j) => (
                <g key={j}>
                  <rect x={MX0 + j * CS + 4} y={px(MY0 - 8 - 30 * cur.q[j])} width={CS - 11} height={px(Math.max(1, 30 * cur.q[j]))} fill={COLS[j]} rx={2} />
                  <text x={MX0 + j * CS + (CS - 3) / 2} y={MY0 + 4 * CS + 14} textAnchor="middle" fontSize={11.5} fontWeight={600} fill={COLS[j]}>
                    x̂{j + 1}
                  </text>
                </g>
              ))}
              {[0, 1, 2, 3].map((x) => (
                <g key={x}>
                  <text x={MX0 - 8} y={MY0 + x * CS + CS / 2 - 2} textAnchor="end" fontSize={11.5} fontWeight={600} fill="var(--ink)">
                    x{x + 1}
                  </text>
                  <text x={MX0 - 8} y={MY0 + x * CS + CS / 2 + 11} textAnchor="end" fontSize={10} fill="var(--ink-2)">
                    p = {num(p[x], 2)}
                  </text>
                  {[0, 1, 2, 3].map((j) => cell(x, j))}
                </g>
              ))}
            </svg>
          </div>
          <div>
            <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem', textAlign: 'center' }}>
              <RichText text={en ? String.raw`Marginal $q(\hat x)$ versus $\beta$: splits` : String.raw`Marginal $q(\hat x)$ frente a $\beta$: los desdoblamientos`} />
            </div>
            <LineChart series={qSeries} x={{ domain: [BETAS[0], BETAS[NB - 1]], log: true, label: 'β' }} y={{ domain: [0, 1] }} height={narrow ? 170 : 180} marker={beta} endDots={false} hover={false} />
          </div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1.4fr)', gap: '0.75rem', marginTop: '0.6rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0, overflowX: 'auto' }}>
          <div style={{ font: '600 0.72rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0', letterSpacing: '0.04em' }}>{en ? 'SOURCE p(x), NORMALIZED ON EDIT' : 'FUENTE p(x), SE NORMALIZA AL EDITAR'}</div>
          <MatrixInput value={[p]} onChange={changeP} step={0.05} min={0.01} max={1} digits={2} name="p" />
        </div>
        <div style={{ minWidth: 0, overflowX: 'auto' }}>
          <div style={{ font: '600 0.72rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0', letterSpacing: '0.04em' }}>{en ? 'DISTORTION d(x, x̂): ROW x, COLUMN x̂' : 'DISTORSIÓN d(x, x̂): FILA x, COLUMNA x̂'}</div>
          <MatrixInput value={d} onChange={changeD} step={0.25} min={0} max={25} digits={2} name="d" />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? '$R(D)$ traced by sweeping $\\beta$' : '$R(D)$ trazada barriendo $\\beta$', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'line $R + \\beta D = $ Lagrangian minimum' : 'recta $R + \\beta D = $ mínimo del lagrangiano', color: 'var(--viz-5)', kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Player stepper={stepper} label={() => `β = ${num(beta, beta < 1 ? 3 : 2)}`} />
      </div>
    </Widget>
  );
}
