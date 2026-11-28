import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Select, Readout, Callout, RichText, ControlGroup, Legend } from '@/widgets/kit';
import { QUESTIONS, PROV_PRESETS, valCurve, px, useWidth, MONO, type Provenance, type PieceId, type Answer } from './lib';

/*
  Interactivo 1 de m00-l22: la genealogía de un resultado.
  Pregunta: ¿qué hay que registrar de cada ejecución para poder responder preguntas sobre una figura?
  Arriba, la figura de un informe (pérdida de validación de dos learning rates con dos semillas cada uno). Debajo, las
  cuatro ejecuciones que la generaron y, más abajo, las piezas de procedencia que comparten: código, entorno, GPU y
  datos (configuración y semilla van en cada ejecución). El lector quita piezas y ve qué preguntas pierden la
  respuesta y cuáles conservan una respuesta falsa, que es peor (el árbol sucio sin diff).
*/

const RUNS = [
  { lr: 3e-4, lrTxt: '3e-4', seed: 0, id: '1021-1403-7e2b', hand: 'final_v2_bueno', color: 'var(--viz-1)', dashed: false },
  { lr: 3e-4, lrTxt: '3e-4', seed: 1, id: '1021-1431-c90a', hand: 'final_v2_bueno(1)', color: 'var(--viz-1)', dashed: true },
  { lr: 1e-3, lrTxt: '1e-3', seed: 0, id: '1021-1502-41fd', hand: 'prueba_lr_alto', color: 'var(--viz-2)', dashed: false },
  { lr: 1e-3, lrTxt: '1e-3', seed: 1, id: '1021-1530-0b6e', hand: 'lr_alto_ok', color: 'var(--viz-2)', dashed: true },
];

type PresetKey = keyof typeof PROV_PRESETS | 'custom';

