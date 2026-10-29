import { useMemo, useRef, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  PointMark,
  Segment,
  Segmented,
  Select,
  Toggle,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  ControlGroup,
  useAnimationFrame,
  usePlot,
  rng,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { ANSCOMBE, SHAPES, fitShape, initialCloud, meanDistance, morphStep, mean, variance, pearson, olsLine, summary5, type Seg, type Summary5 } from './stats';
import { num, prefersReducedMotion, useNarrow } from './lib';

/*
  Interactivo 2 de m05-l01: mismos estadísticos, nubes distintas.
  Pregunta: ¿cuánto de una nube de puntos cabe en cinco números?
  Modo «Anscombe»: los cuatro conjuntos de 1973 con sus resúmenes, que coinciden a dos decimales.
  Modo «Nubes»: una nube gaussiana de 100 puntos se deforma hacia una forma elegida (o dibujada por el lector) mientras
  cada paso se proyecta, con una aplicación afín, sobre los mismos cinco estadísticos (medias, desviaciones y
  correlación). Si se desactiva la restricción, los resúmenes se desplazan y se ve lo que cuesta mantenerlos.
*/

const REF: Summary5 = { mx: 52.3, my: 47.7, sx: 21.5, sy: 22.8, r: -0.06 };
const N = 100;
const STEPS_MAX = 260;
type Mode = 'anscombe' | 'morph';
type ShapeKey = keyof typeof SHAPES | 'custom';

const makeCloud = () => initialCloud(N, REF, rng(11));
const ROMAN = ['I', 'II', 'III', 'IV'];

/** Capa transparente que recoge trazos del puntero en coordenadas matemáticas. */
function DrawLayer({ active, onPoint, onEnd }: { active: boolean; onPoint: (p: Vec2, start: boolean) => void; onEnd: () => void }) {
  const { invert, svg, width, height } = usePlot();
  const drawing = useRef(false);
  const toMath = (e: React.PointerEvent): Vec2 => {
    const r = svg!.getBoundingClientRect();
    return invert(((e.clientX - r.left) * width) / r.width, ((e.clientY - r.top) * height) / r.height);
  };
  return (
    <rect
      x={0}
      y={0}
      width={width}
      height={height}
      fill="transparent"
      style={{ pointerEvents: active ? 'all' : 'none', cursor: 'crosshair', touchAction: 'none' }}
      onPointerDown={(e) => {
        drawing.current = true;
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        onPoint(toMath(e), true);
      }}
      onPointerMove={(e) => {
        if (drawing.current) onPoint(toMath(e), false);
      }}
      onPointerUp={() => {
        if (drawing.current) onEnd();
        drawing.current = false;
      }}
      onPointerCancel={() => {
        drawing.current = false;
      }}
    />
  );
}

export default function SameStats() {
  const [mode, setMode] = useState<Mode>('anscombe');
  const [sel, setSel] = useState(0);
  const [shape, setShape] = useState<ShapeKey>('circle');
  const [keep, setKeep] = useState(true);
  const [running, setRunning] = useState(false);
  const [stroke, setStroke] = useState<Vec2[][]>([]);
  const [, setVersion] = useState(0);
  const cloud = useRef(makeCloud());
  const steps = useRef(0);
  const rand = useRef(rng(5));
  const narrow = useNarrow();

  const segs = useMemo<Seg[]>(() => {
    if (shape === 'custom') {
      const out: Seg[] = [];
      for (const s of stroke) for (let i = 0; i + 1 < s.length; i++) out.push([s[i][0], s[i][1], s[i + 1][0], s[i + 1][1]]);
      if (!out.length && stroke.some((s) => s.length === 1)) for (const s of stroke) out.push([s[0][0], s[0][1], s[0][0], s[0][1]]);
      return out;
    }
    return fitShape(SHAPES[shape].segs, REF);
  }, [shape, stroke]);

  const bump = () => setVersion((v) => v + 1);

  const advance = (n: number) => {
    if (!segs.length) return;
    for (let i = 0; i < n; i++) morphStep(cloud.current.x, cloud.current.y, segs, REF, keep, 0.05, 0.12, rand.current);
    steps.current += n;
    bump();
  };

  useAnimationFrame(() => {
    advance(2);
    if (steps.current >= STEPS_MAX) setRunning(false);
  }, running && mode === 'morph');

  const start = () => {
    if (!segs.length) return;
    steps.current = 0;
    if (prefersReducedMotion()) {
      advance(STEPS_MAX);
      return;
    }
    setRunning(true);
  };
  const resetCloud = () => {
    cloud.current = makeCloud();
    rand.current = rng(5);
    steps.current = 0;
    setRunning(false);
    bump();
  };

  /* ---------------------------- Anscombe ---------------------------- */
  const stats = ANSCOMBE.map((d) => {
    const { a, b } = olsLine(d.x, d.y);
    const r = pearson(d.x, d.y);
    return { mx: mean(d.x), vx: variance(d.x), my: mean(d.y), vy: variance(d.y), r, a, b };
  });
  const sA = stats[sel];

  /* ------------------------------ Nubes ----------------------------- */
  const cur = summary5(cloud.current.x, cloud.current.y);
  const same = (a: number, b: number) => num(a, 2) === num(b, 2);
  const allSame = same(cur.mx, REF.mx) && same(cur.my, REF.my) && same(cur.sx, REF.sx) && same(cur.sy, REF.sy) && same(cur.r, REF.r);
  const dist = segs.length ? meanDistance(cloud.current.x, cloud.current.y, segs) : NaN;

  const pts = Array.from({ length: N }, (_, i) => [cloud.current.x[i], cloud.current.y[i]] as Vec2);

  const addPoint = (p: Vec2, startStroke: boolean) =>
    setStroke((s) => {
      if (startStroke) return [...s, [p]];
      const last = s[s.length - 1];
      if (!last) return s;
      const q = last[last.length - 1];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.2) return s;
      return [...s.slice(0, -1), [...last, p]];
    });

  const plotH = narrow ? 340 : 470;

  const readouts =
    mode === 'anscombe' ? (
      <>
        <Readout label={`Conjunto ${ROMAN[sel]}: $\\bar x$`} value={num(sA.mx, 2)} />
        <Readout label="$s_x^2$" value={num(sA.vx, 2)} />
        <Readout label="$\bar y$" value={num(sA.my, 2)} />
        <Readout label="$s_y^2$" value={num(sA.vy, 2)} />
        <Readout label="$r$ de Pearson" value={num(sA.r, 3)} emphasis />
        <Readout label="Recta de mínimos cuadrados" value={`y = ${num(sA.a, 2)} + ${num(sA.b, 3)}x`} />
        <Callout tone="warn">
          <RichText text="Los cuatro conjuntos dan estos mismos números (con tres cifras, $r$ varía entre 0.816 y 0.817) y los cuatro dibujos no se parecen en nada." />
        </Callout>
      </>
    ) : (
      <>
        <Readout label="$\bar x$ (inicial → actual)" value={`${num(REF.mx, 2)} → ${num(cur.mx, 2)}`} emphasis={same(cur.mx, REF.mx)} />
        <Readout label="$\bar y$" value={`${num(REF.my, 2)} → ${num(cur.my, 2)}`} emphasis={same(cur.my, REF.my)} />
        <Readout label="$s_x$" value={`${num(REF.sx, 2)} → ${num(cur.sx, 2)}`} emphasis={same(cur.sx, REF.sx)} />
        <Readout label="$s_y$" value={`${num(REF.sy, 2)} → ${num(cur.sy, 2)}`} emphasis={same(cur.sy, REF.sy)} />
        <Readout label="$r$" value={`${num(REF.r, 2)} → ${num(cur.r, 2)}`} emphasis={same(cur.r, REF.r)} />
        <Readout label="Distancia media a la forma" value={Number.isFinite(dist) ? num(dist, 2) : 'sin forma'} />
        {allSame && steps.current > 0 && dist < 3 ? (
          <Callout tone="good">
            <RichText text="Los cinco números siguen idénticos a dos decimales y la nube ya dibuja otra cosa." />
          </Callout>
        ) : !allSame ? (
          <Callout tone="warn">
            <RichText text="Sin la restricción, los resúmenes se han movido: ya no describen la nube de partida." />
          </Callout>
        ) : null}
      </>
    );

  return (
    <Widget
      onReset={() => {
        setMode('anscombe');
        setSel(0);
        setShape('circle');
        setKeep(true);
        setStroke([]);
        resetCloud();
      }}
      hint={mode === 'anscombe' ? 'Elige un conjunto y compara sus resúmenes con los de los otros tres.' : 'Elige una forma, pulsa «Deformar» y mira los cinco números. También puedes dibujar la tuya.'}
      controls={
        <>
          <Segmented<Mode>
            label="Datos"
            value={mode}
            onChange={(m) => {
              setMode(m);
              setRunning(false);
            }}
            options={[
              { value: 'anscombe', label: 'Anscombe' },
              { value: 'morph', label: 'Nubes' },
            ]}
          />
          {mode === 'anscombe' ? (
            <Segmented<string>
              label="Conjunto"
              value={String(sel)}
              onChange={(v) => setSel(Number(v))}
              options={ROMAN.map((r, i) => ({ value: String(i), label: r }))}
            />
          ) : (
            <>
              <Select<string>
                label="Forma objetivo"
                value={shape}
                onChange={(v) => {
                  setShape(v as ShapeKey);
                  setRunning(false);
                  steps.current = 0;
                }}
                options={[...Object.entries(SHAPES).map(([k, s]) => ({ value: k, label: s.label })), { value: 'custom', label: 'Dibujada por mí' }]}
              />
              <Toggle label="Mantener los cinco estadísticos" checked={keep} onChange={setKeep} />
              <ControlGroup>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <Button variant="primary" onClick={start} disabled={running || !segs.length}>
                    Deformar
                  </Button>
                  <Button onClick={resetCloud}>Nube inicial</Button>
                  {shape === 'custom' && <Button onClick={() => setStroke([])}>Borrar dibujo</Button>}
                </div>
              </ControlGroup>
              {shape === 'custom' && !segs.length && <RichText text="Dibuja un trazo sobre el gráfico con el puntero y pulsa «Deformar»." />}
            </>
          )}
        </>
      }
      readouts={readouts}
    >
      {mode === 'anscombe' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem' }}>
          {ANSCOMBE.map((d, i) => (
            <div
              key={i}
              onClick={() => setSel(i)}
              style={{
                minWidth: 0,
                cursor: 'pointer',
                borderRadius: 'var(--r-md)',
                border: `1.5px solid ${i === sel ? 'var(--accent)' : 'var(--line)'}`,
                background: 'var(--surface)',
                padding: '0.2rem 0.2rem 0',
              }}
            >
              <div style={{ font: '600 0.78rem var(--font-sans)', color: i === sel ? 'var(--accent-strong)' : 'var(--ink-2)', margin: '0.1rem 0 0 0.45rem' }}>Conjunto {ROMAN[i]}</div>
              <Plot x={[2, 20]} y={[2, 14]} equal={false} height={narrow ? 150 : 175} grid="major" xStep={4} yStep={4} margin={{ left: 24, bottom: 20, top: 6, right: 8 }} ariaLabel={`Conjunto ${ROMAN[i]} de Anscombe con su recta de mínimos cuadrados`}>
                <FunctionGraph f={(x) => stats[i].a + stats[i].b * x} domain={[3, 19]} color={ROLE.model} width={2} />
                {d.x.map((x, j) => (
                  <PointMark key={j} at={[x, d.y[j]]} color={ROLE.data} r={narrow ? 3.5 : 4} />
                ))}
              </Plot>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div style={{ maxWidth: 520, margin: '0 auto' }}>
          <Plot x={[-6, 106]} y={[-6, 106]} height={plotH} grid="major" xStep={20} yStep={20} margin={{ left: 26, bottom: 20, top: 6, right: 8 }} ariaLabel="Nube de 100 puntos que se deforma hacia una forma con los mismos cinco estadísticos">
            {segs.map((s, i) => (s[0] === s[2] && s[1] === s[3] ? <PointMark key={i} at={[s[0], s[1]]} color="var(--ink-3)" r={4} hollow /> : <Segment key={i} from={[s[0], s[1]]} to={[s[2], s[3]]} color="var(--ink-3)" width={1.25} dashed opacity={0.8} />))}
            {pts.map((p, i) => (
              <PointMark key={i} at={p} color={ROLE.data} r={narrow ? 3 : 3.6} />
            ))}
            <Segment from={[cur.mx - 3, cur.my]} to={[cur.mx + 3, cur.my]} color={ROLE.model} width={2.5} />
            <Segment from={[cur.mx, cur.my - 3]} to={[cur.mx, cur.my + 3]} color={ROLE.model} width={2.5} />
            <DrawLayer active={shape === 'custom' && !running} onPoint={addPoint} onEnd={() => undefined} />
          </Plot>
          </div>
          <div style={{ marginTop: '0.5rem' }}>
            <Legend
              items={[
                { label: '100 puntos', color: ROLE.data, kind: 'dot' },
                { label: 'centro $(\\bar x, \\bar y)$', color: ROLE.model, kind: 'line' },
                { label: 'forma objetivo', color: 'var(--ink-3)', kind: 'dash' },
              ]}
            />
          </div>
        </>
      )}
    </Widget>
  );
}
