import { useEffect, useMemo, useState } from 'react';
import { Widget, Readout, Callout, RichText, Legend, Player, useStepper, useWidth } from '@/widgets/kit';
import { BoardSVG } from './Board';
import { fx, pc, wilson, r2, type GenRow } from './lib';
import { RUN, GENS, LADDER, ELO } from './runData';

/*
  Interactivo 1 de p12-l06: panel de entrenamiento.
  Pregunta: ¿qué dice cada señal de la dinámica y cuáles miden de verdad la fuerza del agente?
  El lector elige una señal en las miniaturas, recorre las generaciones (clic en la curva o deslizador) y
  reproduce jugada a jugada una partida de autojuego de cada fase (jugada después con el punto de control
  g − 1 y los mismos ajustes). Todos los datos proceden de la
  ejecución corta de verificación del laboratorio (preset «corta»), exportados a runData.ts; no son los del
  entrenamiento completo.
*/

type Key = 'acierto' | 'elo' | 'politica' | 'valor' | 'entropia' | 'longitud' | 'resultados' | 'kl';

interface S {
  name: string;
  /** etiqueta corta en texto plano para las lecturas */
  label?: string;
  color: string;
  pts: [number, number][];
  dashed?: boolean;
  band?: [number, number, number][];
  dots?: boolean;
}

const VALN = RUN.valN;
const LAST = GENS[GENS.length - 1].g;
const pick = (f: (r: GenRow) => number | null): [number, number][] =>
  GENS.flatMap((r) => {
    const v = f(r);
    return v === null || v === undefined || !Number.isFinite(v) ? [] : [[r.g, v] as [number, number]];
  });

/* Elo encadenado: se suman las diferencias logísticas de cada generación evaluada contra la anterior. */
const CHAIN: [number, number][] = (() => {
  const out: [number, number][] = [];
  let acc = ELO[0].elo;
  out.push([ELO[0].g, acc]);
  for (const e of ELO.slice(1)) {
    if (e.prevScore === null) continue;
    const s = Math.min(Math.max(e.prevScore, 0.5 / 98), 1 - 0.5 / 98);
    acc += 400 * Math.log10(s / (1 - s));
    out.push([e.g, acc]);
  }
  return out;
})();

