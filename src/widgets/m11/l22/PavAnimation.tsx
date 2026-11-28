import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { useWidth, useNarrow, num, Frame, SvgText, scaleOf, linearTicks, pathOf, panelTitle, pavFrames, type Block } from './lib';

/*
  Interactivo 2 de m11-l22: el algoritmo PAV paso a paso.
  Pregunta: ¿cómo encuentra PAV la función escalonada monótona más cercana en mínimos cuadrados?
  El lector avanza por los eventos del algoritmo (leer un dato, detectar una violación, fusionar dos bloques en su
  media ponderada y volver a comprobar hacia atrás). En el modo binario puede pulsar un punto para cambiar su
  etiqueta y ver la nueva solución. Abajo, el diagrama de sumas acumuladas: la poligonal por los extremos de los
  bloques acaba siendo el minorante convexo máximo, y sus pendientes son los valores ajustados.
  Datos: dos ejemplos pequeños escritos a mano en este fichero (no son resultados de ningún experimento).
*/

type Mode = 'bin' | 'real';
const BIN0 = [0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1];
const REAL_Y = [1.0, 3.0, 2.0, 2.5, 0.5, 4.0, 3.5, 5.0, 4.2, 6.0];
const REAL_W = [1, 1, 2, 1, 3, 1, 2, 1, 1, 1];

const C_PT = 'var(--viz-1)';
const C_BLK = 'var(--viz-3)';
const C_BAD = 'var(--viz-8)';
const C_NEW = 'var(--viz-2)';