const STATUS: Record<Answer, { label: string; dot: string; mark: string }> = {
  ok: { label: 'con respuesta', dot: 'var(--status-good)', mark: '✓' },
  none: { label: 'sin respuesta', dot: 'var(--ink-3)', mark: '?' },
  false: { label: 'respuesta falsa', dot: 'var(--status-warning)', mark: '!' },
};
const QUESTION_EN = ['What code produced each curve?', 'Which hyperparameters, all of them, trained each run?', 'Do the two curves for each lr differ only in seed?', 'Which version of the data?', 'Can I rerun it and obtain a statistically equivalent result?', 'And the same curve bit for bit?'];
const STATUS_EN: Record<Answer, string> = { ok: 'answer available', none: 'no answer', false: 'false answer' };
const WHY_EN: [string, string][] = [
  ['Sin commit, el código es «el que hubiera en la carpeta aquel día». Nadie puede reconstruirlo.', 'Without a commit, the code is whatever was in the folder that day. Nobody can reconstruct it.'],
  ['El commit está, pero el árbol tenía cambios sin confirmar y no se guardaron: el código registrado no es el que se ejecutó. Es peor que no tener nada, porque parece una respuesta.', 'The commit exists, but uncommitted changes were not saved: the recorded code is not what ran. This is worse than nothing because it looks like an answer.'],
  ['Commit más `diff.patch`: `git apply` sobre ese commit reconstruye el código exacto que se ejecutó.', 'Commit plus `diff.patch`: `git apply` on that commit reconstructs the exact code that ran.'],
  ['El árbol estaba limpio: el commit identifica el código exacto.', 'The tree was clean: the commit identifies the exact code.'],
  ['Sin configuración registrada, el «lr 3e-4» de la leyenda es lo que alguien escribió a mano al hacer la figura.', 'Without recorded configuration, “lr 3e-4” in the legend is what someone typed when making the figure.'],
  ['`config.yaml` guarda cada valor efectivo, también los que nadie escribió porque venían por defecto.', '`config.yaml` stores every effective value, including unwritten defaults.'],
  ['Solo están las sobrescrituras de la línea de comandos. Los valores por defecto hay que leerlos en el código de ese commit: se puede, pero es frágil.', 'Only command-line overrides are recorded. Defaults must be read from that commit’s code: possible, but fragile.'],
  ['Las sobrescrituras están, pero los valores por defecto viven en un código que no es el registrado: el resto de hiperparámetros que reconstruyas puede ser falso.', 'Overrides are present, but defaults live in code different from what was recorded: reconstructed hyperparameters may be false.'],
  ['Hay sobrescrituras, pero los valores por defecto estaban en un código que nadie puede identificar.', 'Overrides exist, but defaults were in code nobody can identify.'],
  ['Sin semillas no sabes si las dos curvas son réplicas con distinta semilla, la misma ejecución lanzada dos veces o dos ejecuciones con algo más cambiado.', 'Without seeds you cannot tell whether the curves are different-seed replicas, one run launched twice, or runs with other changes.'],
  ['Las semillas están, pero no basta: para saber que solo cambia la semilla hay que comparar el resto de la configuración. ', 'Seeds alone are insufficient: to know only the seed changed, compare the rest of the configuration. '],
  ['Configuración idéntica salvo `seed`: la separación entre las dos curvas de un mismo lr mide la variabilidad entre semillas.', 'Configuration is identical except for `seed`: separation of same-lr curves measures seed variability.'],
  ['La huella (sha256 del fichero o del manifiesto) identifica la versión exacta de los datos.', 'The fingerprint (file or manifest sha256) identifies the exact data version.'],
  ['`train.parquet` se regeneró el miércoles con otro filtro. Sin huella no sabes cuál de las dos versiones se usó.', '`train.parquet` was regenerated on Wednesday with another filter. Without a fingerprint you cannot know which version was used.'],
  ['El hash de `uv.lock` y las versiones fijan el entorno: `uv sync --frozen` lo reinstala.', 'The `uv.lock` hash and versions fix the environment: `uv sync --frozen` reinstalls it.'],
  ['Sin `uv.lock` ni versiones, relanzar instala lo que haya hoy; una versión nueva de PyTorch puede cambiar núcleos y valores por defecto.', 'Without `uv.lock` or versions, rerunning installs whatever exists today; a new PyTorch version can change kernels and defaults.'],
  ['GPU, driver y versión de CUDA y cuDNN registrados: se puede repetir en el mismo hardware o explicar una diferencia de rendimiento.', 'GPU, driver, CUDA and cuDNN versions are recorded: one can repeat on the same hardware or explain a performance difference.'],
  ['Sin GPU ni driver no puedes saber si la diferencia viene de otro hardware: los núcleos y su orden de reducción cambian entre arquitecturas y versiones.', 'Without GPU and driver information you cannot know whether a difference comes from hardware: kernels and reduction order vary by architecture and version.'],
  ['Código, configuración, datos y entorno identificados: otra ejecución dará una curva de la misma distribución.', 'Code, configuration, data and environment are identified: another run gives a curve from the same distribution.'],
  ['Sin semilla, cada relanzamiento muestrea otra inicialización y otro orden de lotes.', 'Without a seed, every rerun samples a different initialization and batch order.'],
  ['Todo identificado. Aun así, bit a bit exige además algoritmos deterministas en la GPU: la procedencia es necesaria, no suficiente.', 'Everything is identified. Even so, bitwise reproduction also requires deterministic GPU algorithms: provenance is necessary but not sufficient.'],
];
const whyEnglish = (s: string) => WHY_EN.reduce((text, [es, en]) => text.replace(es, en), s);

