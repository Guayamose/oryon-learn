import { useMemo, useState, type CSSProperties } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Polygon,
  Slider,
  Segmented,
  Select,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  useNarrow,
  num,
  rng,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, HeatCells, PolyCells, Cloud, makeMap, predictedDensity, cellImage, polyArea, type MapKey, type Formula } from './lib';

/*
  Interactivo 1 de m03-l11: empujar una densidad por un cambio de variables.
  Pregunta: si transformo muestras de una densidad conocida con una función f, ¿qué densidad tienen las imágenes?
  Arriba, la malla uniforme de la base y su imagen, con cada celda coloreada por |det J_f|; el punto arrastrable
  elige una celda y se compara el área de su imagen con |det J_f| (la lección 7 en acción). Abajo, el histograma
  2D de las muestras transportadas junto a la densidad que predice cada fórmula: la correcta
  p_X(f⁻¹(y))·|det J_{f⁻¹}(y)|, la que olvida el determinante y la que usa el jacobiano de la directa.
  La distancia total (½‖·‖₁) y la integral de la predicción dicen cuál es la buena sin mirar.
*/

const NB = 20; // celdas del histograma por eje
const NH = 48; // celdas del mapa de calor predicho por eje
const SUB = 3; // submuestreo por celda del histograma para promediar la predicción
const NM = 160; // celdas por eje de la rejilla con la que se integra la predicción

const MAPS: { value: MapKey; label: string }[] = [
  { value: 'polar', label: 'Polares' },
  { value: 'boxmuller', label: 'Box-Muller' },
  { value: 'affine', label: 'Afín' },
  { value: 'coupling', label: 'Acoplamiento' },
];

const AXES: Record<MapKey, [string, string]> = {
  polar: ['r', 'θ'],
  boxmuller: ['u₁', 'u₂'],
  affine: ['x₁', 'x₂'],
  coupling: ['x₁', 'x₂'],
};

const FORMULAS: { value: Formula; label: string }[] = [
  { value: 'ok', label: 'Con $\\abs{\\det J_{f^{-1}}}$' },
  { value: 'none', label: 'Sin determinante' },
  { value: 'direct', label: 'Con $\\abs{\\det J_f}$' },
];

const FORMULA_TEX: Record<Formula, string> = {
  ok: '$p_Y(\\vb{y}) = p_X(f^{-1}(\\vb{y}))\\,\\abs{\\det J_{f^{-1}}(\\vb{y})}$: la correcta.',
  none: '$p_Y(\\vb{y}) \\overset{?}{=} p_X(f^{-1}(\\vb{y}))$: olvida que f cambia los volúmenes. No integra 1.',
  direct: '$p_Y(\\vb{y}) \\overset{?}{=} p_X(f^{-1}(\\vb{y}))\\,\\abs{\\det J_f(f^{-1}(\\vb{y}))}$: el jacobiano de la directa, donde va el de la inversa.',
};

