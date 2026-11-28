import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, sigmoid, quantileThresholds, binOf, Frame, SvgText, scaleOf, linearTicks, panelTitle } from './lib';

/*
  Interactivo 1 de m11-l19: el truco de la resta.
  Pregunta: ¿cuánto trabajo cuesta tener los histogramas de los dos hijos de un nodo y por qué basta construir uno?
  Modelo explícito (descrito en el pie): 40 muestras con x, z ~ U(0, 1) independientes, etiqueta
  y ~ Bern(σ(4(x − 0.5) + 2(z − 0.5))) y un modelo actual con margen F = 2(x − 0.5); gradiente g = σ(F) − y y
  hessiana h = σ(F)(1 − σ(F)) de la pérdida logística. La variable x se discretiza en B cubos por cuantiles; el nodo se
  parte por z < τ. Modo «directo»: se recorren las 40 muestras y cada una suma su (g, h) al histograma de su hijo.
  Modo «resta»: se recorren solo las muestras del hijo pequeño y el histograma del grande se obtiene restando, cubo a
  cubo, el del pequeño al del padre (que ya estaba calculado del nivel anterior). El contador cuenta operaciones
  elementales: una suma por muestra recorrida y una resta por cubo.
*/

const N = 40;
const C_L = 'var(--viz-2)';
const C_R = 'var(--viz-3)';
const C_P = 'var(--ink-2)';

type Mode = 'direct' | 'sub';
type Stat = 'g' | 'h';

const DATA = (() => {
  const r = rng(11);
  return Array.from({ length: N }, () => {
    const x = r.uniform();
    const z = r.uniform();
    const y = r.uniform() < sigmoid(4 * (x - 0.5) + 2 * (z - 0.5)) ? 1 : 0;
    const p = sigmoid(2 * (x - 0.5));
    return { x, z, y, g: p - y, h: p * (1 - p) };
  });
})();

