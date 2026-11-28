import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Polygon, Segment, Select, Button, Readout, Callout, RichText, Legend, Player, useStepper, useNarrow, rng, num, VIZ } from '@/widgets/kit';
import { voseSteps } from './lib';
import { PlotText, Dots } from './PlotText';

/*
  Interactivo 5 de m09-l17: la mesa de alias de Vose.
  Pregunta: ¿cómo se convierte cualquier distribución sobre n valores en n columnas de altura 1 con, como mucho,
  dos colores cada una, de modo que muestrear cueste un entero y una comparación?
  Se escalan las probabilidades a n·p_i. Cada paso toma una columna pequeña (n·p_s < 1) y una grande, rellena la
  pequeña hasta 1 con el exceso de la grande (alias) y devuelve la grande a la lista que le toque. Al terminar,
  cada dardo elige columna uniforme y una altura uniforme: por debajo de prob[j] sale j, por encima alias[j].
  Las frecuencias observadas convergen a p. Todo sale de voseSteps (lib.ts), la misma construcción que el
  ejercicio de código pide implementar.
*/

type Key = 'six' | 'zipf' | 'peak';
const DISTS: Record<Key, { label: string; p: number[] }> = {
  six: { label: 'Seis valores', p: [0.3, 0.25, 0.2, 0.12, 0.08, 0.05] },
  zipf: { label: 'Zipf con 8 valores', p: (() => { const w = Array.from({ length: 8 }, (_, i) => 1 / (i + 1)); const s = w.reduce((a, b) => a + b, 0); return w.map((x) => x / s); })() },
  peak: { label: 'Uno domina', p: [0.6, 0.1, 0.1, 0.08, 0.07, 0.05] },
};

