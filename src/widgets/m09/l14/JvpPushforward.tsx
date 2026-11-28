import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Arrow, Curve, Draggable, PointMark, Select, Slider, Button, Readout, Callout, RichText, LiveTex, ControlGroup, Legend, useNarrow, num, ROLE, VIZ, type Vec2 } from '@/widgets/kit';
import { MAPS, pushforward, evalMap, type MapKey } from './lib';

/*
  Interactivo 3 de m09-l14: el JVP empuja vectores.
  Pregunta: ¿qué es geométricamente J(p)v y por qué una pasada de modo forward da una columna del jacobiano?
  A la izquierda, el dominio con su rejilla, un punto p y un vector tangente v (los dos se arrastran). A la
  derecha, la rejilla deformada por F, el punto F(p), la curva t ↦ F(p + tv) y el vector empujado J(p)v,
  calculado con una sola evaluación de F sobre números duales. La secante (F(p + hv) − F(p))/h se acerca a J v
  cuando h → 0. Con v = e₁ y v = e₂ se registran las dos columnas del jacobiano.
*/

const V_COL = ROLE.u; // v y su imagen J v
const SEC = VIZ(8); // secante
const GRID = 'var(--viz-1)';

export default function JvpPushforward({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [mk, setMk] = useState<MapKey>('warp');
  const M = MAPS[mk];
  const [p, setP] = useState<Vec2>(M.p0);
  const [v, setV] = useState<Vec2>(M.v0);
  const [h, setH] = useState(1);
  const [cols, setCols] = useState<(Vec2 | null)[]>([null, null]);

  const { Fp, Jv } = pushforward(mk, p, v);
  const Fph = evalMap(mk, [p[0] + h * v[0], p[1] + h * v[1]]);
  const sec: Vec2 = [(Fph[0] - Fp[0]) / h, (Fph[1] - Fp[1]) / h];
  const secErr = Math.hypot(sec[0] - Jv[0], sec[1] - Jv[1]);

  // rejilla del dominio y su imagen
  const lines = useMemo(() => {
    const out: { dom: Vec2[]; img: Vec2[] }[] = [];
    const { x, y } = M.dom;
    const g = M.grid;
    const n = 40;
    for (let a = Math.ceil(x[0] / g) * g; a <= x[1] + 1e-9; a += g) {
      const dom: Vec2[] = Array.from({ length: n + 1 }, (_, j) => [a, y[0] + ((y[1] - y[0]) * j) / n]);
      out.push({ dom, img: dom.map((q) => evalMap(mk, q)) });
    }
    for (let b = Math.ceil(y[0] / g) * g; b <= y[1] + 1e-9; b += g) {
      const dom: Vec2[] = Array.from({ length: n + 1 }, (_, j) => [x[0] + ((x[1] - x[0]) * j) / n, b]);
      out.push({ dom, img: dom.map((q) => evalMap(mk, q)) });
    }
    return out;
  }, [mk]); // eslint-disable-line react-hooks/exhaustive-deps

  const curve = useMemo(() => Array.from({ length: 61 }, (_, j) => evalMap(mk, [p[0] + ((j - 30) / 30) * v[0], p[1] + ((j - 30) / 30) * v[1]])), [mk, p, v]);
  const segDom: Vec2[] = [
    [p[0] - v[0], p[1] - v[1]],
    [p[0] + v[0], p[1] + v[1]],
  ];

  const setMap = (k: MapKey) => {
    setMk(k);
    setP(MAPS[k].p0);
    setV(MAPS[k].v0);
    setCols([null, null]);
  };
  const record = (j: 0 | 1) => {
    const e: Vec2 = j === 0 ? [1, 0] : [0, 1];
    setV(e);
    const c = [...cols];
    c[j] = pushforward(mk, p, e).Jv;
    setCols(c);
  };
  const movedP = (q: Vec2) => {
    setP(q);
    setCols([null, null]);
  };

  const colTex = (c: Vec2 | null) => (c ? [num(c[0], 3), num(c[1], 3)] : ['?', '?']);
  const [c1, c2] = [colTex(cols[0]), colTex(cols[1])];
  const detJ = cols[0] && cols[1] ? cols[0][0] * cols[1][1] - cols[0][1] * cols[1][0] : null;
  const ph = narrow ? 260 : 330;
  const clampTo = (q: Vec2, box: { x: [number, number]; y: [number, number] }): Vec2 => [Math.min(box.x[1], Math.max(box.x[0], q[0])), Math.min(box.y[1], Math.max(box.y[0], q[1]))];

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setMap('warp');
        setH(1);
      }}
      hint={tr("Arrastra $\\vb{p}$ y la punta de $\\vb{v}$ a la izquierda. Baja $h$ para ver la secante pegarse a $\\mat{J}\\vb{v}$. Pulsa los botones de $\\vb{e}_1$ y $\\vb{e}_2$ para registrar las columnas del jacobiano.", "Drag $\\vb{p}$ and the tip of $\\vb{v}$ on the left. Lower $h$ to see the secant approach $\\mat{J}\\vb{v}$. Press $\\vb{e}_1$ and $\\vb{e}_2$ to record the Jacobian columns.")}
      controls={
        <>
          <ControlGroup title={tr("Aplicación", "Map")}>
            <Select label="F" value={mk} options={(Object.keys(MAPS) as MapKey[]).map((k) => ({ value: k, label: locale === 'en' ? ({ warp: 'Warp', polar: 'Polar', square: 'z ↦ z²' })[k] : MAPS[k].label }))} onChange={setMap} />
          </ControlGroup>
          <ControlGroup title={tr("Secante", "Secant")}>
            <Slider label="$h$" value={h} min={0.01} max={1.5} step={0.01} onChange={setH} color={SEC} />
          </ControlGroup>
          <ControlGroup title={tr("Columnas del jacobiano", "Jacobian columns")}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button onClick={() => record(0)}>
                <RichText text="$\vb{v} = \vb{e}_1$" />
              </Button>
              <Button onClick={() => record(1)}>
                <RichText text="$\vb{v} = \vb{e}_2$" />
              </Button>
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <LiveTex tex={M.tex} />
          <Readout label="$\vb{v}$" value={`(${num(v[0], 3)}, ${num(v[1], 3)})`} color={V_COL} />
          <Readout label={tr("$\\mat{J}(\\vb{p})\\vb{v}$ (una pasada con duales)", "$\\mat{J}(\\vb{p})\\vb{v}$ (one dual pass)")} value={`(${num(Jv[0], 4)}, ${num(Jv[1], 4)})`} color={V_COL} emphasis />
          <Readout label={tr("Secante $(F(\\vb{p} + h\\vb{v}) - F(\\vb{p}))/h$", "Secant $(F(\\vb{p} + h\\vb{v}) - F(\\vb{p}))/h$")} value={`(${num(sec[0], 4)}, ${num(sec[1], 4)})`} color={SEC} />
          <Readout label={tr("$\\norm{\\text{secante} - \\mat{J}\\vb{v}}$", "$\\norm{\\text{secant} - \\mat{J}\\vb{v}}$")} value={num(secErr, 4)} />
          <LiveTex tex={`\\mat{J}(\\vb{p}) = \\begin{bmatrix} ${c1[0]} & ${c2[0]} \\\\ ${c1[1]} & ${c2[1]} \\end{bmatrix}`} caption={tr("columnas registradas con las semillas e₁ y e₂", "columns recorded with seeds e₁ and e₂")} />
          {detJ !== null && (
            <Callout tone="good">
              <RichText text={locale === 'en' ? `Two passes, two columns: the complete Jacobian. $\\det\\mat{J} = ${num(detJ, 3)}$ is the factor by which $F$ scales areas near $\\vb{p}$.` : `Dos pasadas, dos columnas: el jacobiano completo. $\\det\\mat{J} = ${num(detJ, 3)}$ es el factor por el que $F$ multiplica áreas cerca de $\\vb{p}$.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <Caption text={tr("Dominio: $\\vb{p}$ y la dirección $\\vb{v}$", "Domain: $\\vb{p}$ and direction $\\vb{v}$")} />
          <Plot x={M.dom.x} y={M.dom.y} height={ph} grid={false} ticks={!narrow} ariaLabel={tr("Dominio con la rejilla, el punto p y el vector v", "Domain with grid, point p and vector v")}>
            {lines.map((l, i) => (
              <Curve key={i} points={l.dom} color={GRID} width={1} opacity={0.3} />
            ))}
            <Curve points={segDom} color={V_COL} width={1.5} dashed opacity={0.6} />
            <Arrow from={p} to={[p[0] + v[0], p[1] + v[1]]} color={V_COL} width={2.75} />
            <Draggable value={p} onChange={(q) => movedP(clampTo(q, M.dom))} color="var(--ink)" r={7} label="\vb{p}" labelOffset={[-22, 8]} name={tr("punto p", "point p")} />
            <Draggable
              value={[p[0] + v[0], p[1] + v[1]]}
              onChange={(q) => setV([q[0] - p[0], q[1] - p[1]])}
              color={V_COL}
              r={6}
              label="\vb{v}"
              labelOffset={[8, -14]}
              name={tr("punta del vector v", "tip of vector v")}
            />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <Caption text={tr("Imagen: $F(\\vb{p})$ y el vector empujado $\\mat{J}(\\vb{p})\\vb{v}$", "Image: $F(\\vb{p})$ and pushed-forward vector $\\mat{J}(\\vb{p})\\vb{v}$")} />
          <Plot x={M.img.x} y={M.img.y} height={ph} grid={false} ticks={!narrow} ariaLabel={tr("Imagen de la rejilla por F, con F(p), la curva imagen y J v", "Image of grid under F, with F(p), image curve and J v")}>
            {lines.map((l, i) => (
              <Curve key={i} points={l.img} color={GRID} width={1} opacity={0.3} />
            ))}
            <Curve points={curve} color={V_COL} width={1.5} dashed opacity={0.6} />
            <Arrow from={Fp} to={[Fp[0] + h * sec[0], Fp[1] + h * sec[1]]} color={SEC} width={1.5} opacity={0.8} headSize={0} />
            <Arrow from={Fp} to={[Fp[0] + sec[0], Fp[1] + sec[1]]} color={SEC} width={2} />
            <Arrow from={Fp} to={[Fp[0] + Jv[0], Fp[1] + Jv[1]]} color={V_COL} width={2.75} label="\mat{J}\vb{v}" labelOffset={[10, 2]} />
            <PointMark at={Fp} color="var(--ink)" r={5} label="F(\vb{p})" labelOffset={[-46, 10]} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: tr('$\\vb{v}$ y su imagen $\\mat{J}\\vb{v}$', '$\\vb{v}$ and its image $\\mat{J}\\vb{v}$'), color: V_COL, kind: 'arrow' },
            { label: tr('recta $\\vb{p} + t\\vb{v}$ y curva $F(\\vb{p} + t\\vb{v})$, $\\abs{t} \\le 1$', 'line $\\vb{p} + t\\vb{v}$ and curve $F(\\vb{p} + t\\vb{v})$, $\\abs{t} \\le 1$'), color: V_COL, kind: 'dash' },
            { label: tr("secante con paso $h$", "secant with step $h$"), color: SEC, kind: 'arrow' },
            { label: tr("rejilla y su imagen", "grid and its image"), color: GRID, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}

function Caption({ text }: { text: string }) {
  return (
    <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.2rem' }}>
      <RichText text={text} />
    </div>
  );
}