const SIGNALS: Record<Key, { title: string; short: string; unit: string; series: S[]; domain?: [number, number]; refs?: { y: number; label: string }[]; fmt: (v: number) => string; text: string }> = {
  acierto: {
    title: 'Acierto frente al solucionador (validación)',
    short: 'Acierto',
    unit: '%',
    series: [
      { name: `Red + ${RUN.valSims} simulaciones`, color: 'var(--viz-1)', pts: pick((r) => r.vs), band: GENS.map((r) => { const [a, b] = wilson(Math.round(r.vs * VALN), VALN); return [r.g, a, b]; }), dots: true },
      { name: 'Red sola', color: 'var(--viz-2)', pts: pick((r) => r.vn), band: GENS.map((r) => { const [a, b] = wilson(Math.round(r.vn * VALN), VALN); return [r.g, a, b]; }), dots: true },
    ],
    refs: [{ y: RUN.randomVal, label: 'columna al azar' }],
    domain: [0.5, 1],
    fmt: (v) => pc(v, 1),
    text: `Fracción de las ${VALN} posiciones de validación en las que la jugada elegida conserva el valor teórico. Es la única curva que mide calidad absoluta. Las bandas son intervalos de Wilson al 95 %; dos generaciones cuyas bandas se solapan no están necesariamente ordenadas.`,
  },
  elo: {
    title: 'Elo frente a rivales fijos',
    short: 'Elo',
    unit: 'Elo',
    series: [
      { name: 'Elo frente a la escalera fija (IC 95 %)', label: 'Elo fijo', color: 'var(--viz-1)', pts: ELO.map((e) => [e.g, e.elo]), band: ELO.map((e) => [e.g, e.lo, e.hi]), dots: true },
      { name: 'Elo encadenado contra la generación anterior', label: 'Elo encadenado', color: 'var(--viz-5)', pts: CHAIN, dashed: true, dots: true },
    ],
    refs: LADDER.map((l) => ({ y: l.elo, label: l.name })),
    fmt: (v) => fx(v, 0),
    text: 'Las líneas horizontales son los rivales fijos, con su Elo calculado una vez en un torneo entre ellos. El Elo encadenado suma las diferencias de cada generación frente a la anterior: no tiene ancla fija y acumula el ruido y la intransitividad de cada eslabón.',
  },
  politica: {
    title: 'Pérdida de política y su cota inferior',
    short: 'Pérdida de política',
    unit: 'nats',
    series: [
      { name: 'Entropía cruzada $H(\\pi, p_\\theta)$', label: 'Entropía cruzada', color: 'var(--viz-1)', pts: pick((r) => r.pl), dots: true },
      { name: 'Entropía de los objetivos $H(\\pi)$', label: 'Suelo H(π)', color: 'var(--ink-2)', pts: pick((r) => r.te), dashed: true },
    ],
    fmt: (v) => fx(v, 3),
    text: 'La entropía cruzada nunca baja de la entropía de sus objetivos: el hueco entre las dos curvas es $\\KL(\\pi \\,\\|\\, p_\\theta)$, lo único que la red puede reducir. Si la búsqueda concentra más las visitas, la cota baja y la pérdida baja con ella sin que la red haya aprendido nada nuevo.',
  },
  valor: {
    title: 'Pérdida de valor frente al predictor constante',
    short: 'Pérdida de valor',
    unit: '',
    series: [
      { name: 'Error cuadrático medio de $v_\\theta$', label: 'Error cuadrático de la red', color: 'var(--viz-1)', pts: pick((r) => r.vl), dots: true },
      { name: '$\\Var(z)$: predecir siempre la media', label: 'Var(z), techo', color: 'var(--ink-2)', pts: pick((r) => r.zv), dashed: true },
    ],
    fmt: (v) => fx(v, 3),
    text: 'Un predictor que ignora el tablero y devuelve la media de $z$ obtiene exactamente $\\Var(z)$. La distancia entre las curvas es la parte de la varianza de los resultados que la red explica; si la pérdida se pega a la discontinua, la cabeza de valor no está aprendiendo (o $z$ tiene el signo cambiado).',
  },
  entropia: {
    title: 'Entropía normalizada de la política',
    short: 'Entropía',
    unit: '',
    series: [
      { name: 'Red en los lotes de entrenamiento', color: 'var(--viz-1)', pts: pick((r) => r.en), dots: true },
      { name: 'Prior en la raíz durante el autojuego', color: 'var(--viz-3)', pts: pick((r) => r.ep) },
      { name: 'Visitas en la raíz (objetivo)', color: 'var(--viz-2)', pts: pick((r) => r.ev) },
    ],
    domain: [0, 1],
    fmt: (v) => fx(v, 3),
    text: 'Entropía dividida por $\\log$ del número de jugadas legales: 1 es uniforme y 0 una sola jugada. Debe bajar de forma gradual. Un desplome hacia 0 en las primeras generaciones, con la longitud de las partidas congelada, es la firma de un colapso de la exploración.',
  },
  longitud: {
    title: 'Longitud media de las partidas de autojuego',
    short: 'Longitud',
    unit: 'jugadas',
    series: [{ name: 'Jugadas por partida', color: 'var(--viz-1)', pts: pick((r) => r.len), dots: true }],
    domain: [0, 42],
    refs: [{ y: 42, label: 'tablero lleno' }],
    fmt: (v) => fx(v, 1),
    text: 'Con pesos aleatorios las partidas acaban pronto porque nadie bloquea. Al aprender a defender se alargan. Un acortamiento brusco suele indicar que un color ha dejado de defenderse, a menudo por un error de perspectiva en el signo de $z$ o del valor propagado.',
  },
  resultados: {
    title: 'Resultados del autojuego',
    short: 'Resultados',
    unit: '%',
    series: [
      { name: 'Gana el primero', color: 'var(--viz-1)', pts: pick((r) => r.fw), dots: true },
      { name: 'Gana el segundo', color: 'var(--viz-2)', pts: pick((r) => r.sw) },
      { name: 'Tablas', color: 'var(--viz-4)', pts: pick((r) => r.dr) },
    ],
    domain: [0, 1],
    fmt: (v) => pc(v, 1),
    text: 'Con perfección por ambos lados gana el primero, pero el autojuego empieza con temperatura 1 durante las primeras jugadas y esas aperturas aleatorias no son todas ganadoras para él. La señal útil es la tendencia y la coherencia con lo demás, no un valor objetivo.',
  },
  kl: {
    title: 'Cambio de política entre generaciones',
    short: 'KL entre generaciones',
    unit: 'nats',
    series: [{ name: '$\\KL(p_{k-1} \\,\\|\\, p_k)$ en validación', label: 'KL con la anterior', color: 'var(--viz-1)', pts: pick((r) => r.kl), dots: true }],
    fmt: (v) => fx(v, 3),
    text: 'Cuánto cambia la política de la red de una generación a la siguiente en posiciones fijas. Debe decrecer a medida que el entrenamiento se asienta; picos aislados señalan pasos de aprendizaje demasiado grandes o un búfer que cambia de golpe.',
  },
};

