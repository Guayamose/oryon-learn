import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, LineChart, useNarrow, num, rng } from '@/widgets/kit';
import { makeSequence, runAccesses, PHASE, type Pattern } from './lib';

/*
  Interactivo 3 de m08-l09: el splay tree aprende tus accesos.
  Misma secuencia de m accesos sobre las claves 1..n para tres árboles: un splay tree (que parte perfectamente equilibrado),
  un rojinegro (inclinado a la izquierda, construido insertando las claves en orden aleatorio y fijo después) y el BST
  estático óptimo para las frecuencias de TODA la secuencia (Knuth, calculado offline). Coste = nodos recorridos.
  La gráfica muestra la media móvil del coste por acceso; las lecturas, las medias globales y dos referencias:
  la entropía de las frecuencias y la media de log₂(t + 1) del teorema del conjunto de trabajo.
*/

const M = 4000;
const WIN = 100;
// Curva de recuperación tras cada cambio de conjunto de trabajo: los primeros K accesos de cada fase (salvo la primera),
// promediados sobre todas las fases y agrupados de BIN en BIN para quitar ruido.
const K = 60;
const BIN = 3;
const CHANGES = Math.floor((M - 1) / PHASE);

/** Coste medio del acceso según su posición dentro de la fase, para los accesos que siguen a un cambio de conjunto. */
function recovery(c: number[]): [number, number][] {
  const pts: [number, number][] = [];
  for (let b = 0; b < K; b += BIN) {
    let s = 0;
    let q = 0;
    for (let t = PHASE; t < M; t += PHASE) {
      for (let j = b; j < b + BIN && t + j < M; j++) {
        s += c[t + j] - c[t + j - 1];
        q++;
      }
    }
    pts.push([b + (BIN + 1) / 2, Math.round((s / Math.max(1, q)) * 100) / 100]);
  }
  return pts;
}

