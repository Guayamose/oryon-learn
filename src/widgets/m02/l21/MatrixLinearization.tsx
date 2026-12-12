import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  DraggableVector,
  PointMark,
  Segment,
  TransformedGrid,
  Slider,
  Segmented,
  Select,
  Toggle,
  Button,
  MatrixInput,
  Readout,
  Callout,
  Legend,
  ControlGroup,
  RichText,
  Tex,
  ROLE,
  type Vec2,
  type Mat2,
  type LegendItem,
} from '@/widgets/kit';
import { type Mat, matmul, add, sub, scale, frob, inv, nf, sci, texM, useMounted, useElementWidth } from './lib';
import { LogLogChart, PanelTitle } from './parts';

/*
  Linealizar una función de matrices.
  Pregunta: ¿qué significa que la derivada de f(X) = X² sea la aplicación lineal dX ↦ X dX + dX X?
  Se arrastran las columnas de X + dX (la perturbación deforma la cuadrícula de entrada). A la derecha se comparan las
  columnas exactas de f(X + dX) con la predicción lineal f(X) + f'(X)[dX]; el error (segmento rojo) es de segundo orden.
  El gráfico log-log mide ‖error‖ frente a ‖dX‖ en la dirección actual: pendiente 2 para la derivada correcta y
  pendiente 1 para la «regla escalar» ingenua (2X dX o −X⁻² dX), que solo acierta cuando dX conmuta con X.
*/

type Fn = 'sq' | 'inv';
type PresetKey = 'gen' | 'sym' | 'near';

const PRESETS: Record<PresetKey, { label: string; X: Mat2 }> = {
  gen: { label: 'General', X: [[1.1, -0.6], [0.5, 0.9]] },
  sym: { label: 'Simétrica', X: [[1.4, 0.4], [0.4, 0.8]] },
  near: { label: 'Casi singular', X: [[1, 0.8], [0.9, 0.85]] },
};
const D0: Mat2 = [[0.3, 0.35], [0.25, -0.3]];
const LOGT0 = -0.3;

const E1 = ROLE.e1;
const E2 = ROLE.e2;
const ERR = 'var(--viz-8)';
const NAIVE = 'var(--ink-2)';

/** Desplazamiento en píxeles de una etiqueta, hacia fuera en la dirección de la flecha. */
const away = (v: Vec2, d = 30): Vec2 => {
  const n = Math.hypot(v[0], v[1]) || 1;
  return [Math.round((v[0] / n) * (d + 44 * Math.abs(v[0] / n))), Math.round((-v[1] / n) * d)];
};
const toM = (A: Mat2): Mat => [[...A[0]], [...A[1]]];
const col = (A: Mat, j: number): Vec2 => [A[0][j], A[1][j]];

function f(fn: Fn, X: Mat): Mat | null {
  return fn === 'sq' ? matmul(X, X) : inv(X);
}
/** Derivada correcta f'(X)[dX]. */
function df(fn: Fn, X: Mat, dX: Mat): Mat | null {
  if (fn === 'sq') return add(matmul(X, dX), matmul(dX, X));
  const Xi = inv(X);
  return Xi ? scale(matmul(matmul(Xi, dX), Xi), -1) : null;
}
/** «Regla escalar» copiada sin pensar: 2X dX o −X⁻² dX. */
function dfNaive(fn: Fn, X: Mat, dX: Mat): Mat | null {
  if (fn === 'sq') return scale(matmul(X, dX), 2);
  const Xi = inv(X);
  return Xi ? scale(matmul(matmul(Xi, Xi), dX), -1) : null;
}