export default function PavAnimation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);
  const [mode, setMode] = useState<Mode>('bin');
  const [labels, setLabels] = useState<number[]>(BIN0);
  const y = mode === 'bin' ? labels : REAL_Y;
  const wt = useMemo(() => (mode === 'bin' ? labels.map(() => 1) : REAL_W), [mode, labels]);
  const frames = useMemo(() => pavFrames(y, wt), [y, wt]);
  // empieza en la solución final: el lector ve el resultado y lo reproduce desde el principio con ▶
  const st = useStepper(frames.length, { interval: 700, startAtEnd: true });
  const [jumpEnd, setJumpEnd] = useState(false);
  useEffect(() => {
    if (jumpEnd) {
      st.setStep(frames.length - 1);
      setJumpEnd(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frames, jumpEnd]);
  const fr = frames[Math.min(st.step, frames.length - 1)];
  const n = y.length;

  const W = Math.max(260, w);
  const mg = { l: 34, r: 12, t: 12, b: 36 };
  const H1 = narrow ? 230 : 260;
  const H2 = narrow ? 190 : 210;
  const sx = scaleOf(-0.6, n - 0.4, mg.l, W - mg.r);
  const yLo = mode === 'bin' ? -0.12 : 0;
  const yHi = mode === 'bin' ? 1.12 : 6.6;
  const sy = scaleOf(yLo, yHi, H1 - mg.b, mg.t);
  const halfW = 0.42;

  // diagrama de sumas acumuladas
  const cumW = [0];
  const cumS = [0];
  for (let i = 0; i < n; i++) {
    cumW.push(cumW[i] + wt[i]);
    cumS.push(cumS[i] + wt[i] * y[i]);
  }
  const Wt = cumW[n];
  const sMin = Math.min(0, ...cumS);
  const sMax = Math.max(...cumS) * 1.06 + 0.2;
  const mg2 = { l: 34, r: 12, t: 10, b: 36 };
  const cx = scaleOf(0, Wt, mg2.l, W - mg2.r);
  const cy = scaleOf(sMin, sMax, H2 - mg2.b, mg2.t);
  const poly = fr.blocks.length ? pathOf([[cx(0), cy(0)], ...fr.blocks.map((b) => [cx(cumW[b.end + 1]), cy(cumS[b.end + 1])] as [number, number])]) : '';

  let sse = 0;
  fr.blocks.forEach((b) => {
    for (let i = b.start; i <= b.end; i++) sse += wt[i] * (y[i] - b.v) ** 2;
  });
  const last = fr.blocks.length - 1;
  const isBad = (k: number) => fr.violation && (k === last || k === last - 1);
  const isNew = (k: number) => fr.event === 'fusion' && k === last && !fr.violation;
  const isNewViol = (k: number) => fr.event === 'fusion' && k === last;
  const span = (b: Block) => (b.start === b.end ? `${b.start + 1}` : `${b.start + 1} ${english ? 'to' : 'a'} ${b.end + 1}`);

  const text = (() => {
    if (english) {
      if (fr.event === 'inicio') return 'The block stack is empty. PAV reads data by score, from left to right.';
      if (fr.event === 'fin') return `Done: ${fr.blocks.length} non-decreasing blocks and no violations. Fitted values are block means and match the slopes of the convex minorant in the lower diagram.`;
      if (fr.event === 'lectura') { const b = fr.blocks[last]; const base = `Read data point ${b.start + 1} ($y = ${num(y[b.start], 2)}$) as a new block.`; return fr.violation ? `${base} It is below the previous block (${num(fr.blocks[last - 1].v, 2)}): a violation requires merging.` : `${base} It does not decrease from the previous block: keep it.`; }
      const [A, B] = fr.merged!; const M = fr.blocks[last]; const base = `Merge blocks ${span(A)} (mean ${num(A.v, 2)}) and ${span(B)} (mean ${num(B.v, 2)}) into their weighted mean ${num(M.v, 2)}.`; return fr.violation ? `${base} The merged block is below the preceding one (${num(fr.blocks[last - 1].v, 2)}): check backwards again.` : `${base} There is no longer a violation with the previous block.`;
    }
    if (fr.event === 'inicio') return 'La pila de bloques está vacía. PAV lee los datos en orden de puntuación, de izquierda a derecha.';
    if (fr.event === 'fin') return `Fin: ${fr.blocks.length} bloques no decrecientes y ninguna violación. Los valores ajustados son las medias de los bloques, y coinciden con las pendientes del minorante convexo del diagrama inferior.`;
    if (fr.event === 'lectura') {
      const b = fr.blocks[last];
      const base = `Se lee el dato ${b.start + 1} ($y = ${num(y[b.start], 2)}$) como un bloque nuevo.`;
      return fr.violation ? `${base} Vale menos que el bloque anterior (${num(fr.blocks[last - 1].v, 2)}): violación, hay que fusionar.` : `${base} No baja respecto al anterior: se queda.`;
    }
    const [A, B] = fr.merged!;
    const M = fr.blocks[last];
    const base = `Fusión de los bloques ${span(A)} (media ${num(A.v, 2)}) y ${span(B)} (media ${num(B.v, 2)}) en su media ponderada ${num(M.v, 2)}.`;
    return fr.violation ? `${base} El bloque fusionado baja respecto al anterior (${num(fr.blocks[last - 1].v, 2)}): se vuelve a comprobar hacia atrás.` : `${base} Ya no hay violación con el anterior.`;
  })();

  const toggle = (i: number) => {
    if (mode !== 'bin') return;
    setLabels((L) => L.map((v, k) => (k === i ? 1 - v : v)));
    setJumpEnd(true);
  };

  const reset = () => {
    setMode('bin');
    setLabels(BIN0);
    st.setPlaying(false);
    setJumpEnd(true);
  };

  return (
    <Widget
      onReset={reset}
      hint={english ? (mode === 'bin' ? 'Step through or play. Select a point to toggle its label between 0 and 1: the animation jumps to the new solution.' : 'Step through: point area is its weight, and merging uses the weighted mean.') : mode === 'bin' ? 'Avanza paso a paso o reproduce. Pulsa un punto para cambiar su etiqueta entre 0 y 1: la animación salta a la solución nueva.' : 'Avanza paso a paso: el área de cada punto es su peso, y la fusión usa la media ponderada.'}
      controls={
        <>
          <Segmented
            label={english ? "Data" : "Datos"}
            value={mode}
            onChange={(m) => {
              setMode(m);
              st.setPlaying(false);
              setJumpEnd(true);
            }}
            options={[
              { value: 'bin', label: english ? '0/1 labels' : 'Etiquetas 0/1' },
              { value: 'real', label: english ? 'Weighted values' : 'Valores con pesos' },
            ]}
          />
          <Player stepper={st} label={(s) => english ? `step ${s} of ${frames.length - 1}` : `paso ${s} de ${frames.length - 1}`} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? "Data points read" : "Datos leídos"} value={`${fr.processed} ${english ? "of" : "de"} ${n}`} />
          <Readout label={english ? "Blocks on the stack" : "Bloques en la pila"} value={String(fr.blocks.length)} />
          <Readout label={english ? "Merges so far" : "Fusiones hasta ahora"} value={String(fr.merges)} />
          <Readout label={english ? "Weighted squared error (data read)" : "Error cuadrático ponderado (datos leídos)"} value={num(sse, 3)} emphasis={fr.event === 'fin'} />
          <Callout tone={fr.violation ? 'warn' : fr.event === 'fin' ? 'good' : 'info'}>
            <RichText text={text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={english ? (mode === 'bin' ? 'Labels ordered by model score and PAV blocks' : 'Values ordered by score and PAV blocks') : mode === 'bin' ? 'Etiquetas ordenadas por la puntuación del modelo y bloques de PAV' : 'Valores ordenados por la puntuación y bloques de PAV'} />
        </div>
        <Frame
          width={W}
          height={H1}
          m={mg}
          sx={sx}
          sy={sy}
          xTicks={Array.from({ length: n }, (_, i) => ({ v: i, label: narrow && i % 2 ? '' : String(i + 1) }))}
          yTicks={mode === 'bin' ? [{ v: 0, label: '0' }, { v: 0.5, label: '0.5' }, { v: 1, label: '1' }] : linearTicks(0, 6, 3)}
          xLabel={english ? "position in score order" : "posición en el orden de puntuación"}
          ariaLabel={english ? "PAV algorithm data and blocks" : "Datos y bloques del algoritmo PAV"}
          clip={false}
        >
          {fr.blocks.map((b, k) => {
            const col = isBad(k) ? C_BAD : isNew(k) || (isNewViol(k) && !isBad(k)) ? C_NEW : C_BLK;
            const x0 = sx(b.start - halfW);
            const x1 = sx(b.end + halfW);
            return (
              <g key={`b${k}`}>
                <rect x={x0} y={Math.min(sy(b.v), sy(yLo))} width={x1 - x0} height={Math.abs(sy(yLo) - sy(b.v))} fill={col} opacity={0.08} />
                <line x1={x0} x2={x1} y1={sy(b.v)} y2={sy(b.v)} stroke={col} strokeWidth={isBad(k) || isNewViol(k) ? 4 : 3} strokeLinecap="round" />
                {x1 - x0 > 30 && (
                  <SvgText x={(x0 + x1) / 2} y={sy(b.v) - 7} anchor="middle" size={10.5} color={col}>
                    {num(b.v, 2)}
                  </SvgText>
                )}
              </g>
            );
          })}
          {y.map((v, i) => {
            const done = i < fr.processed;
            const r = mode === 'bin' ? 6 : 3.5 + 2.4 * Math.sqrt(wt[i]);
            return (
              <circle
                key={`p${i}`}
                cx={sx(i)}
                cy={sy(v)}
                r={r}
                fill={done ? C_PT : 'var(--viz-surface)'}
                stroke={C_PT}
                strokeWidth={1.5}
                opacity={done ? 0.95 : 0.45}
                style={{ cursor: mode === 'bin' ? 'pointer' : 'default' }}
                onClick={() => toggle(i)}
                role={mode === 'bin' ? 'button' : undefined}
                aria-label={mode === 'bin' ? english ? `toggle label of data point ${i + 1}` : `cambiar la etiqueta del dato ${i + 1}` : undefined}
              />
            );
          })}
        </Frame>
        <div style={{ ...panelTitle, marginTop: '0.4rem' }}>
          <RichText text={english ? "Cumulative sum diagram $(W_k, S_k)$ and polyline through block endpoints" : "Diagrama de sumas acumuladas $(W_k, S_k)$ y poligonal por los extremos de los bloques"} />
        </div>
        <Frame width={W} height={H2} m={mg2} sx={cx} sy={cy} xTicks={linearTicks(0, Wt, 5)} yTicks={linearTicks(sMin, sMax, 4)} xLabel={english ? "cumulative weight W" : "peso acumulado W"} ariaLabel={english ? "Cumulative sums and greatest convex minorant" : "Diagrama de sumas acumuladas y minorante convexo"}>
          {cumW.map((x, k) => (
            <circle key={`c${k}`} cx={cx(x)} cy={cy(cumS[k])} r={3} fill={k <= fr.processed ? C_PT : 'var(--viz-surface)'} stroke={C_PT} strokeWidth={1.2} opacity={k <= fr.processed ? 0.9 : 0.4} />
          ))}
          {poly && <path d={poly} fill="none" stroke={fr.violation ? C_BAD : fr.event === 'fin' ? C_BLK : C_NEW} strokeWidth={2.2} />}
          <SvgText x={cx(0) + 6} y={mg2.t + 10} size={10.5} weight={500} color="var(--ink-3)">
            {english ? 'S = sum of w·y' : 'S = suma de w·y'}
          </SvgText>
        </Frame>
      </div>
      <Legend
        items={[
          { label: english ? 'data point (filled: already read)' : 'dato (relleno: ya leído)', color: C_PT, kind: 'dot' },
          { label: english ? 'stable block' : 'bloque estable', color: C_BLK, kind: 'line' },
          { label: english ? 'violating blocks' : 'bloques que violan', color: C_BAD, kind: 'line' },
          { label: english ? 'newly merged block' : 'bloque recién fusionado', color: C_NEW, kind: 'line' },
        ]}
      />
    </Widget>
  );
}
