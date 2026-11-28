import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segment, Label, Slider, Segmented, Readout, Legend, Callout, RichText, useNarrow, useThemeTokens, usePlot, num, type Vec2 } from '@/widgets/kit';
import { VAE_D0, VAE_MODELS, VAE_ORIG } from './vaeData';
import { px } from './lib';

/*
  Interactivo 4 de m07-l14: autoencoders variacionales en el plano tasa-distorsión.
  Pregunta: ¿qué cambia al mover β en un β-VAE, y por qué la verosimilitud (ELBO) no distingue entre modelos?
  Puntos precalculados: VAEs entrenados en MNIST binarizado con pérdida D + β R (D = −E log p(x | z), R = E KL(q(z | x) ‖ p(z)),
  ambos en bits por imagen, medidos en 2000 imágenes de test). La envolvente convexa inferior de los puntos es la
  frontera alcanzable estimada (mezclando dos códecs se obtiene cualquier punto del segmento que los une).
  Al elegir un modelo se ven sus reconstrucciones de seis dígitos de test.
*/

const SEL0 = VAE_MODELS.findIndex((m) => m.beta === 1);
const IMG = 28;

function decode(s: string): number[] {
  return Array.from(s, (c) => parseInt(c, 16) / 15);
}

/** Envolvente convexa inferior de puntos (D, R), ordenada por D. */
function lowerHull(pts: Vec2[]): Vec2[] {
  const s = pts.slice().sort((a, b) => a[0] - b[0]);
  const h: Vec2[] = [];
  for (const p of s) {
    while (h.length >= 2) {
      const [a, b] = [h[h.length - 2], h[h.length - 1]];
      if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 0) h.pop();
      else break;
    }
    h.push(p);
  }
  return h;
}

function Digits({ rows, en }: { rows: string[][]; en: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const t = useThemeTokens();
  const cols = rows[0].length;
  const gap = 4;
  const W = cols * IMG + (cols - 1) * gap;
  const H = rows.length * IMG + (rows.length - 1) * gap;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(W, H);
    const hex = (c: string) => {
      const m = c.trim().match(/^#?([0-9a-f]{6})$/i);
      const v = m ? parseInt(m[1], 16) : 0;
      return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
    };
    const bg = hex(t.surface);
    const fg = hex(t.ink);
    const gapCol = hex(t.bg);
    for (let i = 0; i < W * H; i++) {
      img.data[4 * i] = gapCol[0];
      img.data[4 * i + 1] = gapCol[1];
      img.data[4 * i + 2] = gapCol[2];
      img.data[4 * i + 3] = 255;
    }
    rows.forEach((row, r) =>
      row.forEach((s, c) => {
        const v = decode(s);
        for (let y = 0; y < IMG; y++)
          for (let x = 0; x < IMG; x++) {
            const a = v[y * IMG + x];
            const X = c * (IMG + gap) + x;
            const Y = r * (IMG + gap) + y;
            const o = 4 * (Y * W + X);
            for (let k = 0; k < 3; k++) img.data[o + k] = Math.round(bg[k] + (fg[k] - bg[k]) * a);
          }
      }),
    );
    ctx.putImageData(img, 0, 0);
  }, [rows, t, W, H]);
  return <canvas ref={ref} width={W} height={H} style={{ width: '100%', height: 'auto', imageRendering: 'pixelated', display: 'block', borderRadius: 4 }} aria-label={en ? 'Original digits and selected model reconstructions' : 'Dígitos originales y reconstrucciones del modelo elegido'} role="img" />;
}

function ClickTargets({ pts, onPick }: { pts: Vec2[]; onPick: (i: number) => void }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map((p, i) => (
        <circle key={i} cx={px(sx(p[0]))} cy={px(sy(p[1]))} r={11} fill="transparent" style={{ cursor: 'pointer' }} onClick={() => onPick(i)} />
      ))}
    </g>
  );
}

