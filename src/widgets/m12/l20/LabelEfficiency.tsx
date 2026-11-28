import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, panelTitle, TXT, SvgText, p2, buildReps, digitLabels, probeAccuracy, subsetOf, REP_LABEL, type RepKey } from './lib';

/*
  Interactivo «Cuántas etiquetas ahorra una representación» de m12-l20.
  Pregunta: ¿cuándo aporta una representación aprendida sin etiquetas, y cuándo no aporta nada?
  Datos: los 1797 dígitos de load_digits (digitsData.ts, 1347 de entrenamiento y 450 de test). Las representaciones
  (PCA, NMF de 16 átomos y k-means de 64 centros) se ajustaron sin etiquetas con el entrenamiento. La sonda lineal
  (mínimos cuadrados regularizados con la regularización elegida por validación cruzada solo con las etiquetas del
  presupuesto) se entrena aquí, en el navegador, sobre subconjuntos aleatorios de entrenamiento, y se mide en el test.
  Cada punto es la media de varias semillas (más cuanto menos etiquetas, que es donde más varía).
*/

const BUDGETS = [13, 27, 67, 135, 404, 1347];
const SEEDS = [10, 10, 8, 6, 3, 1];
const DIMS = [4, 8, 16, 32, 64];
const KEYS: RepKey[] = ['pix', 'pca', 'nmf', 'rp', 'km'];
const COLOR: Record<RepKey, string> = { pix: 'var(--ink-2)', pca: 'var(--viz-1)', nmf: 'var(--viz-3)', rp: 'var(--viz-7)', km: 'var(--viz-5)' };

type Curves = Partial<Record<RepKey, number[]>>;

/** Etiquetas que necesitarían los píxeles para llegar a la exactitud `acc` (interpolación lineal en log n de la curva de píxeles). */
function equivalentLabels(pix: number[], acc: number): number | null {
  if (acc <= pix[0]) return BUDGETS[0];
  for (let i = 1; i < BUDGETS.length; i++) {
    if (acc <= pix[i]) {
      const t = (acc - pix[i - 1]) / (pix[i] - pix[i - 1] || 1);
      return Math.exp(Math.log(BUDGETS[i - 1]) + t * (Math.log(BUDGETS[i]) - Math.log(BUDGETS[i - 1])));
    }
  }
  return null;
}