export default function RunLineage({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [p, setP] = useState<Provenance>(PROV_PRESETS.full.p);
  const [preset, setPreset] = useState<PresetKey>('full');
  const [qi, setQi] = useState(0);
  const [ref, W] = useWidth<HTMLDivElement>(680);
  const narrow = W < 520;

  const verdicts = useMemo(() => QUESTIONS.map((q) => q.judge(p)), [p]);
  const q = QUESTIONS[qi];
  const v = verdicts[qi];
  const needs = new Set<PieceId>(q.needs.filter((n) => !(n === 'commit' || n === 'tree') || q.id !== 'hparams' || p.config === 'cli'));
  const answered = verdicts.filter((x) => x.status === 'ok').length;
  const falses = verdicts.filter((x) => x.status === 'false').length;

  const set = (patch: Partial<Provenance>) => {
    setP((old) => ({ ...old, ...patch }));
    setPreset('custom');
  };

  // geometría
  const gap = narrow ? 6 : 12;
  const colW = (W - 3 * gap) / 4;
  const colX = (i: number) => px(i * (colW + gap));
  const fw = Math.min(W, 440);
  const fx = px((W - fw) / 2);
  const fh = narrow ? 132 : 146;
  const ry = fh + (narrow ? 34 : 44);
  const rh = narrow ? 64 : 66;
  const busY = ry + rh + 22;
  const sy = busY + 22;
  const sh = narrow ? 60 : 58;
  const H = sy + sh + 2;

  // gráfica dentro de la figura
  const cx0 = fx + (narrow ? 34 : 40);
  const cx1 = fx + fw - 12;
  const cy0 = 30;
  const cy1 = fh - 24;
  const X = (t: number) => px(cx0 + ((cx1 - cx0) * t) / 20);
  const Y = (l: number) => px(cy1 - ((cy1 - cy0) * (l - 1.7)) / (3.5 - 1.7));
  const curves = RUNS.map((r) => valCurve(r.lr, r.seed));

  const hl = (id: PieceId) => needs.has(id);
  const stroke = (on: boolean, id: PieceId) => (hl(id) ? 'var(--accent)' : on ? 'var(--line-strong)' : 'var(--ink-3)');
  const fs = narrow ? 10 : 11;

  const shared: { id: PieceId; title: string; on: boolean; l1: string; l2: string; warn?: boolean }[] = [
    {
      id: 'commit',
      title: 'Código',
      on: p.commit,
      l1: p.commit ? (p.tree === 'clean' || narrow ? 'a3f9c21' : 'a3f9c21-dirty') : narrow ? 'falta' : 'sin commit',
      l2: p.tree === 'clean' ? (narrow ? 'limpio' : 'árbol limpio') : p.tree === 'diff' ? (narrow ? '+ diff' : 'sucio + diff.patch') : narrow ? 'sin diff' : 'sucio, sin diff',
      warn: p.commit && p.tree === 'nodiff',
    },
    { id: 'env', title: 'Entorno', on: p.env, l1: p.env ? (narrow ? 'uv.lock' : 'uv.lock 9be1c0') : narrow ? 'falta' : 'no registrado', l2: p.env ? (narrow ? '9be1c0' : 'torch 2.11.0') : '' },
    { id: 'hw', title: 'GPU', on: p.hw, l1: p.hw ? (narrow ? 'RTX 4060' : 'RTX 4060 8 GB') : narrow ? 'falta' : 'no registrada', l2: p.hw ? (narrow ? '596.49' : 'driver 596.49') : '' },
    { id: 'data', title: 'Datos', on: p.data, l1: p.data ? (narrow ? 'sha256' : 'train.parquet') : narrow ? 'falta' : 'no registrados', l2: p.data ? (narrow ? '5c0e9a' : 'sha256 5c0e9a') : '' },
  ];
  const sharedEn = (s: string) => s.replace('Código', 'Code').replace('Entorno', 'Environment').replace('Datos', 'Data').replace('árbol limpio', 'clean tree').replace('limpio', 'clean').replace('sucio', 'dirty').replace('sin diff', 'no diff').replace('sin commit', 'no commit').replace('no registrados', 'not recorded').replace('no registrado', 'not recorded').replace('no registrada', 'not recorded').replace('falta', 'missing');

  return (
    <Widget
      onReset={() => {
        setP(PROV_PRESETS.full.p);
        setPreset('full');
        setQi(0);
      }}
      hint={english ? 'Remove provenance pieces and select each question to see what it needs. Try “Typical”: how many answers remain, and which are false?' : 'Quita piezas de la procedencia y pulsa cada pregunta para ver qué piezas necesita. Prueba «Lo habitual»: ¿cuántas respuestas quedan, y cuáles son falsas?'}
      controls={
        <>
          <Select
            label={english ? 'Record' : 'Registro'}
            value={preset}
            options={[
              ...(Object.keys(PROV_PRESETS) as (keyof typeof PROV_PRESETS)[]).map((k) => ({ value: k as PresetKey, label: english ? ({ full: 'Complete record', usual: 'Typical', name: 'Filename only' } as const)[k] : PROV_PRESETS[k].label })),
              { value: 'custom' as PresetKey, label: english ? 'Custom' : 'A medida' },
            ]}
            onChange={(k) => {
              setPreset(k);
              if (k !== 'custom') setP(PROV_PRESETS[k].p);
            }}
          />
          <ControlGroup title={english ? 'Code' : 'Código'}>
            <Toggle label="Commit (git rev-parse HEAD)" checked={p.commit} onChange={(c) => set({ commit: c })} />
            <Segmented
              label={english ? 'Working tree' : 'Árbol de trabajo'}
              value={p.tree}
              options={[
                { value: 'clean', label: english ? 'clean' : 'limpio' },
                { value: 'diff', label: english ? 'dirty + diff' : 'sucio + diff' },
                { value: 'nodiff', label: english ? 'dirty' : 'sucio' },
              ]}
              onChange={(t) => set({ tree: t })}
            />
          </ControlGroup>
          <Segmented
            label={english ? 'Configuration' : 'Configuración'}
            value={p.config}
            options={[
              { value: 'resolved', label: english ? 'resolved' : 'resuelta' },
              { value: 'cli', label: english ? 'CLI only' : 'solo CLI' },
              { value: 'none', label: english ? 'none' : 'nada' },
            ]}
            onChange={(c) => set({ config: c })}
          />
          <Toggle label={english ? 'Seed' : 'Semilla'} checked={p.seed} onChange={(c) => set({ seed: c })} />
          <Toggle label={english ? 'Environment (uv.lock and versions)' : 'Entorno (uv.lock y versiones)'} checked={p.env} onChange={(c) => set({ env: c })} />
          <Toggle label="GPU, driver, CUDA" checked={p.hw} onChange={(c) => set({ hw: c })} />
          <Toggle label={english ? 'Data fingerprint' : 'Huella de los datos'} checked={p.data} onChange={(c) => set({ data: c })} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Questions answered' : 'Preguntas con respuesta'} value={`${answered} ${english ? 'of' : 'de'} ${QUESTIONS.length}`} emphasis />
          <Readout label={english ? 'False answers' : 'Respuestas falsas'} value={String(falses)} />
          <Callout tone={v.status === 'ok' ? 'good' : v.status === 'false' ? 'warn' : 'info'}>
            <RichText text={`**${english ? QUESTION_EN[qi] : q.text}** ${english ? whyEnglish(v.why) : v.why}`} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={english ? 'Provenance graph: figure, runs and recorded pieces' : 'Grafo de procedencia: figura, ejecuciones y piezas registradas'} style={{ display: 'block', width: '100%', height: 'auto', fontFamily: 'var(--font-sans)' }}>
          {/* aristas ejecución → figura */}
          {RUNS.map((r, i) => {
            const x0 = px(colX(i) + colW / 2);
            const x1 = px(fx + fw * (0.3 + 0.13 * i));
            return <path key={`e${i}`} d={`M ${x0} ${ry} C ${x0} ${px(ry - 22)}, ${x1} ${px(fh + 18)}, ${x1} ${fh}`} fill="none" stroke={r.color} strokeWidth={1.5} strokeDasharray={r.dashed ? '4 3' : undefined} opacity={0.75} />;
          })}
          {/* bus: piezas compartidas por las cuatro ejecuciones */}
          <line x1={px(colW / 2)} x2={px(colX(3) + colW / 2)} y1={busY} y2={busY} stroke="var(--line-strong)" strokeWidth={1.25} />
          {RUNS.map((_, i) => (
            <line key={`b${i}`} x1={px(colX(i) + colW / 2)} x2={px(colX(i) + colW / 2)} y1={ry + rh} y2={busY} stroke="var(--line-strong)" strokeWidth={1.25} />
          ))}
          {shared.map((s, i) => (
            <line key={`s${i}`} x1={px(colX(i) + colW / 2)} x2={px(colX(i) + colW / 2)} y1={busY} y2={sy} stroke={stroke(s.on, s.id)} strokeWidth={hl(s.id) ? 2 : 1.25} strokeDasharray={s.on ? undefined : '3 3'} opacity={s.on ? 1 : 0.6} />
          ))}

          {/* la figura del informe */}
          <rect x={fx + 0.5} y={0.5} width={fw - 1} height={fh - 1} rx={6} fill="var(--viz-surface)" stroke="var(--line-strong)" />
          <text x={fx + 10} y={17} fontSize={fs + 1} fontWeight={600} fill="var(--ink)">
            {english ? 'Figure 3 · validation loss' : 'Figura 3 · pérdida de validación'}
          </text>
          {[2, 2.5, 3].map((l) => (
            <g key={l}>
              <line x1={cx0} x2={cx1} y1={Y(l)} y2={Y(l)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={cx0 - 5} y={px(Y(l) + 3.5)} fontSize={10} textAnchor="end" fill="var(--viz-text)">
                {l.toFixed(1)}
              </text>
            </g>
          ))}
          {[0, 10, 20].map((t) => (
            <text key={t} x={X(t)} y={cy1 + 13} fontSize={10} textAnchor={t === 0 ? 'start' : t === 20 ? 'end' : 'middle'} fill="var(--viz-text)">
              {t === 20 ? (english ? '20 k steps' : '20 k pasos') : t === 0 ? '0' : '10 k'}
            </text>
          ))}
          {curves.map((c, i) => (
            <path
              key={`c${i}`}
              d={c.map(([t, l], k) => `${k ? 'L' : 'M'} ${X(t)} ${Y(l)}`).join(' ')}
              fill="none"
              stroke={RUNS[i].color}
              strokeWidth={2}
              strokeDasharray={RUNS[i].dashed ? '5 3' : undefined}
            />
          ))}

          {/* ejecuciones */}
          {RUNS.map((r, i) => {
            const x = colX(i);
            const cfgOn = p.config !== 'none';
            const lrTxt = p.config === 'resolved' ? `lr ${r.lrTxt}` : p.config === 'cli' ? (narrow ? `CLI ${r.lrTxt}` : `lr=${r.lrTxt} (CLI)`) : 'lr ?';
            const name = p.config === 'none' ? r.hand : narrow ? `r${i + 1}·${r.id.slice(-4)}` : r.id;
            const sw = narrow ? 10 : 14;
            const maxChars = Math.floor((colW - sw - 14) / ((fs - 0.5) * 0.6));
            const nameShown = name.length > maxChars ? `${name.slice(0, Math.max(3, maxChars - 1))}…` : name;
            return (
              <g key={`r${i}`}>
                <rect x={x + 0.5} y={ry + 0.5} width={px(colW - 1)} height={rh - 1} rx={5} fill="var(--surface)" stroke="var(--line-strong)" />
                <line x1={x + 6} x2={x + 6 + sw} y1={ry + 12} y2={ry + 12} stroke={r.color} strokeWidth={2.5} strokeDasharray={r.dashed ? '4 2' : undefined} />
                <text x={x + sw + 10} y={ry + 15.5} fontSize={fs - 0.5} fill="var(--ink-2)" style={MONO}>
                  {nameShown}
                </text>
                <Chip x={x + 6} y={ry + 24} w={colW - 12} text={lrTxt} on={cfgOn} warn={p.config === 'cli' && p.commit && p.tree === 'nodiff'} hl={hl('config')} fs={fs} />
                <Chip x={x + 6} y={ry + 44} w={colW - 12} text={p.seed ? `${english ? 'seed' : 'semilla'} ${r.seed}` : english ? 'seed ?' : 'semilla ?'} on={p.seed} hl={hl('seed')} fs={fs} />
              </g>
            );
          })}

          {/* piezas compartidas */}
          {shared.map((s, i) => {
            const x = colX(i);
            const isHl = hl(s.id) || (s.id === 'commit' && hl('tree'));
            return (
              <g key={`n${i}`} opacity={s.on ? 1 : 0.75}>
                <rect
                  x={x + 0.5}
                  y={sy + 0.5}
                  width={px(colW - 1)}
                  height={sh - 1}
                  rx={5}
                  fill={s.on ? 'var(--surface-2)' : 'var(--surface)'}
                  stroke={isHl ? 'var(--accent)' : s.on ? 'var(--line-strong)' : 'var(--ink-3)'}
                  strokeWidth={isHl ? 2 : 1}
                  strokeDasharray={s.on ? undefined : '4 3'}
                />
                <text x={x + 8} y={sy + 15} fontSize={fs} fontWeight={600} fill="var(--ink)">
                  {english ? sharedEn(s.title) : s.title}
                </text>
                <text x={x + 8} y={sy + 31} fontSize={fs - 0.5} fill={s.on ? 'var(--ink-2)' : 'var(--ink-3)'} style={MONO}>
                  {english ? sharedEn(s.l1) : s.l1}
                </text>
                {s.l2 && (
                  <g>
                    {s.warn && <circle cx={x + 11} cy={sy + 43} r={3.5} fill="var(--status-warning)" />}
                    <text x={x + (s.warn ? 18 : 8)} y={sy + 47} fontSize={fs - 0.5} fill={s.on ? 'var(--ink-2)' : 'var(--ink-3)'}>
                      {english ? sharedEn(s.l2) : s.l2}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: 'lr 3e-4', color: 'var(--viz-1)', kind: 'line' },
              { label: 'lr 1e-3', color: 'var(--viz-2)', kind: 'line' },
              { label: english ? 'seed 1 (dashed)' : 'semilla 1 (discontinua)', color: 'var(--ink-3)', kind: 'dash' },
              { label: english ? 'piece needed by question' : 'pieza que necesita la pregunta', color: 'var(--accent)', kind: 'area' },
            ]}
          />
        </div>
        <div role="list" style={{ marginTop: '0.6rem', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.3rem' }}>
          {QUESTIONS.map((qq, i) => {
            const st = STATUS[verdicts[i].status];
            const active = i === qi;
            return (
              <button
                key={qq.id}
                type="button"
                role="listitem"
                onClick={() => setQi(i)}
                aria-pressed={active}
                style={{
                  all: 'unset',
                  cursor: 'pointer',
                  display: 'grid',
                  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : '9.5rem minmax(0, 1fr)',
                  gap: narrow ? '0.1rem' : '0.6rem',
                  alignItems: 'center',
                  padding: '0.35rem 0.55rem',
                  borderRadius: 'var(--r-sm)',
                  border: `1px solid ${active ? 'var(--accent)' : 'var(--line)'}`,
                  background: active ? 'var(--accent-softer)' : 'var(--surface)',
                  font: '400 0.84rem/1.35 var(--font-sans)',
                  color: 'var(--ink)',
                  minWidth: 0,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--ink-2)', fontWeight: 600 }}>
                  <span aria-hidden="true" style={{ width: 16, height: 16, borderRadius: 8, background: st.dot, color: 'var(--on-accent)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700 }}>
                    {st.mark}
                  </span>
                  {english ? STATUS_EN[verdicts[i].status] : st.label}
                </span>
                <span style={{ minWidth: 0 }}>{english ? QUESTION_EN[i] : qq.text}</span>
              </button>
            );
          })}
        </div>
      </div>
    </Widget>
  );
}

function Chip({ x, y, w, text, on, hl, warn, fs }: { x: number; y: number; w: number; text: string; on: boolean; hl: boolean; warn?: boolean; fs: number }) {
  return (
    <g>
      <rect
        x={px(x)}
        y={y}
        width={px(w)}
        height={16}
        rx={8}
        fill={on ? 'var(--surface-2)' : 'var(--surface)'}
        stroke={hl ? 'var(--accent)' : on ? 'var(--line)' : 'var(--ink-3)'}
        strokeWidth={hl ? 1.75 : 1}
        strokeDasharray={on ? undefined : '3 2'}
      />
      {warn && <circle cx={px(x + 8)} cy={y + 8} r={3} fill="var(--status-warning)" />}
      <text x={px(x + (warn ? 15 : 7))} y={y + 11.5} fontSize={fs - 1} fill={on ? 'var(--ink-2)' : 'var(--ink-3)'} style={MONO}>
        {text}
      </text>
    </g>
  );
}
