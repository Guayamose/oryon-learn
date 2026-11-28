import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, Frame, SvgText, scaleOf, linearTicks, num, panelTitle, r2 } from './lib';
import { sampleXor, scoresOf, fitTree, testAccuracy } from './xor';

/*
  Interactivo 1 de m11-l23: relevancia conjunta frente a relevancia marginal (XOR).
  Pregunta: ¿puede una variable ser imprescindible y parecer inútil a un filtro univariante?
  Modelo explícito (ver xor.ts): cuatro grupos gaussianos con centros (±1, ±1), clase = XOR de los signos, x3 ruido puro.
  El lector activa o desactiva variables para el árbol y ve los histogramas marginales por clase (idénticos con τ = 0),
  las puntuaciones de tres filtros univariantes y la información mutua conjunta de (x1, x2).
*/

const NAMES = ['x₁', 'x₂', 'x₃'];
const LO = -3.2;
const HI = 3.2;
const BINS = 24;
const GRID = 34;

const fCrit = (n: number) => {
  const nu = Math.max(3, n - 2);
  const t = 1.96 + (1.96 ** 3 + 1.96) / (4 * nu);
  return t * t;
};

function hist(vals: Float64Array, y: Int8Array, cls: number): number[] {
  const out = new Array(BINS).fill(0);
  let tot = 0;
  for (let i = 0; i < vals.length; i++) {
    if (y[i] !== cls) continue;
    tot++;
    const b = Math.min(BINS - 1, Math.max(0, Math.floor(((vals[i] - LO) / (HI - LO)) * BINS)));
    out[b]++;
  }
  return out.map((c) => (tot ? c / tot : 0));
}

