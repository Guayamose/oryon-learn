import { useState } from 'react';
import { Widget, Select, Slider, Button, Readout, Callout, RichText, useNarrow } from '@/widgets/kit';
import { K, STAGE_LABEL, STAGE_SHORT, chainMatrices, miChannel, searchCounterexamples, r2, f2, sgn, type Stage } from './lib';

/*
  Interactivo 3 de m07-l03: procesar datos no crea información.
  Pregunta: si encadeno transformaciones sobre una variable, ¿puedo conseguir que la salida diga más de X que la entrada?
  X es uniforme sobre 8 símbolos (3 bits). Hasta tres etapas encadenadas (ruido, cuantización, paridad, permutación
  invertible, y una etapa trampa que vuelve a mirar X y rompe la cadena de Markov). Se dibuja el canal acumulado de X
  a cada salida (matriz 8×8) y la barra de I(X; Y_k). El botón prueba miles de canales aleatorios sobre la última salida
  y mide cuánto cambia I(X; ·): nunca sube, y solo empata con las transformaciones sin pérdida.
  Estado inicial: ruido → agrupar → permutar (dos pérdidas y un empate).
*/

const STAGES: Stage[] = ['ninguna', 'ruido', 'cuant', 'par', 'perm', 'ver'];
const OPTS = STAGES.map((s) => ({ value: s, label: STAGE_LABEL[s] }));

type Preset = 'libre' | 'inicial' | 'invertibles' | 'cuantizar' | 'trampa';
const PRESETS: { value: Preset; label: string; stages: Stage[] }[] = [
  { value: 'inicial', label: 'Ruido, agrupar, permutar', stages: ['ruido', 'cuant', 'perm'] },
  { value: 'invertibles', label: 'Solo invertibles', stages: ['perm', 'perm', 'perm'] },
  { value: 'cuantizar', label: 'Cuantizar y «recuperar»', stages: ['cuant', 'ruido', 'perm'] },
  { value: 'trampa', label: 'Trampa: mirar X en la etapa 2', stages: ['ruido', 'ver', 'par'] },
  { value: 'libre', label: 'Libre (tu elección)', stages: [] },
];

// geometría ancha y estrecha (móvil): celda del mapa, base de las barras, alto de la barra de 3 bits, centros de columna
const WIDE = { VW: 580, VH: 336, CELL: 11, BASE: 304, BH: 130, BW: 56, COLS: [72, 217, 362, 507] };
const NARROW = { VW: 340, VH: 292, CELL: 8, BASE: 262, BH: 104, BW: 44, COLS: [44, 128, 212, 296] };

