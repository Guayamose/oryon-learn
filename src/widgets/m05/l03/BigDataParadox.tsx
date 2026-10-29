import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, num, sig, intFmt, rng, panelTitle, twoCols, scaleOf, linearTicks, logTicks, normCdf, normalsOf, linePath } from './lib';

/*
  Interactivo 6 de m05-l03: el tamaño no compensa el sesgo (paradoja de los big data de Meng).
  Identidad exacta: media de la muestra menos media de la población = ρ · σ · sqrt((N - n)/n), donde ρ es la correlación
  poblacional entre el indicador de respuesta R_i y la variable y_i («correlación de defecto de los datos»). Comparamos una
  MAS de n_s personas con una muestra autoseleccionada de n personas con esa ρ. El error típico «nominal» de la grande es
  σ sqrt((1 - n/N)/n) y el error real es ρ sqrt(N) veces mayor, sea cual sea n.
*/

const SEED_STEP = 4099;

export default function BigDataParadox() {
  const narrow = useNarrow();
  const [lrho, setLrho] = useState(-2);
  const [lnBig, setLnBig] = useState(6);
  const [lN, setLN] = useState(8.4);
  const [nSmall, setNSmall] = useState(400);
  const [p, setP] = useState(0.5);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(420, 240);

  const rhoSet = 10 ** lrho;
  const N = Math.round(10 ** lN);
  const nBig = Math.min(Math.round(10 ** lnBig), Math.round(0.9 * N));
  const sigma = Math.sqrt(p * (1 - p));
  const pts = 100; // trabajamos en puntos porcentuales

  /* Para una proporción, el sesgo de la muestra no puede pasar de min(1, pN/n) - p (todos los que responden tienen y = 1):
     eso acota la correlación de defecto alcanzable con n respuestas. Por encima, la combinación es imposible y se recorta. */
  const rhoMaxAt = (n: number) => (Math.min(1, (p * N) / n) - p) / (sigma * Math.sqrt((N - n) / n));
  const rhoMax = rhoMaxAt(nBig);
  const clipped = rhoSet > rhoMax;
  const rho = Math.min(rhoSet, rhoMax);

  const se = (n: number) => sigma * Math.sqrt((1 - n / N) / n) * pts;
  const seSmall = se(nSmall);
  const seBig = se(nBig);
  const err = rho * sigma * Math.sqrt((N - nBig) / nBig) * pts;
  const z = rho * Math.sqrt(N);
  const cover = normCdf(1.96 - z) - normCdf(-1.96 - z);
  const nEff = nBig / ((N - nBig) * rho * rho);
  const rhoStar = (seSmall / pts) / (sigma * Math.sqrt((N - nBig) / nBig));

  /* equivalencia en probabilidades de respuesta para una Bernoulli(p): φ1/φ0 */
  const f = nBig / N;
  const dphi = (rho * Math.sqrt(f * (1 - f))) / sigma;
  const phi0 = f - p * dphi;
  const ratio = phi0 > 1e-9 * f ? (phi0 + dphi) / phi0 : NaN;

  /* ---------- panel A: estimaciones sobre la recta ---------- */
  const draws = useMemo(() => normalsOf(rng(seed * SEED_STEP + 1), 40), [seed]);
  // la repetición que se dibuja con su IC es una típica: la de |z| mediana entre las 40
  const dShow = useMemo(() => [...draws].sort((a, b) => Math.abs(a) - Math.abs(b))[20], [draws]);
  const hA = narrow ? 210 : 230;
  const mA = { l: 14, r: 14, t: 12, b: 38 };
  const truth = p * pts;
  const half = Math.max(4 * seSmall, 1.35 * err + 4 * seBig, 0.5);
  const lo = truth - 0.6 * half;
  const hi = truth + 1.4 * half;
  const sxA = scaleOf(lo, hi, mA.l, wA - mA.r);
  const rowSmall = mA.t + 52;
  const rowBig = mA.t + (narrow ? 122 : 138); // en móvil el panel es más bajo: la etiqueta del error no debe quedar recortada

  /* ---------- panel B: error frente a n en log-log ---------- */
  const hB = narrow ? 240 : 260;
  const mB = { l: 46, r: 14, t: 12, b: 38 };
  const nGrid = useMemo(() => Array.from({ length: 80 }, (_, i) => 2 + (Math.log10(0.95 * N) - 2) * (i / 79)), [N]);
  const seCurve = nGrid.map((v) => Math.log10(se(10 ** v)));
  // la curva del error real con la ρ elegida solo existe donde esa ρ es alcanzable (se corta donde no lo es)
  const errCurve = nGrid.map((v) => (rhoSet <= rhoMaxAt(10 ** v) ? Math.log10(Math.max(1e-12, rhoSet * Math.sqrt(N) * se(10 ** v))) : NaN));
  const finiteY = [...seCurve, ...errCurve, Math.log10(Math.max(err, 1e-12))].filter((v) => Number.isFinite(v));
  const ylo = Math.floor(Math.min(...finiteY) - 0.05);
  const yhi = Math.ceil(Math.max(...finiteY) + 0.05);
  const labelIdx = (() => {
    for (let i = 44; i < errCurve.length; i++) if (Number.isFinite(errCurve[i])) return i;
    return errCurve.length - 1;
  })();
  const sxB = scaleOf(2, Math.log10(0.95 * N), mB.l, wB - mB.r);
  const syB = scaleOf(ylo, yhi, hB - mB.b, mB.t);
  const lnS = Math.log10(nSmall);
  const lnB = Math.log10(nBig);

  const reset = () => {
    setLrho(-2);
    setLnBig(6);
    setLN(8.4);
    setNSmall(400);
    setP(0.5);
    setSeed(1);
  };

  const outside = z > 1.96;
  const calloutTxt = clipped
    ? `Con $n = ${intFmt(nBig)}$ respuestas una correlación de defecto de ${sig(rhoSet, 2)} es imposible para una proporción: ni aunque todos los que responden tuvieran $y = 1$ pasaría de $\\rho_{\\max} = ${sig(rhoMax, 2)}$, que es la que se usa en las lecturas (error de ${num(err, 1)} puntos, el máximo posible). Sube $n$ o baja $\\rho$; la curva naranja se corta donde esa $\\rho$ deja de ser alcanzable.`
    : outside
    ? `La muestra enorme no solo se equivoca más que la de ${intFmt(nSmall)} (${num(err, 2)} frente a un error típico de ${num(seSmall, 2)} puntos): su intervalo nominal del 95 % mide ±${sig(1.96 * seBig)} puntos y cubre la verdad el ${num(100 * cover, 1)} % de las veces. Con $\\rho\\sqrt{N} = ${num(z, 1)}$ errores típicos de sesgo, más datos no lo arreglan.`
    : `Con $\\rho\\sqrt{N} = ${num(z, 2)} < 1.96$ el sesgo es todavía menor que el error de muestreo nominal: el intervalo de la muestra grande cubre. Sube $\\rho$ hasta ${sig(1.96 / Math.sqrt(N))} y deja de hacerlo.`;

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Con $\rho = 0.01$ el millón de respuestas pierde frente a 400 elegidas al azar. Baja $\rho$ hasta el punto de cruce $\rho^* \approx 0.003$. Después sube $n$ hasta $10^8$: el error cae, pero el cociente real/nominal $\rho\sqrt{N}$ no se mueve."
      controls={
        <>
          <Slider label="Correlación de defecto $\rho$ (escala logarítmica)" value={lrho} min={-4} max={-1.3} step={0.02} onChange={setLrho} format={() => sig(rhoSet, 2)} color="var(--viz-8)" />
          <Slider label="Tamaño de la muestra autoseleccionada $n$" value={lnBig} min={4} max={8} step={0.05} onChange={setLnBig} format={() => intFmt(nBig)} color="var(--viz-2)" />
          <Slider label="Tamaño de la muestra aleatoria $n_s$" value={nSmall} min={100} max={5000} step={50} onChange={setNSmall} format={(v) => intFmt(v)} color="var(--viz-1)" />
          <Slider label="Tamaño de la población $N$" value={lN} min={6} max={9.6} step={0.05} onChange={setLN} format={() => intFmt(N)} />
          <Slider label="Proporción verdadera $p$" value={p} min={0.1} max={0.9} step={0.05} onChange={setP} format={(v) => num(v, 2)} />
          <Button onClick={() => setSeed((s) => s + 1)}>Otras 40 muestras aleatorias</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Error de la muestra aleatoria (típico, en puntos)" value={num(seSmall, 2)} color="var(--viz-1)" />
          <Readout label="Error de la autoseleccionada (real, en puntos)" value={num(err, 2)} color="var(--viz-2)" emphasis />
          <Readout label="Su error típico nominal (puntos)" value={sig(seBig)} />
          <Readout label="Sesgo en errores típicos, $\rho\sqrt{N}$, y cobertura real del IC nominal 95 %" value={`${num(z, 1)} y ${num(100 * cover, 1)} %`} emphasis />
          <Readout label="Equivale a una muestra aleatoria de" value={`${intFmt(Math.round(nEff))} personas`} color="var(--viz-8)" />
          <Readout label="Cruce: $\rho^*$ a partir del cual pierde" value={sig(rhoStar, 2)} />
          <Readout label="Si $y$ es Bernoulli($p$): respuesta relativa de $y=1$ frente a $y=0$" value={Number.isFinite(ratio) ? `${num(100 * (ratio - 1), 1)} % más` : 'solo responden los de y = 1'} />
          <Callout tone={outside ? 'warn' : 'good'}>
            <RichText text={calloutTxt} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`Estimaciones del porcentaje (verdad: ${num(truth, 0)} %)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={(v) => v} xTicks={linearTicks(lo, hi, narrow ? 4 : 6)} yTicks={[]} xLabel="estimación (%)" ariaLabel="Estimaciones de la muestra aleatoria y de la autoseleccionada frente a la verdad">
              <line x1={sxA(truth)} x2={sxA(truth)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.6} />
              <rect x={sxA(truth - 1.96 * seSmall)} y={mA.t} width={Math.max(1, sxA(truth + 1.96 * seSmall) - sxA(truth - 1.96 * seSmall))} height={hA - mA.t - mA.b} fill="var(--viz-1)" opacity={0.08} />
              {draws.map((d, i) => {
                const yy = rowSmall - 24 + ((i * 29) % 40);
                return <circle key={i} cx={sxA(truth + d * seSmall)} cy={Math.round(yy * 100) / 100} r={3.2} fill="var(--viz-1)" opacity={0.6} />;
              })}
              <line x1={sxA(truth + dShow * seSmall - 1.96 * seSmall)} x2={sxA(truth + dShow * seSmall + 1.96 * seSmall)} y1={rowSmall + 28} y2={rowSmall + 28} stroke="var(--viz-1)" strokeWidth={2.4} />
              <circle cx={sxA(truth + dShow * seSmall)} cy={rowSmall + 28} r={4.2} fill="var(--viz-1)" />
              <SvgText x={mA.l + 2} y={mA.t + 9} size={10.5} color="var(--viz-1)">
                {`${intFmt(nSmall)} al azar: 40 repeticiones y un IC del 95 %`}
              </SvgText>
              {/* autoseleccionada */}
              <line x1={sxA(truth + err - 1.96 * seBig)} x2={sxA(truth + err + 1.96 * seBig)} y1={rowBig} y2={rowBig} stroke="var(--viz-2)" strokeWidth={5} strokeLinecap="round" />
              <circle cx={sxA(truth + err)} cy={rowBig} r={5.2} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <line x1={sxA(truth)} x2={sxA(truth + err)} y1={rowBig + 16} y2={rowBig + 16} stroke="var(--viz-8)" strokeWidth={1.6} />
              <SvgText x={mA.l + 2} y={rowBig - 14} size={10.5} color="var(--viz-2)">
                {narrow
                  ? `${intFmt(nBig)} autoseleccionados: IC 95 % ±${sig(1.96 * seBig, 2)}`
                  : `${intFmt(nBig)} autoseleccionados: su IC nominal del 95 % (±${sig(1.96 * seBig, 2)} puntos)`}
              </SvgText>
              <SvgText x={Math.min(sxA(truth + err) + 4, wA - mA.r - 4)} y={rowBig + 29} size={10.5} color="var(--viz-8)" anchor={sxA(truth + err) > wA - 80 ? 'end' : 'start'}>
                {`error ${num(err, 2)} puntos`}
              </SvgText>
            </Frame>
          </div>
          <Legend
            items={[
              { label: 'verdad', color: 'var(--ink)', kind: 'line' },
              { label: 'muestra aleatoria', color: 'var(--viz-1)', kind: 'dot' },
              { label: 'autoseleccionada', color: 'var(--viz-2)', kind: 'dot' },
              { label: 'su sesgo', color: 'var(--viz-8)', kind: 'line' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text="Error en puntos porcentuales frente al tamaño (escala log-log)" />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={logTicks(2, Math.log10(0.95 * N), false)} yTicks={logTicks(ylo, yhi, false)} xLabel="tamaño de la muestra n" ariaLabel="Error típico de una muestra aleatoria y error de una autoseleccionada frente al tamaño">
              <path d={linePath(nGrid, seCurve, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
              <path d={linePath(nGrid, errCurve, sxB, syB)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} />
              <line x1={sxB(lnS)} x2={sxB(lnB)} y1={syB(Math.log10(seSmall))} y2={syB(Math.log10(seSmall))} stroke="var(--viz-1)" strokeWidth={1.2} strokeDasharray="4 3" />
              <line x1={sxB(lnB)} x2={sxB(lnB)} y1={syB(Math.log10(seSmall))} y2={syB(Math.log10(Math.max(err, 1e-12)))} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="4 3" />
              <circle cx={sxB(lnS)} cy={syB(Math.log10(seSmall))} r={5.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <circle cx={sxB(lnB)} cy={syB(Math.log10(Math.max(err, 1e-12)))} r={5.5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={sxB(nGrid[44])} y={syB(seCurve[44]) + 18} size={10.5} color="var(--viz-1)">
                MAS: error típico
              </SvgText>
              {Number.isFinite(errCurve[labelIdx]) && (
                <SvgText x={sxB(nGrid[labelIdx])} y={syB(errCurve[labelIdx]) - 9} size={10.5} color="var(--viz-2)" anchor={labelIdx > 60 ? 'end' : 'start'}>
                  {narrow ? 'error real' : 'autoseleccionada: error real'}
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.4rem', fontSize: '0.82rem', color: 'var(--ink-2)', lineHeight: 1.5 }}>
            <RichText text="La curva azul es el error típico de un MAS y también el error nominal de la muestra grande. Las dos curvas son paralelas: el error real es siempre $\rho\sqrt{N}$ veces el nominal. Un punto naranja por encima del azul dice que $n$ datos sesgados valen menos que $n_s$ datos aleatorios." />
          </div>
        </div>
      </div>
    </Widget>
  );
}
