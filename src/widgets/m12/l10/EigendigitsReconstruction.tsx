import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Toggle, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { ChartFrame, useChart, pathOf, niceTicks } from './chart';
import { DIGITS_COMPONENTS, DIGITS_EIG, DIGITS_LABELS, DIGITS_MEAN, DIGITS_MSE_TEST, DIGITS_MSE_TRAIN, DIGITS_PIXELS } from './digitsData';
import { dotv, fx, num, panelTitle, r2, useNarrow } from './lib';

/*
  Interactivo 3 de m12-l10: reconstruir con k componentes.
  Datos reales (digitsData.ts): sklearn load_digits, PCA ajustada SOLO con los 899 dígitos de entrenamiento (índices pares);
  los dígitos que se muestran (36 por clase) son del conjunto de prueba (índices impares), de modo que cada reconstrucción es "fuera de muestra".
  Reconstrucción: x̂ = μ + Σ_{j<k} ((x − μ)·v_j) v_j. Las curvas de error medio por k vienen del mismo script (entrenamiento y prueba).
*/

const SAMPLES = DIGITS_PIXELS.map((s) => Array.from(s, (ch) => parseInt(ch, 17)));
const PER = 36;
const SCORES12 = SAMPLES.map((x) => {
  const xc = x.map((v, j) => v - DIGITS_MEAN[j]);
  return [dotv(xc, DIGITS_COMPONENTS[0]), dotv(xc, DIGITS_COMPONENTS[1])] as [number, number];
});
const TOT = DIGITS_EIG.reduce((s, v) => s + v, 0);
const CUM = DIGITS_EIG.reduce<number[]>((acc, v) => [...acc, (acc.length ? acc[acc.length - 1] : 0) + v / TOT], []);

const grey = (v: number) => `color-mix(in srgb, var(--ink) ${Math.round(Math.max(0, Math.min(1, v)) * 100)}%, var(--viz-surface))`;
const div = (v: number) => {
  const a = Math.round(Math.min(1, Math.abs(v)) * 100);
  return `color-mix(in srgb, ${v >= 0 ? 'var(--viz-2)' : 'var(--viz-1)'} ${a}%, var(--viz-surface))`;
};

/** Imagen 8x8 con rects de 1x1; `fill` decide el color de cada valor. */
function Img8({ vals, fill, label, dim = false }: { vals: number[]; fill: (v: number) => string; label: string; dim?: boolean }) {
  return (
    <svg viewBox="0 0 8 8" role="img" aria-label={label} style={{ display: 'block', width: '100%', height: 'auto', opacity: dim ? 0.35 : 1, border: '1px solid var(--viz-grid)' }} shapeRendering="crispEdges">
      {vals.map((v, i) => (
        <rect key={i} x={i % 8} y={Math.floor(i / 8)} width={1.02} height={1.02} style={{ fill: fill(v) }} />
      ))}
    </svg>
  );
}

const CLASSES = Array.from({ length: 10 }, (_, c) => ({ value: String(c), label: `Dígito ${c}` }));