export default function DpiPipeline({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const englishStage: Record<Stage, string> = { ninguna: 'None', ruido: 'Noisy channel', cuant: 'Quantize (group pairs)', par: 'Symbol parity', perm: 'Permutation (invertible)', ver: 'Read X again (trap)' };
  const englishShort: Record<Stage, string> = { ninguna: 'none', ruido: 'noise', cuant: 'group', par: 'parity', perm: 'permute', ver: 'read X' };
  const narrow = useNarrow();
  const { VW, VH, CELL, BASE, BH, BW, COLS } = narrow ? NARROW : WIDE;
  const HM = CELL * K;
  const [stages, setStages] = useState<Stage[]>(['ruido', 'cuant', 'perm']);
  const [preset, setPreset] = useState<Preset>('inicial');
  const [eps, setEps] = useState(0.1);
  const [seed, setSeed] = useState(1);
  const [res, setRes] = useState<ReturnType<typeof searchCounterexamples> | null>(null);

  const Ms = chainMatrices(stages, eps);
  const Is = Ms.map(miChannel);
  const broken = stages.includes('ver');
  const last = Ms.length - 1;

  const setStage = (i: number, s: Stage) => {
    setStages((cur) => cur.map((v, j) => (j === i ? s : v)));
    setPreset('libre');
    setRes(null);
  };

  const enumera = (v: number[]) => (v.length > 1 ? v.slice(0, -1).join(', ') + (en ? ' and ' : ' y ') + v[v.length - 1] : String(v[0]));
  const lossy = stages.map((_, i) => Is[i + 1] - Is[i]).map((d, i) => ({ i, d }));
  const lost = lossy.filter((o) => o.d < -1e-9 && stages[o.i] !== 'ver');
  const tied = lossy.filter((o) => Math.abs(o.d) <= 1e-9 && stages[o.i] !== 'ninguna');

  const msg = broken
    ? {
        tone: 'warn' as const,
        text: en ? 'A “read $X$ again” stage makes the output depend directly on $X$, not just the previous output: $X \\to Y_{k-1} \\to Y_k$ **is no longer a Markov chain** and the inequality does not apply. Information increases because the source was read again, not because of processing.' : 'Una etapa «mirar $X$ otra vez» hace que la salida dependa de $X$ directamente, no solo de la salida anterior: $X \\to Y_{k-1} \\to Y_k$ **ya no es una cadena de Markov** y la desigualdad no se aplica. Aquí la información sube porque se ha vuelto a leer la fuente, no porque se haya «procesado».',
      }
    : lost.length === 0
      ? { tone: 'info' as const, text: en ? 'No stage loses information: all are invertible on their inputs, so $I(X;Y_k)$ is unchanged. Try adding quantization or noise.' : 'Ninguna etapa pierde nada: todas son invertibles sobre lo que reciben, así que $I(X;Y_k)$ no cambia. Prueba a añadir una cuantización o ruido.' }
      : {
          tone: 'good' as const,
          text: en ? `$I(X;Y_k)$ only decreases or stays equal. Stage${lost.length > 1 ? 's' : ''} ${enumera(lost.map((o) => o.i + 1))} lose information${tied.length ? `; stage${tied.length > 1 ? 's' : ''} ${enumera(tied.map((o) => o.i + 1))} tie` : ''}. In total ${f2(Is[0] - Is[last], 2)} of ${f2(Is[0], 0)} bits are lost.` : `$I(X;Y_k)$ solo baja o se queda igual. Pierde${lost.length > 1 ? 'n' : ''} la${lost.length > 1 ? 's' : ''} etapa${lost.length > 1 ? 's' : ''} ${enumera(lost.map((o) => o.i + 1))}${tied.length ? `; empata${tied.length > 1 ? 'n' : ''} la${tied.length > 1 ? 's' : ''} ${enumera(tied.map((o) => o.i + 1))}` : ''}. En total se pierden ${f2(Is[0] - Is[last], 2)} bits de ${f2(Is[0], 0)}.`,
        };

  const barH = (v: number) => r2((v / 3) * BH);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setStages(['ruido', 'cuant', 'perm']);
        setPreset('inicial');
        setEps(0.1);
        setRes(null);
      }}
      hint={en ? 'Choose the stages and watch the bar fall. Then select “Search for a counterexample” to test thousands of random channels on the final output.' : 'Elige las etapas de la cadena y mira cómo cae la barra. Luego pulsa «Buscar un contraejemplo» para probar miles de canales aleatorios sobre la última salida.'}
      controls={
        <>
          <Select
            label={en ? 'Example chains' : 'Cadenas de ejemplo'}
            value={preset}
            onChange={(p) => {
              setPreset(p);
              setRes(null);
              const found = PRESETS.find((q) => q.value === p);
              if (found && found.stages.length) setStages(found.stages);
            }}
            options={PRESETS.map((p, i) => ({ value: p.value, label: en ? ['Noise, group, permute', 'Invertible only', 'Quantize and “recover”', 'Trap: read X at stage 2', 'Free choice'][i] : p.label }))}
          />
          {stages.map((s, i) => (
            <Select key={i} label={`${en ? 'Stage' : 'Etapa'} ${i + 1}`} value={s} onChange={(v) => setStage(i, v)} options={en ? STAGES.map((v) => ({ value: v, label: englishStage[v] })) : OPTS} />
          ))}
          <Slider
            label={en ? 'Noise ε for noisy stages' : 'Ruido ε de las etapas con ruido'}
            value={eps}
            min={0}
            max={0.5}
            step={0.01}
            onChange={(v) => {
              setEps(v);
              setPreset('libre');
              setRes(null);
            }}
            format={(v) => f2(v, 2)}
          />
          <Button
            variant="primary"
            onClick={() => {
              const s = seed + 1;
              setSeed(s);
              setRes(searchCounterexamples(Ms[last], s, 3000));
            }}
          >
            {en ? 'Search for a counterexample' : 'Buscar un contraejemplo'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label="$I(X;X) = H(X)$ (bits)" value={f2(Is[0], 3)} color="var(--viz-1)" />
          {stages.map((_, i) => (
            <Readout key={i} label={`$I(X;Y_${i + 1})$`} value={f2(Is[i + 1], 3)} color={stages[i] === 'ver' ? 'var(--viz-8)' : 'var(--viz-5)'} emphasis={i === last - 1} />
          ))}
          <Readout label={en ? 'Total loss' : 'Pérdida total'} value={f2(Is[0] - Is[last], 3)} />
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
          {res && (
            <Callout tone="good">
              <RichText
                text={en ? `Tested ${res.n} random channels, functions and permutations on $Y_${last}$ (with $I = ${f2(res.base, 3)}$). Largest change in $I(X;\\cdot)$: ${sgn(res.maxGap, 4)} bits. ${res.ties} tied (no loss); the others lost ${f2(-res.meanLoss, 2)} bits on average. None gained.` : `Se probaron ${res.n} canales aleatorios, funciones y permutaciones sobre $Y_${last}$ (con $I = ${f2(res.base, 3)}$). Mayor cambio de $I(X;\\cdot)$: ${sgn(res.maxGap, 4)} bits. ${res.ties} empataron (sin pérdida) y los demás perdieron ${f2(-res.meanLoss, 2)} bits de media. Ninguno ganó.`}
              />
            </Callout>
          )}
        </>
      }
    >
      <svg viewBox={`0 0 ${VW} ${VH}`} style={{ display: 'block', width: '100%', height: 'auto', maxWidth: 700, margin: '0 auto', minWidth: narrow ? 0 : undefined }} role="img" aria-label={en ? 'Processing chain X, Y1, Y2, Y3 with cumulative channel at each stage and mutual information with X' : 'Cadena de procesamiento X, Y1, Y2, Y3 con el canal acumulado de cada etapa y la información mutua con X'}>
        {COLS.map((cx, k) => {
          const M = Ms[k];
          const st = k > 0 ? stages[k - 1] : null;
          const color = k === 0 ? 'var(--viz-1)' : st === 'ver' ? 'var(--viz-8)' : 'var(--viz-5)';
          return (
            <g key={k}>
              <text x={cx} y={20} textAnchor="middle" fontSize={14} fontWeight={700} fill="var(--ink)">
                {k === 0 ? 'X' : 'Y'}
                {k > 0 && (
                  <tspan fontSize={10} dy={3}>
                    {k}
                  </tspan>
                )}
              </text>
              <rect x={cx - HM / 2 - 1} y={31} width={HM + 2} height={HM + 2} fill="none" stroke="var(--line-strong)" strokeWidth={1} />
              {M.map((row, i) =>
                row.map((v, j) => (
                  <rect key={i * K + j} x={r2(cx - HM / 2 + j * CELL)} y={r2(32 + i * CELL)} width={CELL} height={CELL} fill="var(--viz-1)" opacity={v > 1e-9 ? 0.12 + 0.88 * Math.pow(Math.min(1, v), 0.6) : 0.03} />
                )),
              )}
              <text x={cx} y={32 + HM + 14} textAnchor="middle" fontSize={10.5} fill={st === 'ver' ? 'var(--viz-8)' : 'var(--ink-2)'}>
                {narrow ? (k === 0 ? (en ? 'input' : 'entrada') : (en ? englishShort[st as Stage] : STAGE_SHORT[st as Stage])) : (en ? 'channel from X to ' : 'canal de X a ') + (k === 0 ? 'X' : 'Y' + k)}
              </text>
              <rect x={cx - BW / 2} y={r2(BASE - barH(Is[k]))} width={BW} height={Math.max(1, barH(Is[k]))} fill={color} opacity={0.88} rx={2} />
              <text x={cx} y={r2(BASE - barH(Is[k]) - 6)} textAnchor="middle" fontSize={13} fontWeight={700} fill="var(--ink)">
                {f2(Is[k], 2)}
              </text>
              <text x={cx} y={BASE + 16} textAnchor="middle" fontSize={11.5} fill="var(--ink-2)">
                I(X;{k === 0 ? 'X' : 'Y' + k})
              </text>
            </g>
          );
        })}
        <line x1={14} x2={VW - 14} y1={BASE} y2={BASE} stroke="var(--viz-axis)" strokeWidth={1} />
        {stages.map((s, i) => {
          const gap = narrow ? 4 : 8;
          const x0 = COLS[i] + HM / 2 + gap;
          const x1 = COLS[i + 1] - HM / 2 - gap;
          const d = Is[i + 1] - Is[i];
          const up = d > 1e-9;
          const dTxt = Math.abs(d) <= 1e-9 ? '= 0' : sgn(d, 2);
          const dColor = up ? 'var(--viz-8)' : Math.abs(d) <= 1e-9 ? 'var(--viz-6)' : 'var(--ink)';
          const ySt = 32 + HM / 2;
          return (
            <g key={'a' + i}>
              <line x1={x0} x2={x1} y1={ySt} y2={ySt} stroke={s === 'ver' ? 'var(--viz-8)' : 'var(--ink-2)'} strokeWidth={1.6} />
              <path d={`M ${x1 - 6} ${ySt - 4} L ${x1} ${ySt} L ${x1 - 6} ${ySt + 4}`} fill="none" stroke={s === 'ver' ? 'var(--viz-8)' : 'var(--ink-2)'} strokeWidth={1.6} />
              {!narrow && (
                <text x={r2((x0 + x1) / 2)} y={ySt - 8} textAnchor="middle" fontSize={11} fontWeight={600} fill={s === 'ver' ? 'var(--viz-8)' : 'var(--ink)'}>
                  {en ? englishShort[s] : STAGE_SHORT[s]}
                </text>
              )}
              <line x1={r2(COLS[i] + BW / 2)} x2={r2(COLS[i + 1] - BW / 2)} y1={r2(BASE - barH(Is[i]))} y2={r2(BASE - barH(Is[i]))} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="4 3" />
              <text x={r2((COLS[i] + COLS[i + 1]) / 2)} y={r2(BASE - barH(Math.max(Is[i], Is[i + 1])) - 10)} textAnchor="middle" fontSize={12.5} fontWeight={700} fill={dColor}>
                {dTxt}
              </text>
            </g>
          );
        })}
      </svg>
    </Widget>
  );
}