const KEYS = Object.keys(SIGNALS) as Key[];

function extent(series: S[], refs: { y: number }[] = []): [number, number] {
  const ys = [...series.flatMap((s) => [...s.pts.map((p) => p[1]), ...(s.band ?? []).flatMap((b) => [b[1], b[2]])]), ...refs.map((r) => r.y)];
  let lo = Math.min(...ys);
  let hi = Math.max(...ys);
  if (hi - lo < 1e-9) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.08;
  return [lo - pad, hi + pad];
}

/** Marcas «redondas» (1, 2 o 5 por una potencia de 10) que cubren [lo, hi]; devuelve también el dominio ampliado. */
function niceTicks(lo: number, hi: number, n = 5): { ticks: number[]; lo: number; hi: number; dec: number } {
  const raw = (hi - lo) / Math.max(1, n - 1);
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw) ?? 10 * p;
  const a = Math.floor(lo / step + 1e-9) * step;
  const b = Math.ceil(hi / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let t = a; t <= b + step * 1e-6; t += step) ticks.push(Math.round(t / step) * step);
  const dec = Math.max(0, -Math.floor(Math.log10(step) + 1e-9) + (step / p === 2.5 ? 1 : 0));
  return { ticks, lo: a, hi: b, dec };
}

function Spark({ s, sel }: { s: S[]; sel: boolean }) {
  const w = 120;
  const h = 34;
  const [lo, hi] = extent(s.slice(0, 1));
  const pts = s[0].pts;
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${r2((x / LAST) * (w - 4) + 2)},${r2(h - 3 - ((y - lo) / (hi - lo)) * (h - 6))}`).join('');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" aria-hidden="true" style={{ display: 'block' }}>
      <path d={d} fill="none" stroke={sel ? 'var(--accent)' : 'var(--ink-3)'} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Chart({ k, gen, onPick }: { k: Key; gen: number; onPick: (g: number) => void }) {
  const sig = SIGNALS[k];
  const [ref, width] = useWidth<HTMLDivElement>(560, 260);
  const H = 250;
  const m = { l: 50, r: 12, t: 12, b: 30 };
  const [lo0, hi0] = sig.domain ?? extent(sig.series, sig.refs);
  const nice = niceTicks(lo0, hi0, 6);
  const [lo, hi] = [lo0, hi0];
  const ticks = nice.ticks.filter((t) => t >= lo - 1e-9 && t <= hi + 1e-9);
  const tickLabel = (t: number) => (sig.unit === '%' ? pc(t, Math.max(0, nice.dec - 2)) : fx(t, nice.dec));
  const xs = (x: number) => r2(m.l + (x / LAST) * (width - m.l - m.r));
  const ys = (y: number) => r2(m.t + (1 - (y - lo) / (hi - lo)) * (H - m.t - m.b));
  const xticks = Array.from({ length: LAST + 1 }, (_, i) => i).filter((g) => g % (width < 420 ? 5 : 2) === 0);
  const line = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${xs(x)},${ys(Math.min(hi, Math.max(lo, y)))}`).join('');
  const area = (b: [number, number, number][]) =>
    b.length ? `${b.map(([x, , u], i) => `${i ? 'L' : 'M'}${xs(x)},${ys(Math.min(hi, u))}`).join('')}${[...b].reverse().map(([x, l]) => `L${xs(x)},${ys(Math.max(lo, l))}`).join('')}Z` : '';
  const pickAt = (px: number) => onPick(Math.max(0, Math.min(LAST, Math.round(((px - m.l) / (width - m.l - m.r)) * LAST))));
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <svg
        viewBox={`0 0 ${width} ${H}`}
        width={width}
        height={H}
        style={{ display: 'block', width: '100%', height: 'auto', touchAction: 'pan-y', cursor: 'pointer' }}
        role="img"
        aria-label={`${sig.title} por generación`}
        onPointerDown={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          pickAt(((e.clientX - r.left) * width) / r.width);
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={width - m.r} y1={ys(t)} y2={ys(t)} stroke="var(--viz-grid)" />
            <text x={m.l - 6} y={ys(t) + 4} textAnchor="end" fontSize={11} fill="var(--viz-text)">
              {tickLabel(t)}
            </text>
          </g>
        ))}
        {xticks.map((g) => (
          <text key={g} x={xs(g)} y={H - 10} textAnchor="middle" fontSize={11} fill="var(--viz-text)">
            {g}
          </text>
        ))}
        <line x1={m.l} x2={width - m.r} y1={H - m.b} y2={H - m.b} stroke="var(--viz-axis)" />
        {(sig.refs ?? []).filter((rf) => rf.y >= lo && rf.y <= hi).map((rf) => (
          <g key={rf.label}>
            <line x1={m.l} x2={width - m.r} y1={ys(rf.y)} y2={ys(rf.y)} stroke="var(--ink-3)" strokeDasharray="2 4" />
            <text x={width - m.r - 2} y={ys(rf.y) - 4} textAnchor="end" fontSize={10.5} fill="var(--ink-2)">
              {rf.label}
            </text>
          </g>
        ))}
        {sig.series.map((s) => s.band && <path key={`b${s.name}`} d={area(s.band)} fill={s.color} opacity={0.13} />)}
        {sig.series.map((s) => (
          <path key={s.name} d={line(s.pts)} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? '6 4' : undefined} strokeLinejoin="round" />
        ))}
        {sig.series.map((s) =>
          s.dots ? s.pts.map(([x, y]) => <circle key={`${s.name}${x}`} cx={xs(x)} cy={ys(Math.min(hi, Math.max(lo, y)))} r={x === gen ? 5 : 2.6} fill={s.color} stroke="var(--viz-surface)" strokeWidth={x === gen ? 2 : 0} />) : null,
        )}
        <line x1={xs(gen)} x2={xs(gen)} y1={m.t} y2={H - m.b} stroke="var(--ink)" strokeWidth={1} opacity={0.5} />
      </svg>
      <div style={{ textAlign: 'center', fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginTop: 2 }}>generación</div>
    </div>
  );
}