export default function HistogramSubtraction({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, wpx] = useWidth<HTMLDivElement>(640, 260);
  const [B, setB] = useState(8);
  const [tau, setTau] = useState(0.3);
  const [mode, setMode] = useState<Mode>('sub');
  const [stat, setStat] = useState<Stat>('g');

  const st = useMemo(() => {
    const thr = quantileThresholds(
      DATA.map((d) => d.x),
      B,
    );
    const nb = thr.length + 1;
    const bin = DATA.map((d) => binOf(thr, d.x));
    const left = DATA.map((d) => d.z < tau);
    const nL = left.filter(Boolean).length;
    const smallIsLeft = nL <= N - nL;
    const hist = (sel: (i: number) => boolean) => {
      const G = new Array(nb).fill(0);
      const Hh = new Array(nb).fill(0);
      DATA.forEach((d, i) => {
        if (!sel(i)) return;
        G[bin[i]] += d.g;
        Hh[bin[i]] += d.h;
      });
      return { G, H: Hh };
    };
    const parent = hist(() => true);
    const hl = hist((i) => left[i]);
    const hr = hist((i) => !left[i]);
    const small = smallIsLeft ? hl : hr;
    const bigDirect = smallIsLeft ? hr : hl;
    const bigSub = { G: parent.G.map((v, b) => v - small.G[b]), H: parent.H.map((v, b) => v - small.H[b]) };
    let err = 0;
    for (let b = 0; b < nb; b++) err = Math.max(err, Math.abs(bigSub.G[b] - bigDirect.G[b]), Math.abs(bigSub.H[b] - bigDirect.H[b]));
    // orden de recorrido: modo directo, todas las muestras por x; modo resta, solo las del hijo pequeño
    const order = DATA.map((_, i) => i).sort((i, j) => DATA[i].x - DATA[j].x);
    const smallRows = order.filter((i) => left[i] === smallIsLeft);
    return { thr, nb, bin, left, nL, smallIsLeft, parent, hl, hr, small, bigSub, err, order, smallRows };
  }, [B, tau]);

  const total = mode === 'direct' ? N : st.smallRows.length + st.nb;
  const stepper = useStepper(total + 1, { interval: 260, startAtEnd: true });
  const k = Math.min(stepper.step, total);

  // estado parcial de los histogramas de los hijos en el paso k
  const partial = useMemo(() => {
    const L = { G: new Array(st.nb).fill(0), H: new Array(st.nb).fill(0), done: new Array(st.nb).fill(false) };
    const R = { G: new Array(st.nb).fill(0), H: new Array(st.nb).fill(0), done: new Array(st.nb).fill(false) };
    let current = -1;
    let subBin = -1;
    if (mode === 'direct') {
      for (let s = 0; s < k; s++) {
        const i = st.order[s];
        const T = st.left[i] ? L : R;
        T.G[st.bin[i]] += DATA[i].g;
        T.H[st.bin[i]] += DATA[i].h;
        current = i;
      }
      L.done.fill(true);
      R.done.fill(true);
    } else {
      const S = st.smallIsLeft ? L : R;
      const Bg = st.smallIsLeft ? R : L;
      S.done.fill(true);
      const ns = st.smallRows.length;
      for (let s = 0; s < Math.min(k, ns); s++) {
        const i = st.smallRows[s];
        S.G[st.bin[i]] += DATA[i].g;
        S.H[st.bin[i]] += DATA[i].h;
        current = i;
      }
      for (let b = 0; b < Math.max(0, k - ns); b++) {
        Bg.G[b] = st.parent.G[b] - st.small.G[b];
        Bg.H[b] = st.parent.H[b] - st.small.H[b];
        Bg.done[b] = true;
        subBin = b;
      }
      if (k > ns) current = -1;
    }
    return { L, R, current, subBin };
  }, [mode, k, st]);

  // ---------- geometría ----------
  const W = Math.max(260, wpx);
  const scW = narrow ? W : Math.round(W * 0.42);
  const hiW = narrow ? W : W - scW - 14;
  const scH = narrow ? 230 : 300;
  const mS = { l: 34, r: 10, t: 16, b: 32 };
  const sxS = scaleOf(0, 1, mS.l, scW - mS.r);
  const syS = scaleOf(0, 1, scH - mS.b, mS.t);

  const vals = (o: { G: number[]; H: number[] }) => (stat === 'g' ? o.G : o.H);
  const maxAbs = Math.max(1e-6, ...vals(st.parent).map(Math.abs));
  const bandH = narrow ? 74 : 86;
  const gap = 22;
  const mH = { l: 34, r: 8, t: 18, b: 36 };
  const hiH = mH.t + 3 * bandH + 2 * gap + mH.b;
  const sxH = scaleOf(0, st.nb, mH.l, hiW - mH.r);
  const bands = [
    { name: en ? 'parent (already computed)' : 'padre (ya calculado)', o: st.parent, done: new Array(st.nb).fill(true), color: C_P },
    { name: `${en ? 'left child' : 'hijo izquierdo'}, z < ${num(tau, 2)} (${st.nL})`, o: partial.L, done: partial.L.done, color: C_L },
    { name: `${en ? 'right child' : 'hijo derecho'}, z ≥ ${num(tau, 2)} (${N - st.nL})`, o: partial.R, done: partial.R.done, color: C_R },
  ];
  const signed = stat === 'g';

  const ops = k;
  const opsDirect = N;
  const opsSub = st.smallRows.length + st.nb;
  const cur = partial.current >= 0 ? DATA[partial.current] : null;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setB(8);
        setTau(0.3);
        setMode('sub');
        setStat('g');
        stepper.setPlaying(false);
        stepper.setStep(total);
      }}
      hint={en ? "Press play in both modes and compare the counter. Move $\\tau$ until the node is evenly split and change the number of bins." : "Pulsa reproducir en los dos modos y compara el contador. Mueve $\\tau$ hasta repartir el nodo a partes iguales y cambia el número de cubos."}
      controls={
        <>
          <Segmented
            label={en ? "How children are obtained" : "Cómo se obtienen los hijos"}
            value={mode}
            onChange={(m) => {
              setMode(m);
              stepper.setPlaying(false);
              stepper.setStep(0);
            }}
            options={[
              { value: 'direct', label: en ? 'Direct: both' : 'Directo: las dos' },
              { value: 'sub', label: en ? 'With subtraction' : 'Con la resta' },
            ]}
          />
          <Segmented
            label={en ? "Histogram displayed" : "Histograma que se dibuja"}
            value={stat}
            onChange={setStat}
            options={[
              { value: 'g', label: en ? 'Gradients $G_b$' : 'Gradientes $G_b$' },
              { value: 'h', label: en ? 'Hessians $H_b$' : 'Hessianas $H_b$' },
            ]}
          />
          <Slider label={en ? "Node split: $z < \\tau$" : "Corte del nodo: $z < \\tau$"} value={tau} min={0.05} max={0.95} step={0.01} onChange={setTau} format={(v) => num(v, 2)} />
          <Slider label={en ? "Bins $B$" : "Cubos $B$"} value={B} min={4} max={16} step={4} onChange={(v) => setB(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Player stepper={stepper} label={(s) => `${en ? 'operation' : 'operación'} ${Math.min(s, total)} ${en ? 'of' : 'de'} ${total}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Operations performed" : "Operaciones hechas"} value={`${ops} ${en ? 'of' : 'de'} ${total}`} emphasis />
          <Readout label={en ? "Direct: one addition per node sample" : "Directo: una suma por muestra del nodo"} value={String(opsDirect)} />
          <Readout label={en ? "Subtraction: smaller-child samples + bins" : "Resta: muestras del hijo pequeño + cubos"} value={`${st.smallRows.length} + ${st.nb} = ${opsSub}`} color="var(--viz-5)" />
          <Readout label={en ? "Maximum subtraction error versus direct" : "Error máximo de la resta frente a lo directo"} value={st.err === 0 ? '0' : st.err.toExponential(1).replace('-', '−')} />
          <Callout tone="info">
            <RichText
              text={
                mode === 'sub'
                  ? (en ? `Only the ${st.smallRows.length} samples in the smaller ${st.smallIsLeft ? "left" : "right"} child are scanned. The other child follows from $H_{\\text{large}} = H_{\\text{parent}} - H_{\\text{small}}$ using ${st.nb} subtractions, one per bin, without touching its ${N - st.smallRows.length} samples.` : `Solo se recorren las ${st.smallRows.length} muestras del hijo ${st.smallIsLeft ? 'izquierdo' : 'derecho'}, el pequeño. El otro hijo sale de $H_{\\text{grande}} = H_{\\text{padre}} - H_{\\text{pequeño}}$ con ${st.nb} restas, una por cubo, sin tocar sus ${N - st.smallRows.length} muestras.`)
                  : (en ? `Building both children scans all node samples again: ${N} additions. With $d$ features, $${N}d$; with subtraction, $${st.smallRows.length}d + ${st.nb}d$.` : `Construir los dos hijos recorre otra vez todas las muestras del nodo: ${N} sumas. Con $d$ variables, $${N}d$; con la resta, $${st.smallRows.length}d + ${st.nb}d$.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${scW}fr) minmax(0, ${hiW}fr)`, gap: 14 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Node samples: $x$ bins and split on $z$" : "Las muestras del nodo: cubos de $x$ y corte por $z$"} />
          </div>
          <Frame width={scW} height={scH} m={mS} sx={sxS} sy={syS} xTicks={linearTicks(0, 1, 4)} yTicks={linearTicks(0, 1, 4)} grid={false} xLabel={en ? "x (histogram feature)" : "x (variable del histograma)"} ariaLabel={en ? "Node samples with bins and split" : "Muestras del nodo con los cubos y el corte"}>
            {st.thr.map((t, j) => (
              <line key={j} x1={sxS(t)} x2={sxS(t)} y1={syS(0)} y2={syS(1)} stroke="var(--viz-grid)" strokeWidth={1.2} />
            ))}
            <rect x={sxS(0)} y={syS(tau)} width={sxS(1) - sxS(0)} height={syS(0) - syS(tau)} fill={C_L} opacity={0.08} />
            <line x1={sxS(0)} x2={sxS(1)} y1={syS(tau)} y2={syS(tau)} stroke="var(--viz-5)" strokeWidth={2} strokeDasharray="6 4" />
            {DATA.map((d, i) => {
              const isCur = i === partial.current;
              const inSmall = st.left[i] === st.smallIsLeft;
              const faded = mode === 'sub' && !inSmall;
              return (
                <g key={i}>
                  <circle cx={sxS(d.x)} cy={syS(d.z)} r={isCur ? 6.5 : 4} fill={st.left[i] ? C_L : C_R} opacity={faded ? 0.3 : 0.9} stroke={isCur ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={isCur ? 2.2 : 1} />
                </g>
              );
            })}
            <SvgText x={sxS(1) - 2} y={syS(tau) - 6} anchor="end" color="var(--viz-5)" size={10.5}>
              z = τ
            </SvgText>
          </Frame>
          <div style={{ ...panelTitle, fontWeight: 400 }}>
            <RichText text={cur ? en ? `Current sample: $g = ${num(cur.g, 3)}$, $h = ${num(cur.h, 3)}$, bin ${st.bin[partial.current]}.` : `Muestra actual: $g = ${num(cur.g, 3)}$, $h = ${num(cur.h, 3)}$, cubo ${st.bin[partial.current]}.` : partial.subBin >= 0 ? en ? `Subtracting bin ${partial.subBin}.` : `Restando el cubo ${partial.subBin}.` : (en ? 'Press play.' : 'Pulsa reproducir.')} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{stat === 'g' ? 'Histogramas de gradientes por cubo de x' : 'Histogramas de hessianas por cubo de x'}</div>
          <Frame width={hiW} height={hiH} m={mH} sx={sxH} sy={(v) => v} xTicks={[]} yTicks={[]} grid={false} clip={false} xLabel={en ? "x bin" : "cubo de x"} ariaLabel={en ? "Parent and child histograms" : "Histogramas del padre y de los hijos"}>
            {bands.map((bd, j) => {
              const top = mH.t + j * (bandH + gap);
              const mid = signed ? top + bandH / 2 : top + bandH;
              const sc = (signed ? bandH / 2 - 4 : bandH - 6) / maxAbs;
              const bw = sxH(1) - sxH(0);
              return (
                <g key={j}>
                  <SvgText x={mH.l} y={top - 5} size={10.5} color={bd.color}>
                    {bd.name}
                  </SvgText>
                  <line x1={sxH(0)} x2={sxH(st.nb)} y1={mid} y2={mid} stroke="var(--viz-axis)" />
                  {vals(bd.o).map((v, b) => {
                    const hh = Math.abs(v) * sc;
                    const y = v >= 0 ? mid - hh : mid;
                    const isSubBin = j > 0 && mode === 'sub' && b === partial.subBin && ((j === 1) !== st.smallIsLeft);
                    return (
                      <rect
                        key={b}
                        x={Math.round((sxH(b) + bw * 0.12) * 100) / 100}
                        y={Math.round(y * 100) / 100}
                        width={Math.round(bw * 0.76 * 100) / 100}
                        height={Math.max(0.5, Math.round(hh * 100) / 100)}
                        fill={bd.color}
                        opacity={bd.done[b] ? 0.85 : 0.25}
                        stroke={isSubBin ? 'var(--viz-5)' : 'none'}
                        strokeWidth={2}
                      />
                    );
                  })}
                  {j === bands.length - 1 &&
                    Array.from({ length: st.nb }, (_, b) => (
                      <SvgText key={b} x={sxH(b + 0.5)} y={top + bandH + 13} anchor="middle" size={9.5} weight={400}>
                        {String(b)}
                      </SvgText>
                    ))}
                </g>
              );
            })}
          </Frame>
          <Legend
            items={[
              { label: en ? 'left child' : 'hijo izquierdo', color: C_L, kind: 'area' },
              { label: en ? 'right child' : 'hijo derecho', color: C_R, kind: 'area' },
              { label: en ? 'split $z = \\tau$ and bin being subtracted' : 'corte $z = \\tau$ y cubo que se resta', color: 'var(--viz-5)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