export default function EigendigitsReconstruction({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [cls, setCls] = useState('3');
  const [ej, setEj] = useState(5);
  const [k, setK] = useState(10);
  const [showComps, setShowComps] = useState(true);
  const narrow = useNarrow();
  const idx = Number(cls) * PER + (ej - 1);
  const x = SAMPLES[idx];

  const R = useMemo(() => {
    const xc = x.map((v, j) => v - DIGITS_MEAN[j]);
    const coef = DIGITS_COMPONENTS.map((v) => dotv(xc, v));
    const xhat = DIGITS_MEAN.slice();
    for (let j = 0; j < k; j++) for (let p = 0; p < 64; p++) xhat[p] += coef[j] * DIGITS_COMPONENTS[j][p];
    const res = x.map((v, p) => v - xhat[p]);
    return { xhat, res, err: res.reduce((s, v) => s + v * v, 0), coef };
  }, [x, k]);

  const c1 = useChart([0, 64], [0, 1260], narrow ? 190 : 200, { l: 46, r: 10, t: 8, b: 30 });
  const xs = SCORES12.map((s) => s[0]);
  const ys = SCORES12.map((s) => s[1]);
  const xd: [number, number] = [Math.floor(Math.min(...xs) / 5) * 5 - 2, Math.ceil(Math.max(...xs) / 5) * 5 + 2];
  const yd: [number, number] = [Math.floor(Math.min(...ys) / 5) * 5 - 2, Math.ceil(Math.max(...ys) / 5) * 5 + 2];
  const c2 = useChart(xd, yd, narrow ? 220 : 260, { l: 36, r: 10, t: 8, b: 28 });
  const curveTr = DIGITS_MSE_TRAIN.map((v, i) => [i, v] as [number, number]);
  const curveTe = DIGITS_MSE_TEST.map((v, i) => [i, v] as [number, number]);
  const sel = SCORES12[idx];
  const shownComps = 16;

  return (
    <Widget
      onReset={() => {
        setCls('3');
        setEj(5);
        setK(10);
        setShowComps(true);
      }}
      hint={en ? "Move $k$ from 0 to 64 and see when the digit becomes legible. Then change digit: the components are shared by all." : "Mueve $k$ de 0 a 64 y mira cuándo el dígito se vuelve legible. Después cambia de dígito: las componentes son las mismas para todos."}
      controls={
        <>
          <Slider label={en ? "Number of components $k$" : "Número de componentes $k$"} value={k} min={0} max={64} step={1} onChange={setK} format={(v) => String(v)} color="var(--viz-2)" />
          <Select label={en ? "Digit class" : "Clase del dígito"} value={cls} options={en ? CLASSES.map((c) => ({ ...c, label: 'Digit ' + c.value })) : CLASSES} onChange={setCls} />
          <Slider label={en ? "Example of this class" : "Ejemplo de esa clase"} value={ej} min={1} max={PER} step={1} onChange={setEj} format={(v) => String(v)} />
          <Toggle label={en ? "Show the first 16 components" : "Mostrar las 16 primeras componentes"} checked={showComps} onChange={setShowComps} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Variance explained with $k$ (training)" : "Varianza explicada con $k$ (entrenamiento)"} value={`${num((k ? CUM[k - 1] : 0) * 100, 1)} %`} emphasis />
          <Readout label={en ? "Error for this digit $\\lVert \\mathbf{x} - \\hat{\\mathbf{x}} \\rVert^2$" : "Error de este dígito $\\lVert \\mathbf{x} - \\hat{\\mathbf{x}} \\rVert^2$"} value={fx(R.err, 1)} color="var(--viz-8)" />
          <Readout label={en ? "Mean test error with $k$" : "Error medio en prueba con $k$"} value={fx(DIGITS_MSE_TEST[k], 1)} />
          <Readout label={en ? "Mean training error with $k$" : "Error medio en entrenamiento con $k$"} value={fx(DIGITS_MSE_TRAIN[k], 1)} />
          <Callout tone="info">
            <RichText text={en ? `You store ${k} numbers instead of 64 (${num((k / 64) * 100, 0)} %) plus components shared across all digits.` : `Guardas ${k} números en lugar de 64 (${num((k / 64) * 100, 0)} %) más las componentes, que se comparten con todos los dígitos.`} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.6rem', maxWidth: 520 }}>
        <figure style={{ margin: 0, minWidth: 0 }}>
          <Img8 vals={x} fill={(v) => grey(v / 16)} label={en ? "Original digit" : "Dígito original"} />
          <figcaption style={{ ...panelTitle, margin: '0.25rem 0 0', textAlign: 'center' }}>original</figcaption>
        </figure>
        <figure style={{ margin: 0, minWidth: 0 }}>
          <Img8 vals={R.xhat} fill={(v) => grey(v / 16)} label={`${en ? "Reconstruction with" : "Reconstrucción con"} ${k} ${en ? "components" : "componentes"}`} />
          <figcaption style={{ ...panelTitle, margin: '0.25rem 0 0', textAlign: 'center' }}>
            <RichText text={`${en ? "reconstruction" : "reconstrucción"}, $k = ${k}$`} />
          </figcaption>
        </figure>
        <figure style={{ margin: 0, minWidth: 0 }}>
          <Img8 vals={R.res} fill={(v) => div(v / 10)} label={en ? "Residual" : "Residuo"} />
          <figcaption style={{ ...panelTitle, margin: '0.25rem 0 0', textAlign: 'center' }}>{en ? "residual" : "residuo"}</figcaption>
        </figure>
      </div>

      {showComps && (
        <>
          <div style={{ ...panelTitle, marginTop: '0.7rem' }}>
            <RichText text={en ? "The first 16 components as images (orange positive, blue negative). Components used in reconstruction are fully opaque." : "Las 16 primeras componentes como imágenes (naranja positivo, azul negativo). Las usadas en la reconstrucción están a plena opacidad."} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: '0.3rem' }}>
            {DIGITS_COMPONENTS.slice(0, shownComps).map((v, j) => {
              const m = Math.max(...v.map(Math.abs));
              return <Img8 key={j} vals={v} fill={(w) => div(w / m)} label={`${en ? "Component" : "Componente"} ${j + 1}`} dim={j >= k} />;
            })}
          </div>
        </>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.9rem', marginTop: '0.8rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Mean squared reconstruction error versus $k$" : "Error cuadrático medio de reconstrucción frente a $k$"} />
          </div>
          <ChartFrame c={c1} xLabel="k" xTicks={[0, 16, 32, 48, 64]} ariaLabel={en ? "Training and test reconstruction error versus number of components" : "Error de reconstrucción en entrenamiento y prueba frente al número de componentes"}>
            <path d={pathOf(curveTr, c1.sx, c1.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
            <path d={pathOf(curveTe, c1.sx, c1.sy)} fill="none" stroke="var(--viz-8)" strokeWidth={2.2} strokeDasharray="6 4" />
            <line x1={c1.sx(k)} x2={c1.sx(k)} y1={c1.sy(0)} y2={c1.sy(1260)} stroke="var(--viz-2)" strokeWidth={1.4} strokeDasharray="5 4" />
            <circle cx={c1.sx(k)} cy={c1.sy(DIGITS_MSE_TEST[k])} r={5} fill="var(--viz-8)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            <circle cx={c1.sx(k)} cy={c1.sy(DIGITS_MSE_TRAIN[k])} r={5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </ChartFrame>
          <Legend
            items={[
              { label: (en ? 'training (where PCA is fit)' : 'entrenamiento (donde se ajusta la PCA)'), color: 'var(--viz-1)' },
              { label: (en ? 'test (digits unseen by PCA)' : 'prueba (dígitos que la PCA no vio)'), color: 'var(--viz-8)', kind: 'dash' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "The 360 example digits in the plane of the first two components" : "Los 360 dígitos de ejemplo en el plano de las dos primeras componentes"} />
          </div>
          <ChartFrame c={c2} xLabel={en ? "score on 1st" : "puntuación en la 1.ª"} yLabel={en ? "2nd" : "2.ª"} xTicks={niceTicks(xd[0], xd[1], 5)} ariaLabel={en ? "Digit scores on the first two components" : "Puntuaciones de los dígitos en las dos primeras componentes"}>
            {SCORES12.map((s, i) => {
              const same = DIGITS_LABELS[i] === Number(cls);
              return <circle key={i} cx={c2.sx(s[0])} cy={c2.sy(s[1])} r={same ? 3.4 : 2.4} style={{ fill: same ? 'var(--viz-1)' : 'var(--ink-3)', opacity: same ? 0.95 : 0.4 }} />;
            })}
            <circle cx={c2.sx(sel[0])} cy={c2.sy(sel[1])} r={7} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} />
          </ChartFrame>
          <Legend
            items={[
              { label: `${en ? "digits" : "dígitos"} ${cls}`, color: 'var(--viz-1)', kind: 'dot' },
              { label: (en ? 'other digits' : 'los demás'), color: 'var(--ink-3)', kind: 'dot' },
              { label: (en ? 'digit above' : 'el dígito de arriba'), color: 'var(--viz-2)', kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
