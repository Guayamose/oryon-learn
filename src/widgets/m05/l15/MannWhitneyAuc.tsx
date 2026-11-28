import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useRef, useState, type PointerEvent as RPointerEvent, type KeyboardEvent as RKeyboardEvent, type ReactElement } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, linePath, f2, pctf, pfmt, mannWhitney, welchP, rocCurve, median } from './lib';

/*
  Interactivo 1 de m05-l15: Mann-Whitney es un AUC.
  Pregunta: ¿qué cuenta exactamente el estadístico U, y por qué solo depende del orden de los datos?
  Dos muestras X (azul) e Y (naranja) sobre un eje. El usuario arrastra los puntos.
  Panel superior: los puntos y un umbral móvil.
  Panel izquierdo: la matriz de las m·n comparaciones por pares (con X e Y ordenadas); azul si x > y, naranja si x < y, gris si empatan.
  Panel derecho: la curva ROC que obtiene el umbral con X como positivos; su área es U/(mn), la fracción de celdas azules (los empates cuentan ½).
  Lecturas: U, AUC, suma de rangos, valor p de Mann-Whitney (exacto sin empates) frente al del t de Welch.
*/

const AXMAX = 13;
const C_X = 'var(--viz-1)';
const C_Y = 'var(--viz-2)';
const C_TIE = 'var(--ink-3)';

type Preset = 'sep' | 'mismo' | 'atipico' | 'medianas';

const PRESETS: Record<Preset, { x: number[]; y: number[]; text: string }> = {
  sep: { x: [5.2, 6.1, 6.8, 7.4, 7.9, 8.5, 9.3, 9.9], y: [2.1, 3.0, 3.6, 4.4, 5.0, 5.7, 6.5, 7.1], text: 'X desplazada a la derecha de Y' },
  mismo: { x: [3.1, 4.4, 5.0, 5.6, 6.2, 6.9, 7.7, 8.8], y: [3.5, 4.1, 4.9, 5.8, 6.4, 7.0, 7.5, 8.4], text: 'Mismas distribuciones' },
  atipico: { x: [5.2, 6.1, 6.8, 7.4, 7.9, 8.5, 9.3, 9.9], y: [2.1, 3.0, 3.6, 4.4, 5.0, 5.7, 6.5, 11.9], text: 'Un valor atípico en Y' },
  medianas: { x: [0.5, 1.0, 1.6, 2.2, 6.0, 6.3, 6.6, 6.9, 7.2], y: [5.0, 5.3, 5.6, 5.8, 6.0, 10.5, 11.0, 11.5, 12.0], text: 'Medianas iguales, formas distintas' },
};

type Drag = { row: 'x' | 'y'; idx: number } | null;