export default function DensityPushforwardMesh({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<MapKey>('polar');
  const [strength, setStrength] = useState(1);
  const [formula, setFormula] = useState<Formula>('ok');
  const [n, setN] = useState(12000);
  const [seed, setSeed] = useState(7);
  const narrow = useNarrow();
  const spec = useMemo(() => makeMap(key, strength), [key, strength]);
  const [sel, setSel] = useState<Vec2>(spec.sel);

  const changeMap = (k: MapKey) => {
    setKey(k);
    setSel(makeMap(k, strength).sel);
  };

  // muestras de la base y sus imágenes
  const { X, Y } = useMemo(() => {
    const g = rng(seed);
    const X: Vec2[] = [];
    const Y: Vec2[] = [];
    for (let i = 0; i < n; i++) {
      const x = spec.sample(g);
      X.push(x);
      Y.push(spec.f(x));
    }
    return { X, Y };
  }, [spec, n, seed]);

  // malla: celdas base e imagen, con el nivel de |det J|
  const mesh = useMemo(() => {
    const [bx, by] = spec.box;
    const [nx, ny] = spec.cells;
    const dx = (bx[1] - bx[0]) / nx;
    const dy = (by[1] - by[0]) / ny;
    const base: Vec2[][] = [];
    const img: Vec2[][] = [];
    const ld: number[] = [];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const x0 = bx[0] + i * dx;
        const y0 = by[0] + j * dy;
        base.push([[x0, y0], [x0 + dx, y0], [x0 + dx, y0 + dy], [x0, y0 + dy]]);
        img.push(cellImage(spec, x0, x0 + dx, y0, y0 + dy));
        ld.push(spec.logdet([x0 + dx / 2, y0 + dy / 2]));
      }
    const lo = Math.min(...ld);
    const hi = Math.max(...ld);
    const level = ld.map((v) => (hi - lo < 1e-9 ? 6 : 1 + Math.floor((11 * (v - lo)) / (hi - lo + 1e-12))));
    return { base, img, level, dx, dy, nx, ny };
  }, [spec]);

  // histograma 2D de las muestras transportadas y predicciones promediadas por celda
  const stats = useMemo(() => {
    const [vx, vy] = spec.imgView;
    const bw = (vx[1] - vx[0]) / NB;
    const bh = (vy[1] - vy[0]) / NB;
    const area = bw * bh;
    const emp = new Float64Array(NB * NB);
    for (const [a, b] of Y) {
      const i = Math.floor((a - vx[0]) / bw);
      const j = Math.floor((b - vy[0]) / bh);
      if (i >= 0 && i < NB && j >= 0 && j < NB) emp[j * NB + i] += 1 / (Y.length * area);
    }
    const avg = (f: Formula) => {
      const out = new Float64Array(NB * NB);
      for (let j = 0; j < NB; j++)
        for (let i = 0; i < NB; i++) {
          let s = 0;
          for (let q = 0; q < SUB; q++)
            for (let p = 0; p < SUB; p++) s += predictedDensity(spec, [vx[0] + (i + (p + 0.5) / SUB) * bw, vy[0] + (j + (q + 0.5) / SUB) * bh], f);
          out[j * NB + i] = s / (SUB * SUB);
        }
      return out;
    };
    // masa de la predicción: regla del punto medio en una ventana más amplia que la dibujada, para no perder las colas
    const massOf = (f: Formula) => {
      const [mx, my] = spec.massView;
      const hx = (mx[1] - mx[0]) / NM;
      const hy = (my[1] - my[0]) / NM;
      let s = 0;
      for (let j = 0; j < NM; j++) for (let i = 0; i < NM; i++) s += predictedDensity(spec, [mx[0] + (i + 0.5) * hx, my[0] + (j + 0.5) * hy], f);
      return s * hx * hy;
    };
    const res = {} as Record<Formula, { tv: number; mass: number }>;
    let okVals = new Float64Array(0);
    (['ok', 'none', 'direct'] as Formula[]).forEach((f) => {
      const p = avg(f);
      if (f === 'ok') okVals = p;
      let tv = 0;
      for (let k = 0; k < p.length; k++) tv += Math.abs(emp[k] - p[k]) * area;
      res[f] = { tv: tv / 2, mass: massOf(f) };
    });
    const pos = Array.from(okVals).filter((v) => v > 0).sort((a, b) => a - b);
    const vmax = pos.length ? pos[Math.floor(0.97 * (pos.length - 1))] : 1;
    return { emp, res, vmax };
  }, [spec, Y]);

  // predicción suave para el mapa de calor
  const heat = useMemo(() => {
    const [vx, vy] = spec.imgView;
    const out = new Float64Array(NH * NH);
    for (let j = 0; j < NH; j++)
      for (let i = 0; i < NH; i++)
        out[j * NH + i] = predictedDensity(spec, [vx[0] + ((i + 0.5) * (vx[1] - vx[0])) / NH, vy[0] + ((j + 0.5) * (vy[1] - vy[0])) / NH], formula);
    return out;
  }, [spec, formula]);

  // celda seleccionada
  const ci = Math.min(mesh.nx - 1, Math.max(0, Math.floor((sel[0] - spec.box[0][0]) / mesh.dx)));
  const cj = Math.min(mesh.ny - 1, Math.max(0, Math.floor((sel[1] - spec.box[1][0]) / mesh.dy)));
  const cIdx = cj * mesh.nx + ci;
  const baseCell = mesh.base[cIdx];
  const imgCell = mesh.img[cIdx];
  const center: Vec2 = [spec.box[0][0] + (ci + 0.5) * mesh.dx, spec.box[1][0] + (cj + 0.5) * mesh.dy];
  const detC = Math.exp(spec.logdet(center));
  const aImg = polyArea(imgCell);
  const aBase = mesh.dx * mesh.dy;

  const reset = () => {
    setKey('polar');
    setStrength(1);
    setFormula('ok');
    setN(12000);
    setSeed(7);
    setSel(makeMap('polar', 1).sel);
  };

  const ax = AXES[key];
  const cur = stats.res[formula];
  const heading: CSSProperties = { fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' };
  const cellStyle: CSSProperties = { minWidth: 0 };
  const hasParam = key === 'affine' || key === 'coupling';

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Drag the point on the base grid to choose a cell. Then change the formula and compare the histogram to its prediction." : "Arrastra el punto de la malla base para elegir una celda. Después cambia la fórmula y compara el histograma con lo que predice."}
      controls={
        <>
          <Select label={en ? "Transformation" : "Transformación"} value={key} options={en ? MAPS.map((m) => ({ ...m, label: ({ polar: 'Polar', boxmuller: 'Box-Muller', affine: 'Affine', coupling: 'Coupling' } as const)[m.value] })) : MAPS} onChange={changeMap} />
          {hasParam && <Slider label={en ? "Transformation strength" : "Intensidad de la transformación"} value={strength} min={0} max={1} step={0.01} onChange={setStrength} />}
          <Segmented label={en ? "Density formula" : "Fórmula de la densidad"} value={formula} options={en ? FORMULAS.map((f) => ({ ...f, label: ({ ok: 'With $\\abs{\\det J_{f^{-1}}}$', none: 'Without determinant', direct: 'With $\\abs{\\det J_f}$' } as const)[f.value] })) : FORMULAS} onChange={setFormula} />
          <Slider label={en ? "Samples $N$" : "Muestras $N$"} value={n} min={2000} max={30000} step={1000} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Button onClick={() => setSeed((s) => s + 1)}>Nuevas muestras</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Base cell area" : "Área de la celda base"} value={num(aBase, 4)} />
          <Readout label={en ? "Area of its image" : "Área de su imagen"} value={num(aImg, 4)} color={ROLE.w} />
          <Readout label={en ? "Image / base ratio" : "Cociente imagen / base"} value={num(aImg / aBase, 3)} emphasis />
          <Readout label={en ? "$\\abs{\\det J_f}$ at the center" : "$\\abs{\\det J_f}$ en el centro"} value={num(detC, 3)} color={ROLE.e1} emphasis />
          <Readout label={en ? "$\\int$ of prediction" : "$\\int$ de la predicción"} value={num(cur.mass, 2)} />
          <Readout label={en ? "Distance ½‖hist − prediction‖₁" : "Distancia ½‖hist − predicción‖₁"} value={num(cur.tv, 3)} emphasis />
          <Readout label={en ? "Distance: correct · no det. · direct" : "Distancia: correcta · sin det. · directa"} value={`${num(stats.res.ok.tv, 2)} · ${num(stats.res.none.tv, 2)} · ${num(stats.res.direct.tv, 2)}`} />
          <Callout tone={formula === 'ok' ? 'good' : 'warn'}>
            <RichText text={en ? ({ ok: '$p_Y(\\vb{y}) = p_X(f^{-1}(\\vb{y}))\\,\\abs{\\det J_{f^{-1}}(\\vb{y})}$: the correct formula.', none: '$p_Y(\\vb{y}) \\overset{?}{=} p_X(f^{-1}(\\vb{y}))$: forgets that f changes volumes. It does not integrate to 1.', direct: '$p_Y(\\vb{y}) \\overset{?}{=} p_X(f^{-1}(\\vb{y}))\\,\\abs{\\det J_f(f^{-1}(\\vb{y}))}$: uses the direct Jacobian where the inverse is needed.' } as const)[formula] : FORMULA_TEX[formula]} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: narrow ? '0.5rem 0.4rem' : '0.6rem 1rem' }}>
        <div style={cellStyle}>
          <div style={heading}>
            <RichText text={en ? `Base $${spec.baseTex}$: uniform grid and samples` : `Base $${spec.baseTex}$: malla uniforme y muestras`} />
          </div>
          <Plot x={spec.baseView[0]} y={spec.baseView[1]} equal={false} aspect={1} grid={false} xLabel={ax[0]} yLabel={ax[1]} ariaLabel={en ? "Base space with uniform grid and samples" : "Espacio base con su malla uniforme y las muestras"}>
            <PolyCells polys={mesh.base} />
            <Polygon points={baseCell} fill={ROLE.w} fillOpacity={0.35} stroke={ROLE.w} width={1.5} />
            <Cloud points={X.slice(0, 1500)} r={1.2} color="var(--viz-1)" opacity={0.45} />
            <Draggable
              value={sel}
              r={6}
              color={ROLE.w}
              name={en ? "selected base grid cell" : "celda seleccionada de la malla base"}
              constrain={(p) => [Math.min(spec.box[0][1] - 1e-6, Math.max(spec.box[0][0], p[0])), Math.min(spec.box[1][1] - 1e-6, Math.max(spec.box[1][0], p[1]))]}
              onChange={setSel}
            />
          </Plot>
        </div>
        <div style={cellStyle}>
          <div style={heading}>
            <RichText text={en ? "Image $\\vb{y} = f(\\vb{x})$: cells colored by $\\abs{\\det J_f}$" : "Imagen $\\vb{y} = f(\\vb{x})$: celdas coloreadas por $\\abs{\\det J_f}$"} />
          </div>
          <Plot x={spec.imgView[0]} y={spec.imgView[1]} grid={false} xLabel="y₁" yLabel="y₂" ariaLabel={en ? "Image of the grid colored by the Jacobian determinant, with transported samples" : "Imagen de la malla, coloreada por el determinante jacobiano, con las muestras transportadas"}>
            <PolyCells polys={mesh.img} level={mesh.level} />
            <Polygon points={imgCell} fill={ROLE.w} fillOpacity={0.4} stroke={ROLE.w} width={1.8} />
            <Cloud points={Y.slice(0, 2500)} r={1.1} color="var(--viz-1)" opacity={0.4} />
          </Plot>
        </div>
        <div style={cellStyle}>
          <div style={heading}>
            <RichText text={en ? "2D histogram of the $N$ transported samples" : "Histograma 2D de las $N$ muestras transportadas"} />
          </div>
          <Plot x={spec.imgView[0]} y={spec.imgView[1]} grid={false} xLabel="y₁" yLabel="y₂" ariaLabel={en ? "Two-dimensional histogram of transported samples" : "Histograma bidimensional de las muestras transportadas"}>
            <HeatCells nx={NB} ny={NB} x={spec.imgView[0]} y={spec.imgView[1]} values={stats.emp} vmax={stats.vmax} />
          </Plot>
        </div>
        <div style={cellStyle}>
          <div style={heading}>
            <RichText text={en ? "Density predicted by the chosen formula" : "Densidad predicha por la fórmula elegida"} />
          </div>
          <Plot x={spec.imgView[0]} y={spec.imgView[1]} grid={false} xLabel="y₁" yLabel="y₂" ariaLabel={en ? "Density predicted by the selected formula" : "Densidad predicha por la fórmula seleccionada"}>
            <HeatCells nx={NH} ny={NH} x={spec.imgView[0]} y={spec.imgView[1]} values={heat} vmax={stats.vmax} color={formula === 'ok' ? 'var(--viz-1)' : 'var(--viz-8)'} />
            <PlotText at={[spec.imgView[0][0], spec.imgView[1][1]]} anchor="start" offset={[8, 12]}>
              {formula === 'ok' ? 'correcta' : formula === 'none' ? 'sin determinante' : 'jacobiano de la directa'}
            </PlotText>
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'cells by $\\abs{\\det J_f}$ (darker means more area)' : 'celdas por $\\abs{\\det J_f}$ (más intenso, más área)', color: ROLE.e1, kind: 'area' },
            { label: en ? 'chosen cell' : 'celda elegida', color: ROLE.w, kind: 'area' },
            { label: en ? 'samples and histogram' : 'muestras y su histograma', color: ROLE.u, kind: 'dot' },
          ]}
        />
      </div>
      <div style={{ ...heading, marginTop: '0.4rem' }}>
        <RichText text={en ? ({ polar: 'Choosing uniform $r$ and $\\theta$ in $(0,1] \\times [0,2\\pi)$ does not yield uniform points in the disk: a cell has area $r\\,\\dd r\\,\\dd\\theta$, so near the center the same base cell covers very little area.', boxmuller: 'Two independent uniforms $(u_1,u_2)$ become a standard Gaussian. The image density is $e^{-\\norm{\\vb{y}}^2/2}/(2\\pi)$, obtained by dividing by $\\abs{\\det J}=2\\pi/u_1$.', affine: 'An affine transformation $\\vb{y}=\\mat{A}\\vb{x}+\\vb{b}$ has the same Jacobian $\\mat{A}$ everywhere: all cells scale by $\\abs{\\det\\mat{A}}$ and the Gaussian remains Gaussian.', coupling: 'A coupling layer leaves $x_1$ fixed and transforms $x_2$ with a scale and displacement depending on $x_1$. The Jacobian is triangular, so $\\log\\abs{\\det J}=s(x_1)$ costs one evaluation.' } as const)[key] : spec.story} />
      </div>
    </Widget>
  );
}