export default function XorRelevance({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const [act, setAct] = useState<boolean[]>([true, true, false]);
  const [s, setS] = useState(0.45);
  const [tau, setTau] = useState(0);
  const [n, setN] = useState(400);
  const [seed, setSeed] = useState(7);

  const data = useMemo(() => sampleXor(n, s, tau, seed), [n, s, tau, seed]);
  const sc = useMemo(() => scoresOf(data), [data]);
  const vars = act.map((a, i) => (a ? i : -1)).filter((i) => i >= 0);
  const tree = useMemo(() => fitTree(data, vars), [data, vars.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const acc = useMemo(() => testAccuracy(tree, s, tau, 1000 + seed), [tree, s, tau, seed]);
  // Exactitud del árbol solo con el par (x1, x2), para comparar cuando x3 está activa.
  const accPair = useMemo(() => (act[0] && act[1] && act[2] ? testAccuracy(fitTree(data, [0, 1]), s, tau, 1000 + seed) : NaN), [data, s, tau, seed, act[0], act[1], act[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  const regions = useMemo(() => {
    const cells: { x: number; y: number; c: number }[] = [];
    const v = new Float64Array(3);
    for (let a = 0; a < GRID; a++)
      for (let b = 0; b < GRID; b++) {
        v[0] = LO + ((a + 0.5) / GRID) * (HI - LO);
        v[1] = LO + ((b + 0.5) / GRID) * (HI - LO);
        v[2] = 0;
        cells.push({ x: a, y: b, c: tree(v) });
      }
    return cells;
  }, [tree]);

  const H1 = useMemo(() => hist(data.cols[0], data.y, 0), [data]);
  const H1b = useMemo(() => hist(data.cols[0], data.y, 1), [data]);
  const H2 = useMemo(() => hist(data.cols[1], data.y, 0), [data]);
  const H2b = useMemo(() => hist(data.cols[1], data.y, 1), [data]);

  const reset = () => {
    setAct([true, true, false]);
    setS(0.45);
    setTau(0);
    setN(400);
    setSeed(7);
  };

  // geometría
  const mgL = narrow ? 30 : 36;
  const hTop = narrow ? 44 : 56;
  const hRight = narrow ? 44 : 56;
  const side = Math.max(190, Math.min(w - mgL - hRight - 6, 400));
  const H = hTop + side + 30;
  const x0 = mgL;
  const y0 = hTop;
  const sxp = scaleOf(LO, HI, x0, x0 + side);
  const syp = scaleOf(HI, LO, y0, y0 + side);
  const ticks = [-2, 0, 2].map((v) => ({ v, label: v < 0 ? `−${-v}` : String(v) }));
  const maxTop = Math.max(0.001, ...H1, ...H1b);
  const maxRight = Math.max(0.001, ...H2, ...H2b);
  const bw = side / BINS;

  const topPath = (hs: number[]) => {
    let d = `M${x0},${y0}`;
    hs.forEach((v, i) => {
      const yy = r2(y0 - (v / maxTop) * (hTop - 8));
      d += ` L${r2(x0 + i * bw)},${yy} L${r2(x0 + (i + 1) * bw)},${yy}`;
    });
    return d + ` L${x0 + side},${y0}`;
  };
  const rightPath = (hs: number[]) => {
    const xr = x0 + side;
    let d = `M${xr},${y0 + side}`;
    hs.forEach((v, i) => {
      const xx = r2(xr + (v / maxRight) * (hRight - 8));
      const yA = r2(y0 + side - i * bw);
      const yB = r2(y0 + side - (i + 1) * bw);
      d += ` L${xx},${yA} L${xx},${yB}`;
    });
    return d + ` L${xr},${y0}`;
  };

  const crit = fCrit(n);
  const rank = sc.mi.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v);
  const top2 = [rank[0].i, rank[1].i].sort();
  const pick = top2.map((i) => NAMES[i]).join(english ? ' and ' : ' y ');
  const bothOn = act[0] && act[1];
  const oneOfPair = act[0] !== act[1];

  const status = (() => {
    if (english) {
      if (tau === 0 && bothOn && !act[2]) return { tone: 'good' as const, text: `With x₁ and x₂ together, the tree reaches ${num(100 * acc, 1)}% accuracy on 2000 new examples. Their histograms are the same for both classes, and separate mutual information is ${num(sc.mi[0], 3)} and ${num(sc.mi[1], 3)} nats; for the pair it is ${num(sc.miPair, 3)}.` };
      if (bothOn && act[2]) return acc < accPair - 0.005 ? { tone: 'warn' as const, text: `With noise feature x₃ available the tree reaches ${num(100 * acc, 1)}%, versus ${num(100 * accPair, 1)}% with x₁ and x₂ alone. At the root all three have nearly zero marginal gain; sample chance decides the split, and a split wasted on x₃ cannot be recovered. Change the sample and watch it vary.` } : { tone: 'info' as const, text: `With x₃ available the tree reaches ${num(100 * acc, 1)}% (${num(100 * accPair, 1)}% with x₁ and x₂ alone): this time the first split was not wasted on noise. Change the sample: in others x₃ is costly.` };
      if (oneOfPair && !act[2]) return { tone: 'warn' as const, text: `Only ${act[0] ? 'x₁' : 'x₂'}: ${num(100 * acc, 1)}%, chance${tau > 0 && act[0] ? ', except for the advantage of marginal signal τ' : ''}. Removing either feature destroys the information in the other.` };
      return { tone: 'info' as const, text: `With ${vars.length ? vars.map((i) => NAMES[i]).join(', ') : 'no features'}, the tree reaches ${num(100 * acc, 1)}% accuracy.` };
    }
    if (tau === 0 && bothOn && !act[2])
      return { tone: 'good' as const, text: `Con $x_1$ y $x_2$ juntas el árbol acierta el ${num(100 * acc, 1)} % en 2000 ejemplos nuevos. Mira los histogramas: los de $x_1$ (arriba) y los de $x_2$ (derecha) son los mismos para las dos clases, y la información mutua de cada una por separado es ${num(sc.mi[0], 3)} y ${num(sc.mi[1], 3)} nats; la del par, ${num(sc.miPair, 3)}.` };
    if (bothOn && act[2])
      return acc < accPair - 0.005
        ? { tone: 'warn' as const, text: `Con la variable de ruido $x_3$ disponible el árbol acierta el ${num(100 * acc, 1)} %, frente al ${num(100 * accPair, 1)} % solo con $x_1$ y $x_2$: en la raíz las tres variables tienen una ganancia marginal casi nula, el corte lo decide el azar de la muestra y un corte gastado en $x_3$ ya no se recupera. Cambia de muestra y mira cómo oscila.` }
        : { tone: 'info' as const, text: `Con $x_3$ disponible el árbol acierta el ${num(100 * acc, 1)} % (solo con $x_1$ y $x_2$, ${num(100 * accPair, 1)} %): esta vez el primer corte no se gastó en el ruido. Cambia de muestra: en otras, $x_3$ le cuesta caro.` };
    if (oneOfPair && !act[2])
      return { tone: 'warn' as const, text: `Solo ${act[0] ? '$x_1$' : '$x_2$'}: ${num(100 * acc, 1)} %, el azar${tau > 0 && act[0] ? ', salvo la ventaja que le da la señal marginal $\\tau$' : ''}. Quitar una de las dos variables destruye toda la información de la otra.` };
    return { tone: 'info' as const, text: `Con ${vars.length ? vars.map((i) => NAMES[i]).join(', ') : 'ninguna variable'} el árbol acierta el ${num(100 * acc, 1)} %.` };
  })();

  const cls0 = 'var(--viz-1)';
  const cls1 = 'var(--viz-2)';

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={english ? String.raw`Disable $x_2$ and enable it again. Then see what a filter with $k = 2$ would select, change the sample, and raise $\tau$ until $x_1$ gains marginal signal.` : String.raw`Desactiva $x_2$ y vuelve a activarla. Después mira qué elegiría un filtro con $k = 2$, cambia de muestra, y sube $\tau$ hasta que $x_1$ gane señal marginal.`}
      controls={
        <>
          {NAMES.map((nm, i) => (
            <Toggle key={nm} label={english ? `Feature ${nm} available to the tree${i === 2 ? " (pure noise)" : ""}` : `Variable ${nm} disponible para el árbol${i === 2 ? ' (ruido puro)' : ''}`} checked={act[i]} onChange={(v) => setAct(act.map((a, j) => (j === i ? v : a)))} color={i === 2 ? 'var(--ink-3)' : 'var(--viz-1)'} />
          ))}
          <Slider label={english ? "Group spread $s$" : "Dispersión de los grupos $s$"} value={s} min={0.2} max={0.9} step={0.05} onChange={setS} format={(v) => num(v, 2)} />
          <Slider label={english ? String.raw`Marginal signal of $x_1$, $\tau$` : String.raw`Señal marginal de $x_1$, $\tau$`} value={tau} min={0} max={0.8} step={0.05} onChange={setTau} format={(v) => num(v, 2)} />
          <Slider label={english ? "Examples $n$" : "Ejemplos $n$"} value={n} min={100} max={1500} step={50} onChange={setN} format={(v) => String(v)} />
          <Button onClick={() => setSeed((q) => q + 1)}>{english ? 'Another sample' : 'Otra muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={english ? "Tree with active features, test accuracy" : "Árbol con las variables activas, exactitud en test"} value={`${num(100 * acc, 1)} %`} emphasis color="var(--viz-1)" />
          <Readout label={english ? "Joint mutual information of $(x_1, x_2)$ with the class" : "Información mutua conjunta de $(x_1, x_2)$ con la clase"} value={`${num(sc.miPair, 3)} nats`} />
          <div style={{ overflowX: 'auto', minWidth: 0 }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.8rem', fontVariantNumeric: 'tabular-nums' }}>
              <thead>
                <tr style={{ color: 'var(--ink-2)', textAlign: 'right' }}>
                  <th style={{ textAlign: 'left', padding: '2px 6px 2px 0', fontWeight: 600 }}>{english ? 'Univariate filter' : 'Filtro univariante'}</th>
                  <th style={{ padding: '2px 6px', fontWeight: 600 }}>|r|</th>
                  <th style={{ padding: '2px 6px', fontWeight: 600 }}>F</th>
                  <th style={{ padding: '2px 0 2px 6px', fontWeight: 600 }}>MI</th>
                </tr>
              </thead>
              <tbody>
                {NAMES.map((nm, i) => (
                  <tr key={nm} style={{ textAlign: 'right', borderTop: '1px solid var(--viz-grid)' }}>
                    <td style={{ textAlign: 'left', padding: '2px 6px 2px 0', color: 'var(--ink-1)' }}>{nm}</td>
                    <td style={{ padding: '2px 6px' }}>{num(sc.r[i], 3)}</td>
                    <td style={{ padding: '2px 6px', fontWeight: sc.F[i] > crit ? 700 : 400, color: sc.F[i] > crit ? 'var(--viz-8)' : undefined }}>{num(sc.F[i], 1)}</td>
                    <td style={{ padding: '2px 0 2px 6px' }}>{num(sc.mi[i], 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ fontSize: '0.74rem', color: 'var(--ink-2)', marginTop: 3 }}>
              <RichText text={english ? `In bold, $F$ above the 5% critical value (${num(crit, 2)}). A mutual information filter with $k = 2$ would choose ${pick}.` : `En negrita, $F$ por encima del valor crítico al 5 % (${num(crit, 2)}). Un filtro por información mutua con $k = 2$ elegiría ${pick}.`} />
            </div>
          </div>
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={english ? `XOR data: $n = ${n}$; the class is XOR of the signs of $x_1$ and $x_2$. Above and right are each feature’s distributions by class.` : `Datos XOR: $n = ${n}$, la clase es el XOR de los signos de $x_1$ y $x_2$; arriba y a la derecha, la distribución de cada variable por clase`} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={w} height={H} m={{ l: x0, r: w - x0 - side, t: y0, b: H - y0 - side }} sx={sxp} sy={syp} xTicks={ticks} yTicks={ticks} xLabel="x₁" yLabel="" ariaLabel={english ? "XOR scatterplot with tree regions and marginal histograms by class" : "Nube de puntos XOR con regiones del árbol e histogramas marginales por clase"} clip={false}>
          <g opacity={0.13}>
            {regions.map((c) => (
              <rect key={`${c.x}-${c.y}`} x={r2(x0 + (c.x * side) / GRID)} y={r2(y0 + side - ((c.y + 1) * side) / GRID)} width={r2(side / GRID + 0.4)} height={r2(side / GRID + 0.4)} fill={c.c ? cls1 : cls0} />
            ))}
          </g>
          {Array.from(data.y, (yy, i) => {
            const cx = sxp(Math.max(LO, Math.min(HI, data.cols[0][i])));
            const cy = syp(Math.max(LO, Math.min(HI, data.cols[1][i])));
            return yy ? (
              <rect key={i} x={r2(cx - 2.6)} y={r2(cy - 2.6)} width={5.2} height={5.2} fill={cls1} stroke="var(--viz-surface)" strokeWidth={0.6} opacity={0.85} />
            ) : (
              <circle key={i} cx={cx} cy={cy} r={3} fill={cls0} stroke="var(--viz-surface)" strokeWidth={0.6} opacity={0.85} />
            );
          })}
          {[
            [H1, cls0],
            [H1b, cls1],
          ].map(([hs, col], k) => (
            <path key={`t${k}`} d={topPath(hs as number[])} fill={col as string} fillOpacity={0.22} stroke={col as string} strokeWidth={1.5} />
          ))}
          {[
            [H2, cls0],
            [H2b, cls1],
          ].map(([hs, col], k) => (
            <path key={`r${k}`} d={rightPath(hs as number[])} fill={col as string} fillOpacity={0.22} stroke={col as string} strokeWidth={1.5} />
          ))}
          <SvgText x={x0 + 2} y={y0 - hTop + 12} size={10.5}>
            {english ? 'x₁ by class' : 'x₁ por clase'}
          </SvgText>
          <SvgText x={x0 + side + 6} y={y0 + 12} size={10.5}>
            x₂
          </SvgText>
          <SvgText x={x0 - 6} y={y0 + 12} anchor="end" size={11} weight={500}>
            x₂
          </SvgText>
        </Frame>
      </div>
      <Legend
        items={[
          { label: english ? 'class 0 (matching signs)' : 'clase 0 (signos iguales)', color: cls0, kind: 'dot' },
          { label: english ? 'class 1 (different signs)' : 'clase 1 (signos distintos)', color: cls1, kind: 'dot' },
          { label: english ? 'tree prediction region (with $x_3 = 0$)' : 'región que predice el árbol (con $x_3 = 0$)', color: 'var(--ink-3)', kind: 'area' },
        ]}
      />
    </Widget>
  );
}
