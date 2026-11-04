import { useEffect, useMemo, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, Legend, useThemeTokens } from '@/widgets/kit';
import { useNarrow, useWidth, num, Frame, panelTitle, scaleOf, divergent, heatmapURL } from './lib';
import { loadPfn, pfnPredict, gpPredict, gbdtPredict, type PfnFile } from './pfn';
import CFG from './pfn2d.json';

/*
  Interactivo 3 de m11-l24: aprendizaje en contexto tabular.
  PFN: el transformer de la celda local «Un PFN de juguete» (4 capas, d = 48, 4 cabezas; pesos en float16 en
  pfn2d.json), preentrenado con datasets sintéticos de un prior: x ~ U[−1, 1]², logit f ~ GP con núcleo
  3² exp(−r²/(2ℓ²)) + 1² y ℓ log-uniforme en [0.2, 1.5], y ~ Bernoulli(σ(f)). Predice con una sola pasada hacia
  delante: los puntos de entrenamiento son la entrada y no se ajusta ningún parámetro.
  GP: clasificador con el mismo núcleo y la ℓ que elijas, aproximación de Laplace y predictiva probit.
  GBDT: 30 árboles de profundidad 2 con η = 0.1 y hojas de Newton.
*/

type Pt = [number, number, number]; // x1, x2, y
const PRESETS: Record<string, Pt[]> = {
  tres: [
    [-0.5, -0.3, 0],
    [-0.35, 0.25, 0],
    [0.45, 0.1, 1],
  ],
  nubes: [
    [-0.6, -0.4, 0], [-0.4, -0.6, 0], [-0.7, -0.1, 0], [-0.3, -0.2, 0], [-0.55, 0.15, 0], [-0.2, -0.5, 0],
    [0.5, 0.4, 1], [0.3, 0.6, 1], [0.65, 0.15, 1], [0.2, 0.3, 1], [0.6, 0.6, 1], [0.4, -0.05, 1],
  ],
  xor: [
    [-0.55, -0.55, 0], [-0.4, -0.65, 0], [-0.65, -0.35, 0], [0.55, 0.55, 0], [0.4, 0.65, 0], [0.65, 0.35, 0],
    [-0.55, 0.55, 1], [-0.4, 0.65, 1], [-0.65, 0.35, 1], [0.55, -0.55, 1], [0.4, -0.65, 1], [0.65, -0.35, 1],
  ],
  mezcla: [
    [-0.6, -0.2, 0], [-0.5, 0.3, 1], [-0.3, -0.5, 0], [-0.1, 0.1, 0], [0.0, 0.5, 1], [0.15, -0.3, 1],
    [0.3, 0.2, 0], [0.45, -0.6, 1], [0.55, 0.45, 1], [0.7, -0.1, 1], [-0.75, 0.6, 0], [0.1, -0.75, 0],
  ],
};
const PRESET_OPTS = [
  { value: 'tres', label: '3 puntos' },
  { value: 'nubes', label: 'dos nubes' },
  { value: 'xor', label: 'XOR' },
  { value: 'mezcla', label: 'solapadas' },
];

const NG = 36;
const GRID = (() => {
  const g = new Float64Array(2 * NG * NG);
  for (let j = 0; j < NG; j++)
    for (let i = 0; i < NG; i++) {
      g[2 * (j * NG + i)] = -1 + (2 * (i + 0.5)) / NG;
      g[2 * (j * NG + i) + 1] = -1 + (2 * (j + 0.5)) / NG;
    }
  return g;
})();

