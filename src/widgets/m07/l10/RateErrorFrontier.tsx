import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Polygon, Label, Slider, Segmented, Select, Button, Readout, Legend, Callout, RichText, rng, useNarrow, type Vec2 } from '@/widgets/kit';
import { PlotText, ballStats, capBSC, decodeProfile, evalProfile, h2, hammingCode, num, perrRandom, randomLinearCode, repetitionError, type LinCode } from './lib';

/*
  Interactivo 3 de m07-l10: la frontera de Shannon.
  Pregunta: ¿cuánto se acercan los códigos concretos al límite, y qué queda por ganar?
  Plano tasa R frente a probabilidad de error (escala logarítmica) en un BSC(ε). Todos los puntos son exactos, no
  simulados: repetición (fórmula binomial), Hamming (7,4) y (15,11) y códigos lineales aleatorios (15, k), estos con
  decodificación de máxima verosimilitud por líderes de coclase, enumerando los 2^15 patrones de error.
  Frontera: en error de bloque, la recta R = C (recíproco fuerte); en error de bit, la curva R = C / (1 − h2(p_b)),
  porque tolerar una fracción p_b de bits erróneos permite comprimir con pérdidas antes de codificar.
  La curva discontinua es el error medio del conjunto de códigos aleatorios de longitud 1000 (decodificador de bola).
*/

type Mode = 'bit' | 'block';
const Y_MIN = -7;
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const pow10 = (k: number) => (k === 0 ? '1' : `10${String(k).split('').map((c) => SUP[c]).join('')}`);
const RAND_K = [2, 3, 5, 7, 9, 11, 13];
const REP_N = [1, 3, 5, 7, 9, 11, 15, 21, 25];
const ENS_N = 1000;

interface Pt {
  id: string;
  label: string;
  family: 'rep' | 'ham' | 'rand';
  R: number;
  pb: number;
  pB: number;
  dmin?: number;
}

function sci(p: number): string {
  if (p >= 1e-3) return num(p, 4);
  if (p <= 0) return '0';
  let e = Math.floor(Math.log10(p));
  let m = p / 10 ** e;
  if (Number(m.toFixed(2)) >= 10) {
    m /= 10;
    e += 1;
  }
  return `${num(m, 2)} · ${pow10(e)}`;
}

