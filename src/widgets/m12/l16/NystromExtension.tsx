import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { Widget, Segmented, Toggle, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, pct, panelTitle, fitScales, fitScalesFree, ramp } from './lib';
import { sqDists, diffusionFit, diffusionCoords, diffusionExtend, lleEmbed, lleExtend, procrustes2 } from './core';
import { sector } from './data';

/*
  Interactivo 7 de m12-l16: incrustar puntos nuevos.
  Pregunta: ¿cuánto se parece la extensión de Nyström a reajustar el método con el punto incluido?
  Modelo explícito: 200 puntos de entrenamiento uniformes en el sector de corona 1 ≤ r ≤ 3, 0 ≤ θ ≤ π/2 (rng(21)) y un
  lote de 20 puntos nuevos de la misma distribución (rng(22)). Diffusion maps con ε = 0.3, α = 1, t = 1; LLE con k = 10 y
  reg = 10⁻³. La posición «reajustada» sale de ajustar otra vez con los puntos nuevos incluidos y alinear el resultado
  con la incrustación original por Procrustes ortogonal sobre los 200 puntos comunes. Todo se mide en fracciones del
  diámetro de la incrustación de entrenamiento.
*/

type Method = 'dm' | 'lle';
const TRAIN = sector(200, 21);
const BATCH = sector(20, 22);
const EPS = 0.3;
const K = 10;
const REG = 1e-3;
const D2_TRAIN = sqDists(TRAIN.X);
const MODEL = diffusionFit(TRAIN.X, EPS, 1, 3, D2_TRAIN);
const Y_DM = diffusionCoords(MODEL, 1, 2);
const Y_LLE = lleEmbed(TRAIN.X, K, REG, 2, D2_TRAIN);
const Z0: [number, number] = [1.25, 1.55];

function fitWith(method: Method, extra: number[][]): number[][] {
  const X = TRAIN.X.concat(extra);
  if (method === 'dm') return diffusionCoords(diffusionFit(X, EPS, 1, 3), 1, 2);
  return lleEmbed(X, K, REG, 2);
}

function compare(method: Method, extra: number[][]) {
  const base = method === 'dm' ? Y_DM : Y_LLE;
  const Y2 = fitWith(method, extra);
  const n = TRAIN.X.length;
  const R = procrustes2(Y2.slice(0, n), base);
  const al = Y2.map(R);
  const xs = base.map((p) => p[0]);
  const ys = base.map((p) => p[1]);
  // diámetro como en el laboratorio: el mayor rango de las coordenadas
  const diam = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const move = base.reduce((s, p, i) => s + Math.hypot(p[0] - al[i][0], p[1] - al[i][1]), 0) / n / diam;
  return { refit: al.slice(n), move, diam };
}

function extend(method: Method, z: number[]): number[] {
  return method === 'dm' ? diffusionExtend(MODEL, z, 1, 2).y : lleExtend(z, TRAIN.X, Y_LLE, K, REG);
}

