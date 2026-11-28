import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, rng } from '@/widgets/kit';
import { useWidth, num, r2, Frame, SvgText, scaleOf, linearTicks, panelTitle } from './lib';
import { scene, type Img } from './scene';
import { KS, UNIFORM_L, kmeansCodebook, uniformCodebook, type Quantized } from './quant';

/*
  Interactivo 4 de m12-l02: cuantización de color y curva distorsión-tasa.
  Pregunta: ¿cuánta calidad compra cada bit por píxel, y dónde dejan de salir a cuenta los bits extra?
  Modelo explícito: una escena sintética de 120 x 80 píxeles (scene.ts) o una imagen que subes tú (se reduce a 120 píxeles de ancho
  y no sale de tu navegador). Para cada k de la lista se ajusta un codebook con k-means++ y Lloyd sobre los colores RGB (d = 3).
  Tasa: log2 k bits por píxel (índices de longitud fija, sin contar el codebook). Distorsión: PSNR = 10 log10(255^2 / MSE),
  con el MSE medio por componente de los píxeles reconstruidos. Comparación: rejilla uniforme por canal con k = L^3 colores.
  Referencia teórica: en alta resolución, D crece como k^(-2/m) con m la dimensión de los datos, es decir, 6.02/m dB por bit.
*/

const DB_PER_BIT_3D = 6.02 / 3;

function Canvas({ img, q, uniform, locale }: { img: Img; q: Quantized | null; uniform?: boolean; locale: Locale }) {
  const en = locale === 'en';
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const id = ctx.createImageData(img.w, img.h);
    for (let i = 0; i < img.w * img.h; i++) {
      for (let j = 0; j < 3; j++) id.data[4 * i + j] = q ? q.codebook[3 * q.labels[i] + j] : img.rgb[3 * i + j];
      id.data[4 * i + 3] = 255;
    }
    ctx.putImageData(id, 0, 0);
  }, [img, q]);
  return <canvas ref={ref} width={img.w} height={img.h} style={{ width: '100%', height: 'auto', display: 'block', imageRendering: 'pixelated', borderRadius: 6, border: '1px solid var(--viz-grid)' }} aria-label={q ? (uniform ? (en ? "Uniform grid image" : 'Imagen con rejilla uniforme') : (en ? "Image quantized with k-means" : 'Imagen cuantizada con k-means')) : (en ? "Original image" : 'Imagen original')} role="img" />;
}