export default function RateErrorFrontier({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [eps, setEps] = useState(0.1);
  const [mode, setMode] = useState<Mode>('bit');
  const [seed, setSeed] = useState(3);
  const [sel, setSel] = useState('ham7');

  const codes = useMemo(() => {
    const g = rng(seed);
    const list: { id: string; code: LinCode }[] = [
      { id: 'ham7', code: hammingCode(3) },
      { id: 'ham15', code: hammingCode(4) },
      ...RAND_K.map((k) => ({ id: `rand${k}`, code: randomLinearCode(15, k, g.uniform) })),
    ];
    return list.map(({ id, code }) => ({ id, code, prof: decodeProfile(code) }));
  }, [seed]);

  const C = capBSC(eps);

  const pts: Pt[] = useMemo(() => {
    const out: Pt[] = [];
    for (const N of REP_N) {
      const p = repetitionError(N, eps);
      out.push({ id: `rep${N}`, label: N === 1 ? (en ? 'uncoded' : 'sin codificar') : `${en ? 'repetition' : 'repetición'} ${N}`, family: 'rep', R: 1 / N, pb: p, pB: p, dmin: N });
    }
    for (const { id, code, prof } of codes) {
      out.push({
        id,
        label: id.startsWith('ham') ? code.name : `${en ? 'random' : 'aleatorio'} (15, ${code.k})`,
        family: id.startsWith('ham') ? 'ham' : 'rand',
        R: code.k / code.n,
        pb: evalProfile(prof.bitW, code.n, eps),
        pB: evalProfile(prof.blockW, code.n, eps),
        dmin: prof.dmin,
      });
    }
    return out;
  }, [codes, eps, en]);

  // conjunto aleatorio de longitud ENS_N: mejor holgura δ para cada R (cota superior del error de bloque y, por tanto, del de bit)
  const ensemble = useMemo(() => {
    const stats = Array.from({ length: 40 }, (_, i) => ballStats(ENS_N, eps, 0.0025 * (i + 1)));
    const curve: Vec2[] = [];
    for (let i = 1; i <= 140; i++) {
      const R = i / 140;
      let best = 1;
      for (const b of stats) best = Math.min(best, perrRandom(b, R));
      // solo el tramo dentro del gráfico (con un punto de entrada justo por debajo del borde inferior)
      if (best < 0.999 && best >= 10 ** (Y_MIN - 0.5)) curve.push([R, Math.log10(best)]);
    }
    return curve;
  }, [eps]);

  // frontera
  const frontier = useMemo(() => {
    if (mode === 'block') return { line: [[C, Y_MIN], [C, 0]] as Vec2[], poly: [[C, Y_MIN], [C, 0], [1, 0], [1, Y_MIN]] as Vec2[] };
    const line: Vec2[] = [];
    for (let i = 0; i <= 240; i++) {
      const y = Y_MIN + (i / 240) * (Math.log10(0.5) - Y_MIN);
      const p = 10 ** y;
      const R = C / (1 - h2(p));
      if (R > 1) {
        line.push([1, y]);
        break;
      }
      line.push([R, y]);
    }
    const top = line[line.length - 1];
    const poly: Vec2[] = [...line, [1, top[1]], [1, Y_MIN]];
    return { line, poly };
  }, [C, mode]);

  const val = (p: Pt) => (mode === 'bit' ? p.pb : p.pB);
  const yOf = (p: number) => Math.max(Y_MIN, Math.log10(Math.max(p, 1e-300)));
  const cur = pts.find((p) => p.id === sel) ?? pts[0];
  const curP = val(cur);
  const rMax = mode === 'bit' ? (curP >= 0.5 ? Infinity : C / (1 - h2(curP))) : C;

  const color = (f: Pt['family']) => (f === 'rep' ? 'var(--ink-2)' : f === 'ham' ? 'var(--viz-2)' : 'var(--viz-1)');

  const reset = () => {
    setEps(0.1);
    setMode('bit');
    setSeed(3);
    setSel('ham7');
  };

  const note =
    mode === 'bit'
      ? (en ? `Allowing fraction $p_b$ of erroneous bits, the boundary is $R = C / (1 - h_2(p_b))$, slightly right of $C$, for any length. At its $p_b$, this code uses ${num((100 * cur.R) / Math.min(rMax, 99), 0)}% of the rate Shannon permits.` : `Tolerando una fracción $p_b$ de bits erróneos, la frontera es $R = C / (1 - h_2(p_b))$, algo a la derecha de $C$, y vale para cualquier longitud. Con su $p_b$, este código usa el ${num((100 * cur.R) / Math.min(rMax, 99), 0)} % de la tasa que Shannon permite.`)
      : cur.R > C
        ? (en ? `Rate above $C$. A short code can exist here with moderate block error; making that error vanish by lengthening the block is impossible: by the strong converse, at this rate block error tends to 1 as $n \\to \\infty$.` : `Tasa por encima de $C$. Un código corto puede vivir aquí con un error de bloque moderado; lo imposible es llevarlo a cero alargando el bloque: por el recíproco fuerte, a esta tasa el error de bloque tiende a 1 cuando $n \\to \\infty$.`)
        : (en ? `For block error the boundary is $R = C$. This code transmits at ${num((100 * cur.R) / C, 0)}% of capacity; a longer code at the same rate could have arbitrarily small error.` : `En error de bloque la frontera es $R = C$. Este código transmite al ${num((100 * cur.R) / C, 0)} % de la capacidad; un código más largo de la misma tasa podría tener error tan pequeño como se quiera.`);

  const labelFor = (p: Pt) => {
    // en pantallas estrechas, solo las etiquetas que no se pisan con los puntos vecinos
    if (narrow && (p.id === 'ham15' || p.R === 1)) return '';
    if (p.family === 'ham') return p.id === 'ham7' ? 'H(7,4)' : 'H(15,11)';
    if (p.family === 'rep') return p.R === 1 ? (en ? 'uncoded' : 'sin cód.') : p.dmin && p.dmin <= 5 ? `R${p.dmin}` : '';
    return '';
  };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Change noise $\\varepsilon$ and error type. Select a code to see its distance from the boundary." : "Cambia el ruido $\\varepsilon$ y el tipo de error. Elige un código para ver cuánto le falta hasta la frontera."}
      controls={
        <>
          <Slider label={en ? "Channel noise, $\\varepsilon$" : "Ruido del canal, $\\varepsilon$"} value={eps} min={0.01} max={0.2} step={0.005} onChange={setEps} format={(v) => num(v, 3)} />
          <Segmented
            label={en ? "Error probability" : "Probabilidad de error"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'bit', label: en ? 'per bit' : 'por bit' },
              { value: 'block', label: en ? 'per block' : 'por bloque' },
            ]}
          />
          <Select label={en ? "Highlighted code" : "Código destacado"} value={sel} onChange={setSel} options={pts.map((p) => ({ value: p.id, label: `${p.label} · R = ${num(p.R, 3)}` }))} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Other random codes' : 'Otros códigos aleatorios'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Capacity $C$" : "Capacidad $C$"} value={`${num(C, 4)} bits`} emphasis />
          <Readout label={en ? "Rate $R = k/n$" : "Tasa $R = k/n$"} value={num(cur.R, 4)} color={color(cur.family)} />
          <Readout label={mode === 'bit' ? (en ? 'Bit error $p_b$' : 'Error por bit $p_b$') : (en ? 'Block error $P_e$' : 'Error por bloque $P_e$')} value={sci(curP)} emphasis color="var(--viz-5)" />
          <Readout label={en ? "Minimum distance $d$" : "Distancia mínima $d$"} value={String(cur.dmin ?? '')} />
          <Readout label="$R/C$" value={`${num((100 * cur.R) / C, 1)} %`} />
          {mode === 'bit' && <Readout label={en ? "Maximum rate at this $p_b$" : "Tasa máxima a este $p_b$"} value={Number.isFinite(rMax) && rMax < 99 ? num(rMax, 4) : '∞'} color="var(--viz-8)" />}
          <Callout tone={cur.R > (mode === 'bit' ? rMax : C) ? 'warn' : 'info'}>
            <RichText text={note} />
          </Callout>
        </>
      }
    >
      <Plot x={[0, 1.02]} y={[Y_MIN, 0.2]} equal={false} height={narrow ? 360 : 430} grid={false} ticks={false} axes={false} margin={{ left: 42, bottom: 36, top: 10, right: 12 }} ariaLabel={en ? "Rate versus error probability with Shannon boundary and concrete codes" : "Plano tasa frente a probabilidad de error con la frontera de Shannon y los códigos concretos"}>
        {[0, -1, -2, -3, -4, -5, -6, -7].map((k) => (
          <g key={k}>
            <Segment from={[0, k]} to={[1, k]} color="var(--viz-grid)" width={1} />
            <Label at={[0, k]} text={pow10(k)} offset={[-20, 0]} size={11} color="var(--viz-text)" />
          </g>
        ))}
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((r) => (
          <g key={r}>
            <Segment from={[r, Y_MIN]} to={[r, 0]} color="var(--viz-grid)" width={1} />
            <Label at={[r, Y_MIN]} text={num(r, 1)} offset={[r === 0 ? 6 : 0, 12]} size={11} color="var(--viz-text)" />
          </g>
        ))}
        <Label at={[0.5, Y_MIN]} text={en ? "rate R (bits per use)" : "tasa R (bits por uso)"} offset={[0, 27]} size={11.5} color="var(--ink-2)" />
        <Polygon points={frontier.poly} fill="var(--viz-8)" fillOpacity={0.09} />
        <Curve points={frontier.line} color="var(--viz-8)" width={2.2} />
        <Segment from={[C, Y_MIN]} to={[C, 0]} color="var(--ink)" width={1.3} dashed />
        <PlotText at={[C, 0]} anchor="end" offset={[-4, 8]} style={{ fill: 'var(--ink)' }}>
          C
        </PlotText>
        <PlotText at={[Math.min(0.9, C + 0.04), -6.45]} anchor="start" style={{ fill: 'var(--viz-8)', fontWeight: 600 }}>
          {en ? 'impossible' : 'imposible'}
        </PlotText>
        {mode === 'block' && (
          <PlotText at={[Math.min(0.9, C + 0.04), -6.45]} anchor="start" offset={[0, 13]} style={{ fill: 'var(--viz-8)', fontWeight: 500, fontSize: 10.5 }}>
            {en ? 'if n → ∞' : 'si n → ∞'}
          </PlotText>
        )}
        <PlotText at={[0.13, -6.45]} anchor="start" style={{ fill: 'var(--ink-2)', fontWeight: 600 }}>
          {en ? 'achievable' : 'alcanzable'}
        </PlotText>
        {ensemble.length > 1 && <Curve points={ensemble} color="var(--viz-7)" width={1.8} dashed />}
        {/* repetición unida con una línea tenue */}
        <Curve points={pts.filter((p) => p.family === 'rep').map((p) => [p.R, yOf(val(p))] as Vec2)} color="var(--ink-3)" width={1} opacity={0.6} />
        <PointMark at={[cur.R, yOf(curP)]} color="var(--viz-5)" r={10} hollow />
        {[...pts.filter((p) => p.family !== 'ham'), ...pts.filter((p) => p.family === 'ham')].map((p) => {
          const y = yOf(val(p));
          const clipped = val(p) < 10 ** Y_MIN;
          const left = p.R > 0.9 || p.family === 'ham';
          return (
            <g key={p.id}>
              {p.family === 'rand' ? (
                <PlotText at={[p.R, y]} offset={[0, 4]} style={{ fill: color(p.family), fontSize: 15, fontWeight: 700 }}>×</PlotText>
              ) : (
                <PointMark at={[p.R, y]} color={color(p.family)} r={5} hollow={p.family === 'rep'} />
              )}
              {clipped && <PlotText at={[p.R, y]} offset={[0, 15]} style={{ fill: color(p.family), fontSize: 11 }}>↓</PlotText>}
              {labelFor(p) && (
                <PlotText at={[p.R, y]} anchor={left ? 'end' : 'start'} offset={left ? [-11, -11] : [9, -11]} style={{ fill: color(p.family), fontSize: 10.5 }}>
                  {labelFor(p)}
                </PlotText>
              )}
            </g>
          );
        })}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'repetition (open circles; R₃ = 3 copies...)' : 'repetición (círculos vacíos; R₃ = 3 copias...)', color: 'var(--ink-2)', kind: 'dot' },
            { label: en ? 'Hamming (filled circles; ↓ below plot)' : 'Hamming (círculos llenos; ↓ bajo la gráfica)', color: 'var(--viz-2)', kind: 'dot' },
            { label: en ? 'random linear (15, k), ML decoding (×)' : 'lineales aleatorios (15, k), decodificación ML (×)', color: 'var(--viz-1)', kind: 'dot' },
            { label: `${en ? 'random ensemble' : 'conjunto aleatorio'}, n = ${ENS_N}`, color: 'var(--viz-7)', kind: 'dash' },
            { label: mode === 'bit' ? (en ? 'boundary $R = C/(1 - h_2(p_b))$' : 'frontera $R = C/(1 - h_2(p_b))$') : (en ? 'boundary $R = C$' : 'frontera $R = C$'), color: 'var(--viz-8)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