export default function NystromExtension({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [method, setMethod] = useState<Method>('dm');
  const [batch, setBatch] = useState(false);
  const [z, setZ] = useState<[number, number]>(Z0);
  const [zc, setZc] = useState<[number, number]>(Z0);
  const dragging = useRef(false);

  const base = method === 'dm' ? Y_DM : Y_LLE;
  const nys = extend(method, z);
  const single = useMemo(() => compare(method, [zc]), [method, zc]);
  const lot = useMemo(() => (batch ? compare(method, BATCH.X) : null), [method, batch]);
  const lotNys = useMemo(() => BATCH.X.map((p) => extend(method, p)), [method]);
  const pending = z[0] !== zc[0] || z[1] !== zc[1];
  const errSingle = Math.hypot(nys[0] - single.refit[0][0], nys[1] - single.refit[0][1]) / single.diam;
  const lotErr = lot ? lotNys.reduce((s, p, i) => s + Math.hypot(p[0] - lot.refit[i][0], p[1] - lot.refit[i][1]), 0) / BATCH.X.length / lot.diam : NaN;
  const dmin = Math.sqrt(Math.min(...TRAIN.X.map((p) => (p[0] - z[0]) ** 2 + (p[1] - z[1]) ** 2)));
  const kmax = Math.exp(-(dmin * dmin) / EPS);

  const W = Math.max(260, w);
  const gap = 12;
  const Wc = narrow ? W : Math.floor((W - gap) / 2);
  const H = narrow ? 230 : 260;
  const VIEW = [[-1.6, -1.2], [3.4, 3.4]];
  const inS = fitScales(VIEW, Wc, H, 10);
  const all = base.concat([nys, single.refit[0]]);
  const emb = fitScalesFree(all, Wc, H, 16);
  const col = (a: number) => ramp(a / (Math.PI / 2));

  const toData = (e: PointerEvent<SVGSVGElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * Wc;
    const py = ((e.clientY - rect.top) / rect.height) * H;
    // inversa de fitScales: misma unidad en x e y
    const u = (inS.sx(1) - inS.sx(0)) || 1;
    const x0 = inS.sx(0);
    const y0 = inS.sy(0);
    return [Math.round(((px - x0) / u) * 1000) / 1000, Math.round(((y0 - py) / u) * 1000) / 1000];
  };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    setZ(toData(e));
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (dragging.current) setZ(toData(e));
  };
  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (!dragging.current) return;
    dragging.current = false;
    const q = toData(e);
    setZ(q);
    setZc(q);
  };

  const inside = dmin < 0.35;
  const msg = pending
    ? (en ? 'Releasing refits the method with the point included.' : 'Al soltar se reajusta el método con el punto incluido.')
    : !inside
      ? method === 'dm'
        ? `El punto está lejos de los datos (vecino más cercano a ${num(dmin, 2)}, peso de núcleo ${kmax < 1e-3 ? kmax.toExponential(1) : num(kmax, 3)}). La fila de transición se concentra en el dato más próximo y Nyström lo pega a la imagen de ese dato: no extrapola. El reajuste, en cambio, tiene que acomodar un punto aislado.`
        : `El punto está lejos de los datos (vecino más cercano a ${num(dmin, 2)}). Sus pesos de reconstrucción ya no describen un vecindario local, y la extensión es una combinación afín de imágenes lejanas.`
      : `Dentro de los datos, la extensión cae a ${pct(errSingle, 1)} del diámetro de la posición reajustada; al reajustar, los propios puntos de entrenamiento se mueven de media un ${pct(single.move, 1)}. ${errSingle < 2 * single.move ? 'La discrepancia es del mismo orden que lo que cambia el propio ajuste.' : 'Aquí la discrepancia supera claramente lo que cambia el ajuste: el punto está en una zona poco muestreada.'}`;

  const msgEn = pending ? 'On release the method is refitted with the point included.' : !inside ? (method === 'dm' ? 'The point is far from the data (nearest neighbor ' + num(dmin, 2) + ', kernel weight ' + (kmax < 1e-3 ? kmax.toExponential(1) : num(kmax, 3)) + '). The transition row concentrates on the nearest point, so Nyström attaches it to that point’s image: it does not extrapolate. Refitting must instead accommodate an isolated point.' : 'The point is far from the data (nearest neighbor ' + num(dmin, 2) + '). Its reconstruction weights no longer describe a local neighborhood; the extension is an affine combination of distant images.') : 'Inside the data, the extension lies ' + pct(errSingle, 1) + ' of the diameter from the refitted position; refitting moves training points by ' + pct(single.move, 1) + ' on average. ' + (errSingle < 2 * single.move ? 'The discrepancy is of the same order as the fit change.' : 'The discrepancy clearly exceeds the fit change: the point lies in a sparsely sampled region.');

  return (
    <Widget
      onReset={() => {
        setMethod('dm');
        setBatch(false);
        setZ(Z0);
        setZc(Z0);
      }}
      hint={en ? "Drag the new point across the plane, including outside the sector, and release to refit." : "Arrastra el punto nuevo por el plano, también fuera del sector, y suéltalo para reajustar."}
      controls={
        <>
          <Segmented
            label={en ? "Method" : "Método"}
            value={method}
            options={[
              { value: 'dm', label: 'Diffusion maps' },
              { value: 'lle', label: 'LLE' },
            ]}
            onChange={setMethod}
          />
          <Toggle label={en ? "Batch of 20 new points" : "Lote de 20 puntos nuevos"} checked={batch} onChange={setBatch} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Nyström versus refit (dragged point)" : "Nyström frente a reajuste (punto arrastrado)"} value={pending ? '…' : pct(errSingle, 2)} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Training displacement under refitting" : "Cuánto se mueve el entrenamiento al reajustar"} value={pct(single.move, 2)} />
          {lot && <Readout label={en ? "Batch: Nyström versus refit (mean)" : "Lote: Nyström frente a reajuste (media)"} value={pct(lotErr, 2)} color="var(--viz-2)" />}
          {lot && <Readout label={en ? "Batch: mean training displacement" : "Lote: movimiento medio del entrenamiento"} value={pct(lot.move, 2)} />}
          <Readout label={en ? "Distance to nearest data point" : "Distancia al dato más cercano"} value={num(dmin, 3)} />
          <Callout tone={inside || pending ? 'info' : 'warn'}>
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Input space: drag the new point" : "Espacio de entrada: arrastra el punto nuevo"} />
          </div>
          <svg viewBox={`0 0 ${Wc} ${H}`} width={Wc} height={H} role="img" aria-label={en ? "Training data and new point" : "Datos de entrenamiento y punto nuevo"} style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'crosshair' }} onPointerDown={down} onPointerMove={move} onPointerUp={up}>
            <rect x={0.5} y={0.5} width={Wc - 1} height={H - 1} fill="none" stroke="var(--viz-grid)" />
            {TRAIN.X.map((p, i) => (
              <circle key={i} cx={inS.sx(p[0])} cy={inS.sy(p[1])} r={2.6} fill={col(TRAIN.ang[i])} opacity={0.85} />
            ))}
            {batch &&
              BATCH.X.map((p, i) => (
                <rect key={`b${i}`} x={inS.sx(p[0]) - 3.5} y={inS.sy(p[1]) - 3.5} width={7} height={7} fill="none" stroke="var(--viz-2)" strokeWidth={1.6} />
              ))}
            <circle cx={inS.sx(z[0])} cy={inS.sy(z[1])} r={7} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={2} />
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={method === 'dm' ? (en ? 'Embedding $(\\lambda_1\\psi_1, \\lambda_2\\psi_2)$' : 'Incrustación $(\\lambda_1\\psi_1, \\lambda_2\\psi_2)$') : (en ? 'LLE embedding $(y_1, y_2)$' : 'Incrustación LLE $(y_1, y_2)$')} />
          </div>
          <svg viewBox={`0 0 ${Wc} ${H}`} width={Wc} height={H} role="img" aria-label={en ? "Embedding with the new point" : "Incrustación con el punto nuevo"} style={{ display: 'block', maxWidth: '100%' }}>
            <rect x={0.5} y={0.5} width={Wc - 1} height={H - 1} fill="none" stroke="var(--viz-grid)" />
            {base.map((p, i) => (
              <circle key={i} cx={emb.sx(p[0])} cy={emb.sy(p[1])} r={2.6} fill={col(TRAIN.ang[i])} opacity={0.85} />
            ))}
            {lot &&
              lotNys.map((p, i) => (
                <g key={`l${i}`}>
                  <line x1={emb.sx(p[0])} y1={emb.sy(p[1])} x2={emb.sx(lot.refit[i][0])} y2={emb.sy(lot.refit[i][1])} stroke="var(--viz-2)" strokeWidth={1.4} />
                  <rect x={emb.sx(lot.refit[i][0]) - 3.5} y={emb.sy(lot.refit[i][1]) - 3.5} width={7} height={7} fill="none" stroke="var(--viz-2)" strokeWidth={1.6} />
                  <circle cx={emb.sx(p[0])} cy={emb.sy(p[1])} r={2.6} fill="var(--viz-2)" />
                </g>
              ))}
            {!pending && <line x1={emb.sx(nys[0])} y1={emb.sy(nys[1])} x2={emb.sx(single.refit[0][0])} y2={emb.sy(single.refit[0][1])} stroke="var(--viz-5)" strokeWidth={1.6} />}
            {!pending && <circle cx={emb.sx(single.refit[0][0])} cy={emb.sy(single.refit[0][1])} r={8} fill="none" stroke="var(--viz-5)" strokeWidth={2} />}
            <circle cx={emb.sx(nys[0])} cy={emb.sy(nys[1])} r={5} fill="var(--viz-5)" />
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? 'training (color: angle)' : 'entrenamiento (color: ángulo)'), color: 'var(--viz-3)', kind: 'dot' },
          { label: (en ? 'Nyström of new point' : 'Nyström del punto nuevo'), color: 'var(--viz-5)', kind: 'dot' },
          { label: (en ? 'refit (ring)' : 'reajuste (anillo)'), color: 'var(--viz-5)', kind: 'line' },
          ...(batch ? [{ label: (en ? 'batch: Nyström (point) and refit (square)' : 'lote: Nyström (punto) y reajuste (cuadrado)'), color: 'var(--viz-2)', kind: 'dot' as const }] : []),
        ]}
      />
    </Widget>
  );
}
