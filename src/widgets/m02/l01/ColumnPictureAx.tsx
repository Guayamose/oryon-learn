import { useEffect, useMemo, useRef, useState } from "react";
import {
  Widget,
  Plot,
  Arrow,
  DraggableVector,
  Draggable,
  Polygon,
  TransformedGrid,
  InfiniteLine,
  Slider,
  Toggle,
  Button,
  Readout,
  LiveTex,
  Callout,
  Legend,
  RichText,
  ControlGroup,
  cross2,
  useThemeTokens,
  type Vec2,
} from "@/widgets/kit";
import {
  C,
  numU,
  texCol,
  coef,
  solve2,
  fromCols2,
  animateValues,
  texTone,
  tc,
} from "./lib";

const A1: Vec2 = [1.5, 0.5];
const A2: Vec2 = [-0.5, 1];
const X0: Vec2 = [1.5, 1.2];
const B0: Vec2 = [-2.5, 1.5];
const XMAX = 2;

/**
 * Ax como receta de columnas: Ax = x1 a1 + x2 a2 se construye punta con cola.
 * El usuario arrastra las columnas, mueve los pesos y persigue un objetivo b. Se sombrea lo alcanzable con
 * pesos acotados y la retícula de combinaciones enteras; al alinear las columnas, la envolvente colapsa a una
 * recta y los b fuera de ella dejan de ser alcanzables (y, cerca de alinearse, hacen falta pesos enormes).
 */