export default function LabelEfficiency({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [k, setK] = useState(16);
  const [bi, setBi] = useState(3);
  const [on, setOn] = useState<Record<RepKey, boolean>>({ pix: true, pca: true, nmf: true, rp: true, km: true });
  const [vs, setVs] = useState<RepKey>('km');
  const [curves, setCurves] = useState<Curves>({});
  const labels = useMemo(() => digitLabels(), []);

  // las curvas de píxeles, NMF y k-means no dependen de k: se calculan una vez; PCA y proyección aleatoria, para cada k
  useEffect(() => {
    let cancel = false;
    setCurves((c) => ({ pix: c.pix, nmf: c.nmf, km: c.km }));
    const reps = buildReps(k);
    const todo: RepKey[] = KEYS.filter((key) => key === 'pca' || key === 'rp' || !curves[key]);
    const run = (i: number) => {
      if (cancel || i >= todo.length) return;
      const key = todo[i];
      const accs = BUDGETS.map((m, b) => {
        let s = 0;
        for (let seed = 0; seed < SEEDS[b]; seed++) s += probeAccuracy(reps[key], labels, subsetOf(m, seed), seed);
        return s / SEEDS[b];
      });
      if (!cancel) setCurves((c) => ({ ...c, [key]: accs }));
      setTimeout(() => run(i + 1), 0);
    };
    const t = setTimeout(() => run(0), 0);
    return () => {
      cancel = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, labels]);

  const W = Math.max(260, w);
  const H = narrow ? 270 : 330;
  const m = { l: 44, r: 12, t: 12, b: 36 };
  const x0 = Math.log(BUDGETS[0]);
  const x1 = Math.log(BUDGETS[BUDGETS.length - 1]);
  const sx = (n: number) => p2(m.l + ((Math.log(n) - x0) / (x1 - x0)) * (W - m.l - m.r));
  const ylo = 0.3;
  const yhi = 1;
  const sy = (a: number) => p2(H - m.b - ((a - ylo) / (yhi - ylo)) * (H - m.t - m.b));
  const ready = KEYS.every((key) => curves[key]);
  const current = BUDGETS[bi];
  const pixCurve = curves.pix;
  const mine = curves[vs]?.[bi];
  const eq = pixCurve && mine !== undefined ? equivalentLabels(pixCurve, mine) : null;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setK(16);
        setBi(3);
        setVs('km');
        setOn({ pix: true, pca: true, nmf: true, rp: true, km: true });
      }}
      hint={en ? "Change the label budget and compare each curve with pixels. Change the PCA and random projection dimensions: at 64 PCA no longer compresses anything." : "Mueve el presupuesto de etiquetas y compara cada curva con la de píxeles. Cambia la dimensión de PCA y de la proyección aleatoria: con 64 la PCA ya no comprime nada."}
      controls={
        <>
          <Slider label={en ? "Available labels" : "Etiquetas disponibles"} value={bi} min={0} max={BUDGETS.length - 1} step={1} onChange={(v) => setBi(Math.round(v))} format={(v) => `${BUDGETS[Math.round(v)]} (${num((100 * BUDGETS[Math.round(v)]) / 1347, 0)} %)`} />
          <Slider label={en ? "PCA and projection dimension" : "Dimensión de PCA y de la proyección"} value={DIMS.indexOf(k)} min={0} max={DIMS.length - 1} step={1} onChange={(v) => setK(DIMS[Math.round(v)])} format={(v) => String(DIMS[Math.round(v)])} />
          <Segmented label={en ? "Compare with pixels" : "Comparar con píxeles"} value={vs} options={KEYS.filter((key) => key !== 'pix').map((key) => ({ value: key, label: key === 'pca' ? 'PCA' : key === 'nmf' ? 'NMF' : key === 'rp' ? (en ? "Random" : 'Aleatoria') : 'k-means' }))} onChange={setVs} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 0.9rem' }}>
            {KEYS.map((key) => (
              <Toggle key={key} label={(en && key === 'pix' ? 'Pixels' : REP_LABEL[key]) === 'PCA' ? `PCA (${k})` : key === 'rp' ? `${en ? 'Random' : 'Aleatoria'} (${k})` : (en && key === 'pix' ? 'Pixels' : REP_LABEL[key])} checked={on[key]} onChange={(v) => setOn((o) => ({ ...o, [key]: v }))} color={COLOR[key]} />
            ))}
          </div>
        </>
      }
      readouts={
        <>
          {KEYS.filter((key) => on[key]).map((key) => (
            <Readout key={key} label={`${key === 'pca' ? `PCA (${k})` : key === 'rp' ? `${en ? 'Random' : 'Aleatoria'} (${k})` : (en && key === 'pix' ? 'Pixels' : REP_LABEL[key])}, ${current} ${en ? 'labels' : 'etiquetas'}`} value={curves[key] ? num(curves[key]![bi], 3) : '...'} color={COLOR[key]} />
          ))}
          <Readout
            label={`${en ? 'Pixel labels to match' : 'Etiquetas de píxeles para igualar a'} ${vs === 'pca' ? `PCA (${k})` : vs === 'rp' ? `${en ? 'random' : 'aleatoria'} (${k})` : (en && vs === 'pix' ? 'Pixels' : REP_LABEL[vs])}`}
            value={!ready ? '...' : eq === null ? (en ? "more than 1347" : 'más de 1347') : eq <= BUDGETS[0] + 0.5 ? `${BUDGETS[0]} ${en ? 'or fewer' : 'o menos'}` : `${en ? 'about' : 'unas'} ${num(eq, 0)}`}
            emphasis
          />
          <Callout tone="info">
            <RichText
              text={
                vs === 'km'
                  ? (en ? "The k-means triangle activation is **nonlinear**: it groups similar digits and a linear boundary on it separates classes that pixels do not. With few labels the savings are large." : 'La activación triangular de k-means es **no lineal**: agrupa los dígitos por parecido y una frontera lineal sobre ella separa clases que sobre los píxeles no. Con pocas etiquetas el ahorro es grande.')
                  : vs === 'nmf'
                    ? (en ? "NMF is also nonlinear (each code solves a nonnegative constrained problem), but 16 atoms compress too much: it helps somewhat with very few labels and falls below pixels when there are enough." : 'NMF también es no lineal (cada código resuelve un problema con restricción de no negatividad), pero 16 átomos comprimen demasiado: ayuda algo con muy pocas etiquetas y queda por debajo de los píxeles cuando hay suficientes.')
                    : (en ? "PCA and random projection are **linear** maps of the pixels: the best risk of a linear probe on them never improves on a probe over pixels. With finite data they can only help through regularization (fewer dimensions and parameters to fit)." : 'PCA y la proyección aleatoria son aplicaciones **lineales** de los píxeles: el mejor riesgo de una sonda lineal sobre ellas nunca mejora el de una sonda sobre los píxeles. Con datos finitos solo pueden ayudar regularizando (menos dimensiones, menos parámetros que ajustar).')
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>{en ? 'Linear probe test accuracy versus labels used (logarithmic horizontal axis)' : 'Exactitud de la sonda lineal en el test frente a las etiquetas usadas (eje horizontal logarítmico)'}</div>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={en ? "Accuracy versus number of labels for five representations" : "Exactitud frente al número de etiquetas para cinco representaciones"} style={{ display: 'block', maxWidth: '100%' }}>
          {[0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((a) => (
            <g key={a}>
              <line x1={m.l} x2={W - m.r} y1={sy(a)} y2={sy(a)} stroke="var(--viz-grid)" />
              <text x={m.l - 6} y={sy(a) + 4} textAnchor="end" style={TXT}>
                {num(a, 1)}
              </text>
            </g>
          ))}
          {BUDGETS.map((n) => (
            <g key={n}>
              <line x1={sx(n)} x2={sx(n)} y1={H - m.b} y2={H - m.b + 4} stroke="var(--axis)" />
              <text x={sx(n)} y={H - m.b + 16} textAnchor="middle" style={TXT}>
                {n}
              </text>
              <text x={sx(n)} y={H - m.b + 28} textAnchor="middle" style={{ ...TXT, fontSize: 9.5, fill: 'var(--ink-3)' }}>
                {num((100 * n) / 1347, 0)} %
              </text>
            </g>
          ))}
          <line x1={sx(current)} x2={sx(current)} y1={m.t} y2={H - m.b} stroke="var(--ink-3)" strokeDasharray="3 3" />
          {KEYS.filter((key) => on[key] && curves[key]).map((key) => (
            <g key={key}>
              <path d={curves[key]!.map((a, i) => `${i ? 'L' : 'M'}${sx(BUDGETS[i])},${sy(a)}`).join('')} fill="none" stroke={COLOR[key]} strokeWidth={key === 'pix' ? 2.4 : 2} strokeDasharray={key === 'pix' ? '6 4' : undefined} />
              {curves[key]!.map((a, i) => (
                <circle key={i} cx={sx(BUDGETS[i])} cy={sy(a)} r={i === bi ? 5 : 3} fill={COLOR[key]} stroke="var(--viz-surface)" strokeWidth={1.5} />
              ))}
            </g>
          ))}
          <SvgText x={W - m.r} y={H - m.b - 6} anchor="end" size={10.5} weight={500} color="var(--ink-3)">
            {en ? 'training labels used' : 'etiquetas de entrenamiento usadas'}
          </SvgText>
        </svg>
        <Legend items={KEYS.map((key) => ({ label: key === 'pca' ? `PCA (${k})` : key === 'rp' ? `${en ? 'random' : 'aleatoria'} (${k})` : (en && key === 'pix' ? 'Pixels' : REP_LABEL[key]), color: COLOR[key], kind: key === 'pix' ? ('dash' as const) : ('line' as const) }))} />
      </div>
    </Widget>
  );
}