const RESULT = (r: number | null) => (r === 1 ? 'gana el primer jugador (azul)' : r === -1 ? 'gana el segundo jugador (naranja)' : r === 0 ? 'tablas' : '');

export default function TrainingDashboard() {
  const [k, setK] = useState<Key>('acierto');
  const [gen, setGen] = useState(LAST);
  const row = GENS.find((r) => r.g === gen) ?? GENS[GENS.length - 1];
  const gameRow = row.game ? row : GENS.find((r) => r.g === Math.max(1, gen))!;
  const moves = gameRow.game ?? [];
  const stepper = useStepper(moves.length + 1, { interval: 450, startAtEnd: true });
  const { setStep, setPlaying } = stepper;
  // Al cambiar de generación se muestra la partida nueva terminada.
  useEffect(() => {
    setPlaying(false);
    setStep(moves.length);
  }, [gameRow.g, moves.length, setStep, setPlaying]);
  const sig = SIGNALS[k];
  const elo = ELO.find((e) => e.g === gen);
  const values = useMemo(
    () =>
      sig.series.map((s) => {
        const p = s.pts.find((q) => q[0] === gen);
        return { name: s.label ?? s.name, color: s.color, v: p ? p[1] : null };
      }),
    [sig, gen],
  );
  const first = sig.series[0].pts[0];
  const last = sig.series[0].pts[sig.series[0].pts.length - 1];
  const narrowGrid = 'repeat(auto-fit, minmax(min(100%, 132px), 1fr))';

  return (
    <Widget
      layout="bottom"
      ariaLabel="Panel de entrenamiento por generación"
      onReset={() => {
        setK('acierto');
        setGen(LAST);
        stepper.setStep(moves.length);
      }}
      hint="Elige una señal en las miniaturas y pulsa sobre la curva para cambiar de generación. Junto a la curva, una partida de autojuego de esa fase, jugada a jugada."
      readouts={
        <>
          <Readout label="Generación" value={String(gen)} emphasis />
          {values.map((v) => (
            <Readout key={v.name} label={v.name.replace(/\$[^$]*\$/g, '').replace(/\s+/g, ' ').trim() || sig.short} value={v.v === null ? 'sin dato' : `${sig.fmt(v.v)}${sig.unit && sig.unit !== '%' ? ` ${sig.unit}` : ''}`} color={v.color} />
          ))}
          {k === 'politica' && row.pl !== null && row.te !== null && <Readout label="Hueco KL" value={`${fx(row.pl - row.te, 3)} nats`} />}
          {k === 'valor' && row.vl !== null && row.zv !== null && <Readout label="Varianza explicada" value={pc(1 - row.vl / row.zv, 0)} />}
          {k === 'elo' && elo &&<Readout label="Intervalo bootstrap al 95 %" value={`${fx(elo.lo, 0)} a ${fx(elo.hi, 0)}`} />}
          {k === 'elo' && elo?.prevScore !== null && elo?.prevScore !== undefined && <Readout label={`Puntuación contra la generación ${elo.prev}`} value={pc(elo.prevScore, 1)} />}
          {row.pos !== null && <Readout label="Posiciones nuevas en el búfer" value={row.pos.toLocaleString('es-ES')} />}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrowGrid, gap: 6, marginBottom: 12 }} role="tablist" aria-label="Señales">
        {KEYS.map((key) => {
          const s = SIGNALS[key];
          const on = key === k;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setK(key)}
              style={{
                minWidth: 0,
                textAlign: 'left',
                padding: '6px 8px 4px',
                borderRadius: 'var(--r-md)',
                border: `1px solid ${on ? 'var(--accent)' : 'var(--line)'}`,
                background: on ? 'var(--accent-softer)' : 'var(--surface)',
                color: 'var(--ink)',
                cursor: 'pointer',
                font: '600 0.74rem var(--font-sans)',
              }}
            >
              {s.short}
              <Spark s={s.series} sel={on} />
            </button>
          );
        })}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '1rem 1.25rem', alignItems: 'start' }}>
        <section style={{ minWidth: 0, gridColumn: 'span 1' }} aria-label="Curva de la señal">
          <div style={{ font: '650 0.85rem var(--font-sans)', marginBottom: 4 }}>{sig.title}</div>
          {sig.series.length > 1 && (
            <div style={{ marginBottom: 4 }}>
              <Legend items={sig.series.map((s) => ({ label: s.name, color: s.color, kind: s.dashed ? 'dash' : 'line' }))} />
            </div>
          )}
          <Chart k={k} gen={gen} onPick={setGen} />
          <input
            type="range"
            min={0}
            max={LAST}
            step={1}
            value={gen}
            onChange={(e) => setGen(Number(e.target.value))}
            aria-label="Generación"
            style={{ width: '100%', accentColor: 'var(--accent)', marginTop: 4 }}
          />
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginTop: 6 }}>
            <RichText text={sig.text} />
          </div>
          {first && last && (
            <Callout tone="info">
              <RichText text={`En esta ejecución, ${sig.series[0].name.replace(/\(IC 95 %\)/, '').trim()}: ${sig.fmt(first[1])} en la generación ${first[0]} y ${sig.fmt(last[1])} en la ${last[0]}.`} />
            </Callout>
          )}
        </section>
        <section style={{ minWidth: 0 }} aria-label="Partida de autojuego">
          <div style={{ font: '650 0.85rem var(--font-sans)', marginBottom: 4 }}>
            {gameRow.g === gen ? `Una partida de autojuego de la fase ${gen}` : 'La generación 0 no ha jugado: partida de la fase 1'}
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginBottom: 6 }}>
            Jugada por la red {gameRow.g - 1} con {RUN.sims} simulaciones, ruido de Dirichlet y temperatura 1 en las {RUN.tempPlies} primeras jugadas. Una sola partida varía mucho; la media de las {RUN.gamesPerGen} de la fase está en «Longitud».
          </div>
          <svg viewBox="0 0 290 252" style={{ display: 'block', width: '100%', maxWidth: 360, height: 'auto', margin: '0 auto' }} role="img" aria-label={`Tablero tras ${stepper.step} jugadas`}>
            <BoardSVG moves={moves.slice(0, stepper.step)} x0={5} y0={6} cell={40} numbered />
          </svg>
          <Player stepper={stepper} label={(s) => `${s} de ${moves.length}`} />
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginTop: 4 }} role="status">
            {stepper.step === moves.length ? `Final: ${RESULT(gameRow.res)} en ${moves.length} jugadas${gameRow.res ? '; el anillo verde marca el cuatro en línea' : ''}.` : `Jugada ${stepper.step} de ${moves.length}.`}
          </div>
        </section>
      </div>
      <p style={{ margin: '0.75rem 0 0', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
        Datos reales de la ejecución corta de verificación del laboratorio (preset «corta»: {RUN.generations} generaciones de {RUN.gamesPerGen} partidas con {RUN.sims} simulaciones, red de {RUN.blocks} bloques y {RUN.channels} canales, {RUN.minutes} minutos en una RTX 4060 de portátil). Las partidas de muestra se jugaron después con el punto de control de cada fase y los mismos ajustes. El entrenamiento completo del laboratorio hace más de cien veces más evaluaciones de la red; estas curvas muestran la dinámica, no el resultado final.
      </p>
    </Widget>
  );
}
