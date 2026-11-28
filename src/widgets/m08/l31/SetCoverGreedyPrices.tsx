import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Segmented, Slider, Toggle, Button, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { SC_H, SC_W, badInstance, greedySetCover, harmonic, optimalSetCover, px, sensorInstance, type SCInstance } from './lib';

/*
  Interactivo 2 de m08-l31: los precios del voraz de cobertura de conjuntos.
  Arriba, el universo y los conjuntos. Cada paso elige el conjunto de menor coste por elemento nuevo y reparte su coste
  entre los elementos que cubre por primera vez (su precio). Abajo, los precios en el orden en que se cubren los elementos,
  junto a la cota OPT / (n - k + 1) del argumento de la demostración: ninguna barra la supera, y de ahí sale H_n.
*/

type Preset = 'sensores' | 'costes' | 'mala' | 'azar';
const PICK = [VIZ(1), VIZ(2), VIZ(3), VIZ(5), VIZ(7), VIZ(4), VIZ(6), VIZ(8)];
const num = (x: number) => (Math.abs(x - Math.round(x)) < 1e-9 ? String(Math.round(x)) : x.toFixed(2));

function build(p: Preset, k: number, seed: number): SCInstance {
  if (p === 'costes') return sensorInstance(7, true);
  if (p === 'mala') return badInstance(k);
  if (p === 'azar') return sensorInstance(100 + seed, seed % 2 === 0);
  return sensorInstance(5, false);
}