export default function InContextPFN() {
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(660, 260);
  const [pts, setPts] = useState<Pt[]>(PRESETS.tres);
  const [preset, setPreset] = useState('tres');
  const [cls, setCls] = useState<'0' | '1'>('1');
  const [ell, setEll] = useState(0.5);
  const [probe, setProbe] = useState<[number, number]>([0.6, 0.85]);
  const tok = useThemeTokens();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const color = useMemo(() => divergent(tok.divNeg, tok.divMid, tok.divPos), [tok]);
  const model = useMemo(() => loadPfn(CFG as unknown as PfnFile), []);
  const prior = (CFG as unknown as PfnFile).prior;

  const ctx = pts.map((p) => [p[0], p[1]] as [number, number]);
  const ys = pts.map((p) => p[2]);
  const key = JSON.stringify(pts);
  const preds = useMemo(() => {
    if (!ready || !pts.length) return null;
    return { pfn: pfnPredict(model, ctx, ys, GRID), gp: gpPredict(ctx, ys, GRID, ell, prior.sf, prior.sb), gb: gbdtPredict(ctx, ys, GRID) };
  }, [ready, key, ell]); // eslint-disable-line react-hooks/exhaustive-deps
  const probeP = useMemo(() => {
    if (!ready || !pts.length) return null;
    const q = Float64Array.from(probe);
    return { pfn: pfnPredict(model, ctx, ys, q)[0], gp: gpPredict(ctx, ys, q, ell, prior.sf, prior.sb)[0], gb: gbdtPredict(ctx, ys, q)[0] };
  }, [ready, key, ell, probe]); // eslint-disable-line react-hooks/exhaustive-deps
  const urls = useMemo(() => {
    if (!preds) return ['', '', ''];
    return [preds.pfn, preds.gp, preds.gb].map((p) => heatmapURL(Float64Array.from(p, (v) => 2 * v - 1), NG, NG, color));
  }, [preds, color]);
  const gap = useMemo(() => {
    if (!preds) return { pg: NaN, bg: NaN };
    let a = 0;
    let b = 0;
    for (let i = 0; i < preds.pfn.length; i++) {
      a += Math.abs(preds.pfn[i] - preds.gp[i]);
      b += Math.abs(preds.gb[i] - preds.gp[i]);
    }
    return { pg: a / preds.pfn.length, bg: b / preds.pfn.length };
  }, [preds]);

  const W = Math.max(260, w);
  const size = narrow ? Math.min(W, 320) : Math.floor((W - 16) / 3);
  const m = { l: 26, r: 6, t: 6, b: 22 };
  const sx = scaleOf(-1, 1, m.l, size - m.r);
  const sy = scaleOf(-1, 1, size - m.b, m.t);
  const toData = (e: RPointerEvent<SVGSVGElement>): [number, number] | null => {
    const rc = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rc.left) / rc.width) * size;
    const py = ((e.clientY - rc.top) / rc.height) * size;
    const a = -1 + ((px - m.l) / (size - m.l - m.r)) * 2;
    const b = 1 - ((py - m.t) / (size - m.t - m.b)) * 2;
    return Math.abs(a) <= 1 && Math.abs(b) <= 1 ? [a, b] : null;
  };
  const onDown = (e: RPointerEvent<SVGSVGElement>) => {
    const p = toData(e);
    if (!p) return;
    // pulsar sobre un punto lo quita; en otro sitio, añade uno de la clase elegida
    const near = pts.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.06);
    if (near >= 0) setPts(pts.filter((_, i) => i !== near));
    else if (pts.length < 60) setPts([...pts, [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100, Number(cls)]]);
    setProbe(p);
  };
  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    const p = toData(e);
    if (p) setProbe(p);
  };

  const panel = (url: string, title: string) => (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}>
        <RichText text={title} />
      </div>
      <Frame
        width={size}
        height={size}
        m={m}
        sx={sx}
        sy={sy}
        xTicks={[-1, 0, 1].map((v) => ({ v, label: String(v).replace('-', '−') }))}
        yTicks={[-1, 0, 1].map((v) => ({ v, label: String(v).replace('-', '−') }))}
        ariaLabel={title}
        onPointerDown={onDown}
        onPointerMove={onMove}
        style={{ cursor: 'crosshair', touchAction: 'none' }}
        under={url ? <image href={url} x={m.l} y={m.t} width={size - m.l - m.r} height={size - m.t - m.b} preserveAspectRatio="none" /> : null}
      >
        {pts.map((p, i) => (
          <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={4.5} fill={p[2] ? 'var(--div-pos)' : 'var(--div-neg)'} stroke="var(--viz-surface)" strokeWidth={1.5} />
        ))}
        <circle cx={sx(probe[0])} cy={sy(probe[1])} r={5} fill="none" stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="2 2" />
      </Frame>
    </div>
  );

  const msg = !pts.length
    ? 'Sin puntos no hay contexto: añade alguno pulsando en cualquiera de los tres mapas.'
    : pts.length <= 4
      ? `Con ${pts.length} puntos, el PFN y el GP dan probabilidades cercanas a 0.5 lejos de los datos y solo se inclinan cerca de ellos; el GBDT, en cambio, parte el plano en bloques casi seguros. Diferencia media con el GP: PFN ${num(gap.pg, 3)}, GBDT ${num(gap.bg, 3)}.`
      : `Diferencia media con el GP en el cuadrado: PFN ${num(gap.pg, 3)}, GBDT ${num(gap.bg, 3)}. El PFN no tiene ℓ: la infiere de los puntos, como haría un modelo bayesiano que promedia sobre su prior. Mueve la ℓ del GP y mira cuándo se parecen más.`;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setPts(PRESETS.tres);
        setPreset('tres');
        setCls('1');
        setEll(0.5);
        setProbe([0.6, 0.85]);
      }}
      hint="Pulsa en cualquier mapa para añadir un punto de la clase elegida; pulsa sobre un punto para quitarlo. El círculo discontinuo sigue al cursor y sus probabilidades aparecen abajo."
      controls={
        <>
          <Segmented label="Clase del próximo punto" value={cls} onChange={setCls} options={[{ value: '0', label: 'y = 0 (azul)' }, { value: '1', label: 'y = 1 (rojo)' }]} />
          <Segmented
            label="Conjunto de partida"
            value={preset}
            onChange={(v) => {
              setPreset(v);
              setPts(PRESETS[v]);
            }}
            options={PRESET_OPTS}
          />
          <Slider label="Escala de longitud ℓ del GP" value={ell} min={0.2} max={1.5} step={0.05} onChange={setEll} format={(v) => num(v, 2)} />
          <Button onClick={() => setPts([])}>Vaciar</Button>
        </>
      }
      readouts={
        <>
          <Readout label={`Pr(y = 1) en (${num(probe[0], 2)}, ${num(probe[1], 2)}): PFN`} value={probeP ? num(probeP.pfn, 3) : '…'} color="var(--viz-1)" emphasis />
          <Readout label="GP" value={probeP ? num(probeP.gp, 3) : '…'} />
          <Readout label="GBDT" value={probeP ? num(probeP.gb, 3) : '…'} color="var(--viz-2)" />
          <Readout label="Puntos de contexto" value={String(pts.length)} />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: 8, justifyItems: 'center' }}>
          {panel(urls[0], 'PFN: una pasada hacia delante')}
          {panel(urls[1], `GP (Laplace), $\\ell = ${num(ell, 2)}$`)}
          {panel(urls[2], 'GBDT: 30 árboles de profundidad 2')}
        </div>
      </div>
      <Legend
        items={[
          { label: 'Pr(y = 1) alta: rojo; baja: azul; 0.5: gris', color: 'var(--div-mid)', kind: 'area' },
          { label: 'punto con y = 1', color: 'var(--div-pos)', kind: 'dot' },
          { label: 'punto con y = 0', color: 'var(--div-neg)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