export default function ColorQuantization({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);
  const base = useMemo(() => scene(rng(4401)), []);
  const [custom, setCustom] = useState<Img | null>(null);
  const [ki, setKi] = useState(6); // k = 16
  const [mode, setMode] = useState<'km' | 'un'>('km');
  const img = custom ?? base;

  const fits = useMemo(() => KS.map((k) => kmeansCodebook(img, k, rng(7 + k))), [img]);
  const unif = useMemo(() => Object.fromEntries(Object.entries(UNIFORM_L).map(([k, L]) => [k, uniformCodebook(img, L)])) as Record<string, Quantized>, [img]);

  const k = KS[ki];
  const q = fits[ki];
  const u = unif[String(k)] as Quantized | undefined;
  const showU = mode === 'un' && !!u;
  const shown = showU ? u! : q;
  const bits = Math.log2(k);
  const slope = ki > 0 ? (q.psnr - fits[ki - 1].psnr) / (bits - Math.log2(KS[ki - 1])) : null;

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => {
      try {
        const W = 120;
        const H = Math.max(8, Math.min(120, Math.round((W * im.naturalHeight) / im.naturalWidth)));
        const cv = document.createElement('canvas');
        cv.width = W;
        cv.height = H;
        const ctx = cv.getContext('2d');
        if (ctx) {
          ctx.drawImage(im, 0, 0, W, H);
          const d = ctx.getImageData(0, 0, W, H).data;
          const rgb = new Uint8Array(W * H * 3);
          for (let i = 0; i < W * H; i++) for (let j = 0; j < 3; j++) rgb[3 * i + j] = d[4 * i + j];
          setCustom({ w: W, h: H, rgb });
        }
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    im.onerror = () => URL.revokeObjectURL(url);
    im.src = url;
  };

  // curva
  const W = Math.max(240, w);
  const H = 210;
  const mg = { l: 44, r: 12, t: 12, b: 34 };
  const ps = [...fits.map((f) => f.psnr), ...Object.values(unif).map((f) => f.psnr)];
  const ylo = Math.floor(Math.min(...ps) - 1);
  const yhi = Math.ceil(Math.max(...ps) + 1);
  const sx = scaleOf(0.8, 6.2, mg.l, W - mg.r);
  const sy = scaleOf(ylo, yhi, H - mg.b, mg.t);
  const last = fits[fits.length - 1];
  const refLine = [1, 6].map((b) => ({ b, p: last.psnr - DB_PER_BIT_3D * (6 - b) }));
  const path = fits.map((f, i) => `${i ? 'L' : 'M'}${sx(Math.log2(f.k))},${sy(f.psnr)}`).join(' ');
  const order = Array.from({ length: k }, (_, i) => i).sort((a, b) => shown.share[b] - shown.share[a]);

  return (
    <Widget locale={locale}
      onReset={() => {
        setCustom(null);
        setKi(6);
        setMode('km');
      }}
      hint={en ? "Increase $k$ and see when the image stops improving. Compare with the uniform grid at 8, 27 and 64 colors, or try your own image." : "Sube $k$ y mira dónde la imagen deja de mejorar. Compara con la rejilla uniforme (8, 27 y 64 colores) y prueba con una imagen tuya."}
      controls={
        <>
          <Slider label={en ? "Codebook colors $k$" : "Colores $k$ del codebook"} value={ki} min={0} max={KS.length - 1} step={1} onChange={setKi} format={(i) => String(KS[i])} />
          {u ? (
            <Segmented label={en ? "Quantizer" : "Cuantizador"} value={mode} onChange={setMode} options={[{ value: 'km', label: 'k-means' }, { value: 'un', label: (en ? `Uniform grid (${UNIFORM_L[k]} levels per channel)` : `Rejilla uniforme (${UNIFORM_L[k]} niveles por canal)`) }]} />
          ) : (
            <RichText text={en ? "Uniform grids require $k = L^3$. Select $k = 8$, $27$ or $64$ to compare." : "La rejilla uniforme necesita $k = L^3$: elige $k = 8$, $27$ o $64$ para compararla."} />
          )}
          <label style={{ fontSize: '0.8rem', display: 'block' }}>
            <RichText text={en ? "Try your own image (it stays in your browser)" : "Probar con tu imagen (se queda en tu navegador)"} />
            <input type="file" accept="image/*" onChange={onFile} style={{ display: 'block', marginTop: 4, maxWidth: '100%' }} />
          </label>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Colors and bits per pixel $\\log_2 k$" : "Colores y bits por píxel $\\log_2 k$"} value={(en ? `${k} and ${num(bits, 2)}` : `${k} y ${num(bits, 2)}`)} />
          <Readout label={en ? "Displayed image PSNR" : "PSNR de lo que ves"} value={`${num(shown.psnr, 2)} dB`} emphasis color="var(--viz-1)" />
          <Readout label={en ? "RMS error per channel (0 to 255)" : "Error eficaz por canal (0 a 255)"} value={num(Math.sqrt(shown.mse), 1)} />
          <Readout label={en ? "Gain per bit over the previous size" : "Ganancia por bit desde el tamaño anterior"} value={slope === null ? (en ? "n/a" : 'n/d') : `${num(slope, 2)} dB/bit`} />
          <Callout tone="info">
            <RichText text={(en ? `At high resolution with $m$ degrees of freedom, each bit per pixel should gain $6.02/m$ dB. If colors filled the RGB cube ($m = 3$), this would be ${num(DB_PER_BIT_3D, 2)} dB/bit. A larger measured gain suggests the colors occupy fewer than three dimensions.` : `En alta resolución y con $m$ grados de libertad, cada bit por píxel debería dar $6.02/m$ dB: ${num(DB_PER_BIT_3D, 2)} dB/bit si el color llenara el cubo RGB ($m = 3$). Si mides más, es una señal de que los colores ocupan menos de tres dimensiones.`)} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.6rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>Original</div>
          <Canvas locale={locale} img={img} q={null} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={showU ? (en ? `Uniform grid, $k = ${k}$` : `Rejilla uniforme, $k = ${k}$`) : `k-means, $k = ${k}$`} />
          </div>
          <Canvas locale={locale} img={img} q={shown} uniform={showU} />
        </div>
      </div>
      <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
        <RichText text={en ? "Codebook, most to least frequent" : "Codebook, de más a menos frecuente"} />
      </div>
      <div style={{ display: 'flex', minWidth: 0, borderRadius: 4, overflow: 'hidden', border: '1px solid var(--viz-grid)' }} role="img" aria-label={en ? "Codebook colors" : "Colores del codebook"}>
        {order.map((c) => (
          <div key={c} title={(en ? `${num(100 * shown.share[c], 1)}% of pixels` : `${num(100 * shown.share[c], 1)} % de los píxeles`)} style={{ flex: '1 1 0', minWidth: 0, height: 24, background: `rgb(${shown.codebook[3 * c]},${shown.codebook[3 * c + 1]},${shown.codebook[3 * c + 2]})` }} />
        ))}
      </div>
      <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
        <RichText text={en ? "Distortion versus rate: PSNR (dB) versus bits per pixel $\\log_2 k$" : "Distorsión frente a tasa: PSNR (dB) frente a bits por píxel $\\log_2 k$"} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={W} height={H} m={mg} sx={sx} sy={sy} xTicks={linearTicks(1, 6, 5, (v) => String(Math.round(v)))} yTicks={linearTicks(ylo, yhi, 4, (v) => String(Math.round(v)))} xLabel={en ? "bits per pixel (log2 k)" : "bits por píxel (log2 k)"} yLabel="PSNR (dB)" ariaLabel={en ? "Distortion–rate curve" : "Curva de distorsión frente a tasa"}>
          <line x1={sx(refLine[0].b)} y1={sy(refLine[0].p)} x2={sx(refLine[1].b)} y2={sy(refLine[1].p)} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 4" />
          <SvgText x={sx(1.1)} y={sy(refLine[0].p) - 6} size={10.5}>
            {`${num(DB_PER_BIT_3D, 1)} dB/bit (m = 3)`}
          </SvgText>
          <path d={path} fill="none" stroke="var(--viz-1)" strokeWidth={1.8} opacity={0.7} />
          {fits.map((f, i) => (
            <circle key={f.k} cx={sx(Math.log2(f.k))} cy={sy(f.psnr)} r={i === ki ? 6 : 3.4} fill="var(--viz-1)" stroke={i === ki ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={i === ki ? 2 : 1} />
          ))}
          {Object.entries(unif).map(([kk, f]) => {
            const x = sx(Math.log2(Number(kk)));
            const y = sy(f.psnr);
            return <path key={kk} d={`M${x},${r2(y - 5.5)} L${r2(x + 5.5)},${y} L${x},${r2(y + 5.5)} L${r2(x - 5.5)},${y} Z`} fill="var(--viz-surface)" stroke="var(--viz-8)" strokeWidth={2} />;
          })}
        </Frame>
      </div>
      <Legend
        items={[
          { label: (en ? "k-means codebook" : 'codebook k-means'), color: 'var(--viz-1)', kind: 'dot' },
          { label: (en ? "uniform grid" : 'rejilla uniforme'), color: 'var(--viz-8)', kind: 'dot' },
          { label: (en ? "high-resolution slope at $m = 3$" : 'pendiente de alta resolución con $m = 3$'), color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
