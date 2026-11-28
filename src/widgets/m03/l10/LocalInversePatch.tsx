import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Draggable, PointMark, Readout, Slider, Segmented, Toggle, Callout, Legend, RichText, useNarrow, num, ROLE, type Vec2 } from '@/widgets/kit';
import { sq, Dsq, mv, FillPath, PlotText } from './lib';

/*
  Interactivo 2 de m03-l10: inversa local de z ↦ z².
  Pregunta: ¿por qué la invertibilidad es local y qué tiene que ver con el jacobiano?
  f(x, y) = (x² − y², 2xy). El lector arrastra un parche cuadrado (centro c, semilado h) y ve su imagen. Las celdas
  son translúcidas: donde la imagen cubre dos veces el mismo punto, el color se oscurece. Lejos del origen
  (det Df(c) = 4|c|² grande frente a h) la imagen es una copia deformada y casi lineal del parche: la línea
  discontinua es la aproximación f(c) + Df(c)(p − c), un giro de arg c y un escalado por 2|c|. Cuando el parche
  contiene a la vez un punto q y su opuesto −q, los dos caen en q²: la aplicación deja de ser inyectiva en el parche.
*/

const N = 10;
type Preset = 'far' | 'near' | 'origin';
const PRESETS: Record<Preset, { label: string; c: Vec2; h: number }> = {
  far: { label: 'Lejos', c: [1.1, 0.55], h: 0.3 },
  near: { label: 'Cerca', c: [0.22, 0.12], h: 0.3 },
  origin: { label: 'Encima', c: [0, 0], h: 0.3 },
};