export default function ColumnPictureAx() {
  const [a1, setA1] = useState<Vec2>(A1);
  const [a2, setA2] = useState<Vec2>(A2);
  const [x, setX] = useState<Vec2>(X0);
  const [b, setB] = useState<Vec2>(B0);
  const [showB, setShowB] = useState(true);
  const cancel = useRef<() => void>(() => undefined);
  useEffect(() => () => cancel.current(), []);
  const t = useThemeTokens();
  const tone = (i: number) => texTone(t.viz[i], t.theme);
  // en oscuro las bandas al 32 % se apagan hasta perder su color: se refuerzan
  const bandOpacity = t.theme === "dark" ? 0.5 : 0.32;

  const A = fromCols2(a1, a2);
  const p1: Vec2 = [x[0] * a1[0], x[0] * a1[1]];
  const Ax: Vec2 = [p1[0] + x[1] * a2[0], p1[1] + x[1] * a2[1]];

  const n1 = Math.hypot(...a1);
  const n2 = Math.hypot(...a2);
  const cr = cross2(a1, a2);
  const sinAng = n1 > 1e-9 && n2 > 1e-9 ? Math.abs(cr) / (n1 * n2) : 0;
  const collinear = Math.abs(cr) < 1e-9;
  const zero = n1 < 1e-9 && n2 < 1e-9;
  const dir: Vec2 = n1 >= n2 ? a1 : a2; // dirección de la recta cuando colapsa

  const xb = useMemo(
    () => solve2(A, b),
    [a1[0], a1[1], a2[0], a2[1], b[0], b[1]],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const bOnLine =
    collinear &&
    (zero ? Math.hypot(...b) < 1e-9 : Math.abs(cross2(dir, b)) < 1e-9);
  const xbInRange =
    xb && Math.abs(xb[0]) <= XMAX + 1e-9 && Math.abs(xb[1]) <= XMAX + 1e-9;
  const hit = showB && Math.hypot(Ax[0] - b[0], Ax[1] - b[1]) < 0.03;

  const box: Vec2[] = [
    [XMAX * (a1[0] + a2[0]), XMAX * (a1[1] + a2[1])],
    [XMAX * (a1[0] - a2[0]), XMAX * (a1[1] - a2[1])],
    [-XMAX * (a1[0] + a2[0]), -XMAX * (a1[1] + a2[1])],
    [-XMAX * (a1[0] - a2[0]), -XMAX * (a1[1] - a2[1])],
  ];

  const goTo = (target: Vec2) => {
    cancel.current();
    cancel.current = animateValues([...x], [...target], 650, (v) =>
      setX([v[0], v[1]]),
    );
  };
  const reset = () => {
    cancel.current();
    setA1(A1);
    setA2(A2);
    setX(X0);
    setB(B0);
    setShowB(true);
  };
  const align = () => {
    // proyecta a2 sobre la recta de a1 (y redondea a la rejilla de arrastre)
    const s = (a1[0] * a2[0] + a1[1] * a2[1]) / (n1 * n1 || 1);
    const t = Math.abs(s) < 0.25 ? -1 : Math.round(s * 4) / 4;
    setA2([a1[0] * t, a1[1] * t]);
  };

  let status: { tone: "info" | "good" | "warn"; text: string } | null = null;
  if (zero)
    status = {
      tone: "warn",
      text: "Las dos columnas son nulas: la envolvente es solo el origen.",
    };
  else if (collinear)
    status = showB
      ? bOnLine
        ? {
            tone: "info",
            text: "Columnas alineadas, pero $\\vb{b}$ está en su recta: lo alcanzan infinitas combinaciones.",
          }
        : {
            tone: "warn",
            text: "Columnas alineadas: la envolvente se ha colapsado a una recta y $\\vb{b}$ ha quedado fuera. Ninguna elección de $x_1, x_2$ lo alcanza.",
          }
      : {
          tone: "warn",
          text: "Columnas alineadas: todas las combinaciones caen en una recta.",
        };
  else if (sinAng < 0.2)
    status = {
      tone: "warn",
      text: "Columnas casi alineadas: el paralelogramo se aplana y alcanzar puntos fuera de su recta exige pesos enormes.",
    };
  else if (hit)
    status = {
      tone: "good",
      text: "¡Has llegado a $\\vb{b}$! Estos pesos son la solución de $\\mat{A}\\vb{x} = \\vb{b}$.",
    };
  else if (showB && xb && !xbInRange)
    status = {
      tone: "info",
      text: `$\\vb{b}$ está fuera de la región sombreada: hace falta algún peso con $\\abs{x_i} > ${XMAX}$.`,
    };

  const spanText = zero
    ? "\\{\\vb{0}\\}"
    : collinear
      ? "\\text{una recta}"
      : "\\text{todo } \\R^2";

  return (
    <Widget
      hint="Arrastra las puntas de $\vb{a}_1$, $\vb{a}_2$ y el objetivo $\vb{b}$; mueve los pesos $x_1, x_2$."
      onReset={reset}
      controls={
        <>
          <ControlGroup title="Pesos">
            <Slider
              label="$x_1$"
              value={x[0]}
              min={-XMAX}
              max={XMAX}
              step={0.05}
              onChange={(v) => {
                cancel.current();
                setX([v, x[1]]);
              }}
              color={C.a1}
            />
            <Slider
              label="$x_2$"
              value={x[1]}
              min={-XMAX}
              max={XMAX}
              step={0.05}
              onChange={(v) => {
                cancel.current();
                setX([x[0], v]);
              }}
              color={C.a2}
            />
          </ControlGroup>
          <Toggle
            label="Objetivo $\vb{b}$"
            checked={showB}
            onChange={setShowB}
            color={C.result}
          />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <Button
              variant="primary"
              onClick={() => xb && goTo(xb)}
              disabled={!showB || !xb || !xbInRange}
              title="Pone los pesos que resuelven Ax = b"
            >
              <RichText text="Llegar a $\vb{b}$" />
            </Button>
            <Button onClick={align} disabled={collinear}>
              <RichText text="Alinear $\vb{a}_2$ con $\vb{a}_1$" />
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout
            label="$\mat{A}\vb{x}$"
            value={`(${numU(Ax[0])}, ${numU(Ax[1])})`}
            color={C.result}
            emphasis
          />
          <Readout label="$\spn\{\vb{a}_1, \vb{a}_2\}$" value={spanText} tex />
          {showB && (
            <Readout
              label="Pesos que llevan a $\vb{b}$"
              value={
                xb
                  ? `(${numU(xb[0])}, ${numU(xb[1])})`
                  : bOnLine
                    ? "infinitos"
                    : "no existen"
              }
            />
          )}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: "0 2px 8px" }}>
        <Legend
          items={[
            {
              label: "$\\vb{a}_1$ y $x_1\\vb{a}_1$",
              color: C.a1,
              kind: "arrow",
            },
            {
              label: "$\\vb{a}_2$ y $x_2\\vb{a}_2$",
              color: C.a2,
              kind: "arrow",
            },
            { label: "$\\mat{A}\\vb{x}$", color: C.result, kind: "arrow" },
            {
              label: `alcanzable con $\\abs{x_i} \\le ${XMAX}$`,
              color: C.result,
              kind: "area",
            },
          ]}
        />
      </div>
      <Plot
        x={[-5, 5]}
        y={[-3.5, 3.5]}
        grid="major"
        ariaLabel="Construcción de Ax como combinación de las columnas de A"
      >
        <TransformedGrid
          matrix={A}
          step={1}
          extent={14}
          color={C.result}
          opacity={0.22}
          highlightAxes={false}
        />
        {collinear && !zero && (
          <InfiniteLine
            point={[0, 0]}
            direction={dir}
            color={C.result}
            width={7}
            opacity={0.18}
          />
        )}
        <Polygon
          points={box}
          fill={C.result}
          fillOpacity={0.07}
          stroke={C.result}
          width={1}
        />
        {/* receta punta con cola: x1 a1 y luego x2 a2 */}
        <Arrow
          to={p1}
          color={C.a1}
          width={7}
          headSize={17}
          opacity={bandOpacity}
        />
        <Arrow
          from={p1}
          to={Ax}
          color={C.a2}
          width={7}
          headSize={17}
          opacity={bandOpacity}
        />
        <Arrow
          to={Ax}
          color={C.result}
          width={3.25}
          label={hit ? undefined : "\\mat{A}\\vb{x}"}
          labelOffset={labelOff(Ax)}
        />
        <DraggableVector
          value={a1}
          onChange={setA1}
          color={C.a1}
          label="\vb{a}_1"
          snap={0.25}
          name="columna a1"
        />
        <DraggableVector
          value={a2}
          onChange={setA2}
          color={C.a2}
          label="\vb{a}_2"
          snap={0.25}
          name="columna a2"
        />
        {showB && (
          <Draggable
            value={b}
            onChange={setB}
            color="var(--ink-2)"
            r={6}
            label={hit ? "\\mat{A}\\vb{x} = \\vb{b}" : "\\vb{b}"}
            labelOffset={hit ? labelOff(b) : [13, -13]}
            snap={0.25}
            name="objetivo b"
          />
        )}
      </Plot>
      <div style={{ overflowX: "auto", paddingTop: 4 }}>
        <LiveTex
          tex={`\\mat{A}\\vb{x} = ${tc(tone(1), `${coef(x[0])}${texCol(a1)}`)} + ${tc(tone(2), `${coef(x[1])}${texCol(a2)}`)} = ${tc(tone(4), texCol(Ax))}`}
        />
      </div>
    </Widget>
  );
}

/** Desplaza la etiqueta de A x hacia fuera de la punta (en la dirección del vector). */
function labelOff(v: Vec2): Vec2 {
  const n = Math.hypot(v[0], v[1]) || 1;
  return [(v[0] / n) * 22, (-v[1] / n) * 18];
}