/** Interactivo de m02-l21: la diferencial de X² y de X⁻¹ como aplicación lineal, con su error de segundo orden. */
export default function MatrixLinearization({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 720 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fn, setFn] = useState<Fn>('sq');
  const [preset, setPreset] = useState<PresetKey | 'custom'>('gen');
  const [Xm, setXm] = useState<Mat2>(PRESETS.gen.X);
  const [D, setD] = useState<Mat2>(D0);
  const [logT, setLogT] = useState(LOGT0);
  const [naive, setNaive] = useState(true);
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const narrow = width < 560;
  const t = 10 ** logT;

  const X = toM(Xm);
  const dX = scale(toM(D), t);
  const fX = f(fn, X);
  const fXd = f(fn, add(X, dX));
  const lin = fX ? df(fn, X, dX) : null;
  const nai = fX ? dfNaive(fn, X, dX) : null;
  const pred = fX && lin ? add(fX, lin) : null;
  const predN = fX && nai ? add(fX, nai) : null;
  const delta = fX && fXd ? sub(fXd, fX) : null;
  const err = delta && lin ? frob(sub(delta, lin)) : NaN;
  const errN = delta && nai ? frob(sub(delta, nai)) : NaN;
  const ndX = frob(dX);
  const comm = frob(sub(matmul(X, dX), matmul(dX, X))) / Math.max(1e-12, frob(X) * ndX);

  // Curvas de error frente a ‖dX‖ en la dirección actual.
  const nD = frob(toM(D));
  const curves = useMemo(() => {
    const ok: [number, number][] = [];
    const bad: [number, number][] = [];
    if (!fX || nD < 1e-9) return { ok, bad };
    for (let i = 0; i <= 60; i++) {
      const s = 10 ** (-3.5 + (4.1 * i) / 60);
      const P = scale(toM(D), s / nD);
      const Y = f(fn, add(X, P));
      const l = df(fn, X, P);
      const n = dfNaive(fn, X, P);
      if (!Y || !l || !n) continue;
      const dd = sub(Y, fX);
      ok.push([s, frob(sub(dd, l))]);
      bad.push([s, frob(sub(dd, n))]);
    }
    return { ok, bad };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fn, Xm, D]);

  const allY = [...curves.ok, ...(naive ? curves.bad : [])].map((p) => p[1]).filter((y) => y > 0 && Number.isFinite(y));
  const yHi = allY.length ? Math.ceil(Math.log10(Math.max(...allY)) + 0.2) : 1;
  const yLo = Math.max(yHi - 11, allY.length ? Math.floor(Math.log10(Math.min(...allY))) : -8);

  // Rangos de los lienzos: fijos para cada X (no saltan al arrastrar).
  const extent = (A: Mat | null) => (A ? Math.max(...A.flat().map(Math.abs)) : 1);
  const rIn = Math.max(2.5, Math.ceil((extent(X) + 1.4) * 2) / 2);
  const rOut = Math.max(2, Math.ceil((extent(fX) * 1.35 + 0.5) * 2) / 2);
  const plotH = narrow ? 300 : 280;

  const tipsIn: Vec2[] = [0, 1].map((j) => [X[0][j] + dX[0][j], X[1][j] + dX[1][j]] as Vec2);
  const onDrag = (j: number) => (p: Vec2) => {
    const nd: Mat2 = [[...D[0]], [...D[1]]] as Mat2;
    nd[0][j] = (p[0] - X[0][j]) / t;
    nd[1][j] = (p[1] - X[1][j]) / t;
    setD(nd);
  };

  const fTex = fn === 'sq' ? String.raw`f(\mat{X}) = \mat{X}^2` : String.raw`f(\mat{X}) = \mat{X}\inv`;
  const dTex = fn === 'sq' ? String.raw`f'(\mat{X})[d\mat{X}] = \mat{X}\,d\mat{X} + d\mat{X}\,\mat{X}` : String.raw`f'(\mat{X})[d\mat{X}] = -\mat{X}\inv d\mat{X}\,\mat{X}\inv`;
  const nTex = fn === 'sq' ? String.raw`2\mat{X}\,d\mat{X}` : String.raw`-\mat{X}^{-2}d\mat{X}`;

  const legend: LegendItem[] = [
    { label: (en ? "$f(\\mat{X} + d\\mat{X})$, exact columns" : '$f(\\mat{X} + d\\mat{X})$, columnas exactas'), color: 'var(--ink-2)', kind: 'arrow' },
    { label: (en ? "hollow circle: linear prediction $f(\\mat{X}) + f'(\\mat{X})[d\\mat{X}]$" : 'círculo hueco: predicción lineal $f(\\mat{X}) + f\'(\\mat{X})[d\\mat{X}]$'), color: 'var(--ink-2)', kind: 'dot' },
    { label: (en ? "linear prediction error" : 'error de la predicción lineal'), color: ERR, kind: 'line' },
    ...(naive ? [{ label: (en ? `naive rule $${nTex}$` : `regla ingenua $${nTex}$`), color: NAIVE, kind: 'dash' as const }] : []),
  ];

  let callout: { tone: 'info' | 'good' | 'warn'; text: string } | null = null;
  if (!fX || !fXd) callout = { tone: 'warn', text: (en ? "$\\mat{X}$ or $\\mat{X} + d\\mat{X}$ is singular: the inverse does not exist there." : '$\\mat{X}$ o $\\mat{X} + d\\mat{X}$ es singular: la inversa no existe ahí.') };
  else if (comm < 0.02 && ndX > 1e-6)
    callout = { tone: 'good', text: (en ? `$d\\mat{X}$ almost commutes with $\\mat{X}$: the naive rule $${nTex}$ is also correct to first order now. This is the exception, not the rule.` : `$d\\mat{X}$ casi conmuta con $\\mat{X}$: ahora la regla ingenua $${nTex}$ también acierta a primer orden. Es la excepción, no la regla.`) };
  else if (naive && errN > 3 * err)
    callout = { tone: 'info', text: (en ? `The naive rule errs ${nf(errN / Math.max(err, 1e-300), 0)} times more than the correct rule. Shrink $d\\mat{X}$: its error decreases as $\\norm{d\\mat{X}}$ and the correct error as $\\norm{d\\mat{X}}^2$, twice as fast on a logarithmic scale.` : `La regla ingenua falla ${nf(errN / Math.max(err, 1e-300), 0)} veces más que la correcta. Encoge $d\\mat{X}$: su error baja como $\\norm{d\\mat{X}}$ y el correcto como $\\norm{d\\mat{X}}^2$, el doble de deprisa en escala logarítmica.`) };

  const chartNotes: { at: [number, number]; text: string; dy: number; dx: number; anchor?: 'start' | 'end' }[] = [];
  const pick = (arr: [number, number][], s: number) => arr.reduce((b, p) => (Math.abs(Math.log10(p[0] / s)) < Math.abs(Math.log10(b[0] / s)) ? p : b), arr[0]);
  if (curves.ok.length) {
    const p = pick(curves.ok, 10 ** -2.6);
    chartNotes.push({ at: p, text: (en ? "correct: slope 2" : 'correcta: pendiente 2'), dy: 16, dx: -4 });
  }
  if (naive && curves.bad.length) {
    const p = pick(curves.bad, 10 ** -1.6);
    // la recta sube hacia la derecha: el rótulo va a la izquierda del punto y por encima, sin cruzarla
    chartNotes.push({ at: p, text: comm >= 0.02 ? (en ? "naive: slope 1" : 'ingenua: pendiente 1') : (en ? "naive = correct" : 'ingenua = correcta'), anchor: 'end', dy: -10, dx: -6 });
  }

  return (
    <Widget
      locale={locale}
      layout="side"
      hint={en ? "Drag the tips of $\\mat{X} + d\\mat{X}$ on the left and shrink $d\\mat{X}$ with the $t$ slider." : "Arrastra las puntas de $\\mat{X} + d\\mat{X}$ a la izquierda y encoge $d\\mat{X}$ con el deslizador $t$."}
      onReset={() => {
        setFn('sq');
        setPreset('gen');
        setXm(PRESETS.gen.X);
        setD(D0);
        setLogT(LOGT0);
        setNaive(true);
      }}
      controls={
        <>
          <Segmented
            label={en ? "Function" : "Función"}
            value={fn}
            onChange={(v) => setFn(v)}
            options={[
              { value: 'sq', label: 'X²' },
              { value: 'inv', label: 'X⁻¹' },
            ]}
          />
          <Select
            label={en ? "Matrix X" : "Matriz X"}
            value={preset}
            onChange={(k) => {
              setPreset(k);
              if (k !== 'custom') setXm(PRESETS[k].X);
            }}
            options={[...(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k as PresetKey | 'custom', label: en ? ({ gen: "General", sym: "Symmetric", near: "Nearly singular" } as Record<PresetKey,string>)[k] : PRESETS[k].label })), { value: 'custom', label: (en ? "Custom" : 'Personalizada') }]}
          />
          <MatrixInput
            value={Xm}
            name="X"
            columnColors={[E1, E2]}
            onChange={(m) => {
              setXm([[m[0][0], m[0][1]], [m[1][0], m[1][1]]]);
              setPreset('custom');
            }}
          />
          <Slider label={en ? "Scale $t$ of $d\\mat{X}$" : "Escala $t$ de $d\\mat{X}$"} value={logT} min={-2} max={0} step={0.01} onChange={setLogT} format={() => `t = ${t < 0.1 ? t.toFixed(3) : t.toFixed(2)}`} />
          <ControlGroup title={en ? "Compare" : "Comparar"}>
            <Toggle label={en ? "Naive rule" : "Regla ingenua"} checked={naive} onChange={setNaive} />
          </ControlGroup>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button
              onClick={() => {
                // perturbación que conmuta con X: un polinomio en X
                const P = add(scale(X, 0.25), scale([[1, 0], [0, 1]], -0.15));
                setD([[P[0][0], P[0][1]], [P[1][0], P[1][1]]]);
                setLogT(0);
              }}
            >
              {en ? "Commuting dX " : "dX que conmuta "}</Button>
            <Button onClick={() => setD(D0)}>{en ? "Generic dX " : "dX genérica "}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\norm{d\mat{X}}_F$" value={sci(ndX, 2)} />
          <Readout label="$\norm{\Delta f}_F$" value={sci(delta ? frob(delta) : NaN, 2)} />
          <Readout label={en ? "linear error" : "error lineal"} value={sci(err, 2)} color={ERR} emphasis />
          <Readout label="error $/\norm{d\mat{X}}_F^2$" value={nf(err / (ndX * ndX), 3)} />
          {naive && <Readout label={en ? "naive error" : "error ingenuo"} value={sci(errN, 2)} color={NAIVE} />}
          {naive && <Readout label={en ? "naive error $/\\norm{d\\mat{X}}_F$" : "error ingenuo $/\\norm{d\\mat{X}}_F$"} value={nf(errN / ndX, 3)} />}
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <PanelTitle>
              {en ? "Input: columns of " : "Entrada: columnas de "}<Tex>{String.raw`\mat{X}`}</Tex> {en ? "(dashed) and of " : "(discontinuas) y de "}<Tex>{String.raw`\mat{X} + d\mat{X}`}</Tex>
            </PanelTitle>
            <Plot x={[-rIn, rIn]} y={[-rIn, rIn]} height={plotH} grid ticks={false} ariaLabel={en ? "Columns of X and X + dX" : "Columnas de X y de X + dX"}>
              <TransformedGrid matrix={Xm} extent={6} color="var(--ink-3)" opacity={0.18} />
              <TransformedGrid matrix={[[X[0][0] + dX[0][0], X[0][1] + dX[0][1]], [X[1][0] + dX[1][0], X[1][1] + dX[1][1]]]} extent={6} color="var(--viz-1)" opacity={0.22} />
              <Arrow to={col(X, 0)} color={E1} dashed width={1.75} opacity={0.75} />
              <Arrow to={col(X, 1)} color={E2} dashed width={1.75} opacity={0.75} />
              <DraggableVector value={tipsIn[0]} onChange={onDrag(0)} color={E1} label="(\mat{X}+d\mat{X})\vb{e}_1" labelOffset={away(tipsIn[0])} name={en ? "column 1 of X + dX" : "columna 1 de X + dX"} />
              <DraggableVector value={tipsIn[1]} onChange={onDrag(1)} color={E2} label="(\mat{X}+d\mat{X})\vb{e}_2" labelOffset={away(tipsIn[1])} name={en ? "column 2 of X + dX" : "columna 2 de X + dX"} />
            </Plot>
          </div>
          <div style={{ minWidth: 0 }}>
            <PanelTitle>
              {en ? "Output: " : "Salida: "}<Tex>{fTex}</Tex>{en ? "; columns of " : "; columnas de "}<Tex>{String.raw`f(\mat{X})`}</Tex> {en ? "dashed " : "discontinuas "}</PanelTitle>
            <Plot x={[-rOut, rOut]} y={[-rOut, rOut]} height={plotH} grid ticks={false} ariaLabel={en ? "Columns of f(X + dX) and its linear prediction" : "Columnas de f(X + dX) y su predicción lineal"}>
              {fX && <TransformedGrid matrix={[[fX[0][0], fX[0][1]], [fX[1][0], fX[1][1]]]} extent={6} color="var(--ink-3)" opacity={0.18} />}
              {fX && <Arrow to={col(fX, 0)} color={E1} dashed width={1.5} opacity={0.6} />}
              {fX && <Arrow to={col(fX, 1)} color={E2} dashed width={1.5} opacity={0.6} />}
              {fXd && <Arrow to={col(fXd, 0)} color={E1} label="f(\mat{X}+d\mat{X})\vb{e}_1" labelOffset={away(col(fXd, 0))} />}
              {fXd && <Arrow to={col(fXd, 1)} color={E2} label="f(\mat{X}+d\mat{X})\vb{e}_2" labelOffset={away(col(fXd, 1))} />}
              {naive && fXd && predN && [0, 1].map((j) => <Segment key={`n${j}`} from={col(predN, j)} to={col(fXd, j)} color={NAIVE} width={1.5} dashed />)}
              {naive && predN && [0, 1].map((j) => <PointMark key={`pn${j}`} at={col(predN, j)} color={NAIVE} r={4} hollow />)}
              {fXd && pred && [0, 1].map((j) => <Segment key={`e${j}`} from={col(pred, j)} to={col(fXd, j)} color={ERR} width={2.5} />)}
              {pred && [0, 1].map((j) => <PointMark key={`p${j}`} at={col(pred, j)} color={j === 0 ? E1 : E2} r={4.5} hollow />)}
            </Plot>
          </div>
        </div>
        <Legend items={legend} />
        {delta && lin && (
          <div style={{ overflowX: 'auto', fontSize: narrow ? '0.82rem' : '0.9rem', textAlign: 'center' }}>
            <Tex display>{String.raw`\underbrace{${texM(delta, 3)}}_{f(\mat{X}+d\mat{X}) - f(\mat{X})} \approx \underbrace{${texM(lin, 3)}}_{${dTex.replace(/ = .*/, '')}}`}</Tex>
          </div>
        )}
        <div style={{ fontSize: '0.85rem', color: 'var(--ink-2)', textAlign: 'center' }}>
          <Tex>{dTex}</Tex>
        </div>
        {callout && (
          <Callout tone={callout.tone}>
            <RichText text={callout.text} />
          </Callout>
        )}
        <div style={{ minWidth: 0 }}>
          <PanelTitle>{en ? "Prediction error versus perturbation size (same direction, logarithmic scale) " : "Error de la predicción frente al tamaño de la perturbación (misma dirección, escala logarítmica) "}</PanelTitle>
          <LogLogChart
            xDec={[-3.5, 0.6]}
            yDec={[yLo, yHi]}
            height={narrow ? 230 : 250}
            xLabel="‖dX‖ (Frobenius)"
            yLabel="‖error‖ (Frobenius)"
            series={[
              ...(naive ? [{ name: (en ? "naive" : 'ingenua'), points: curves.bad, color: NAIVE, dashed: true }] : []),
              { name: (en ? "correct" : 'correcta'), points: curves.ok, color: ERR },
            ]}
            dots={[...(naive ? [{ at: [ndX, errN] as [number, number], color: NAIVE }] : []), { at: [ndX, err] as [number, number], color: ERR }]}
            notes={chartNotes}
            ariaLabel={en ? "Error versus perturbation norm on log-log scale" : "Error frente a la norma de la perturbación en escala log-log"}
          />
        </div>
      </div>
    </Widget>
  );
}