export default function LocalInversePatch({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [c, setC] = useState<Vec2>(PRESETS.far.c);
  const [h, setH] = useState(PRESETS.far.h);
  const [preset, setPreset] = useState<Preset>('far');
  const [showLin, setShowLin] = useState(true);
  const narrow = useNarrow();

  const J = Dsq(c);
  const detJ = 4 * (c[0] * c[0] + c[1] * c[1]);
  // S ∩ (−S) ≠ ∅ para el cuadrado S de centro c y semilado h  ⇔  |c_x| < h y |c_y| < h
  const ox = Math.max(0, 2 * h - 2 * Math.abs(c[0]));
  const oy = Math.max(0, 2 * h - 2 * Math.abs(c[1]));
  const folded = ox > 1e-9 && oy > 1e-9;
  const foldFrac = (ox * oy) / (4 * h * h);
  // S ∩ (−S) es el rectángulo simétrico [−ox/2, ox/2] × [−oy/2, oy/2]: un punto q de él y su opuesto −q están en S
  const qPt: Vec2 = [0.9 * (ox / 2), 0.9 * (oy / 2)];
  const qImg = sq(qPt);

  const cells = useMemo(() => {
    const out: { dom: Vec2[]; img: Vec2[]; k: number }[] = [];
    const step = (2 * h) / N;
    const edge = (a: Vec2, b: Vec2, n = 6): Vec2[] => Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n] as Vec2);
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const x0 = c[0] - h + i * step;
        const y0 = c[1] - h + j * step;
        const p00: Vec2 = [x0, y0];
        const p10: Vec2 = [x0 + step, y0];
        const p11: Vec2 = [x0 + step, y0 + step];
        const p01: Vec2 = [x0, y0 + step];
        const dom = [p00, p10, p11, p01];
        const ring = [...edge(p00, p10), ...edge(p10, p11), ...edge(p11, p01), ...edge(p01, p00)];
        out.push({ dom, img: ring.map(sq), k: (i + j) % 2 });
      }
    return out;
  }, [c, h]);

  const gridLines = useMemo(() => {
    const hs: Vec2[][] = [];
    const vs: Vec2[][] = [];
    for (let i = 0; i <= N; i++) {
      const t = -h + (2 * h * i) / N;
      const H: Vec2[] = [];
      const V: Vec2[] = [];
      for (let k = 0; k <= 40; k++) {
        const s = -h + (2 * h * k) / 40;
        H.push([c[0] + s, c[1] + t]);
        V.push([c[0] + t, c[1] + s]);
      }
      hs.push(H);
      vs.push(V);
    }
    return { hs, vs };
  }, [c, h]);

  const corners: Vec2[] = [
    [c[0] - h, c[1] - h],
    [c[0] + h, c[1] - h],
    [c[0] + h, c[1] + h],
    [c[0] - h, c[1] + h],
  ];
  const fc = sq(c);
  const lin = corners.map((p) => {
    const d = mv(J, [p[0] - c[0], p[1] - c[1]]);
    return [fc[0] + d[0], fc[1] + d[1]] as Vec2;
  });
  const linErr = 2 * h * h; // |δ|² en la esquina: f(c + δ) = c² + 2cδ + δ²
  const linSize = 2 * Math.hypot(c[0], c[1]) * h * Math.SQRT2;

  const choose = (k: Preset) => {
    setPreset(k);
    setC(PRESETS[k].c);
    setH(PRESETS[k].h);
  };

  const R = 1.7;
  // ventana de la imagen ajustada al parche: |f(p)| = |p|² ≤ (|c| + h√2)², redondeada a décimas (sin avisos de hidratación)
  const RI = Math.min(5, Math.max(0.5, Math.ceil(11.5 * (Math.hypot(c[0], c[1]) + h * Math.SQRT2) ** 2) / 10));
  const H = narrow ? 260 : 330;
  const cellA = 'var(--viz-1)';
  const cellB = 'var(--viz-4)';

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => choose('far')}
      hint={en ? "Drag the patch center toward the origin. Where the image darkens, each point has two preimages within the patch." : "Arrastra el centro del parche hacia el origen. Donde la imagen se oscurece, cada punto tiene dos preimágenes dentro del parche."}
      controls={
        <>
          <Segmented label={en ? "Patch" : "Parche"} value={preset} options={(Object.keys(PRESETS) as Preset[]).map((k) => ({ value: k, label: en ? ({ far: 'Far', near: 'Near', origin: 'Over origin' } as const)[k] : PRESETS[k].label }))} onChange={choose} />
          <Slider label={en ? "Half-side $h$" : "Semilado $h$"} value={h} min={0.05} max={0.7} step={0.01} onChange={setH} format={(v) => num(v, 2)} />
          <Toggle label={en ? "Linear approximation $f(\\vb{c}) + Df(\\vb{c})(\\vb{p} - \\vb{c})$" : "Aproximación lineal $f(\\vb{c}) + Df(\\vb{c})(\\vb{p} - \\vb{c})$"} checked={showLin} onChange={setShowLin} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Center $\\vb{c}$" : "Centro $\\vb{c}$"} value={`(${num(c[0], 2)}, ${num(c[1], 2)})`} />
          <Readout label="$\det Df(\vb{c}) = 4\|\vb{c}\|^2$" value={num(detJ, 3)} emphasis />
          <Readout label={en ? "Injective on the patch" : "Inyectiva en el parche"} value={folded ? 'no' : (en ? 'yes' : 'sí')} emphasis={folded} />
          <Readout label={en ? "Fraction of the patch with two preimages" : "Fracción del parche con dos preimágenes"} value={`${num(100 * foldFrac, 1)} %`} />
          <Readout label={en ? "Remainder $2h^2$ versus linear part $2\\sqrt2\\,\\|\\vb{c}\\|h$" : "Resto $2h^2$ frente a parte lineal $2\\sqrt2\\,\\|\\vb{c}\\|h$"} value={`${num(linErr, 3)} ${en ? 'versus' : 'frente a'} ${num(linSize, 3)}`} />
          {folded ? (
            <Callout tone="warn">
              <RichText text={en ? `The patch contains $\\vb{q} = (${num(qPt[0], 2)}, ${num(qPt[1], 2)})$ and $-\\vb{q}$, both mapping to $\\vb{q}^2 = (${num(qImg[0], 2)}, ${num(qImg[1], 2)})$. No neighborhood of the origin is injective: there $\\det Df = 0$.` : `El parche contiene $\\vb{q} = (${num(qPt[0], 2)}, ${num(qPt[1], 2)})$ y $-\\vb{q}$, y los dos van a $\\vb{q}^2 = (${num(qImg[0], 2)}, ${num(qImg[1], 2)})$. Ningún entorno del origen es inyectivo: allí $\\det Df = 0$.`} />
            </Callout>
          ) : detJ < 0.25 ? (
            <Callout tone="info">
              <RichText text={en ? "Still injective, but $Df(\\vb{c})$ is nearly singular: the patch shrinks and the linear approximation no longer resembles the image. The neighborhood with an inverse becomes smaller." : "Aún inyectiva, pero $Df(\\vb{c})$ casi singular: el parche se encoge y la aproximación lineal ya no se parece a la imagen. El entorno donde hay inversa es cada vez más pequeño."} />
            </Callout>
          ) : null}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Domain: the patch and its center $\\vb{c}$" : "Dominio: el parche y su centro $\\vb{c}$"} />
          </div>
          <Plot x={[-R, R]} y={[-R, R]} height={H} grid="major" ticks={!narrow} xStep={0.5} yStep={0.5} ariaLabel={en ? "Square patch in the domain" : "Parche cuadrado en el dominio"}>
            {folded && <FillPath points={corners.map((p) => [-p[0], -p[1]] as Vec2)} fill="var(--ink-3)" opacity={0.08} stroke="var(--ink-3)" width={1} />}
            {cells.map((cl, i) => (
              <FillPath key={i} points={cl.dom} fill={cl.k ? cellB : cellA} opacity={0.22} />
            ))}
            {gridLines.hs.map((l, i) => (
              <Curve key={`h${i}`} points={l} color={ROLE.e1} width={i === 0 || i === N ? 1.6 : 0.8} opacity={0.75} />
            ))}
            {gridLines.vs.map((l, i) => (
              <Curve key={`v${i}`} points={l} color={ROLE.e2} width={i === 0 || i === N ? 1.6 : 0.8} opacity={0.75} />
            ))}
            <PointMark at={[0, 0]} color={ROLE.v} r={4} hollow />
            {folded && (
              <>
                <PointMark at={qPt} color={ROLE.w} r={4.5} />
                <PointMark at={[-qPt[0], -qPt[1]]} color={ROLE.w} r={4.5} />
                <PlotText at={qPt} offset={[0, -13]} style={{ fill: ROLE.w, fontSize: 11 }}>
                  q
                </PlotText>
                <PlotText at={[-qPt[0], -qPt[1]]} offset={[0, -13]} style={{ fill: ROLE.w, fontSize: 11 }}>
                  −q
                </PlotText>
              </>
            )}
            <Draggable
              value={c}
              onChange={(p) => {
                setC([Math.max(-1.35, Math.min(1.35, p[0])), Math.max(-1.35, Math.min(1.35, p[1]))]);
              }}
              snap={0.01}
              color={ROLE.u}
              r={6.5}
              label="\vb{c}"
              labelOffset={[10, 4]}
              name={en ? "patch center" : "centro del parche"}
            />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Image under $f(x, y) = (x^2 - y^2,\\ 2xy)$" : "Imagen por $f(x, y) = (x^2 - y^2,\\ 2xy)$"} />
          </div>
          <Plot x={[-RI, RI]} y={[-RI, RI]} height={H} grid="major" ticks={!narrow} ariaLabel={en ? "Image of the patch under z squared" : "Imagen del parche por z al cuadrado"}>
            {cells.map((cl, i) => (
              <FillPath key={i} points={cl.img} fill={cl.k ? cellB : cellA} opacity={0.22} />
            ))}
            {gridLines.hs.map((l, i) => (
              <Curve key={`h${i}`} points={l.map(sq)} color={ROLE.e1} width={i === 0 || i === N ? 1.6 : 0.8} opacity={0.75} />
            ))}
            {gridLines.vs.map((l, i) => (
              <Curve key={`v${i}`} points={l.map(sq)} color={ROLE.e2} width={i === 0 || i === N ? 1.6 : 0.8} opacity={0.75} />
            ))}
            {showLin && <Curve points={[...lin, lin[0]]} color="var(--ink-2)" width={1.5} dashed />}
            <PointMark at={[0, 0]} color={ROLE.v} r={4} hollow />
            <PointMark at={fc} color={ROLE.u} r={5} label="f(\vb{c})" labelOffset={[8, 4]} />
            {folded && <PointMark at={qImg} color={ROLE.w} r={5} label="\vb{q}^2" labelOffset={[-30, 10]} />}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'horizontal patch lines and their images' : 'líneas horizontales del parche y sus imágenes', color: ROLE.e1, kind: 'line' },
            { label: en ? 'vertical lines' : 'líneas verticales', color: ROLE.e2, kind: 'line' },
            { label: en ? 'linear approximation' : 'aproximación lineal', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'origin ($\\det Df = 0$)' : 'origen ($\\det Df = 0$)', color: ROLE.v, kind: 'dot' },
            ...(folded
              ? [
                  { label: en ? 'reflected patch $-S$: its overlap with the patch folds' : 'parche reflejado $-S$: lo que comparte con el parche se pliega', color: 'var(--ink-3)', kind: 'area' as const },
                  { label: en ? '$\\vb{q}$, $-\\vb{q}$ and their common image $\\vb{q}^2$' : '$\\vb{q}$, $-\\vb{q}$ y su imagen común $\\vb{q}^2$', color: ROLE.w, kind: 'dot' as const },
                ]
              : []),
          ]}
        />
      </div>
    </Widget>
  );
}
