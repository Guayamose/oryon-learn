import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  Curve,
  Slider,
  Segmented,
  Toggle,
  Readout,
  Callout,
  Legend,
  RichText,
  ControlGroup,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import {
  RES,
  CUT_STEP,
  sampleY,
  piecesOf,
  stepValues,
  gMean,
  gDot,
  gVar,
  dyadicCuts,
  roughPath,
  PlotRect,
  PlotText,
  num,
  useNarrow,
  chipStyle,
} from './lib';

/*
  Interactivo 1 de m04-l12: promediar con la información disponible.
  Pregunta: ¿qué es E[Y | G] cuando G es la σ-álgebra generada por una partición finita de Ω = [0, 1]?
  El lector ve una variable Y(ω) (azul) y pone o quita cortes pulsando sobre el lienzo. Cada pieza de la partición
  es un suceso de G y E[Y | G] (magenta) es el promedio de Y en cada pieza. Al refinar, E[Y | G] se acerca a Y y el
  error cuadrático baja. Con «Torre» aparece una partición más gruesa H: si H ⊂ G (cortes de H entre los de G),
  promediar dos veces da lo mismo que promediar una (E[E[Y|G]|H] = E[Y|H]); si H no está anidada, no.
  Lecturas: número de piezas, E[(Y − Z)²], fracción de varianza explicada, y la ortogonalidad del residuo.
*/

type Shape = 'onda' | 'escalones' | 'rugosa';
const SHAPES: Record<Shape, { label: string; f: (w: number) => number }> = {
  onda: { label: 'Onda', f: (w) => 0.85 * Math.sin(2 * Math.PI * w) + 0.35 * Math.sin(7 * Math.PI * w + 0.4) },
  escalones: {
    label: 'Escalones',
    f: (w) => (w < 0.3 ? 0.55 + 0.4 * w : w < 0.55 ? -0.7 : w < 0.8 ? 0.95 - 0.8 * (w - 0.55) : -0.25),
  },
  rugosa: { label: 'Rugosa', f: roughPath(7) },
};

type TowerMode = 'anidada' | 'no-anidada';
const INIT_CUTS = [0.25, 0.5, 0.75];
const MAX_CUTS = 63;
const roundCut = (c: number) => Math.round(c / CUT_STEP) * CUT_STEP;

/** H anidada: se queda con uno de cada dos cortes de G (los de índice impar). */
function coarser(cuts: number[]): number[] {
  return cuts.filter((_, i) => i % 2 === 1);
}
/** H no anidada: los mismos cortes desplazados, que en general no son cortes de G. */
function shifted(cuts: number[]): number[] {
  const base = coarser(cuts).length ? coarser(cuts) : [0.5];
  return base.map((c) => roundCut(Math.min(0.97, Math.max(0.03, c + 0.085))));
}