export default function SplayWorkingSet({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [pattern, setPattern] = useState<Pattern>('trabajo');
  const [zipfS, setZipfS] = useState(1.2);
  const [ws, setWs] = useState(8);
  const [n, setN] = useState(255);
  const [seed, setSeed] = useState(1);
  const narrow = useNarrow();

  const param = pattern === 'zipf' ? zipfS : ws;
  const run = useMemo(() => {
    const seq = makeSequence(pattern, n, M, param, rng(1000 + seed).uniform);
    return runAccesses(seq, n, rng(77).uniform);
  }, [pattern, n, param, seed]);

  const avg = (c: number[]) => c[M - 1] / M;
  const moving = (c: number[]) => {
    const pts: [number, number][] = [];
    for (let t = WIN; t <= M; t += 25) pts.push([t, (c[t - 1] - (t - WIN > 0 ? c[t - WIN - 1] : 0)) / WIN]);
    return pts;
  };
  const sA = avg(run.splay);
  const rA = avg(run.rb);
  const oA = avg(run.opt);
  const yMax = Math.ceil(Math.max(...moving(run.splay).map((p) => p[1]), ...moving(run.rb).map((p) => p[1]), ...moving(run.opt).map((p) => p[1])) + 1);

  const rec = useMemo(() => ({ splay: recovery(run.splay), rb: recovery(run.rb), opt: recovery(run.opt) }), [run]);
  const yRec = Math.ceil(Math.max(...rec.splay.map((p) => p[1]), ...rec.rb.map((p) => p[1]), ...rec.opt.map((p) => p[1])) + 1);

  const best = Math.min(sA, rA, oA);
  const verdict =
    sA === best
      ? en ? `Splay wins: ${num(sA, 2)} nodes per access versus ${num(oA, 2)} for the best static tree, which knows the entire sequence in advance.` : `El splay gana: ${num(sA, 2)} nodos por acceso frente a ${num(oA, 2)} del mejor árbol estático, que conoce la secuencia entera de antemano.`
      : oA === best
        ? en ? `The optimal static tree wins (${num(oA, 2)}), but splay (${num(sA, 2)}) stays within a factor of ${num(sA / oA, 2)} without knowing the frequencies.` : `El óptimo estático gana (${num(oA, 2)}), pero el splay (${num(sA, 2)}) queda a un factor ${num(sA / oA, 2)} sin saber nada de las frecuencias.`
        : en ? `The red-black tree wins (${num(rA, 2)}): with unstructured accesses, splay pays its constant-factor cost (${num(sA, 2)}).` : `El rojinegro gana (${num(rA, 2)}): con accesos sin estructura, el splay paga su constante (${num(sA, 2)}).`;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setPattern('trabajo');
        setZipfS(1.2);
        setWs(8);
        setN(255);
        setSeed(1);
      }}
      hint={en ? "Try the four patterns. With locality, the active keys change every 300 accesses: the chart below shows how long splay takes to regain its low cost after each change. Increase the working-set size and see its advantage diminish." : "Prueba los cuatro patrones. Con localidad, cada 300 accesos cambian las claves activas: la gráfica de abajo muestra cuánto tarda el splay en volver a su coste bajo tras cada cambio. Sube el tamaño del conjunto de trabajo y mira cómo se pierde la ventaja."}
      controls={
        <>
          <Segmented
            label={en ? "Access pattern" : "Patrón de accesos"}
            value={pattern}
            options={[
              { value: 'uniforme', label: en ? 'Uniform' : 'Uniforme' },
              { value: 'zipf', label: 'Zipf' },
              { value: 'secuencial', label: en ? 'Sequential' : 'Secuencial' },
              { value: 'trabajo', label: en ? 'Locality' : 'Localidad' },
            ]}
            onChange={(v) => setPattern(v as Pattern)}
          />
          {pattern === 'zipf' && <Slider label={en ? "Zipf exponent $s$" : "Exponente de Zipf $s$"} value={zipfS} min={0.5} max={2} step={0.05} onChange={setZipfS} format={(v) => num(v, 2)} color="var(--viz-2)" />}
          {pattern === 'trabajo' && <Slider label={en ? "Working-set size" : "Tamaño del conjunto de trabajo"} value={ws} min={2} max={64} step={1} onChange={setWs} format={(v) => String(v)} color="var(--viz-2)" />}
          <Segmented
            label={en ? "Number of keys $n$" : "Número de claves $n$"}
            value={String(n)}
            options={[
              { value: '127', label: '127' },
              { value: '255', label: '255' },
              { value: '511', label: '511' },
            ]}
            onChange={(v) => setN(Number(v))}
          />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sequence' : 'Otra secuencia'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Splay (nodes per access)" : "Splay (nodos por acceso)"} value={num(sA, 2)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Red-black" : "Rojinegro"} value={num(rA, 2)} color="var(--viz-2)" />
          <Readout label={en ? "Optimal static (offline)" : "Estático óptimo (offline)"} value={num(oA, 2)} color="var(--viz-3)" />
          <Readout label={en ? "Frequency entropy $H$" : "Entropía de las frecuencias $H$"} value={`${num(run.entropy, 2)} bits`} />
          <Readout label={en ? "Mean of $\\log_2(t+1)$" : "Media de $\\log_2(t+1)$"} value={num(run.wsBound, 2)} />
          <Readout label="$\log_2 n$" value={num(Math.log2(n), 2)} />
          <Callout tone={sA === best ? 'good' : 'info'}>
            <RichText text={verdict} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>
          {narrow ? (en ? `Cost per access (${WIN}-access moving average)` : `Coste por acceso (media móvil de ${WIN})`) : (en ? `Nodes visited per access, ${WIN}-access moving average (${M} accesses, n = ${n})` : `Nodos recorridos por acceso, media móvil de ${WIN} accesos (${M} accesos, n = ${n})`)}
        </div>
        <LineChart
          height={narrow ? 240 : 300}
          x={{ label: en ? 'access' : 'acceso', domain: [WIN, M] }}
          y={{ label: en ? 'nodes per access' : 'nodos por acceso', domain: [0, yMax] }}
          series={[
            { name: 'splay', points: moving(run.splay), color: 'var(--viz-1)' },
            { name: en ? 'red-black' : 'rojinegro', points: moving(run.rb), color: 'var(--viz-2)' },
            { name: en ? 'optimal static (offline)' : 'estático óptimo (offline)', points: moving(run.opt), color: 'var(--viz-3)' },
          ]}
        />
        <div style={{ marginTop: '0.35rem', font: '0.8rem/1.4 var(--font-sans)', color: 'var(--ink-3)' }}>
          {en ? `Red-black height: ${run.rbHeight}. Optimal static height: ${run.optHeight}. Splay starts from a perfectly balanced tree.` : `Altura del rojinegro: ${run.rbHeight}. Altura del estático óptimo: ${run.optHeight}. El splay parte de un árbol perfectamente equilibrado.`}
        </div>
        {pattern === 'trabajo' && (
          <div style={{ marginTop: '0.9rem', minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>
              {narrow
                ? (en ? `After each working-set change (mean of ${CHANGES})` : `Tras cada cambio de conjunto (media de ${CHANGES})`)
                : (en ? `Cost per access after each working-set change (mean of ${CHANGES} changes, in groups of ${BIN} accesses)` : `Coste por acceso tras cada cambio de conjunto de trabajo (media de los ${CHANGES} cambios, de ${BIN} en ${BIN} accesos)`)}
            </div>
            <LineChart
              height={narrow ? 200 : 220}
              x={{ label: en ? 'accesses since change' : 'accesos desde el cambio', domain: [0, K] }}
              y={{ label: en ? 'nodes per access' : 'nodos por acceso', domain: [0, yRec] }}
              series={[
                { name: 'splay', points: rec.splay, color: 'var(--viz-1)' },
                { name: en ? 'red-black' : 'rojinegro', points: rec.rb, color: 'var(--viz-2)' },
                { name: en ? 'optimal static (offline)' : 'estático óptimo (offline)', points: rec.opt, color: 'var(--viz-3)' },
              ]}
            />
          </div>
        )}
      </div>
    </Widget>
  );
}