export default function BetaVaeRdPlane({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [sel, setSel] = useState(SEL0);
  const [mode, setMode] = useState<'muestra' | 'media'>('muestra');
  const [elbo, setElbo] = useState(true);
  const m = VAE_MODELS[sel];

  const pts: Vec2[] = VAE_MODELS.map((v) => [v.D, v.R]);
  const hull = useMemo(() => lowerHull([...pts, [VAE_D0, 0]]), []); // eslint-disable-line react-hooks/exhaustive-deps
  const xMin = Math.floor((Math.min(...pts.map((p) => p[0])) - 10) / 20) * 20;
  const xMax = Math.ceil((VAE_D0 + 8) / 20) * 20;
  const yMax = Math.ceil((Math.max(...pts.map((p) => p[1])) + 8) / 10) * 10;
  const best = VAE_MODELS.reduce((a, b) => (b.R + b.D < a.R + a.D ? b : a));
  const neg = best.R + best.D;
  // recta de apoyo del objetivo del modelo elegido: D + β R = const, es decir R = (c − D) / β
  const cSel = m.D + m.beta * m.R;
  const segA: Vec2 = [Math.max(xMin, cSel - m.beta * yMax), 0];
  segA[1] = (cSel - segA[0]) / m.beta;
  const segB: Vec2 = [Math.min(xMax, cSel), 0];
  segB[1] = (cSel - segB[0]) / m.beta;
  const elboA: Vec2 = [Math.max(xMin, neg - yMax), 0];
  elboA[1] = neg - elboA[0];
  const elboB: Vec2 = [Math.min(xMax, neg), 0];
  elboB[1] = neg - elboB[0];

  const rows = [VAE_ORIG, mode === 'muestra' ? m.rec : m.recm];

  const note =
    m.beta < 1
      ? { tone: 'info' as const, text: en ? `With $\\beta = ${num(m.beta, 2)} < 1$ the model pays much rate (${num(m.R, 1)} bits) to reduce distortion little: it is on the flat part where each extra bit buys very little.` : `Con $\\beta = ${num(m.beta, 2)} < 1$ el modelo paga mucha tasa (${num(m.R, 1)} bits) para bajar poco la distorsión: está en la parte plana de la curva, donde cada bit extra compra muy poco.` }
      : m.beta === 1
        ? { tone: 'good' as const, text: en ? `$\\beta = 1$ is the standard VAE: it minimizes $R + D = ${num(m.R + m.D, 1)}$ bits, negative ELBO. Its neighbors have almost equal ELBO and allocate information very differently.` : `$\\beta = 1$ es el VAE estándar: minimiza $R + D = ${num(m.R + m.D, 1)}$ bits, el menos ELBO. Sus vecinos de la curva tienen un ELBO casi igual y reparten la información de forma muy distinta.` }
        : m.beta < 4
          ? { tone: 'info' as const, text: en ? `With $\\beta = ${num(m.beta, 1)}$ rate falls to ${num(m.R, 1)} bits and distortion rises: fine strokes disappear, though digits generally retain their identity.` : `Con $\\beta = ${num(m.beta, 1)}$ la tasa baja a ${num(m.R, 1)} bits y la distorsión sube: se pierden los trazos finos, aunque los dígitos, en general, conservan su identidad.` }
          : { tone: 'warn' as const, text: en ? `With $\\beta = ${num(m.beta, 0)}$ rate falls to ${num(m.R, 1)} bits: the latent keeps only coarse shape and some digits change identity. Reconstruction is plausible, not faithful.` : `Con $\\beta = ${num(m.beta, 0)}$ la tasa cae a ${num(m.R, 1)} bits: el latente solo guarda la forma gruesa y algunos dígitos cambian de identidad. La reconstrucción es plausible, no fiel.` };

  const reset = () => {
    setSel(SEL0);
    setMode('muestra');
    setElbo(true);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? 'Click a point or move the control to choose a model; compare reconstructions with originals (top row).' : 'Pulsa un punto o mueve el control para elegir un modelo; compara sus reconstrucciones con los originales (fila de arriba).'}
      controls={
        <>
          <Slider label={en ? String.raw`Model: β-VAE $\beta$` : String.raw`Modelo: $\beta$ del β-VAE`} value={sel} min={0} max={VAE_MODELS.length - 1} step={1} onChange={(v) => setSel(Math.round(v))} format={(i) => num(VAE_MODELS[Math.round(i)].beta, 2)} color="var(--viz-5)" />
          <Segmented
            label={en ? 'Reconstruction' : 'Reconstrucción'}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'muestra', label: en ? 'With a sample z ~ q(z | x)' : 'Con una muestra z ~ q(z | x)' },
              { value: 'media', label: en ? 'With mean of q(z | x)' : 'Con la media de q(z | x)' },
            ]}
          />
          <Segmented
            label={en ? 'Lines' : 'Rectas'}
            value={elbo ? 'si' : 'no'}
            onChange={(v) => setElbo(v === 'si')}
            options={[
              { value: 'si', label: en ? 'Show ELBO' : 'Mostrar ELBO' },
              { value: 'no', label: en ? 'Hide' : 'Ocultar' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? String.raw`$\beta$ (loss $D + \beta R$)` : String.raw`$\beta$ (pérdida $D + \beta R$)`} value={num(m.beta, 2)} color="var(--viz-5)" />
          <Readout label={en ? String.raw`Rate $R = \E\,\KL(q(z \mid x)\,\|\,p(z))$` : String.raw`Tasa $R = \E\,\KL(q(z \mid x)\,\|\,p(z))$`} value={`${num(m.R, 1)} bits`} emphasis color="var(--viz-1)" />
          <Readout label={en ? String.raw`Distortion $D = -\E \log_2 p(x \mid z)$` : String.raw`Distorsión $D = -\E \log_2 p(x \mid z)$`} value={`${num(m.D, 1)} bits`} emphasis />
          <Readout label={en ? '$R + D$ (negative ELBO)' : '$R + D$ (menos ELBO)'} value={`${num(m.R + m.D, 1)} bits`} />
          <Readout label={en ? 'Best $R + D$ overall' : 'Mejor $R + D$ de todos'} value={`${num(neg, 1)} bits (β = ${num(best.beta, 1)})`} />
          <Readout label={en ? 'Zero rate: $D$ without latent' : 'Tasa cero: $D$ sin latente'} value={`${num(VAE_D0, 1)} bits`} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 0.9fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[xMin, xMax]} y={[0, yMax]} equal={false} height={narrow ? 260 : 320} grid="major" margin={{ left: 44, bottom: 38, top: 10, right: 12 }} xLabel="D (bits)" yLabel="R (bits)" ariaLabel={en ? 'β-VAE models in the rate-distortion plane with estimated frontier' : 'Modelos β-VAE en el plano tasa-distorsión con la frontera estimada'}>
            <Curve points={[...hull, [xMax, 0], [xMax, yMax], [hull[0][0], yMax]]} closed fill="var(--viz-1)" color="none" opacity={0.08} />
            <Curve points={hull} color="var(--ink-2)" width={1.75} dashed />
            {elbo && <Segment from={elboA} to={elboB} color="var(--viz-2)" width={1.5} dashed />}
            <Segment from={segA} to={segB} color="var(--viz-5)" width={1.25} dashed opacity={0.8} />
            {pts.map((p, i) => (
              <PointMark key={i} at={p} color={i === sel ? 'var(--viz-5)' : 'var(--viz-1)'} r={i === sel ? 7 : 5} />
            ))}
            <PointMark at={[VAE_D0, 0]} color="var(--ink-2)" r={5} hollow />
            <ClickTargets pts={pts} onPick={setSel} />
            <Label at={pts[0]} tex="\beta = 0.1" offset={[8, -6]} color="var(--ink-2)" size={11} />
            <Label at={pts[pts.length - 1]} tex={`\\beta = ${num(VAE_MODELS[VAE_MODELS.length - 1].beta, 0)}`} offset={[6, -24]} color="var(--ink-2)" size={11} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0.25rem', textAlign: 'center' }}>
            <RichText text={en ? `Above, originals; below, reconstructions with $\\beta = ${num(m.beta, 2)}$` : `Arriba, originales; abajo, reconstrucciones con $\\beta = ${num(m.beta, 2)}$`} />
          </div>
          <Digits rows={rows} en={en} />
          <div style={{ margin: '0.5rem 0 0 0.25rem', font: '400 0.76rem var(--font-sans)', color: 'var(--ink-2)' }}>
            <RichText text={en ? `Each model: 784-256-16 MLP encoder and decoder, trained for 8 epochs on 20,000 binarized images; $R$ and $D$ measured on 2000 test images. Reconstruction shows $\\Pr(x_j = 1 \\mid z)$.` : `Cada modelo: codificador y decodificador MLP de 784-256-16, entrenado 8 épocas en 20 000 imágenes binarizadas; $R$ y $D$ medidos en 2000 imágenes de test. La reconstrucción muestra $\\Pr(x_j = 1 \\mid z)$.`} />
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'trained β-VAEs' : 'β-VAE entrenados', color: 'var(--viz-1)', kind: 'dot' },
            { label: en ? 'estimated frontier (convex envelope)' : 'frontera estimada (envolvente convexa)', color: 'var(--ink-2)', kind: 'dash' },
            ...(elbo ? [{ label: en ? 'constant $R + D$ (same ELBO)' : '$R + D$ constante (mismo ELBO)', color: 'var(--viz-2)', kind: 'dash' as const }] : []),
            { label: en ? 'selected model line $D + \\beta R$' : 'recta $D + \\beta R$ del modelo elegido', color: 'var(--viz-5)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