export default function CoarseGraining({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const shapeEn: Record<string, string> = {"Onda":"Wave","Escalones":"Steps","Rugosa":"Rough"};
  const [shape, setShape] = useState<Shape>('onda');
  const [cuts, setCuts] = useState<number[]>(INIT_CUTS);
  const [level, setLevel] = useState(2);
  const [tower, setTower] = useState(false);
  const [towerMode, setTowerMode] = useState<TowerMode>('anidada');
  const narrow = useNarrow();

  const ys = useMemo(() => sampleY(SHAPES[shape].f), [shape]);
  const curvePts = useMemo<Vec2[]>(() => {
    const step = shape === 'rugosa' ? 2 : 8;
    const pts: Vec2[] = [];
    for (let i = 0; i < RES; i += step) pts.push([(i + 0.5) / RES, ys[i]]);
    return pts;
  }, [ys, shape]);

  const pieces = useMemo(() => piecesOf(ys, cuts), [ys, cuts]);
  const z = useMemo(() => stepValues(pieces), [pieces]);

  // lecturas
  const varY = gVar(ys);
  const meanY = gMean(ys);
  let mse = 0;
  for (let i = 0; i < RES; i++) mse += (ys[i] - z[i]) ** 2;
  mse /= RES;
  const explained = varY > 1e-12 ? gVar(z) / varY : 0;
  // ortogonalidad del residuo: frente a las indicadoras de las piezas (G-medibles) y frente a ω (no G-medible)
  let maxPieceDot = 0;
  for (const p of pieces) {
    const i0 = Math.round(p.a * RES);
    const i1 = Math.round(p.b * RES);
    let s = 0;
    for (let i = i0; i < i1; i++) s += ys[i] - z[i];
    maxPieceDot = Math.max(maxPieceDot, Math.abs(s / RES));
  }
  const omega = useMemo(() => {
    const o = new Float64Array(RES);
    for (let i = 0; i < RES; i++) o[i] = (i + 0.5) / RES;
    return o;
  }, []);
  const resid = useMemo(() => {
    const r = new Float64Array(RES);
    for (let i = 0; i < RES; i++) r[i] = ys[i] - z[i];
    return r;
  }, [ys, z]);
  const dotOmega = gDot(resid, omega);

  // torre
  const hCuts = towerMode === 'anidada' ? coarser(cuts) : shifted(cuts);
  const hPieces = useMemo(() => piecesOf(ys, hCuts), [ys, hCuts.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const hOfZ = useMemo(() => piecesOf(z, hCuts), [z, hCuts.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  let towerGap = 0;
  hPieces.forEach((p, k) => (towerGap = Math.max(towerGap, Math.abs(p.mean - hOfZ[k].mean))));

  const reset = () => {
    setShape('onda');
    setCuts(INIT_CUTS);
    setLevel(2);
    setTower(false);
    setTowerMode('anidada');
  };

  const onClick = (p: Vec2) => {
    const c = roundCut(p[0]);
    if (c <= 0 || c >= 1) return;
    const near = cuts.findIndex((q) => Math.abs(q - p[0]) < 0.014);
    if (near >= 0) setCuts(cuts.filter((_, i) => i !== near));
    else if (cuts.length < MAX_CUTS && !cuts.some((q) => Math.abs(q - c) < 1e-9)) setCuts([...cuts, c].sort((a, b) => a - b));
  };

  const Y0 = -1.65;
  const Y1 = 1.65;
  const plotH = narrow ? 300 : 380;
  const showLabels = pieces.length <= (narrow ? 4 : 8);

  let status: { tone: 'info' | 'good' | 'warn'; text: string } | null = null;
  if (cuts.length === 0) status = { tone: 'info', text: tr("Sin cortes, $\\mathcal{G} = \\{\\varnothing, \\Omega\\}$ y $\\E[Y \\given \\mathcal{G}] = \\E[Y]$: la única predicción posible sin información es la media.", "With no cuts, $\\mathcal{G} = \\{\\varnothing, \\Omega\\}$ and $\\E[Y \\given \\mathcal{G}] = \\E[Y]$: without information the only possible prediction is the mean.") };
  else if (tower && towerMode === 'anidada') status = { tone: 'good', text: tr("Cada pieza de $\\mathcal{H}$ es unión de piezas de $\\mathcal{G}$: promediar primero en $\\mathcal{G}$ y luego en $\\mathcal{H}$ es promediar directamente en $\\mathcal{H}$.", "Each piece of $\\mathcal{H}$ is a union of pieces of $\\mathcal{G}$: averaging first on $\\mathcal{G}$ then on $\\mathcal{H}$ equals averaging directly on $\\mathcal{H}$.") };
  else if (tower) status = { tone: 'warn', text: tr("Las piezas de $\\mathcal{H}$ cortan piezas de $\\mathcal{G}$: el promedio previo en $\\mathcal{G}$ reparte masa al lado equivocado y la torre falla.", "The pieces of $\\mathcal{H}$ cut across pieces of $\\mathcal{G}$: previous averaging on $\\mathcal{G}$ distributes mass to the wrong side and the tower property fails.") };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={tr("Pulsa sobre el lienzo para poner un corte; pulsa cerca de un corte para quitarlo.", "Click the canvas to add a cut; click near a cut to remove it.")}
      controls={
        <>
          <Segmented label="Variable $Y(\omega)$" value={shape} onChange={setShape} options={(Object.keys(SHAPES) as Shape[]).map((k) => ({ value: k, label: tr(SHAPES[k].label, shapeEn[SHAPES[k].label] ?? SHAPES[k].label) }))} />
          <ControlGroup title={tr("Partición", "Partition")}>
            <Slider
              label={tr("Partición diádica de nivel $k$", "Dyadic partition at level $k$")}
              value={level}
              min={0}
              max={6}
              step={1}
              format={(v) => (locale === 'en' ? `${2 ** v} pieces` : `${2 ** v} piezas`)}
              onChange={(v) => {
                setLevel(v);
                setCuts(dyadicCuts(v));
              }}
            />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" style={chipStyle} onClick={() => setCuts([])}>
                {tr("Sin cortes", "No cuts")}</button>
              <button type="button" style={chipStyle} onClick={() => setCuts([0.3, 0.55, 0.8])}>
                {tr("Cortes en los saltos", "Cuts at jumps")}</button>
            </div>
          </ControlGroup>
          <ControlGroup title={tr("Propiedad de la torre", "Tower property")}>
            <Toggle label={tr("Comparar con una partición más gruesa $\\mathcal{H}$", "Compare with a coarser partition $\\mathcal{H}$")} checked={tower} onChange={setTower} color={ROLE.e3} />
            {tower && (
              <Segmented
                value={towerMode}
                onChange={setTowerMode}
                options={[
                  { value: 'anidada', label: '$\\mathcal{H} \\subset \\mathcal{G}$' },
                  { value: 'no-anidada', label: tr("$\\mathcal{H}$ no anidada", "$\\mathcal{H}$ not nested") },
                ]}
              />
            )}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Piezas de $\\mathcal{G}$", "Pieces of $\\mathcal{G}$")} value={String(pieces.length)} />
          <Readout label="$\E[(Y - \E[Y \given \mathcal{G}])^2]$" value={num(mse, 4)} emphasis />
          <Readout label={tr("Varianza explicada $\\Var(Z)/\\Var(Y)$", "Explained variance $\\Var(Z)/\\Var(Y)$")} value={`${num(100 * explained, 1)} %`} />
          <Readout label={tr("$\\E[Z]$ frente a $\\E[Y]$", "$\\E[Z]$ versus $\\E[Y]$")} value={`${num(gMean(z), 4)} = ${num(meanY, 4)}`} />
          <Readout label="$\max_A \abs{\E[(Y - Z)\,\ind_A]}$, $A \in \mathcal{G}$" value={num(maxPieceDot, 6)} />
          <Readout label="$\E[(Y - Z)\,\omega]$" value={num(dotOmega, 4)} />
          {tower && <Readout label={tr("Brecha de la torre: máx. de $\\abs{\\E[Z \\given \\mathcal{H}] - \\E[Y \\given \\mathcal{H}]}$", "Tower gap: max of $\\abs{\\E[Z \\given \\mathcal{H}] - \\E[Y \\given \\mathcal{H}]}$")} value={num(towerGap, 4)} emphasis color={towerMode === 'anidada' ? undefined : 'var(--viz-8)'} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[0, 1]} y={[Y0, Y1]} equal={false} height={plotH} grid={false} axes={false} onClick={onClick} ariaLabel={tr("Variable Y sobre Ω = [0, 1] y su esperanza condicional por piezas", "Variable Y on Ω = [0, 1] and its piecewise conditional expectation")}>
        {[-1, 1].map((v) => (
          <Segment key={`g${v}`} from={[0, v]} to={[1, v]} color="var(--viz-grid)" width={1} />
        ))}
        {[-1, 0, 1].map((v) => (
          <PlotText key={`y${v}`} at={[0, v]} anchor="start" offset={[4, -8]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--ink-3)' }}>
            {v < 0 ? `−${-v}` : String(v)}
          </PlotText>
        ))}
        {/* piezas alternas sombreadas */}
        {pieces.map((p, k) => (
          <PlotRect key={`bg${k}`} x0={p.a} x1={p.b} y0={Y0} y1={Y1} fill="var(--viz-5)" opacity={k % 2 ? 0.07 : 0.025} />
        ))}
        <Segment from={[0, 0]} to={[1, 0]} color="var(--viz-axis)" width={1} />
        {cuts.map((c) => (
          <Segment key={`c${c}`} from={[c, Y0 + 0.24]} to={[c, Y1]} color="var(--ink-3)" width={1.25} dashed />
        ))}
        <Curve points={curvePts} color={ROLE.data} width={shape === 'rugosa' ? 1.4 : 2.2} />
        {/* E[Y|G]: un segmento por pieza */}
        {pieces.map((p, k) => (
          <Segment key={`z${k}`} from={[p.a, p.mean]} to={[p.b, p.mean]} color="var(--viz-5)" width={3.2} />
        ))}
        {tower &&
          hPieces.map((p, k) => (
            <g key={`h${k}`}>
              <Segment from={[p.a, p.mean]} to={[p.b, p.mean]} color={ROLE.e3} width={2.4} dashed />
              <Segment from={[hOfZ[k].a, hOfZ[k].mean]} to={[hOfZ[k].b, hOfZ[k].mean]} color="var(--viz-2)" width={1.4} />
            </g>
          ))}
        {tower &&
          hCuts.map((c) => (
            <PlotRect key={`hc${c}`} x0={c - 0.0015} x1={c + 0.0015} y0={Y0} y1={Y0 + 0.22} fill={ROLE.e3} opacity={0.9} />
          ))}
        {showLabels &&
          !tower &&
          pieces.map((p, k) => (
            <PlotText key={`t${k}`} at={[(p.a + p.b) / 2, p.mean]} offset={[0, p.mean > 0 ? 16 : -16]} style={{ fill: 'var(--viz-5)', fontSize: 11.5 }}>
              {num(p.mean, 2)}
            </PlotText>
          ))}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <PlotText key={`x${t}`} at={[t, Y0]} anchor={t === 0 ? 'start' : t === 1 ? 'end' : 'middle'} offset={[t === 0 ? 4 : t === 1 ? -4 : 0, -9]} style={{ fontWeight: 400, fontSize: 11 }}>
            {String(t)}
          </PlotText>
        ))}
        <PlotText at={[1, Y1]} anchor="end" offset={[-6, 12]} style={{ fontWeight: 500, fontSize: 12 }}>
          ω
        </PlotText>
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$Y(\\omega)$', color: ROLE.data, kind: 'line' },
            { label: tr("$Z = \\E[Y \\given \\mathcal{G}]$, promedio por pieza", "$Z = \\E[Y \\given \\mathcal{G}]$, piecewise mean"), color: 'var(--viz-5)', kind: 'line' },
            ...(tower
              ? [
                  { label: '$\\E[Y \\given \\mathcal{H}]$', color: ROLE.e3, kind: 'dash' as const },
                  { label: '$\\E[Z \\given \\mathcal{H}]$', color: 'var(--viz-2)', kind: 'line' as const },
                ]
              : []),
          ]}
        />
      </div>
    </Widget>
  );
}