export default function AliasBuilder({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const distLabel = (q: Key) => locale === 'en' ? ({ six: 'Six values', zipf: 'Zipf with 8 values', peak: 'One dominates' })[q] : DISTS[q].label;
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('six');
  const [darts, setDarts] = useState(1000);
  const p = DISTS[key].p;
  const n = p.length;
  const { steps, prob, alias } = useMemo(() => voseSteps(p), [p]);
  const stepper = useStepper(steps.length, { interval: 900, startAtEnd: true });
  const k = Math.min(stepper.step, steps.length - 1);
  const st = steps[k];
  const built = k === steps.length - 1;
  const ymax = Math.max(1.15, ...steps[0].q) * 1.08;

  const samples = useMemo(() => {
    const R = rng(21);
    const pts: { x: number; y: number; cat: number }[] = [];
    const freq = new Array(n).fill(0);
    for (let i = 0; i < darts; i++) {
      const j = Math.min(n - 1, Math.floor(R.uniform() * n));
      const y = R.uniform();
      const cat = y < prob[j] ? j : alias[j];
      freq[cat]++;
      pts.push({ x: j + 0.08 + 0.84 * R.uniform(), y, cat });
    }
    return { pts: pts.slice(-500), freq };
  }, [darts, n, prob, alias]);

  const chi2 = darts > 0 ? samples.freq.reduce((s, o, i) => s + (o - darts * p[i]) ** 2 / (darts * p[i]), 0) : 0;

  const desc = (() => {
    if (locale === 'en') {
      if (k === 0) return `Scaled columns $n p_i$ with $n = ${n}$. Small (below 1): ${st.smallList.map((i) => i + 1).join(', ') || 'none'}. Large: ${st.largeList.map((i) => i + 1).join(', ')}.`;
      if (built) return 'Table complete: $n$ columns of height 1, each with its own value below and at most one alias above.';
      return `Column ${st.small + 1} (small) is filled to 1 with excess from column ${st.large + 1}, which falls to ${num(st.q[st.large], 3)} and moves to the ${st.q[st.large] < 1 ? 'small' : 'large'} list.`;
    }
    if (k === 0) return `Columnas escaladas $n p_i$ con $n = ${n}$. Pequeñas (bajo la línea 1): ${st.smallList.map((i) => i + 1).join(', ') || 'ninguna'}. Grandes: ${st.largeList.map((i) => i + 1).join(', ')}.`;
    if (built) return 'Mesa terminada: $n$ columnas de altura 1, cada una con su valor abajo y como mucho un alias arriba.';
    return `La columna ${st.small + 1} (pequeña) se completa hasta 1 con el exceso de la ${st.large + 1}, que baja a ${num(st.q[st.large], 3)} y pasa a la lista de ${st.q[st.large] < 1 ? 'pequeñas' : 'grandes'}.`;
  })();

  return (
    <Widget locale={locale}
      onReset={() => {
        setKey('six');
        setDarts(1000);
        stepper.setPlaying(false);
        stepper.setStep(Number.MAX_SAFE_INTEGER);
      }}
      hint={tr("Avanza la construcción paso a paso. Cuando la mesa esté terminada, lanza dardos: columna al azar y altura al azar.", "Advance the construction step by step. Once the table is complete, throw darts: random column and random height.")}
      controls={
        <>
          <Select label={tr("Distribución", "Distribution")} value={key} options={(Object.keys(DISTS) as Key[]).map((q) => ({ value: q, label: distLabel(q) }))} onChange={(v) => { setKey(v); setDarts(0); stepper.reset(); }} />
          <Player stepper={stepper} label={(s) => (s === 0 ? tr("inicio", "start") : s >= steps.length - 1 ? tr("mesa terminada", "table complete") : `${tr('paso', 'step')} ${s} ${tr('de', 'of')} ${steps.length - 2}`)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" disabled={!built} onClick={() => setDarts((d) => d + 200)}>{tr("+200 dardos", "+200 darts")}</Button>
            <Button disabled={!built} onClick={() => setDarts((d) => d + 5000)}>+5000</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Callout tone={built ? 'good' : 'info'}>
            <RichText text={desc} />
          </Callout>
          {built && <Readout label={tr("Dardos lanzados", "Darts thrown")} value={String(darts)} />}
          {built && darts > 0 && <Readout label={`$\\chi^2$ ${tr('con', 'with')} ${n - 1} ${tr('grados de libertad (media', 'degrees of freedom (mean')} ${n - 1})`} value={num(chi2, 2)} />}
        </>
      }
    >
      <Plot x={[-0.1, n + 0.1]} y={[0, ymax]} equal={false} height={narrow ? 220 : 270} grid={false} ticks={false} ariaLabel={tr("Columnas de la mesa de alias", "Alias table columns")}>
        {Array.from({ length: n }, (_, i) => {
          const isS = i === st.small;
          const isL = i === st.large;
          if (st.done[i]) {
            const own = st.prob[i];
            return (
              <g key={i}>
                <Polygon points={[[i + 0.06, 0], [i + 0.94, 0], [i + 0.94, own], [i + 0.06, own]]} fill={VIZ(i + 1)} fillOpacity={0.75} stroke={isS ? 'var(--ink)' : undefined} width={isS ? 2 : 0} />
                {own < 0.999 && <Polygon points={[[i + 0.06, own], [i + 0.94, own], [i + 0.94, 1], [i + 0.06, 1]]} fill={VIZ(st.alias[i] + 1)} fillOpacity={0.4} stroke={isS ? 'var(--ink)' : undefined} width={isS ? 2 : 0} />}
                {own < 0.93 && <PlotText at={[i + 0.5, (own + 1) / 2]}>{`→ ${st.alias[i] + 1}`}</PlotText>}
              </g>
            );
          }
          const h = st.q[i];
          return (
            <Polygon key={i} points={[[i + 0.06, 0], [i + 0.94, 0], [i + 0.94, h], [i + 0.06, h]]} fill={VIZ(i + 1)} fillOpacity={isL ? 0.75 : 0.5} stroke={isL ? 'var(--ink)' : undefined} width={isL ? 2 : 0} />
          );
        })}
        <Segment from={[-0.1, 1]} to={[n + 0.1, 1]} color="var(--ink-2)" width={1.25} dashed />
        {Array.from({ length: n }, (_, i) => (
          <PlotText key={`l${i}`} at={[i + 0.5, ymax * 0.95]}>{`${i + 1}`}</PlotText>
        ))}
        {built && <Dots pts={samples.pts.map((d) => ({ x: d.x, y: d.y, color: VIZ(d.cat + 1) }))} r={narrow ? 1.8 : 2.2} opacity={0.9} />}
      </Plot>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.15rem 0.25rem' }}>
        <RichText text={tr("Probabilidad $p_i$ (contorno) y frecuencia observada (relleno)", "Probability $p_i$ (outline) and observed frequency (fill)")} />
      </div>
      <Plot x={[-0.1, n + 0.1]} y={[0, Math.max(...p) * 1.25]} equal={false} height={narrow ? 110 : 130} grid={false} ticks={false} ariaLabel={tr("Probabilidades y frecuencias observadas", "Probabilities and observed frequencies")}>
        {p.map((pi, i) => (
          <g key={i}>
            <Polygon points={[[i + 0.15, 0], [i + 0.85, 0], [i + 0.85, pi], [i + 0.15, pi]]} fill="none" fillOpacity={0} stroke="var(--ink-2)" width={1.5} />
            {built && darts > 0 && <Polygon points={[[i + 0.25, 0], [i + 0.75, 0], [i + 0.75, samples.freq[i] / darts], [i + 0.25, samples.freq[i] / darts]]} fill={VIZ(i + 1)} fillOpacity={0.75} width={0} />}
            <PlotText at={[i + 0.5, pi]} offset={[0, -9]}>{num(pi, 3)}</PlotText>
          </g>
        ))}
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend items={[{ label: tr("línea de altura 1 (la media de las columnas escaladas)", "height 1 line (the mean of the scaled columns)"), color: 'var(--ink-2)', kind: 'dash' }, { label: tr("columna activa en el paso (borde)", "active column in this step (border)"), color: 'var(--ink)', kind: 'line' }]} />
      </div>
    </Widget>
  );
}
