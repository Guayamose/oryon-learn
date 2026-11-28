import { useMemo, useState } from 'react';
import { scaleBand, scaleLinear } from 'd3-scale';
import { Widget, Segmented, Select, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import D from './loop.json';

/*
  Interactivo 2 de m10-l23: el bucle generar y verificar.
  Pregunta: ¿cuánto aporta realimentar los errores de un validador a un modelo de lenguaje que propone planes, y qué
  pasa cuando los nombres del dominio dejan de significar algo?
  Datos: loop.json, que escribe la última celda del laboratorio 4 de la lección (ejecución corta, con el modelo
  indicado en el archivo, y la variable de entorno ORYON_EXPORT_DIR). Los planes son respuestas reales del
  modelo; los mensajes son los del validador de la lección. Abajo, las tasas de éxito agregadas de esa ejecución.
*/

type Modo = 'normal' | 'ofuscado';
interface Ronda {
  plan: string;
  ok: boolean;
  msg: string;
}
interface Ejemplo {
  n: number;
  enunciado: string;
  plan_opt: string;
  opt: number;
  ok: boolean;
  rondas: number;
  traza: Ronda[];
  muestra: string | null;
  ind: number;
}
interface Agg {
  total: number;
  primer: number;
  bucle: number;
  ind_r: number;
  ind: number;
}
const DATA = D as unknown as {
  modelo: string;
  rondas: number;
  k_ind: number;
  agg: Record<Modo, Record<string, Agg>>;
  ejemplos: Record<Modo, Ejemplo[]>;
};
const TAM = Object.keys(DATA.agg.normal);

const etiqueta = (e: Ejemplo, en = false) => en ? (e.ok ? `${e.n} blocks: loop succeeds in round ${e.rondas}` : e.muestra ? `${e.n} blocks, ${e.ind}/${DATA.k_ind} valid` : `${e.n} blocks, none valid`) :
  e.ok
    ? `${e.n} bloques: el bucle acierta en la ronda ${e.rondas}`
    : e.muestra
      ? `${e.n} bloques, ${e.ind}/${DATA.k_ind} válidas`
      : `${e.n} bloques, nada válido`;

function lineas(plan: string) {
  return plan
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

export default function GenerateVerifyLoop({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [modo, setModo] = useState<Modo>('normal');
  const [ej, setEj] = useState('0');
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();
  const lista = DATA.ejemplos[modo];
  const e = lista[Math.min(Number(ej), lista.length - 1)];
  const st = useStepper(e.traza.length, { interval: 1400 });
  const r = Math.min(st.step, e.traza.length - 1);
  const R = e.traza[r];
  const fallo = useMemo(() => {
    const m = /^Step (\d+)/.exec(R.msg);
    return m ? Number(m[1]) : null;
  }, [R]);
  const ls = lineas(R.plan);
  const meta = !R.ok && fallo === null && /goal/.test(R.msg);

  const agg = (m: Modo) => {
    const a = Object.values(DATA.agg[m]);
    const t = a.reduce((s, x) => s + x.total, 0);
    const f = (k: 'primer' | 'bucle' | 'ind_r' | 'ind') => a.reduce((s, x) => s + x[k], 0);
    return { primer: f('primer'), bucle: f('bucle'), ind_r: f('ind_r'), ind: f('ind'), t };
  };
  const ag = agg(modo);
  const de = (k: number) => `${k} ${en ? 'of' : 'de'} ${ag.t}`;

  const W = width;
  const H = narrow ? 170 : 190;
  const M = { l: 34, r: 10, t: 12, b: 30 };
  const x0 = scaleBand().domain(TAM).range([M.l, W - M.r]).padding(0.25);
  const series = ['primer', 'bucle', 'ind_r', 'ind'] as const;
  const x1 = scaleBand().domain(series as unknown as string[]).range([0, x0.bandwidth()]).padding(0.12);
  const y = scaleLinear().domain([0, 1]).range([H - M.b, M.t]);
  const COL = { primer: VIZ(4), bucle: VIZ(1), ind_r: VIZ(6), ind: VIZ(2) };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setModo('normal');
        setEj('0');
        st.reset();
      }}
      hint={en ? 'Choose an example and play the rounds: the validator identifies the first error, and that message is all the model receives. Then switch to obfuscated names.' : 'Elige un ejemplo y reproduce las rondas: el validador señala el primer error y ese mensaje es lo único que recibe el modelo. Después cambia a nombres ofuscados.'}
      controls={
        <>
          <Segmented
            label={en ? 'Domain names' : 'Nombres del dominio'}
            value={modo}
            options={[
              { value: 'normal', label: en ? 'normal' : 'normales' },
              { value: 'ofuscado', label: en ? 'obfuscated' : 'ofuscados' },
            ]}
            onChange={(m) => {
              setModo(m);
              setEj('0');
              st.reset();
            }}
          />
          <Select
            label={en ? 'Example' : 'Ejemplo'}
            value={ej}
            options={lista.map((x, i) => ({ value: String(i), label: etiqueta(x, en) }))}
            onChange={(v) => {
              setEj(v);
              st.reset();
            }}
          />
          <Player locale={locale} stepper={st} label={(s) => `${en ? 'round' : 'ronda'} ${s + 1} ${en ? 'of' : 'de'} ${e.traza.length}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Loop round' : 'Ronda del bucle'} value={`${r + 1} ${en ? 'of' : 'de'} ${e.traza.length}`} emphasis />
          <Readout label={en ? 'Actions / optimal plan' : 'Acciones / plan óptimo'} value={`${ls.length} / ${e.opt}`} />
          <Callout tone="info">
            <RichText text={en ? `Instances solved with **${modo === 'normal' ? 'normal' : 'obfuscated'}** names:` : `Instancias resueltas con nombres **${modo === 'normal' ? 'normales' : 'ofuscados'}**:`} />
          </Callout>
          <Readout label={en ? 'First attempt' : 'Primer intento'} value={de(ag.primer)} color={COL.primer} />
          <Readout label={`${en ? 'Loop' : 'Bucle'}, ≤ ${DATA.rondas} ${en ? 'plans' : 'planes'}`} value={de(ag.bucle)} color={COL.bucle} />
          <Readout label={`${DATA.rondas} ${en ? 'samples' : 'muestras'}`} value={de(ag.ind_r)} color={COL.ind_r} />
          <Readout label={`${DATA.k_ind} ${en ? 'samples' : 'muestras'}`} value={de(ag.ind)} color={COL.ind} />
          <Readout label={en ? 'Breadth-first search' : 'Búsqueda en anchura'} value={`${ag.t} ${en ? 'of' : 'de'} ${ag.t}, ${en ? 'optimal' : 'óptimas'}`} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.25rem' }}>{en ? 'Problem (as received by the model)' : 'Problema (tal como lo recibe el modelo)'}</div>
            <div style={{ font: '0.74rem/1.45 var(--font-mono)', color: 'var(--ink-2)', background: 'var(--surface-2)', borderRadius: 6, padding: '0.5rem 0.6rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{e.enunciado}</div>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.25rem' }}>{en ? `Classical planner's optimal plan (${e.opt} actions)` : `Plan óptimo del planificador clásico (${e.opt} acciones)`}</div>
            <div style={{ font: '0.74rem/1.45 var(--font-mono)', color: 'var(--ink-3)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{e.plan_opt}</div>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.25rem' }}>{en ? `Model response, round ${r + 1}` : `Respuesta del modelo, ronda ${r + 1}`}</div>
            <ol style={{ margin: 0, paddingLeft: '1.8rem', font: '0.78rem/1.55 var(--font-mono)' }}>
              {ls.length === 0 && <li style={{ color: 'var(--ink-3)' }}>{en ? '(no recognizable action)' : '(ninguna acción reconocible)'}</li>}
              {ls.map((l, i) => {
                const k = i + 1;
                const c = R.ok ? VIZ(3) : fallo === null ? (meta ? VIZ(3) : 'var(--ink-3)') : k < fallo ? VIZ(3) : k === fallo ? VIZ(8) : 'var(--ink-3)';
                return (
                  <li key={i} style={{ color: c, fontWeight: k === fallo ? 700 : 400, overflowWrap: 'anywhere' }}>
                    {l}
                  </li>
                );
              })}
            </ol>
            {e.muestra && (
              <>
                <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.25rem' }}>{en ? `One of ${e.ind} independent samples (of ${DATA.k_ind}) accepted by the validator` : `Una de las ${e.ind} muestras independientes (de ${DATA.k_ind}) que el validador aceptó`}</div>
                <div style={{ font: '0.74rem/1.45 var(--font-mono)', color: VIZ(3), whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{e.muestra}</div>
              </>
            )}
            <div style={{ marginTop: '0.5rem' }}>
              <Callout tone={R.ok ? 'good' : 'warn'}>
                <RichText text={R.ok ? `${en ? 'Validator' : 'Validador'}: ${R.msg}` : `${en ? 'Validator' : 'Validador'}: ${R.msg}${r < e.traza.length - 1 ? (en ? ' This message is returned to the model.' : ' Este mensaje vuelve al modelo.') : ''}`} />
              </Callout>
            </div>
          </div>
        </div>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.75rem 0 0.15rem 0.25rem' }}>
          {en ? `Success rate by number of blocks, ${modo === 'normal' ? 'normal' : 'obfuscated'} names (${DATA.modelo})` : `Tasa de éxito por número de bloques, nombres ${modo === 'normal' ? 'normales' : 'ofuscados'} (${DATA.modelo})`}
        </div>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Success rates by number of blocks' : 'Tasas de éxito por número de bloques'} style={{ display: 'block' }}>
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <g key={v}>
              <line x1={M.l} x2={W - M.r} y1={r2(y(v))} y2={r2(y(v))} stroke="var(--viz-grid)" />
              <text x={M.l - 5} y={r2(y(v) + 3.5)} textAnchor="end" fontSize={10} fill="var(--viz-text)">
                {`${Math.round(v * 100)}%`}
              </text>
            </g>
          ))}
          {TAM.map((t) => {
            const a = DATA.agg[modo][t];
            return (
              <g key={t}>
                {series.map((s) => {
                  const v = a[s] / a.total;
                  return (
                    <rect key={s} x={r2((x0(t) ?? 0) + (x1(s) ?? 0))} y={r2(y(v))} width={r2(x1.bandwidth())} height={r2(y(0) - y(v))} fill={COL[s]}>
                      <title>{`${t} ${en ? 'blocks' : 'bloques'}: ${a[s]} ${en ? 'of' : 'de'} ${a.total}`}</title>
                    </rect>
                  );
                })}
                {series.map((s) => {
                  const v = a[s] / a.total;
                  return (
                    <text key={`n${s}`} x={r2((x0(t) ?? 0) + (x1(s) ?? 0) + x1.bandwidth() / 2)} y={r2(y(v) - 4)} textAnchor="middle" fontSize={10} fill="var(--viz-text)">
                      {a[s]}
                    </text>
                  );
                })}
                <text x={r2((x0(t) ?? 0) + x0.bandwidth() / 2)} y={H - M.b + 15} textAnchor="middle" fontSize={10.5} fill="var(--viz-text)">
                  {`${t} ${en ? 'blocks' : 'bloques'} (${a.total})`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'first attempt (greedy)' : 'primer intento (voraz)', color: COL.primer, kind: 'area' },
            { label: `${en ? 'loop' : 'bucle'}, ≤ ${DATA.rondas} ${en ? 'plans' : 'planes'}`, color: COL.bucle, kind: 'area' },
            { label: en ? `any of ${DATA.rondas} samples` : `alguna de ${DATA.rondas} muestras`, color: COL.ind_r, kind: 'area' },
            { label: en ? `any of ${DATA.k_ind} samples` : `alguna de ${DATA.k_ind} muestras`, color: COL.ind, kind: 'area' },
            { label: en ? 'applicable action' : 'acción aplicable', color: VIZ(3), kind: 'dot' },
            { label: en ? 'first error' : 'primer error', color: VIZ(8), kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
