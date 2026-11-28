import type { Locale } from '@/lib/i18n';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, LineChart, Plot, HeatmapImage, usePlot, useThemeTokens, num, pct, r2, rng, useNarrow } from '@/widgets/kit';
import { buildArora, evalArora, aroraPredict, P_GRID, LABEL_SEEDS, N_TEST_MOONS, mix, type AroraEngine, type AroraPoint } from './lib';

/*
  Interactivo 1 de m13-l18: la cota que distingue etiquetas reales de aleatorias.
  Modelo explícito (el mismo de la celda «La cota frente al ruido de etiquetas»): dos lunas con ruido gaussiano 0.1,
  n puntos de entrenamiento y 1000 de test, embebidos en la esfera de R³ como (z₁ − 0.5, z₂ − 0.25, 1)/norma.
  Se calcula el NTK analítico H∞ de una red ReLU de dos capas, H∞ᵢⱼ = u(π − arccos u)/(2π), y para cada fracción p
  de etiquetas aleatorizadas (cada etiqueta se sustituye con probabilidad p por un signo uniforme, en entrenamiento y
  en test) la cantidad √(2yᵀ(H∞)⁻¹y/n) y el error 0-1 en test de la regresión kernel sin ridge con H∞, que es el
  predictor al que converge la red ancha. Cada punto de las curvas promedia 4 sorteos de etiquetas.
*/

const C_BOUND = 'var(--viz-1)';
const C_ERR = 'var(--viz-8)';
const C_CLEAN = 'var(--viz-3)';
const X_DOM: [number, number] = [-1.4, 2.4];
const Y_DOM: [number, number] = [-1.0, 1.5];

function Points({ E, y }: { E: AroraEngine; y: Float64Array }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {Array.from(y, (lab, i) => {
        const flipped = lab !== E.ytr[i];
        const c = lab > 0 ? 'var(--div-pos)' : 'var(--div-neg)';
        return (
          <circle
            key={i}
            cx={r2(sx(E.ztr[2 * i]))}
            cy={r2(sy(E.ztr[2 * i + 1]))}
            r={flipped ? 3.6 : 2.8}
            fill={c}
            stroke={flipped ? 'var(--ink)' : 'none'}
            strokeWidth={flipped ? 1.3 : 0}
            opacity={0.9}
          />
        );
      })}
    </g>
  );
}

