import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Slider, Toggle, Button, Readout, Callout, RichText, Legend, useWidth } from '@/widgets/kit';
import { makeImage, initialSeeds, segment, num, px, type ImageKey } from './lib';
import { C_CUT, txt } from './NetDraw';

/*
  Interactivo 4 de m08-l21: «Segmentación de una imagen por corte mínimo».
  Pregunta: ¿cómo se convierte «separar el objeto del fondo» en un corte mínimo, y qué compromiso fija el peso λ?
  El lector pinta semillas de primer plano y de fondo sobre una imagen sintética de 28 × 28 y mueve λ. Cada píxel es un
  vértice unido a s y a t por su término de datos y a sus cuatro vecinos por aristas de peso λ; el corte mínimo se
  recalcula en el navegador con Dinic y la máscara se superpone. Debajo, el acierto frente a la máscara verdadera para
  todo el rango de λ: con λ = 0 hay ruido sal y pimienta; con λ grande el contorno se acorta a costa de los datos.
*/

const N = 28;
type Brush = 'fg' | 'bg' | 'erase';
const LAM_MAX = 12;
const LAMS = Array.from({ length: 49 }, (_, k) => k * 0.25);
const C_FG = 'var(--viz-1)';
const C_BG = 'var(--viz-2)';

export default function SegmentationCut({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<ImageKey>('blob');
  const [seeds, setSeeds] = useState<Int8Array>(() => initialSeeds('blob', N));
  const [lambda, setLambda] = useState(1.5);
  const [contrast, setContrast] = useState(false);
  const [brush, setBrush] = useState<Brush>('fg');
  const [showTruth, setShowTruth] = useState(false);
  const [showPay, setShowPay] = useState(false);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);
  const svgRef = useRef<SVGSVGElement>(null);
  const painting = useRef(false);

  const { img, truth } = useMemo(() => makeImage(key, N), [key]);
  const res = useMemo(() => segment(img, N, seeds, lambda, contrast), [img, seeds, lambda, contrast]);
  const dSeeds = useDeferredValue(seeds);
  const sweep = useMemo(
    () =>
      LAMS.map((l) => {
        const r = segment(img, N, dSeeds, l, contrast);
        let ok = 0;
        for (let p = 0; p < N * N; p++) ok += r.fg[p] === truth[p] ? 1 : 0;
        return { l, acc: (100 * ok) / (N * N), bd: r.boundary };
      }),
    [img, truth, dSeeds, contrast],
  );

  let ok = 0;
  let nF = 0;
  let nT = 0;
  for (let p = 0; p < N * N; p++) {
    ok += res.fg[p] === truth[p] ? 1 : 0;
    nF += res.fg[p];
    nT += truth[p];
  }
  const acc = (100 * ok) / (N * N);

  // ---------- geometría ----------
  const side = Math.min(W, 400);
  const cell = side / N;
  const ox = (W - side) / 2;
  const chartTop = side + 16;
  const chartH = 112;
  const H = chartTop + chartH + 6;

  const paint = (clientX: number, clientY: number) => {
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const scale = rect.width / W;
    const x = Math.floor((clientX - rect.left) / scale / cell - ox / cell);
    const y = Math.floor((clientY - rect.top) / scale / cell);
    if (x < 0 || y < 0 || x >= N || y >= N) return;
    const v = brush === 'fg' ? 1 : brush === 'bg' ? -1 : 0;
    setSeeds((prev) => {
      let changed = false;
      const next = new Int8Array(prev);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue;
          const p = yy * N + xx;
          if (next[p] !== v) {
            next[p] = v;
            changed = true;
          }
        }
      return changed ? next : prev;
    });
  };

  // contorno de la máscara: las aristas vecinas cortadas
  const contour: string[] = [];
  const truthContour: string[] = [];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const p = y * N + x;
      const X = px(ox + (x + 1) * cell);
      const Y = px((y + 1) * cell);
      if (x + 1 < N && res.fg[p] !== res.fg[p + 1]) contour.push(`M${X},${px(y * cell)}V${Y}`);
      if (y + 1 < N && res.fg[p] !== res.fg[p + N]) contour.push(`M${px(ox + x * cell)},${Y}H${X}`);
      if (x + 1 < N && truth[p] !== truth[p + 1]) truthContour.push(`M${X},${px(y * cell)}V${Y}`);
      if (y + 1 < N && truth[p] !== truth[p + N]) truthContour.push(`M${px(ox + x * cell)},${Y}H${X}`);
    }

  // píxeles que pagan su término de datos: etiqueta distinta de la que preferirían solos
  const pays: number[] = [];
  if (showPay)
    for (let p = 0; p < N * N; p++) {
      if (seeds[p] !== 0) continue;
      const prefF = (img[p] - res.muF) ** 2 < (img[p] - res.muB) ** 2 ? 1 : 0;
      if (prefF !== res.fg[p]) pays.push(p);
    }

  // gráfica del barrido
  const cx0 = 46;
  const cx1 = W - 14;
  const accMin = Math.max(50, Math.floor(Math.min(...sweep.map((s) => s.acc)) / 5) * 5);
  const xl = (l: number) => cx0 + (l / LAMS[LAMS.length - 1]) * (cx1 - cx0);
  const ya = (a: number) => chartTop + 14 + (1 - (a - accMin) / (100 - accMin)) * (chartH - 36);
  const accPath = sweep.map((s, k) => `${k ? 'L' : 'M'}${px(xl(s.l))},${px(ya(s.acc))}`).join('');
  const best = sweep.reduce((a, b) => (b.acc > a.acc ? b : a), sweep[0]);

  const status = (() => {
    if (lambda < 0.3) return { tone: 'warn' as const, text: en ? 'With λ close to zero each pixel is classified by intensity alone: noise becomes isolated spots on both sides.' : 'Con λ casi nulo cada píxel decide solo por su intensidad: el ruido se convierte en puntos sueltos en los dos lados.' };
    if (lambda > 6 && acc < best.acc - 1)
      return { tone: 'warn' as const, text: en ? `With large λ, separating each pair of neighbors is expensive: the cut favors short contours even when it must contradict many pixels. Accuracy: ${num(acc, 1)} %.` : `Con λ grande cada par de vecinos separado cuesta mucho: el corte prefiere contornos cortos aunque tenga que contradecir a muchos píxeles. Acierto del ${num(acc, 1)} %.` };
    return { tone: 'good' as const, text: en ? `The cut balances data and smoothness. Accuracy: ${num(acc, 1)} %; the best in the sweep is ${num(best.acc, 1)} % at λ = ${num(best.l, 2)}.` : `El corte equilibra datos y suavidad. Acierto del ${num(acc, 1)} %; el mejor del barrido es ${num(best.acc, 1)} % con λ = ${num(best.l, 2)}.` };
  })();

  return (
    <Widget
      onReset={() => {
        setKey('blob');
        setSeeds(initialSeeds('blob', N));
        setLambda(1.5);
        setContrast(false);
        setBrush('fg');
        setShowTruth(false);
        setShowPay(false);
      }}
      hint={en ? "Paint seeds on the image and move λ: at 0 isolated spots appear; near 11 the contour shrinks until only the seeds remain." : "Pinta semillas sobre la imagen y mueve λ: a 0 aparecen puntos sueltos; hacia 11, el contorno se encoge hasta quedarse con las semillas."}
      controls={
        <>
          <Segmented<ImageKey>
            label={en ? "Image" : "Imagen"}
            value={key}
            options={[
              { value: 'blob', label: en ? "Blob" : "Mancha" },
              { value: 'neck', label: en ? "Two lobes" : "Dos lóbulos" },
              { value: 'shade', label: en ? "Gradient background" : "Fondo en degradado" },
            ]}
            onChange={(k) => {
              setKey(k);
              setSeeds(initialSeeds(k, N));
            }}
          />
          <Segmented<Brush>
            label={en ? "Brush" : "Pincel"}
            value={brush}
            options={[
              { value: 'fg', label: en ? "Object" : "Objeto" },
              { value: 'bg', label: en ? "Background" : "Fondo" },
              { value: 'erase', label: en ? "Erase" : "Borrar" },
            ]}
            onChange={setBrush}
          />
          <Slider label={en ? "Smoothness weight λ" : "Peso de suavidad λ"} value={lambda} min={0} max={LAM_MAX} step={0.05} onChange={setLambda} format={(v) => num(v, 2)} color={C_CUT} />
          <Toggle label={en ? "Contrast-dependent weights" : "Pesos según el contraste"} checked={contrast} onChange={setContrast} />
          <Toggle label={en ? "Show ground-truth mask" : "Mostrar la máscara verdadera"} checked={showTruth} onChange={setShowTruth} />
          <Toggle label={en ? "Mark pixels that pay data cost" : "Marcar píxeles que pagan su dato"} checked={showPay} onChange={setShowPay} />
          <Button onClick={() => setSeeds(new Int8Array(N * N))}>{en ? 'Clear seeds' : 'Quitar semillas'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Accuracy against ground truth" : "Acierto frente a la verdad"} value={`${num(acc, 1)} %`} emphasis />
          <Readout label={en ? "Object pixels (ground truth)" : "Píxeles de objeto (verdad)"} value={`${nF} (${nT})`} />
          <Readout label={en ? "Means $\\mu_F$, $\\mu_B$" : "Medias $\\mu_F$, $\\mu_B$"} value={`${num(res.muF, 2)}, ${num(res.muB, 2)}`} />
          <Readout label={en ? "Data cost" : "Coste de datos"} value={num(res.dataCost, 1)} />
          <Readout label={en ? "Smoothness cost" : "Coste de suavidad"} value={`${num(res.smoothCost, 1)} (${res.boundary} ${en ? 'pairs' : 'pares'})`} />
          <Readout label={en ? "Energy = cut capacity" : "Energía = capacidad del corte"} value={num(res.dataCost + res.smoothCost, 1)} emphasis />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg
          ref={svgRef}
          width={W}
          height={H}
          role="img"
          aria-label={en ? "Image with seeds and minimum-cut mask; below, accuracy versus lambda" : "Imagen con semillas y la máscara del corte mínimo; debajo, acierto frente a lambda"}
          style={{ display: 'block', maxWidth: '100%', touchAction: 'none', userSelect: 'none' }}
          onPointerDown={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            if ((e.clientY - rect.top) / (rect.width / W) > side) return;
            painting.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            paint(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (painting.current) paint(e.clientX, e.clientY);
          }}
          onPointerUp={() => (painting.current = false)}
          onPointerCancel={() => (painting.current = false)}
        >
          <g style={{ cursor: 'crosshair' }}>
            {img.map((v, p) => {
              const x = p % N;
              const y = Math.floor(p / N);
              return (
                <rect
                  key={p}
                  x={px(ox + x * cell)}
                  y={px(y * cell)}
                  width={px(cell + 0.4)}
                  height={px(cell + 0.4)}
                  fill={`color-mix(in srgb, var(--ink) ${Math.round(v * 85)}%, var(--viz-surface))`}
                />
              );
            })}
            {Array.from(res.fg).map((b, p) =>
              b ? <rect key={`m${p}`} x={px(ox + (p % N) * cell)} y={px(Math.floor(p / N) * cell)} width={px(cell)} height={px(cell)} fill={C_FG} opacity={0.26} /> : null,
            )}
            {Array.from(seeds).map((s, p) =>
              s !== 0 ? (
                s === 1 ? <circle
                  key={`s${p}`}
                  cx={px(ox + (p % N + 0.5) * cell)}
                  cy={px((Math.floor(p / N) + 0.5) * cell)}
                  r={px(cell * 0.3)}
                  fill={C_FG}
                  stroke="var(--viz-surface)"
                  strokeWidth={0.8}
                /> : <rect
                  key={`s${p}`}
                  x={px(ox + (p % N) * cell + cell * 0.2)}
                  y={px(Math.floor(p / N) * cell + cell * 0.2)}
                  width={px(cell * 0.6)}
                  height={px(cell * 0.6)}
                  rx={1.5}
                  fill={C_BG}
                  stroke="var(--viz-surface)"
                  strokeWidth={0.8}
                />
              ) : null,
            )}
            {pays.map((p) => (
              <circle key={`d${p}`} cx={px(ox + (p % N + 0.5) * cell)} cy={px((Math.floor(p / N) + 0.5) * cell)} r={px(Math.max(1.6, cell * 0.16))} fill="var(--viz-4)" />
            ))}
            {showTruth && <path d={truthContour.join('')} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="3 2.5" fill="none" />}
            <path d={contour.join('')} stroke={C_CUT} strokeWidth={2.4} strokeLinecap="round" fill="none" />
            <rect x={px(ox)} y={0} width={px(side)} height={px(side)} fill="none" stroke="var(--line-strong)" />
          </g>

          {/* barrido de λ */}
          <text x={4} y={chartTop + 4} style={{ ...txt, fontSize: 10.5, fontWeight: 600 }}>
            {en ? 'accuracy (%) versus λ with these seeds' : 'acierto (%) frente a λ con estas semillas'}
          </text>
          {[accMin, (accMin + 100) / 2, 100].map((a) => (
            <g key={`g${a}`}>
              <line x1={cx0} x2={cx1} y1={px(ya(a))} y2={px(ya(a))} stroke="var(--viz-grid)" />
              <text x={cx0 - 5} y={px(ya(a) + 3.5)} textAnchor="end" style={{ ...txt, fontSize: 10, fill: 'var(--ink-3)' }}>
                {num(a, 0)}
              </text>
            </g>
          ))}
          {[0, 3, 6, 9, 12].map((l) => (
            <text key={`l${l}`} x={px(xl(l))} y={chartTop + chartH - 6} textAnchor="middle" style={{ ...txt, fontSize: 10, fill: 'var(--ink-3)' }}>
              {l}
            </text>
          ))}
          <path d={accPath} stroke={C_FG} strokeWidth={2} fill="none" />
          <line x1={px(xl(lambda))} x2={px(xl(lambda))} y1={chartTop + 12} y2={chartTop + chartH - 20} stroke={C_CUT} strokeWidth={1.5} strokeDasharray="4 3" />
          <circle cx={px(xl(lambda))} cy={px(ya(Math.max(accMin, acc)))} r={4.5} fill={C_CUT} />
        </svg>
        <Legend
          items={[
            { label: en ? "object seed (circle)" : "semilla de objeto (círculo)", color: C_FG, kind: 'dot' },
            { label: en ? "background seed (square)" : "semilla de fondo (cuadrado)", color: C_BG, kind: 'area' },
            { label: en ? "side of s (object)" : "lado de s (objeto)", color: C_FG, kind: 'area' },
            { label: en ? "contour = cut neighbor edges" : "contorno = aristas vecinas cortadas", color: C_CUT, kind: 'line' },
            ...(showTruth ? [{ label: en ? "ground-truth mask" : "máscara verdadera", color: 'var(--ink)', kind: 'dash' as const }] : []),
            ...(showPay ? [{ label: en ? "pixel paying data cost" : "píxel que paga su dato", color: 'var(--viz-4)', kind: 'dot' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
