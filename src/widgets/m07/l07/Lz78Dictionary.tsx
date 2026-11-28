import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useNarrow, rng } from '@/widgets/kit';
import { h2, log2, lz78Parse, markovSeq, num, px } from './lib';

/*
  Interactivo 3 de m07-l07: «El diccionario de LZ78 crece».
  Pregunta: ¿cómo analiza LZ78 una secuencia, y por qué su tasa converge a la entropía pero tan despacio?
  Arriba, el análisis frase a frase de los primeros símbolos (cada frase es una frase anterior más un símbolo nuevo) con el árbol
  del diccionario (un trie) creciendo. Abajo, los bits por símbolo del código LZ78 formal frente a la tasa de entropía de la fuente,
  junto con el código aritmético que conoce el modelo verdadero y uno adaptativo (KT de orden 1) que aprende mientras comprime.
*/

type Source = 'markov' | 'periodic' | 'ejercicio';
const NL = 32768;
const EJERCICIO = [0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1]; // ABAABABAABAB
const LETTER = ['A', 'B'];
const COL = ['var(--viz-1)', 'var(--viz-2)'];

const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
const halo = { paintOrder: 'stroke' as const, stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' as const };

/** Posición horizontal (en unidades de hoja) y profundidad de cada nodo del trie con `count` nodos. */
function layoutTrie(child: [Int32Array, Int32Array], count: number) {
  const xs = new Float64Array(count + 1);
  const depth = new Int32Array(count + 1);
  let leaf = 0;
  const visit = (v: number, d: number): number => {
    depth[v] = d;
    const kids = [child[0][v], child[1][v]].filter((c) => c !== 0 && c <= count);
    if (!kids.length) {
      xs[v] = leaf++;
      return xs[v];
    }
    const pos = kids.map((c) => visit(c, d + 1));
    xs[v] = pos.reduce((a, b) => a + b, 0) / pos.length;
    return xs[v];
  };
  visit(0, 0);
  return { xs, depth, leaves: Math.max(leaf, 1) };
}

export default function Lz78Dictionary({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [source, setSource] = useState<Source>('markov');
  const [a, setA] = useState(0.9);
  const [seed, setSeed] = useState(4);
  const [e, setE] = useState(13);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const unif = useMemo(() => {
    const r = rng(seed * 6700417 + 5);
    return Array.from({ length: NL }, () => r.uniform());
  }, [seed]);

  const full = useMemo<Uint8Array>(() => {
    if (source === 'markov') return markovSeq(NL, a, unif);
    if (source === 'periodic') return Uint8Array.from({ length: NL }, (_, t) => (t % 3 === 2 ? 1 : 0));
    return Uint8Array.from(EJERCICIO);
  }, [source, a, unif]);

  const Lshow = source === 'ejercicio' ? 12 : 48;
  const head = useMemo(() => full.slice(0, Lshow), [full, Lshow]);
  const lzHead = useMemo(() => lz78Parse(head), [head]);
  const stepper = useStepper(lzHead.c + 1, { interval: 700, startAtEnd: true });
  const step = Math.min(stepper.step, lzHead.c);

  // frases de la cabecera (como cadenas de símbolos)
  const phrases = useMemo(() => {
    const out: number[][] = [];
    for (let i = 1; i <= lzHead.c; i++) {
      const s: number[] = [];
      for (let t = lzHead.end[i - 1]; t < lzHead.end[i]; t++) s.push(head[t]);
      out.push(s);
    }
    return out;
  }, [lzHead, head]);
  const tail = useMemo(() => Array.from(head.slice(lzHead.c ? lzHead.end[lzHead.c] : 0)), [head, lzHead]);

  const trie = useMemo(() => layoutTrie(lzHead.child, lzHead.c), [lzHead]);
  const maxDepth = Math.max(...Array.from(trie.depth));

  // curvas de bits por símbolo (solo si la fuente tiene longitud completa)
  const N = full.length;
  const curves = useMemo(() => {
    if (source === 'ejercicio') return null;
    const lz = lz78Parse(full);
    const cum = new Float64Array(lz.c + 1);
    for (let i = 1; i <= lz.c; i++) cum[i] = cum[i - 1] + (i > 1 ? Math.ceil(log2(i)) : 0) + 1;
    // modelos secuenciales
    const trueCost = new Float64Array(N + 1);
    const ktCost = new Float64Array(N + 1);
    const cnt = [
      [0, 0],
      [0, 0],
    ];
    const aa = source === 'markov' ? a : 1;
    // coste de los t primeros símbolos: el primero (sin contexto) vale 1 bit
    trueCost[1] = 1;
    ktCost[1] = 1;
    for (let t = 2; t <= N; t++) {
      const prev = full[t - 2];
      const cur = full[t - 1];
      const same = cur === prev;
      trueCost[t] = trueCost[t - 1] - (source === 'markov' ? log2(same ? aa : 1 - aa) : 0);
      const c = cnt[prev];
      ktCost[t] = ktCost[t - 1] - log2((c[cur] + 0.5) / (c[0] + c[1] + 1));
      c[cur] += 1;
    }
    // bits por símbolo del LZ78 tras la última frase completa con fin <= n
    const lzAt = (n: number) => {
      let lo = 0;
      let hi = lz.c;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (lz.end[mid] <= n) lo = mid;
        else hi = mid - 1;
      }
      return { i: lo, rate: lo ? cum[lo] / lz.end[lo] : 1, c: lo };
    };
    const pts: { n: number; lz: number; tr: number; kt: number }[] = [];
    const n0 = 64;
    for (let j = 0; j <= 120; j++) {
      const n = Math.round(n0 * (N / n0) ** (j / 120));
      pts.push({ n, lz: lzAt(n).rate, tr: trueCost[n] / n, kt: ktCost[n] / n });
    }
    return { lz, cum, lzAt, pts, trueCost, ktCost };
  }, [source, a, full, N]);

  const Hrate = source === 'markov' ? h2(a) : 0;
  const n = 2 ** e;
  const atN = curves ? curves.lzAt(n) : null;
  const lzRate = atN ? atN.rate : NaN;
  const ktRate = curves ? curves.ktCost[n] / n : NaN;
  const trRate = curves ? curves.trueCost[n] / n : NaN;
  const cLogc = atN && atN.c > 1 ? (atN.c * log2(atN.c)) / (curves ? curves.lz.end[atN.c] : 1) : NaN;

  // ---------- geometría: secuencia por frases ----------
  const sb = narrow ? 13 : 15;
  const pad = 8;
  const lineH = sb + 20;
  const groups: { idx: number; syms: number[]; pending: boolean }[] = [
    ...phrases.map((s, i) => ({ idx: i + 1, syms: s, pending: false })),
    ...(tail.length ? [{ idx: 0, syms: tail, pending: true }] : []),
  ];
  const layoutSeq = (() => {
    const out: { g: (typeof groups)[number]; x: number; line: number }[] = [];
    let x = pad;
    let line = 0;
    for (const g of groups) {
      const gw = g.syms.length * (sb + 2) - 2;
      if (x + gw > w - pad && x > pad) {
        line += 1;
        x = pad;
      }
      out.push({ g, x, line });
      x += gw + 9;
    }
    return { items: out, lines: line + 1 };
  })();
  const HS = layoutSeq.lines * lineH + 6;

  // ---------- geometría: trie ----------
  const rowT = 34;
  const HT = (maxDepth + 1) * rowT + 14;
  const TX = (x: number) => px(pad + 12 + (trie.leaves === 1 ? 0.5 * (w - 2 * pad - 24) : (x / (trie.leaves - 1)) * (w - 2 * pad - 24)));
  const TY = (d: number) => px(18 + d * rowT);

  // ---------- geometría: curvas ----------
  const ml = 40;
  const mr = 12;
  const mt = 10;
  const mb = 30;
  const HC = narrow ? 230 : 270;
  const XC = (nn: number) => px(ml + ((log2(nn) - log2(64)) / (log2(N) - log2(64))) * (w - ml - mr));
  let top = 1.2;
  if (curves) for (const p of curves.pts) top = Math.max(top, p.lz);
  top = Math.ceil(Math.min(top, 1.6) * 5) / 5;
  const YC = (v: number) => px(mt + (1 - Math.min(v, top) / top) * (HC - mt - mb));
  const pathC = (key: 'lz' | 'tr' | 'kt') => (curves ? curves.pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${XC(p.n)},${YC(p[key])}`).join('') : '');
  const yTickVals: number[] = [];
  for (let v = 0; v <= top + 1e-9; v += 0.2) yTickVals.push(Number(v.toFixed(1)));

  const reset = () => {
    setSource('markov');
    setA(0.9);
    setSeed(4);
    setE(13);
    stepper.setPlaying(false);
    stepper.setStep(10000);
  };

  const note = (() => {
    if (source === 'ejercicio') return { tone: 'info' as const, text: en ? 'The exercise string splits into 6 phrases: A, B, AA, BA, BAA, BAB. Each is a previous phrase plus one symbol; the encoder emits only (index, symbol) pairs.' : 'La cadena del ejercicio se parte en 6 frases: A, B, AA, BA, BAA, BAB. Cada una es una frase anterior más un símbolo, y eso es todo lo que el codificador emite: pares (índice, símbolo).' };
    if (source === 'periodic') return { tone: 'info' as const, text: en ? `The periodic source has entropy rate 0, but LZ78 still pays ${num(lzRate, 2)} bits per symbol at $n = ${n}$: phrases grow only as $\\sqrt{n}$ and each costs a pointer. Convergence is very slow.` : `La fuente periódica tiene tasa de entropía 0, pero LZ78 aún paga ${num(lzRate, 2)} bits por símbolo con $n = ${n}$: las frases crecen solo como $\\sqrt{n}$ y cada una cuesta un puntero. Converge, pero a paso de caracol.` };
    if (a < 0.53) return { tone: 'warn' as const, text: en ? `With $a \\approx 1/2$ the source is noise: entropy is 1 bit per symbol and LZ78 uses ${num(lzRate, 2)}. A universal compressor cannot gain without structure and pays for learning.` : `Con $a \\approx 1/2$ la fuente es ruido: la entropía es 1 bit por símbolo y LZ78 gasta ${num(lzRate, 2)}. Un compresor universal no puede ganar donde no hay estructura, y paga su aprendizaje.` };
    return { tone: 'info' as const, text: en ? `At $n = ${n}$, LZ78 uses ${num(lzRate, 2)} bits per symbol versus entropy ${num(Hrate, 3)}: ${num(lzRate - Hrate, 2)} extra. Order-1 KT assumes a Markov source and uses ${num(ktRate, 3)}, nearly entropy. LZ78 assumes nothing and therefore learns more slowly.` : `Con $n = ${n}$, LZ78 gasta ${num(lzRate, 2)} bits por símbolo frente a la entropía ${num(Hrate, 3)}: ${num(lzRate - Hrate, 2)} de sobra. El KT de orden 1, que supone que la fuente es de Markov, gasta ${num(ktRate, 3)}, prácticamente la entropía. LZ78 no supone nada, y por eso aprende más despacio.` };
  })();

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Step phrase by phrase with the player; then lower persistence $a$ toward $1/2$ (noise) or raise it (more structure), and compare curves.' : 'Avanza frase a frase con el reproductor; después baja la persistencia $a$ hacia $1/2$ (ruido) o súbela (más estructura) y compara las curvas.'}
      controls={
        <>
          <Segmented
            label={en ? 'Source' : 'Fuente'}
            value={source}
            onChange={(s) => {
              setSource(s);
              stepper.setPlaying(false);
              stepper.setStep(10000);
            }}
            options={[
              { value: 'markov', label: 'Markov' },
              { value: 'periodic', label: en ? 'Periodic' : 'Periódica' },
              { value: 'ejercicio', label: en ? 'Exercise' : 'Ejercicio' },
            ]}
          />
          <Slider label={en ? 'Persistence $a$' : 'Persistencia $a$'} value={a} min={0.5} max={0.99} step={0.01} onChange={setA} disabled={source !== 'markov'} format={(v) => num(v, 2)} />
          <Slider label={en ? 'Length $n = 2^e$' : 'Longitud $n = 2^e$'} value={e} min={7} max={15} step={1} onChange={setE} format={(v) => `2^${Math.round(v)} = ${2 ** Math.round(v)}`} disabled={source === 'ejercicio'} />
          <Button onClick={() => setSeed(seed + 1)} disabled={source !== 'markov'}>
            {en ? 'New sample' : 'Nueva muestra'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Phrases in first ${Lshow}` : `Frases de los ${Lshow} primeros`} value={String(lzHead.c)} />
          <Readout label={en ? 'Source entropy' : 'Entropía de la fuente'} value={source === 'ejercicio' ? (en ? 'n/a' : 'n/d') : num(Hrate, 3)} emphasis />
          <Readout label={`${en ? 'Phrases' : 'Frases'} $c(n)$, $n = ${source === 'ejercicio' ? '-' : n}$`} value={atN ? String(atN.c) : (en ? 'n/a' : 'n/d')} />
          <Readout label={en ? 'LZ78 (bits per symbol)' : 'LZ78 (bits por símbolo)'} value={atN ? num(lzRate, 3) : (en ? 'n/a' : 'n/d')} color="var(--viz-1)" emphasis />
          <Readout label="$c\log_2 c\,/\,n$" value={atN ? num(cLogc, 3) : (en ? 'n/a' : 'n/d')} />
          <Readout label={en ? 'True model (arithmetic)' : 'Modelo verdadero (aritmético)'} value={curves && source === 'markov' ? num(trRate, 3) : (en ? 'n/a' : 'n/d')} color="var(--viz-3)" />
          <Readout label={en ? 'Order-1 KT (learns)' : 'KT de orden 1 (aprende)'} value={curves ? num(ktRate, 3) : (en ? 'n/a' : 'n/d')} color="var(--viz-5)" />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <Player locale={locale} stepper={stepper} label={(s) => `${Math.min(s, lzHead.c)} / ${lzHead.c} ${en ? 'phrases' : 'frases'}`} />
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? 'Phrase parsing: each phrase is the longest known one plus a new symbol' : 'Análisis en frases: cada frase es la más larga ya conocida más un símbolo nuevo'} />
        </div>
        <svg width={w} height={HS} role="img" aria-label={en ? 'Sequence split into LZ78 phrases' : 'Secuencia dividida en frases de LZ78'} style={{ display: 'block', maxWidth: '100%' }}>
          {layoutSeq.items.map(({ g, x, line }) => {
            const y = line * lineH + 16;
            const shown = !g.pending && g.idx <= step;
            const current = !g.pending && g.idx === step;
            const gw = g.syms.length * (sb + 2) - 2;
            return (
              <g key={g.idx + (g.pending ? 'p' : '')}>
                {current && <rect x={x - 3} y={y - 15} width={gw + 6} height={sb + 19} rx={4} fill="var(--accent-soft)" />}
                {!g.pending && (
                  <text x={px(x + gw / 2)} y={y - 4} textAnchor="middle" style={{ ...txt, fontSize: 9.5, fill: shown ? 'var(--ink-2)' : 'var(--ink-3)', fontWeight: current ? 700 : 500 }}>
                    {g.idx}
                  </text>
                )}
                {g.syms.map((s, k) => (
                  <g key={k}>
                    <rect x={x + k * (sb + 2)} y={y} width={sb} height={sb} rx={2.5} fill={shown ? COL[s] : 'none'} opacity={shown ? (k === g.syms.length - 1 ? 1 : 0.55) : 1} stroke={shown ? COL[s] : 'var(--viz-axis)'} strokeWidth={1} strokeDasharray={shown ? undefined : '2 2'} />
                    <text x={px(x + k * (sb + 2) + sb / 2)} y={y + sb / 2} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, fontWeight: 700, fill: shown ? (k === g.syms.length - 1 ? 'var(--ink-inverse)' : 'var(--ink)') : 'var(--ink-3)' }}>
                      {LETTER[s]}
                    </text>
                  </g>
                ))}
              </g>
            );
          })}
        </svg>
        <div style={{ font: '500 0.76rem var(--font-mono)', color: 'var(--ink-2)', margin: '0.15rem 0.25rem 0.6rem', lineHeight: 1.5, overflowWrap: 'anywhere' }}>
          {step === 0 ? (en ? 'output: (empty)' : 'salida: (vacía)') : (en ? 'output: ' : 'salida: ') + Array.from({ length: step }, (_, i) => `(${lzHead.parent[i + 1]}, ${LETTER[lzHead.sym[i + 1]]})`).join(' ')}
        </div>

        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={en ? 'Dictionary as a tree: node $i$ is phrase $i$, and each edge shows its added symbol' : 'El diccionario como árbol: el nodo $i$ es la frase $i$, y la arista dice qué símbolo añade'} />
        </div>
        <svg width={w} height={HT} role="img" aria-label={en ? 'LZ78 dictionary tree' : 'Árbol del diccionario de LZ78'} style={{ display: 'block', maxWidth: '100%' }}>
          {Array.from({ length: step }, (_, k) => k + 1).map((i) => {
            const p = lzHead.parent[i];
            const s = lzHead.sym[i];
            const x1 = TX(trie.xs[p]);
            const y1 = TY(trie.depth[p]);
            const x2 = TX(trie.xs[i]);
            const y2 = TY(trie.depth[i]);
            return (
              <g key={i}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={COL[s]} strokeWidth={2.2} opacity={0.9} />
                <text x={px((x1 + x2) / 2 + (x2 >= x1 ? 6 : -6))} y={px((y1 + y2) / 2)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, fill: COL[s], ...halo }}>
                  {LETTER[s]}
                </text>
              </g>
            );
          })}
          <circle cx={TX(trie.xs[0])} cy={TY(0)} r={8} fill="var(--surface-2)" stroke="var(--viz-axis)" strokeWidth={1.5} />
          <text x={TX(trie.xs[0])} y={TY(0)} textAnchor="middle" dominantBaseline="central" style={{ ...txt, fontSize: 10, fill: 'var(--ink-2)', fontWeight: 700 }}>
            0
          </text>
          {Array.from({ length: step }, (_, k) => k + 1).map((i) => (
            <g key={i}>
              <circle cx={TX(trie.xs[i])} cy={TY(trie.depth[i])} r={8.5} fill={i === step ? 'var(--accent)' : 'var(--surface)'} stroke={i === step ? 'var(--accent-strong)' : 'var(--ink-2)'} strokeWidth={1.5} />
              <text x={TX(trie.xs[i])} y={TY(trie.depth[i])} textAnchor="middle" dominantBaseline="central" style={{ ...txt, fontSize: 9.5, fontWeight: 700, fill: i === step ? 'var(--on-accent)' : 'var(--ink)' }}>
                {i}
              </text>
            </g>
          ))}
        </svg>

        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.7rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? 'Bits per symbol versus $n$ (log scale): how long until entropy is reached?' : 'Bits por símbolo según $n$ (escala logarítmica): ¿cuánto tarda en llegar a la entropía?'} />
        </div>
        {curves ? (
          <svg width={w} height={HC} role="img" aria-label={en ? 'Bits per symbol for LZ78 and arithmetic codes versus length' : 'Bits por símbolo de LZ78 y de los códigos aritméticos en función de la longitud'} style={{ display: 'block', maxWidth: '100%' }}>
            {yTickVals.map((v) => (
              <g key={v}>
                <line x1={ml} x2={w - mr} y1={YC(v)} y2={YC(v)} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={ml - 6} y={YC(v)} textAnchor="end" dominantBaseline="middle" style={txt}>
                  {num(v, 1)}
                </text>
              </g>
            ))}
            {[7, 9, 11, 13, 15].map((k) => (
              <g key={k}>
                <line x1={XC(2 ** k)} x2={XC(2 ** k)} y1={mt} y2={HC - mb} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={XC(2 ** k)} y={HC - mb + 15} textAnchor="middle" style={txt}>
                  {`2^${k}`}
                </text>
              </g>
            ))}
            <text x={w - mr} y={HC - 4} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
              {en ? 'length n' : 'longitud n'}
            </text>
            <line x1={ml} x2={w - mr} y1={YC(Hrate)} y2={YC(Hrate)} stroke="var(--ink)" strokeWidth={2} strokeDasharray="7 5" />
            <text x={w - mr - 4} y={YC(Hrate) - 6} textAnchor="end" style={{ ...txt, fill: 'var(--ink)', fontWeight: 600, ...halo }}>
              {source === 'periodic' ? (en ? 'entropy 0' : 'entropía 0') : `${en ? 'entropy' : 'entropía'} ${num(Hrate, 3)}`}
            </text>
            {source === 'markov' && <path d={pathC('tr')} fill="none" stroke="var(--viz-3)" strokeWidth={2} opacity={0.9} strokeLinejoin="round" />}
            <path d={pathC('kt')} fill="none" stroke="var(--viz-5)" strokeWidth={2.2} strokeLinejoin="round" />
            <path d={pathC('lz')} fill="none" stroke="var(--viz-1)" strokeWidth={2.6} strokeLinejoin="round" />
            <line x1={XC(n)} x2={XC(n)} y1={mt} y2={HC - mb} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 3" />
            <circle cx={XC(n)} cy={YC(lzRate)} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            <circle cx={XC(n)} cy={YC(ktRate)} r={4} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </svg>
        ) : (
          <div style={{ font: '500 0.85rem var(--font-sans)', color: 'var(--ink-3)', padding: '1.2rem 0.5rem' }}>{en ? 'The exercise string has only 12 symbols: choose another source to see convergence.' : 'Con la cadena del ejercicio solo hay 12 símbolos: elige otra fuente para ver la convergencia.'}</div>
        )}
        <Legend
          items={[
            { label: en ? 'LZ78 (formal code)' : 'LZ78 (código formal)', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'order-1 KT' : 'KT de orden 1', color: 'var(--viz-5)', kind: 'line' },
            ...(source === 'markov' ? [{ label: en ? 'true model' : 'modelo verdadero', color: 'var(--viz-3)', kind: 'line' as const }] : []),
            { label: en ? 'entropy rate' : 'tasa de entropía', color: 'var(--ink)', kind: 'dash' as const },
          ]}
        />
      </div>
    </Widget>
  );
}