export default function AroraBoundLabels({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const tk = useThemeTokens();
  const [n, setN] = useState<'100' | '200' | '400'>('200');
  const [pi, setPi] = useState(4); // p = 0.2
  const [labelSeed, setLabelSeed] = useState(0);
  const [E, setE] = useState<AroraEngine | null>(null);
  const [curve, setCurve] = useState<AroraPoint[] | null>(null);

  useEffect(() => {
    let alive = true;
    setE(null);
    setCurve(null);
    const t = setTimeout(() => {
      const eng = buildArora(Number(n), 1, rng);
      if (!alive) return;
      setE(eng);
      const pts: AroraPoint[] = [];
      let k = 0;
      const step = () => {
        if (!alive) return;
        for (let q = 0; q < 3 && k < P_GRID.length; q++, k++) pts.push(evalArora(eng, P_GRID[k]));
        setCurve([...pts]);
        if (k < P_GRID.length) setTimeout(step, 0);
      };
      step();
    }, 20);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [n]);

  const p = P_GRID[pi];
  const cur = useMemo(() => (E ? evalArora(E, p, labelSeed) : null), [E, p, labelSeed]);
  const f = useCallback((x: number, y: number) => (E && cur ? aroraPredict(E, cur.alpha, x, y) : 0), [E, cur]);
  const heat = useCallback((v: number) => (v >= 0 ? mix(tk.surface, tk.divPos, 0.32) : mix(tk.surface, tk.divNeg, 0.32)), [tk.surface, tk.divPos, tk.divNeg]);

  const flips = cur && E ? Array.from(cur.yNoisy).filter((v, i) => v !== E.ytr[i]).length : 0;
  const clean = curve?.[0];
  const ready = curve && curve.length === P_GRID.length;

  let status: { tone: 'info' | 'warn' | 'good'; text: string } | null = null;
  if (cur && clean) {
    if (p === 0) status = { tone: 'good', text: (en ? `Real labels give a value of ${num(cur.bound, 2)}. It falls as $n$ grows (try 100, 200, and 400). It remains above 1, so it gives no informative bound on a loss in $[0, 1]$. The ordering is what matters here.` : `Etiquetas reales: la cantidad vale ${num(cur.bound, 2)} y baja al aumentar $n$ (prueba 100, 200 y 400). Sigue siendo mayor que 1, así que como cota de una pérdida en $[0, 1]$ todavía no dice nada: lo que importa es cómo se ordena.`) };
    else if (p >= 0.75) status = { tone: 'warn', text: (en ? `Almost all noise. The wide network still interpolates (training error 0), but $\\vb{y}\\T(\\mat{H}^\\infty)^{-1}\\vb{y}$ is ${num(cur.quad / clean.quad, 0)} times its value for real labels, and the test error approaches 0.5.` : `Casi todo ruido: la red ancha interpola igual de bien (error de entrenamiento 0), pero $\\vb{y}\\T(\\mat{H}^\\infty)^{-1}\\vb{y}$ es ${num(cur.quad / clean.quad, 0)} veces la de las etiquetas reales y el error de test se acerca a 0.5.`) };
    else status = { tone: 'info', text: (en ? `With ${pct(p, 0)} randomized labels, the quantity rises from ${num(clean.bound, 2)} to ${num(cur.bound, 2)} and the test error rises from ${pct(clean.errNoisy, 1)} to ${pct(cur.errNoisy, 1)}.` : `Con un ${pct(p, 0)} de etiquetas aleatorizadas la cantidad pasa de ${num(clean.bound, 2)} a ${num(cur.bound, 2)} y el error de test de ${pct(clean.errNoisy, 1)} a ${pct(cur.errNoisy, 1)}: las dos crecen a la vez.`) };
  }

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setN('200');
        setPi(4);
        setLabelSeed(0);
      }}
      hint={en ? "Increase the fraction of randomized labels and watch both the bound and the error rise. With real labels, increase $n$ to see the bound fall." : "Mueve la fracción de etiquetas aleatorizadas y mira subir a la vez la cota y el error. Cambia $n$ con etiquetas reales: la cota baja."}
      controls={
        <>
          <Slider label={en ? "Fraction $p$ of randomized labels" : "Fracción $p$ de etiquetas aleatorizadas"} value={pi} min={0} max={P_GRID.length - 1} step={1} onChange={(v) => setPi(Math.round(v))} format={(v) => num(P_GRID[Math.round(v)], 2)} color={C_BOUND} />
          <Segmented<'100' | '200' | '400'>
            label={en ? "Training points $n$" : "Puntos de entrenamiento $n$"}
            value={n}
            onChange={setN}
            options={[
              { value: '100', label: '100' },
              { value: '200', label: '200' },
              { value: '400', label: '400' },
            ]}
          />
          <Button onClick={() => setLabelSeed((s) => (s + 1) % LABEL_SEEDS)}>{en ? 'Draw new labels' : 'Otro sorteo de etiquetas'} ({labelSeed + 1}/{LABEL_SEEDS})</Button>
        </>
      }
      readouts={
        cur && E ? (
          <>
            <Readout label={en ? "$\\sqrt{2\\vb{y}\\T(\\mat{H}^\\infty)^{-1}\\vb{y}/n}$ (average of 4 draws)" : "$\\sqrt{2\\vb{y}\\T(\\mat{H}^\\infty)^{-1}\\vb{y}/n}$ (media de 4 sorteos)"} value={num(cur.bound, 3)} color={C_BOUND} emphasis />
            <Readout label={en ? "Test error with labels from the same distribution" : "Error de test con etiquetas de la misma distribución"} value={pct(cur.errNoisy, 1)} color={C_ERR} />
            <Readout label={en ? "Test error against clean labels" : "Error de test frente a las etiquetas limpias"} value={pct(cur.errClean, 1)} color={C_CLEAN} />
            <Readout label={en ? "Labels changed in this draw" : "Etiquetas cambiadas en este sorteo"} value={(en ? `${flips} of ${E.n}` : `${flips} de ${E.n}`)} />
            <Readout label="$\lambda_{\min}(\mat{H}^\infty)$" value={E.lamMin.toExponential(2).replace('-', '−')} />
            {status && (
              <Callout tone={status.tone}>
                <RichText text={status.text} />
              </Callout>
            )}
          </>
        ) : (
          <Readout label={en ? "Status" : "Estado"} value={en ? "Computing the kernel…" : "calculando el kernel…"} />
        )
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)', marginBottom: 4 }}>
            <RichText text={en ? "Training data and decision boundary of the kernel predictor $\\mathrm{sign}\\,\\mat{H}^\\infty(\\vb{x}, \\mat{X})(\\mat{H}^\\infty)^{-1}\\vb{y}$. Outlined points have changed labels." : "Entrenamiento y frontera del predictor kernel $\\mathrm{sign}\\,\\mat{H}^\\infty(\\vb{x}, \\mat{X})(\\mat{H}^\\infty)^{-1}\\vb{y}$ (con borde: etiqueta cambiada)"} />
          </div>
          <Plot x={X_DOM} y={Y_DOM} equal axes={false} height={narrow ? 230 : 290} ariaLabel={en ? "Two moons with the decision boundary of NTK kernel regression" : "Dos lunas con la frontera de decisión de la regresión kernel con el NTK"}>
            {E && cur && <HeatmapImage f={f} color={heat} resolution={narrow ? 70 : 100} />}
            {E && cur && <Points E={E} y={cur.yNoisy} />}
          </Plot>
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.4rem' }}>
          {curve ? (
            <>
              <LineChart
                height={narrow ? 170 : 160}
                marker={p}
                endDots={false}
                series={[{ name: (en ? "bound √(2yᵀH⁻¹y/n)" : 'cota √(2yᵀH⁻¹y/n)'), points: curve.map((q) => [q.p, q.bound] as [number, number]), color: C_BOUND }]}
                x={{ label: (en ? "randomized fraction p" : 'fracción aleatorizada p'), domain: [0, 1] }}
                y={{ label: (en ? "quantity from Arora et al." : 'cantidad de Arora et al.'), domain: [0, Math.max(...curve.map((q) => q.bound)) * 1.05] }}
              />
              <LineChart
                height={narrow ? 170 : 160}
                marker={p}
                endDots={false}
                series={[
                  { name: (en ? "test error (same distribution)" : 'error de test (misma distribución)'), points: curve.map((q) => [q.p, q.errNoisy] as [number, number]), color: C_ERR },
                  { name: (en ? "against clean labels" : 'frente a etiquetas limpias'), points: curve.map((q) => [q.p, q.errClean] as [number, number]), color: C_CLEAN, dashed: true },
                ]}
                x={{ label: (en ? "randomized fraction p" : 'fracción aleatorizada p'), domain: [0, 1] }}
                y={{ label: (en ? `0–1 error (${N_TEST_MOONS} points)` : `error 0-1 (${N_TEST_MOONS} puntos)`), domain: [0, 0.6] }}
              />
              {!ready && <div style={{ fontSize: '0.8rem', color: 'var(--ink-3)' }}>Calculando la curva ({curve.length}/{P_GRID.length})…</div>}
            </>
          ) : (
            <div style={{ height: 300, display: 'grid', placeItems: 'center', color: 'var(--ink-3)' }}>{en ? 'Computing the kernel…' : 'Calculando el kernel…'}</div>
          )}
        </div>
      </div>
    </Widget>
  );
}