export default function SetCoverGreedyPrices({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<Preset>('sensores');
  const [k, setK] = useState(4);
  const [seed, setSeed] = useState(1);
  const [showOpt, setShowOpt] = useState(false);
  const [wrapRef, W] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const inst = useMemo(() => build(preset, k, seed), [preset, k, seed]);
  const frames = useMemo(() => greedySetCover(inst), [inst]);
  const opt = useMemo(() => optimalSetCover(inst), [inst]);
  // empieza al final: todos los precios bajo la cota; «reproducir» anima desde el principio
  const stepper = useStepper(frames.length, { interval: 1400, startAtEnd: true });
  const s = Math.min(stepper.step, frames.length - 1);
  const f = frames[s];
  const last = frames[frames.length - 1];
  const n = inst.pts.length;
  const Hn = harmonic(n);
  const unit = inst.sets.every((x) => x.cost === 1);

  const load = (p: Preset, kk = k, sd = seed) => {
    setPreset(p);
    setK(kk);
    setSeed(sd);
    stepper.setPlaying(false);
    stepper.setStep(1e6); // el stepper lo recorta al último fotograma de la instancia nueva
  };
  const reset = () => {
    setShowOpt(false);
    load('sensores', 4, 1);
  };

  // ---------- geometría del universo ----------
  const sc = W / SC_W;
  const H = px(SC_H * sc);
  const owner = new Map<number, number>(); // elemento -> posición del conjunto que lo cubrió
  const upto = frames[s];
  upto.order.forEach((e, idx) => {
    // el conjunto que cubrió el elemento es el paso al que pertenece su posición
    let acc = 0;
    for (let j = 0; j < upto.chosen.length; j++) {
      const sz = inst.sets[upto.chosen[j]].elems.filter((x) => !frames[j].covered[x]).length;
      if (idx < acc + sz) {
        owner.set(e, j);
        break;
      }
      acc += sz;
    }
  });

  const shapes: ReactElement[] = [];
  const tags: ReactElement[] = [];
  inst.sets.forEach((st, i) => {
    const pickPos = f.chosen.indexOf(i);
    const chosen = pickPos >= 0;
    const isNext = f.next === i;
    const inOpt = showOpt && opt.sets.includes(i);
    const col = chosen ? PICK[pickPos % PICK.length] : 'var(--ink-3)';
    const common = {
      fill: chosen ? `color-mix(in srgb, ${col} 16%, transparent)` : 'none',
      stroke: isNext ? 'var(--ink)' : col,
      strokeWidth: isNext ? 2.4 : chosen ? 2 : 1.1,
      strokeOpacity: chosen || isNext ? 1 : 0.55,
      strokeDasharray: isNext ? '6 4' : undefined,
    };
    let lx = 0;
    let ly = 0;
    if (st.shape.kind === 'circle') {
      const c = st.shape;
      shapes.push(<circle key={`s${i}`} cx={px(c.cx * sc)} cy={px(c.cy * sc)} r={px(c.r * sc)} {...common} />);
      if (inOpt) shapes.push(<circle key={`o${i}`} cx={px(c.cx * sc)} cy={px(c.cy * sc)} r={px(c.r * sc + 4)} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="2 3" />);
      lx = px(c.cx * sc);
      ly = px((c.cy - c.r) * sc - 4);
    } else {
      const r = st.shape;
      shapes.push(<rect key={`s${i}`} x={px(r.x0 * sc)} y={px(r.y0 * sc)} width={px((r.x1 - r.x0) * sc)} height={px((r.y1 - r.y0) * sc)} rx={6} {...common} />);
      if (inOpt) shapes.push(<rect key={`o${i}`} x={px(r.x0 * sc - 4)} y={px(r.y0 * sc - 4)} width={px((r.x1 - r.x0) * sc + 8)} height={px((r.y1 - r.y0) * sc + 8)} rx={9} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="2 3" />);
      lx = px(((r.x0 + r.x1) / 2) * sc);
      ly = px(r.y0 * sc - 5);
    }
    const rt = f.ratio[i];
    const txt = isFinite(rt) ? `${st.label} ${num(rt)}` : st.label;
    // en la instancia mala, las filas A y B se etiquetan en su extremo derecho y los bloques se escalonan
    let dy = 0;
    if (st.shape.kind === 'rect') {
      if (st.label === 'A' || st.label === 'B') lx = px(st.shape.x1 * sc - 34);
      else dy = -(i % 2) * 11;
    }
    tags.push(
      <text key={`t${i}`} x={px(Math.min(W - 18, Math.max(18, lx)))} y={px(Math.min(H - 4, Math.max(11, ly + dy)))} textAnchor="middle" style={{ font: `${chosen || isNext ? 700 : 600} ${narrow ? 9.5 : 10.5}px var(--font-sans)`, fill: chosen ? col : isNext ? 'var(--ink)' : 'var(--ink-3)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
        {txt}
      </text>,
    );
  });

  const dots = inst.pts.map((p, e) => {
    const cov = f.covered[e];
    const ow = owner.get(e);
    const col = cov && ow !== undefined ? PICK[ow % PICK.length] : 'var(--ink-3)';
    const isFresh = f.fresh.includes(e);
    return (
      <g key={`p${e}`}>
        {isFresh && <circle cx={px(p[0] * sc)} cy={px(p[1] * sc)} r={px((narrow ? 5.5 : 6.5) * 1)} fill="none" stroke="var(--ink)" strokeWidth={1.6} />}
        <circle cx={px(p[0] * sc)} cy={px(p[1] * sc)} r={narrow || n > 40 ? 3 : 3.8} fill={cov ? col : 'var(--viz-surface)'} stroke={col} strokeWidth={1.6} style={{ transition: 'fill 300ms' }} />
      </g>
    );
  });

  // ---------- panel de precios ----------
  const bh = narrow ? 118 : 138;
  const ml = 34;
  const mr = 8;
  const mt = 20;
  const mb = 24;
  const pw = W - ml - mr;
  const ph = bh - mt - mb;
  const bound = (kk: number) => opt.cost / (n - kk); // kk empieza en 0
  const ymax = Math.max(opt.cost, ...last.prices) * 1.06;
  const yv = (v: number) => px(mt + ph - (v / ymax) * ph);
  const bwid = pw / n;
  const bars = f.order.map((e, idx) => {
    const price = f.prices[idx];
    let acc = 0;
    let own = 0;
    for (let j = 0; j < f.chosen.length; j++) {
      const sz = inst.sets[f.chosen[j]].elems.filter((x) => !frames[j].covered[x]).length;
      if (idx < acc + sz) { own = j; break; }
      acc += sz;
    }
    const x = px(ml + idx * bwid);
    return <rect key={`b${idx}`} x={x + 0.4} y={yv(price)} width={Math.max(1, px(bwid - 0.8))} height={px(mt + ph - yv(price))} fill={PICK[own % PICK.length]} opacity={f.fresh.includes(e) ? 1 : 0.72} />;
  });
  const boundPts = Array.from({ length: n }, (_, kk) => `${px(ml + kk * bwid)},${yv(bound(kk))} ${px(ml + (kk + 1) * bwid)},${yv(bound(kk))}`).join(' ');

  const maxRatio = f.prices.reduce((m, p, idx) => Math.max(m, p / bound(idx)), 0);
  const nextSet = f.next !== null ? inst.sets[f.next] : null;
  const justPicked = f.chosen.length ? inst.sets[f.chosen[f.chosen.length - 1]] : null;

  const explain = (() => {
    if (s === 0)
      return en ? `Nothing is covered. Each set shows its cost per newly covered element (cost divided by elements not yet covered). Greedy chooses the lowest: ${nextSet ? `set ${nextSet.label}, with ${num(f.ratio[f.next as number])}` : ''}. Its cost is shared equally among elements it covers for the first time: that share is each element’s price.` : `Nada está cubierto. Junto a cada conjunto aparece su coste por elemento nuevo (coste dividido por los elementos que aún no cubre). El voraz elige el menor: ${nextSet ? `el conjunto ${nextSet.label}, con ${num(f.ratio[f.next as number])}` : ''}. Su coste se repartirá a partes iguales entre los elementos que cubra por primera vez: ese reparto es el precio de cada elemento.`;
    if (f.next === null)
      return en ? `All covered with ${f.chosen.length} sets at cost ${num(f.cost)}, exactly the sum of the $${n}$ prices. The optimum costs ${num(opt.cost)} (sets ${opt.sets.map((i) => inst.sets[i].label).join(', ')}, with “Show optimum”). The ratio is ${(f.cost / opt.cost).toFixed(2)}, below $H_{${n}} = ${Hn.toFixed(2)}$. ${preset === 'mala' ? 'This family makes greedy prefer blocks to the two rows: with $k$ blocks it pays $k$ versus an optimum of 2.' : ''}` : `Todo cubierto con ${f.chosen.length} conjuntos y coste ${num(f.cost)}, que es exactamente la suma de los $${n}$ precios. El óptimo cuesta ${num(opt.cost)} (conjuntos ${opt.sets.map((i) => inst.sets[i].label).join(', ')}, con «Mostrar óptimo»). El cociente es ${(f.cost / opt.cost).toFixed(2)}, por debajo de $H_{${n}} = ${Hn.toFixed(2)}$. ${preset === 'mala' ? 'Esta familia hace que el voraz prefiera los bloques a las dos filas: con $k$ bloques paga $k$ frente a un óptimo de 2.' : ''}`;
    const pr = f.prices[f.prices.length - 1];
    return en ? `Step ${s}: chose ${justPicked?.label} (cost ${num(justPicked?.cost ?? 0)}) and covered ${f.fresh.length} new elements at price ${num(pr)} each (black ring). There are ${n - f.order.length} uncovered, and the optimum covers them all for at most ${num(opt.cost)}, so some set costs at most ${num(opt.cost / (n - f.order.length))} per element: the next price cannot exceed that. Greedy chooses ${nextSet?.label} at ${num(f.ratio[f.next as number])}.` : `Paso ${s}: se eligió ${justPicked?.label} (coste ${num(justPicked?.cost ?? 0)}) y cubrió ${f.fresh.length} elementos nuevos, a precio ${num(pr)} cada uno (anillo negro). Quedan ${n - f.order.length} sin cubrir, y el óptimo los cubre todos por como mucho ${num(opt.cost)}, así que algún conjunto cuesta como mucho ${num(opt.cost / (n - f.order.length))} por elemento: el siguiente precio no puede pasar de ahí. El voraz elige ${nextSet?.label} con ${num(f.ratio[f.next as number])}.`;
  })();

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Advance step by step. Each bar below is an element’s price and the dashed line is the bound used in the proof. Try “Bad instance” and increase $k$." : "Avanza paso a paso. Cada barra de abajo es el precio de un elemento y la línea discontinua es la cota que usa la demostración. Prueba «Instancia mala» y sube $k$."}
      controls={
        <>
          <Segmented<Preset>
            label={en ? "Instance" : "Instancia"}
            value={preset}
            onChange={(p) => load(p, k, p === 'azar' ? seed + 1 : seed)}
            options={[
              { value: 'sensores', label: en ? 'Sensors' : 'Sensores' },
              { value: 'costes', label: en ? 'With costs' : 'Con costes' },
              { value: 'mala', label: en ? 'Bad instance' : 'Instancia mala' },
              { value: 'azar', label: en ? 'Random' : 'Al azar' },
            ]}
          />
          {preset === 'mala' && <Slider label={en ? "Blocks $k$" : "Bloques $k$"} value={k} min={2} max={5} step={1} onChange={(v) => load('mala', v)} format={(v) => String(v)} />}
          {preset === 'azar' && <Button onClick={() => load('azar', k, seed + 1)}>{en ? 'Another instance' : 'Otra instancia'}</Button>}
          <Toggle label={en ? "Show optimum" : "Mostrar óptimo"} checked={showOpt} onChange={setShowOpt} color="var(--ink-2)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Greedy cost" : "Coste del voraz"} value={num(f.cost)} emphasis color={VIZ(1)} />
          <Readout label={en ? "Optimum" : "Óptimo"} value={num(opt.cost)} color={VIZ(3)} />
          <Readout label={en ? "Final ratio" : "Cociente final"} value={(last.cost / opt.cost).toFixed(2)} />
          <Readout label={en ? "$H_n$ for $n$ elements" : "$H_n$ con $n$ elementos"} value={`${Hn.toFixed(2)} (n = ${n})`} />
          <Readout label={en ? "Maximum price / bound" : "Mayor precio / cota"} value={f.prices.length ? maxRatio.toFixed(2) : '·'} color={maxRatio > 1 + 1e-9 ? VIZ(8) : undefined} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? "Universe of points and candidate sets, with greedy-selected sets colored" : "Universo de puntos y conjuntos candidatos, con los elegidos por el voraz coloreados"} style={{ display: 'block', maxWidth: '100%' }}>
          {shapes}
          {dots}
          {tags}
        </svg>
        <svg width={W} height={bh} role="img" aria-label={en ? "Price of each element in coverage order and OPT divided by remaining elements" : "Precio de cada elemento en el orden de cobertura y cota OPT dividido por los elementos restantes"} style={{ display: 'block', maxWidth: '100%', marginTop: 6 }}>
          <text x={ml} y={11} style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {en ? 'price of each element, in order of coverage' : 'precio de cada elemento, en el orden en que se cubre'}
          </text>
          <line x1={ml} x2={W - mr} y1={mt + ph} y2={mt + ph} stroke="var(--ink-3)" strokeWidth={1} />
          <line x1={ml} x2={ml} y1={mt} y2={mt + ph} stroke="var(--viz-grid)" strokeWidth={1} />
          <text x={ml - 5} y={mt + ph} textAnchor="end" dominantBaseline="central" style={{ font: '10px var(--font-sans)', fill: 'var(--ink-3)' }}>0</text>
          <text x={ml - 5} y={yv(opt.cost)} textAnchor="end" dominantBaseline="central" style={{ font: '10px var(--font-sans)', fill: 'var(--ink-3)' }}>{num(opt.cost)}</text>
          {bars}
          <polyline points={boundPts} fill="none" stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="5 3" />
          <text x={ml} y={bh - 6} style={{ font: '10px var(--font-sans)', fill: 'var(--ink-3)' }}>{en ? '1st' : '1.º'}</text>
          <text x={W - mr} y={bh - 6} textAnchor="end" style={{ font: '10px var(--font-sans)', fill: 'var(--ink-3)' }}>{en ? `covered element ${n}` : `${n}.º elemento cubierto`}</text>
        </svg>
        <Legend
          items={[
            { label: en ? 'chosen set (one color per step)' : 'conjunto elegido (un color por paso)', color: VIZ(1), kind: 'line' },
            { label: en ? 'next choice' : 'próxima elección', color: 'var(--ink)', kind: 'dash' },
            { label: en ? 'bound $\\mathrm{OPT}/(n - k + 1)$' : 'cota $\\mathrm{OPT}/(n - k + 1)$', color: 'var(--ink)', kind: 'dash' },
            { label: unit ? (en ? 'label: letter and 1 / new' : 'etiqueta: letra y 1 / nuevos') : (en ? 'label: letter and cost / new' : 'etiqueta: letra y coste / nuevos'), color: 'var(--ink-3)', kind: 'dot' },
          ]}
        />
        <div style={{ marginTop: '0.45rem' }}>
          <Player locale={locale} stepper={stepper} label={(q) => (q === 0 ? (en ? 'start' : 'inicio') : q === frames.length - 1 ? (en ? 'end' : 'fin') : `${en ? 'step' : 'paso'} ${q}`)} />
        </div>
        <div style={{ marginTop: '0.45rem', minHeight: '6.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain} />
        </div>
      </div>
    </Widget>
  );
}