export default function MannWhitneyAuc({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [preset, setPreset] = useState<Preset>('sep');
  const [xs, setXs] = useState<number[]>(PRESETS.sep.x);
  const [ys, setYs] = useState<number[]>(PRESETS.sep.y);
  const [thr, setThr] = useState(6);
  const [sel, setSel] = useState<Drag>(null);
  const drag = useRef<Drag>(null);
  const [refS, wS] = useWidth<HTMLDivElement>(560, 280);
  const [refM, wM] = useWidth<HTMLDivElement>(320, 240);
  const [refR, wR] = useWidth<HTMLDivElement>(300, 240);

  const load = (p: Preset) => {
    setPreset(p);
    setXs([...PRESETS[p].x]);
    setYs([...PRESETS[p].y]);
    setSel(null);
  };

  const m = xs.length;
  const n = ys.length;
  const mw = useMemo(() => mannWhitney(xs, ys), [xs, ys]);
  const wl = useMemo(() => welchP(xs, ys), [xs, ys]);
  const roc = useMemo(() => rocCurve(xs, ys), [xs, ys]);
  const sx = useMemo(() => [...xs].sort((a, b) => a - b), [xs]);
  const sy = useMemo(() => [...ys].sort((a, b) => a - b), [ys]);
  const medX = median(xs);
  const medY = median(ys);

  /* ---- panel superior: la tira de puntos ---- */
  const hS = 132;
  const mS = { l: 14, r: 14, t: 10, b: 30 };
  const sxS = scaleOf(0, AXMAX, mS.l, wS - mS.r);
  const yAxis = 66;
  const yX = 42;
  const yY = 92;
  const invX = (px: number) => ((px - mS.l) / (wS - mS.r - mS.l)) * AXMAX;

  const pointer = (e: RPointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * wS;
    const py = ((e.clientY - r.top) / r.height) * hS;
    return { px, py };
  };
  const nearest = (px: number, py: number): Drag => {
    let best: Drag = null;
    let bd = 26;
    xs.forEach((v, i) => {
      const d = Math.hypot(sxS(v) - px, yX - py);
      if (d < bd) {
        bd = d;
        best = { row: 'x', idx: i };
      }
    });
    ys.forEach((v, i) => {
      const d = Math.hypot(sxS(v) - px, yY - py);
      if (d < bd) {
        bd = d;
        best = { row: 'y', idx: i };
      }
    });
    return best;
  };
  const setVal = (d: NonNullable<Drag>, v: number) => {
    const val = Math.round(Math.min(AXMAX, Math.max(0, v)) * 10) / 10;
    if (d.row === 'x') setXs((a) => a.map((u, i) => (i === d.idx ? val : u)));
    else setYs((a) => a.map((u, i) => (i === d.idx ? val : u)));
  };
  const svgProps = {
    onPointerDown: (e: RPointerEvent<SVGSVGElement>) => {
      const { px, py } = pointer(e);
      const d = nearest(px, py);
      if (!d) return;
      drag.current = d;
      setSel(d);
      e.currentTarget.setPointerCapture(e.pointerId);
      e.preventDefault();
      setVal(d, invX(px));
    },
    onPointerMove: (e: RPointerEvent<SVGSVGElement>) => {
      if (drag.current) setVal(drag.current, invX(pointer(e).px));
    },
    onPointerUp: () => {
      drag.current = null;
    },
    onPointerCancel: () => {
      drag.current = null;
    },
    onKeyDown: (e: RKeyboardEvent<SVGSVGElement>) => {
      if (!sel) return;
      const cur = sel.row === 'x' ? xs[sel.idx] : ys[sel.idx];
      const step = e.shiftKey ? 1 : 0.1;
      if (e.key === 'ArrowLeft') {
        setVal(sel, cur - step);
        e.preventDefault();
      } else if (e.key === 'ArrowRight') {
        setVal(sel, cur + step);
        e.preventDefault();
      }
    },
    tabIndex: 0,
    style: { display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'grab', outline: 'none' },
  };

  /* ---- matriz de comparaciones ---- */
  const cell = Math.max(10, Math.min(36, Math.floor((wM - 40) / Math.max(m, n))));
  const mM = { l: 26, t: 24 };
  const wMat = mM.l + cell * n + 6;
  const hMat = mM.t + cell * m + 8;
  const cells: ReactElement[] = [];
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      const a = sx[i];
      const b = sy[j];
      const fill = a > b ? C_X : a < b ? C_Y : C_TIE;
      cells.push(<rect key={`${i}-${j}`} x={mM.l + j * cell + 1} y={mM.t + i * cell + 1} width={cell - 2} height={cell - 2} rx={2} fill={fill} fillOpacity={a === b ? 0.55 : 0.88} />);
    }
  }

  /* ---- ROC ---- */
  const sR = Math.max(200, Math.min(wR, 300));
  const hR = narrow ? sR : Math.min(sR, 300);
  const mR = { l: 38, r: 12, t: 24, b: 38 };
  const sxR = scaleOf(0, 1, mR.l, sR - mR.r);
  const syR = scaleOf(0, 1, hR - mR.b, mR.t);
  const rocX = roc.map((p) => p.fpr);
  const rocY = roc.map((p) => p.tpr);
  const rocLine = linePath(rocX, rocY, sxR, syR);
  const rocArea = `${rocLine}L${sxR(1)},${syR(0)}Z`;
  const tpr = xs.filter((v) => v >= thr).length / m;
  const fpr = ys.filter((v) => v >= thr).length / n;
  const pct = [0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: String(v) }));

  const pMW = mw.p;
  const pT = wl.p;
  let msg: string;
  if (pMW < 0.05 && pT >= 0.05) msg = `Los rangos detectan la diferencia (p = ${pfmt(pMW)}) y el $t$ de Welch no (p = ${pfmt(pT)}): los valores extremos inflan la varianza y el $t$ pierde potencia.`;
  else if (pT < 0.05 && pMW >= 0.05)
    msg =
      Math.abs(medX - medY) < 0.31
        ? `Aquí ocurre lo contrario: el $t$ de Welch rechaza (p = ${pfmt(pT)}) y los rangos no (p = ${pfmt(pMW)}). Con las medianas casi iguales, $U/(mn) = ${f2(mw.auc, 2)}$ está lejos de $1/2$, pero con tan pocos datos no basta.`
        : `Aquí ocurre lo contrario: el $t$ de Welch rechaza (p = ${pfmt(pT)}) y los rangos no (p = ${pfmt(pMW)}). Las medias se separan más de lo que se separa el orden: unos pocos valores lejanos pesan mucho en la media y solo una posición en los rangos.`;
  else if (Math.abs(medX - medY) < 0.31 && Math.abs(mw.auc - 0.5) > 0.15) msg = `Medianas ${f2(medX, 1)} y ${f2(medY, 1)} (casi iguales) y sin embargo $U/(mn) = ${f2(mw.auc, 2)}$: Mann-Whitney no compara medianas, compara quién suele ser mayor.`;
  else msg = `Si eliges al azar un $x$ y un $y$, $x$ es mayor en el ${pctf(mw.auc, 0)} de los pares${mw.ties ? ' (los empates cuentan la mitad)' : ''}. El tamaño del azul en la matriz es exactamente esa fracción.`;

  let msgEn: string;
  if (pMW < 0.05 && pT >= 0.05) msgEn = `Ranks detect the difference (p = ${pfmt(pMW)}) but Welch's $t$ does not (p = ${pfmt(pT)}): extremes inflate variance and $t$ loses power.`;
  else if (pT < 0.05 && pMW >= 0.05)
    msgEn = Math.abs(medX - medY) < 0.31
      ? `Conversely, Welch's $t$ rejects (p = ${pfmt(pT)}) but ranks do not (p = ${pfmt(pMW)}). With nearly equal medians, $U/(mn) = ${f2(mw.auc, 2)}$ is far from $1/2$, but there are too few observations.`
      : `Conversely, Welch's $t$ rejects (p = ${pfmt(pT)}) but ranks do not (p = ${pfmt(pMW)}). Means separate more than ranks: a few distant values strongly affect means but only one rank position each.`;
  else if (Math.abs(medX - medY) < 0.31 && Math.abs(mw.auc - 0.5) > 0.15) msgEn = `Medians ${f2(medX, 1)} and ${f2(medY, 1)} are nearly equal, yet $U/(mn) = ${f2(mw.auc, 2)}$: Mann–Whitney compares which observation is usually greater, not medians.`;
  else msgEn = `Choosing random $x$ and $y$, $x$ is greater in ${pctf(mw.auc, 0)} of pairs${mw.ties ? ' (ties count half)' : ''}. The blue area in the matrix is exactly that fraction.`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        load('sep');
        setThr(6);
      }}
      hint={en ? "Drag any point (or select it and use arrow keys). Try “An outlier” and move the extreme orange point: while its order stays the same, $U$ does not change, but $t$ does." : "Arrastra cualquier punto (o selecciónalo y usa las flechas). Prueba «Un valor atípico» y lleva el punto naranja extremo de un lado a otro: mientras no cambie su orden, $U$ no se mueve, pero el $t$ sí."}
      controls={
        <>
          <Segmented
            label={en ? "Starting data" : "Datos de partida"}
            value={preset}
            options={(Object.keys(PRESETS) as Preset[]).map((k) => ({ value: k, label: en ? ({ sep: "X shifted right of Y", mismo: "Same distributions", atipico: "An outlier in Y", medianas: "Equal medians, different shapes" } as Record<Preset, string>)[k] : PRESETS[k].text }))}
            onChange={(v) => load(v as Preset)}
          />
          <Slider label={en ? "Threshold $c$ (point on ROC curve)" : "Umbral $c$ (punto de la curva ROC)"} value={thr} min={0} max={AXMAX} step={0.1} onChange={setThr} format={(v) => f2(v, 1)} />
        </>
      }
      readouts={
        <>
          <Readout label={`$U$ (${en ? "pairs with" : "pares con"} $x > y$, ${en ? "tie" : "empate"} = ½) ${en ? "of" : "de"} $mn = ${m * n}$`} value={f2(mw.U, 1)} emphasis color={C_X} />
          <Readout label={en ? "$U/(mn)$ = area under ROC = AUC" : "$U/(mn)$ = área bajo la ROC = AUC"} value={f2(mw.auc, 3)} emphasis />
          <Readout label={en ? "Sum of $X$ ranks" : "Suma de rangos de $X$"} value={f2(mw.W, 1)} />
          <Readout label={`Mann–Whitney $p$ (${en && mw.method === 'exacto' ? 'exact' : mw.method})`} value={pfmt(pMW)} emphasis color="var(--viz-5)" />
          <Readout label={en ? "Welch $t$ p-value" : "$p$ del $t$ de Welch"} value={pfmt(pT)} />
          <Readout label={en ? "Medians $X$ | $Y$" : "Medianas $X$ | $Y$"} value={`${f2(medX, 2)} | ${f2(medY, 2)}`} />
          <Callout tone="info">
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Two samples on an axis (drag the points)" : "Dos muestras sobre un eje (arrastra los puntos)"} />
        </div>
        <div ref={refS} style={{ minWidth: 0 }}>
          <Frame width={wS} height={hS} m={mS} sx={sxS} sy={() => 0} xTicks={linearTicks(0, AXMAX, 8)} yTicks={[]} ariaLabel={en ? "Two draggable samples on an axis, one blue and one orange" : "Dos muestras de puntos sobre un eje, una azul y otra naranja, que se pueden arrastrar"} svgProps={svgProps}>
            <line x1={sxS(0)} x2={sxS(AXMAX)} y1={yAxis} y2={yAxis} stroke="var(--viz-axis)" strokeWidth={1.5} />
            <line x1={sxS(thr)} x2={sxS(thr)} y1={mS.t} y2={hS - mS.b} stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 3" />
            <SvgText x={sxS(thr) + (sxS(thr) > wS - 80 ? -5 : 5)} y={mS.t + 10} anchor={sxS(thr) > wS - 80 ? 'end' : 'start'} color="var(--ink-2)" size={10.5}>
              {`c = ${f2(thr, 1)}`}
            </SvgText>
            {xs.map((v, i) => (
              <circle key={`x${i}`} cx={sxS(v)} cy={yX} r={sel?.row === 'x' && sel.idx === i ? (narrow ? 8 : 9.5) : narrow ? 6 : 7.5} fill={C_X} fillOpacity={0.85} stroke={sel?.row === 'x' && sel.idx === i ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={sel?.row === 'x' && sel.idx === i ? 2 : 1.4} />
            ))}
            {ys.map((v, i) => (
              <circle key={`y${i}`} cx={sxS(v)} cy={yY} r={sel?.row === 'y' && sel.idx === i ? (narrow ? 8 : 9.5) : narrow ? 6 : 7.5} fill={C_Y} fillOpacity={0.88} stroke={sel?.row === 'y' && sel.idx === i ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={sel?.row === 'y' && sel.idx === i ? 2 : 1.4} />
            ))}
            <SvgText x={mS.l + 2} y={yX - 14} color={C_X} size={11}>
              {`X (${m} datos)`}
            </SvgText>
            <SvgText x={mS.l + 2} y={yY - 14} color={C_Y} size={11}>
              {`Y (${n} datos)`}
            </SvgText>
          </Frame>
        </div>
      </div>

      <div style={{ ...twoCols(narrow, 1), marginTop: '0.5rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`${en ? "The" : "Las"} $${m} \\times ${n}$ ${en ? "pairwise comparisons, with $X$ and $Y$ sorted" : "comparaciones por pares, con $X$ e $Y$ ordenadas"}`} />
          </div>
          <div ref={refM} style={{ minWidth: 0, overflowX: 'hidden' }}>
            <svg viewBox={`0 0 ${wMat} ${hMat}`} width={wMat} height={hMat} role="img" aria-label={en ? "Pairwise-comparison matrix between the two samples" : "Matriz de comparaciones por pares entre las dos muestras"} style={{ display: 'block', maxWidth: '100%' }}>
              {cells}
              <SvgText x={mM.l + (cell * n) / 2} y={13} anchor="middle" color={C_Y} size={10.5}>{en ? "Y increasing" : "\n                Y creciente\n              "}</SvgText>
              <text transform={`translate(11, ${mM.t + (cell * m) / 2}) rotate(-90)`} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fontWeight: 600, fill: C_X }}>{en ? "X increasing" : "\n                X creciente\n              "}</text>
            </svg>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "$x > y$ (adds 1)" : '$x > y$ (suma 1)'), color: C_X, kind: 'area' },
                { label: (en ? "$x < y$ (adds 0)" : '$x < y$ (suma 0)'), color: C_Y, kind: 'area' },
                { label: (en ? "tie (adds ½)" : 'empate (suma ½)'), color: C_TIE, kind: 'area' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "ROC curve with $X$ as positives (TPR: true positive rate; FPR: false positive rate); its area is $U/(mn)$" : "Curva ROC con $X$ como positivos (TPR: tasa de verdaderos positivos; FPR: de falsos positivos); su área es $U/(mn)$"} />
          </div>
          <div ref={refR} style={{ minWidth: 0 }}>
            <Frame width={sR} height={hR} m={mR} sx={sxR} sy={syR} xTicks={pct} yTicks={pct} xLabel={en ? "FPR = fraction of Y ≥ c" : "FPR = fracción de Y ≥ c"} yLabel={en ? "TPR = fraction of X ≥ c" : "TPR = fracción de X ≥ c"} ariaLabel={en ? "ROC curve for classifying the two samples, with the chosen threshold marked" : "Curva ROC de la clasificación de las dos muestras, con el punto correspondiente al umbral elegido"}>
              <path d={rocArea} fill={C_X} fillOpacity={0.18} />
              <line x1={sxR(0)} x2={sxR(1)} y1={syR(0)} y2={syR(1)} stroke="var(--ink-2)" strokeDasharray="4 3" />
              <path d={rocLine} fill="none" stroke={C_X} strokeWidth={2.4} strokeLinejoin="round" />
              <circle cx={sxR(fpr)} cy={syR(tpr)} r={6} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.6} />
              <SvgText x={sxR(0.5)} y={syR(0.5) + 18} anchor="middle" color="var(--ink-2)" size={10.5}>
                AUC 0.5
              </SvgText>
              <SvgText x={sxR(0.97)} y={syR(0.06)} anchor="end" color={C_X} size={12}>
                {`AUC = ${f2(mw.auc, 3)}`}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: 'ROC', color: C_X, kind: 'line' },
                { label: `${en ? "threshold" : "umbral"} $c$: TPR ${f2(tpr, 2)}, FPR ${f2(fpr, 2)}`, color: 'var(--viz-5)', kind: 'dot' },
                { label: (en ? "chance" : 'azar'), color: 'var(--ink-2)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
