import { useState } from 'react';
import { Widget, Select, Toggle, Callout, RichText, Legend } from '@/widgets/kit';
import { px, shortHash, useNarrow, useWidth } from './lib';

/*
  Interactivo 3 de m00-l23: ramas como líneas de investigación.
  Pregunta: ¿cómo se reconstruye, semanas después, de dónde sale una figura y qué se probó y se descartó?
  Grafo de commits de un proyecto simulado de cuatro semanas: main, una rama por hipótesis (una fusionada y dos
  abandonadas y archivadas con etiqueta), ejecuciones enlazadas a su commit (cuadrados, uno por semilla), etiquetas de
  resultados y cuatro artefactos del informe. El lector elige un artefacto y sigue su procedencia (artefacto, script,
  ejecuciones, configuración, datos, commit); o pulsa un commit para leer su mensaje y la entrada del cuaderno de
  laboratorio. La figura 5 sale de un árbol con cambios sin commitear: su cadena se rompe.
*/

type Lane = 0 | 1 | 2;
interface Commit {
  id: string;
  t: number;
  lane: Lane;
  parents: string[];
  branch: string;
  date: string;
  msg: string;
  abandoned?: boolean;
  note?: string;
  worktree?: string;
}

const COMMITS: Commit[] = [
  { id: 'm0', t: 0, lane: 0, parents: [], branch: 'main', date: '03 feb', msg: 'inicio: paquete atlas_lab, configs y tests' },
  { id: 'm1', t: 1, lane: 0, parents: ['m0'], branch: 'main', date: '05 feb', msg: 'datos: manifiesto SHA-256 de precios 2019-2024' },
  { id: 'm2', t: 2, lane: 0, parents: ['m1'], branch: 'main', date: '07 feb', msg: 'base: modelo y bucle de entrenamiento de referencia', note: '07 feb. Línea base con configs/base.yaml: 88.1 ± 0.2 (5 semillas). Es la referencia de todas las hipótesis siguientes.' },
  { id: 'w1', t: 3, lane: 1, parents: ['m2'], branch: 'hip/warmup-largo', date: '10 feb', msg: 'hip: warmup lineal de 2000 pasos', note: '10 feb. Hipótesis: con un warmup largo la pérdida no se dispara en la primera época y la precisión final sube. Esperado: +0.5 puntos. Primera prueba con una semilla: 89.2.' },
  { id: 'l1', t: 4, lane: 2, parents: ['m2'], branch: 'hip/label-smoothing', date: '11 feb', msg: 'hip: label smoothing 0.1', abandoned: true, note: '11 feb. Hipótesis: label smoothing 0.1 mejora la calibración sin coste en precisión. Resultado (5 semillas): ECE de 2.1 a 1.4, precisión −0.1 ± 0.3. Decisión: descartar, la calibración no es el objetivo del artículo. Rama archivada con la etiqueta archivo/label-smoothing.' },
  { id: 'w2', t: 5, lane: 1, parents: ['w1'], branch: 'hip/warmup-largo', date: '12 feb', msg: 'warmup: pico de lr 3e-4 (configs/lr3e-4.yaml)' },
  { id: 'm3', t: 6, lane: 0, parents: ['m2', 'w2'], branch: 'main', date: '14 feb', msg: 'merge hip/warmup-largo: +1.3 puntos con 5 semillas', note: '14 feb. Resultado: 89.4 ± 0.2 frente a 88.1 ± 0.2 (5 semillas cada una, mismas semillas). Decisión: fusionar con --no-ff para que la rama quede visible en la historia.' },
  { id: 'm4', t: 7, lane: 0, parents: ['m3'], branch: 'main', date: '16 feb', msg: 'eval: métricas por semilla en runs/<id>/metricas.json' },
  { id: 'm5', t: 8, lane: 0, parents: ['m4'], branch: 'main', date: '18 feb', msg: 'tabla 2: barrido de 5 semillas con base.yaml', worktree: '../atlas', note: '18 feb. Tabla 2 generada con scripts/tabla2.py desde un árbol limpio. Etiqueta res/tabla2-v1.' },
  { id: 'x1', t: 9, lane: 1, parents: ['m5'], branch: 'hip/mixer', date: '19 feb', msg: 'hip: bloque mixer en lugar del MLP', abandoned: true },
  { id: 'x2', t: 10, lane: 1, parents: ['x1'], branch: 'hip/mixer', date: '21 feb', msg: 'mixer: normalización antes del bloque', abandoned: true, worktree: '../atlas-mixer', note: '21 feb. Hipótesis: el bloque mixer supera al MLP. Resultado: 86.2 sin normalización (2 de 5 semillas divergen) y 87.9 ± 0.6 con ella, por debajo de main. Decisión: descartar; queda como resultado negativo en el apéndice (figura A1). Entrenado en un worktree aparte mientras main seguía avanzando.' },
  { id: 'm6', t: 11, lane: 0, parents: ['m5'], branch: 'main', date: '24 feb', msg: 'fig3: reports/make_fig3.py' },
  { id: 'm7', t: 12, lane: 0, parents: ['m6'], branch: 'main', date: '26 feb', msg: 'refactor: datos.py con tests de cargar_datos' },
  { id: 'm8', t: 13, lane: 0, parents: ['m7'], branch: 'main', date: '28 feb', msg: 'docs: README con instrucciones de reproducción', note: '28 feb. La figura 5 se hizo con un cambio sin commitear en modelo.py (prueba rápida de dropout). No es reproducible: hay que rehacerla desde un commit limpio.' },
];
const C = Object.fromEntries(COMMITS.map((c) => [c.id, c])) as Record<string, Commit>;
const COMMIT_EN: Record<string, { msg: string; note?: string }> = {
  m0: { msg: 'start: atlas_lab package, configs and tests' },
  m1: { msg: 'data: SHA-256 manifest of prices 2019–2024' },
  m2: { msg: 'baseline: reference model and training loop', note: '07 Feb. Baseline with configs/base.yaml: 88.1 ± 0.2 (5 seeds). Reference for all subsequent hypotheses.' },
  w1: { msg: 'hypothesis: linear warmup of 2000 steps', note: '10 Feb. Hypothesis: a long warmup prevents loss spikes in the first epoch and raises final accuracy. Expected: +0.5 points. First test with one seed: 89.2.' },
  l1: { msg: 'hypothesis: label smoothing 0.1', note: '11 Feb. Hypothesis: label smoothing 0.1 improves calibration without accuracy cost. Result (5 seeds): ECE 2.1 to 1.4, accuracy −0.1 ± 0.3. Decision: discard; calibration is not the paper’s objective. Branch archived with tag archivo/label-smoothing.' },
  w2: { msg: 'warmup: peak lr 3e-4 (configs/lr3e-4.yaml)' },
  m3: { msg: 'merge hip/warmup-largo: +1.3 points with 5 seeds', note: '14 Feb. Result: 89.4 ± 0.2 versus 88.1 ± 0.2 (5 seeds each, same seeds). Decision: merge with --no-ff so the branch remains visible in history.' },
  m4: { msg: 'eval: per-seed metrics in runs/<id>/metricas.json' },
  m5: { msg: 'table 2: 5-seed sweep with base.yaml', note: '18 Feb. Table 2 generated with scripts/tabla2.py from a clean tree. Tag res/tabla2-v1.' },
  x1: { msg: 'hypothesis: mixer block instead of MLP' },
  x2: { msg: 'mixer: normalization before block', note: '21 Feb. Hypothesis: mixer block beats the MLP. Result: 86.2 without normalization (2 of 5 seeds diverge) and 87.9 ± 0.6 with it, below main. Decision: discard; retain as a negative result in the appendix (figure A1). Trained in a separate worktree while main continued.' },
  m6: { msg: 'fig3: reports/make_fig3.py' }, m7: { msg: 'refactor: datos.py with cargar_datos tests' },
  m8: { msg: 'docs: README with reproduction instructions', note: '28 Feb. Figure 5 was made with an uncommitted change in modelo.py (quick dropout test). It is not reproducible: remake it from a clean commit.' },
};
const artifactEn = (s: string) => s.replace('Figura', 'Figure').replace('Tabla', 'Table');
const metricEn = (s: string) => s.replace('divergen', 'diverge');
const T_MAX = 13;

interface Tag {
  name: string;
  commit: string;
  kind: 'res' | 'archive';
}
const TAGS: Tag[] = [
  { name: 'res/tabla2-v1', commit: 'm5', kind: 'res' },
  { name: 'res/fig3', commit: 'm6', kind: 'res' },
  { name: 'archivo/label-smoothing', commit: 'l1', kind: 'archive' },
  { name: 'archivo/mixer', commit: 'x2', kind: 'archive' },
];

interface Run {
  id: string;
  commit: string;
  seeds: number;
  dir: string;
  metric: string;
  cfg: string;
  dirty?: boolean;
}
const RUNS: Run[] = [
  { id: 'r-base', commit: 'm2', seeds: 5, dir: '2026-02-07_1412', metric: '88.1 ± 0.2', cfg: 'base.yaml' },
  { id: 'r-w1', commit: 'w1', seeds: 1, dir: '2026-02-10_0930', metric: '89.2', cfg: 'base.yaml' },
  { id: 'r-w2', commit: 'w2', seeds: 5, dir: '2026-02-13_1805', metric: '89.4 ± 0.2', cfg: 'lr3e-4.yaml' },
  { id: 'r-ls', commit: 'l1', seeds: 5, dir: '2026-02-11_1120', metric: '88.0 ± 0.3, ECE 1.4', cfg: 'ls01.yaml' },
  { id: 'r-t2', commit: 'm5', seeds: 5, dir: '2026-02-18_1540', metric: '89.5 ± 0.2', cfg: 'base.yaml' },
  { id: 'r-x1', commit: 'x1', seeds: 5, dir: '2026-02-19_2210', metric: '86.2 (2 divergen)', cfg: 'mixer.yaml' },
  { id: 'r-x2', commit: 'x2', seeds: 5, dir: '2026-02-21_0815', metric: '87.9 ± 0.6', cfg: 'mixer.yaml' },
  { id: 'r-f3', commit: 'm6', seeds: 3, dir: '2026-02-24_1610', metric: '89.5 ± 0.1', cfg: 'base.yaml' },
  { id: 'r-f5', commit: 'm8', seeds: 1, dir: '2026-02-28_2345', metric: '89.7', cfg: 'base.yaml', dirty: true },
];
const R = Object.fromEntries(RUNS.map((r) => [r.id, r])) as Record<string, Run>;

type ArtId = 'none' | 'fig3' | 'tab2' | 'fig5' | 'figA1';
interface Artifact {
  id: Exclude<ArtId, 'none'>;
  label: string;
  file: string;
  script: string;
  runs: string[];
}
const ARTS: Artifact[] = [
  { id: 'tab2', label: 'Tabla 2', file: 'reports/tabla2.tex', script: 'scripts/tabla2.py', runs: ['r-t2'] },
  { id: 'fig3', label: 'Figura 3', file: 'reports/figures/fig3.pdf', script: 'reports/make_fig3.py', runs: ['r-f3'] },
  { id: 'fig5', label: 'Figura 5', file: 'reports/figures/fig5.pdf', script: 'notebooks/fig5.ipynb', runs: ['r-f5'] },
  { id: 'figA1', label: 'Figura A1', file: 'reports/figures/figA1.pdf', script: 'reports/make_figA1.py', runs: ['r-base', 'r-ls', 'r-x1', 'r-x2'] },
];
const A = Object.fromEntries(ARTS.map((a) => [a.id, a])) as Record<Exclude<ArtId, 'none'>, Artifact>;

const BRANCH_COLOR: Record<string, string> = { main: 'var(--viz-1)', 'hip/warmup-largo': 'var(--viz-2)', 'hip/mixer': 'var(--viz-6)', 'hip/label-smoothing': 'var(--viz-7)' };
const DATA_SHA = '9c2e41b';
const hashOf = (id: string) => shortHash(COMMITS.findIndex((c) => c.id === id), 77);

export default function ResearchBranchingHistory({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [art, setArt] = useState<ArtId>('fig3');
  const [selC, setSelC] = useState<string | null>(null);
  const [showAband, setShowAband] = useState(true);
  const [showRuns, setShowRuns] = useState(true);
  const [showWt, setShowWt] = useState(false);
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(720);

  const visible = (c: Commit) => showAband || !c.abandoned;
  const mL = narrow ? 14 : 22;
  const mR = narrow ? 14 : 30;
  const sx = (t: number) => px(mL + (t / T_MAX) * (W - mL - mR));
  const laneY = [84, 138, 192];
  const H = 284;
  const artY = H - 30;

  const artifact = art === 'none' ? null : A[art];
  const hiRuns = new Set(artifact ? artifact.runs : []);
  const hiCommits = new Set(artifact ? artifact.runs.map((r) => R[r].commit) : []);
  const dim = (cid: string) => !!artifact && !hiCommits.has(cid);

  const runPos = (r: Run, k: number): [number, number] => {
    const c = C[r.commit];
    const w = narrow ? 4.6 : 7;
    return [px(sx(c.t) - ((r.seeds - 1) * w) / 2 + k * w), laneY[c.lane] + 20];
  };
  const slotX = (i: number) => px(mL + ((i + 0.5) / ARTS.length) * (W - mL - mR));

  const commit = selC ? C[selC] : null;
  const runsOf = (cid: string) => RUNS.filter((r) => r.commit === cid);
  const tagsOf = (cid: string) => TAGS.filter((t) => t.commit === cid);

  const chain = (() => {
    if (!artifact) return null;
    const rs = artifact.runs.map((r) => R[r]);
    const dirty = rs.some((r) => r.dirty);
    const lines: string[] = [`\`${artifact.file}\``, `← \`${artifact.script}\``];
    for (const r of rs) {
      const c = C[r.commit];
      const tg = tagsOf(c.id).map((t) => t.name);
      lines.push(`← \`runs/${r.dir}/\` (${r.seeds} ${english ? (r.seeds === 1 ? 'seed' : 'seeds') : (r.seeds === 1 ? 'semilla' : 'semillas')}: ${english ? metricEn(r.metric) : r.metric})`);
      lines.push(`    commit \`${hashOf(c.id)}${r.dirty ? '-dirty' : ''}\` ${english ? 'on' : 'en'} \`${c.branch}\`${tg.length ? `, ${english ? 'tag' : 'etiqueta'} \`${tg.join('`, `')}\`` : ''}; config \`configs/${r.cfg}\``);
    }
    lines.push(`    ${english ? 'data' : 'datos'} \`${DATA_SHA}\` (${english ? 'hash from' : 'suma de'} data/MANIFEST.sha256${rs.length > 1 ? (english ? ', same for all' : ', la misma en todas') : ''})`);
    return { lines, dirty, aband: rs.some((r) => C[r.commit].abandoned) };
  })();

  const edgePath = (p: Commit, c: Commit) => {
    const x0 = sx(p.t);
    const y0 = laneY[p.lane];
    const x1 = sx(c.t);
    const y1 = laneY[c.lane];
    if (y0 === y1) return `M${x0} ${y0} L${x1} ${y1}`;
    const xm = px((x0 + x1) / 2);
    return `M${x0} ${y0} C${xm} ${y0} ${xm} ${y1} ${x1} ${y1}`;
  };

  const fs = narrow ? 9.5 : 11;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setArt('fig3');
        setSelC(null);
        setShowAband(true);
        setShowRuns(true);
        setShowWt(false);
      }}
      hint={english ? 'Choose a report artifact and follow its provenance to the commit. Select a commit to read its lab notebook entry.' : 'Elige un artefacto del informe y sigue su procedencia hasta el commit. Pulsa un commit para leer su entrada del cuaderno.'}
      controls={
        <>
          <Select
            label={english ? 'Trace provenance of' : 'Seguir la procedencia de'}
            value={art}
            options={[
              { value: 'fig3', label: english ? 'Figure 3' : 'Figura 3' },
              { value: 'tab2', label: english ? 'Table 2' : 'Tabla 2' },
              { value: 'fig5', label: english ? 'Figure 5' : 'Figura 5' },
              { value: 'figA1', label: english ? 'Figure A1 (negative results)' : 'Figura A1 (resultados negativos)' },
              { value: 'none', label: english ? 'None' : 'Ninguno' },
            ]}
            onChange={(v) => setArt(v)}
          />
          <Toggle label={english ? 'Abandoned branches (archived)' : 'Ramas abandonadas (archivadas)'} checked={showAband} onChange={setShowAband} color="var(--viz-7)" />
          <Toggle label={english ? 'Runs (one mark per seed)' : 'Ejecuciones (una marca por semilla)'} checked={showRuns} onChange={setShowRuns} />
          <Toggle label={english ? 'Worktrees from February 19–21' : 'Worktrees del 19 al 21 de febrero'} checked={showWt} onChange={setShowWt} color="var(--viz-6)" />
        </>
      }
      readouts={
        <>
          {chain && (
            <div style={{ minWidth: 0, flexBasis: '100%' }}>
              <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.15rem' }}>{english ? `Provenance of ${artifactEn(artifact!.label)}` : `Procedencia de ${artifact!.label}`}</div>
              <div style={{ font: '400 0.78rem/1.5 var(--font-sans)', overflowWrap: 'anywhere' }}>
                {chain.lines.map((l, i) => (
                  <div key={i} style={{ paddingLeft: l.startsWith('    ') ? '1.1rem' : 0 }}>
                    <RichText text={l.trim()} />
                  </div>
                ))}
              </div>
            </div>
          )}
          {chain?.dirty && (
            <Callout tone="warn">
              <RichText text={english ? 'The run used uncommitted changes (`-dirty`): the commit does not describe the code that ran. The chain breaks here and the figure cannot be reconstructed.' : 'La ejecución se lanzó con cambios sin commitear (`-dirty`): el commit no describe el código que corrió. La cadena se rompe aquí y la figura no se puede reconstruir.'} />
            </Callout>
          )}
          {chain && !chain.dirty && !chain.aband && (
            <Callout tone="good">
              <RichText text={english ? 'Complete chain: with the commit, configuration and data hash, `git worktree add` and the script reproduce the artifact.' : 'Cadena completa: con el commit, la configuración y la suma de los datos, `git worktree add` y el script reproducen el artefacto.'} />
            </Callout>
          )}
          {chain?.aband && (
            <Callout tone="info">
              <RichText text={english ? 'Discarded hypotheses remain in history thanks to their `archivo/...` tags: the appendix cites runs from branches never merged.' : 'Las hipótesis descartadas siguen en la historia gracias a sus etiquetas `archivo/...`: el apéndice cita ejecuciones de ramas que nunca se fusionaron.'} />
            </Callout>
          )}
          {commit && (
            <div style={{ minWidth: 0, flexBasis: '100%', padding: '0.45rem 0.6rem', borderRadius: 'var(--r-md)', background: 'var(--surface)', border: '1px solid var(--line)' }}>
              <div style={{ font: '600 0.8rem var(--font-mono)', overflowWrap: 'anywhere' }}>
                <span style={{ color: BRANCH_COLOR[commit.branch] }}>{hashOf(commit.id)}</span> {english ? COMMIT_EN[commit.id].msg : commit.msg}
              </div>
              <div style={{ font: '400 0.74rem var(--font-sans)', color: 'var(--ink-2)', marginTop: '0.15rem' }}>
                {`${english ? commit.date.replace('feb', 'Feb') : commit.date} · ${commit.branch}${commit.parents.length > 1 ? (english ? ' · merge commit' : ' · commit de fusión') : ''}${tagsOf(commit.id).length ? ` · ${english ? 'tag' : 'etiqueta'} ${tagsOf(commit.id).map((t) => t.name).join(', ')}` : ''}`}
              </div>
              {runsOf(commit.id).map((r) => (
                <div key={r.id} style={{ font: '400 0.76rem var(--font-mono)', marginTop: '0.2rem', overflowWrap: 'anywhere' }}>{`runs/${r.dir}/  ${english ? metricEn(r.metric) : r.metric}${r.dirty ? (english ? '  (dirty tree)' : '  (árbol sucio)') : ''}`}</div>
              ))}
              {commit.note && (
                <div style={{ font: '400 0.78rem/1.45 var(--font-serif)', marginTop: '0.35rem', paddingLeft: '0.55rem', borderLeft: '3px solid var(--line-strong)', color: 'var(--ink)' }}>
                  <span style={{ font: '600 0.72rem var(--font-sans)', color: 'var(--ink-2)' }}>docs/cuaderno.md · </span>
                  {english ? COMMIT_EN[commit.id].note : commit.note}
                </div>
              )}
            </div>
          )}
          {!commit && <div style={{ flexBasis: '100%', font: '400 0.78rem/1.4 var(--font-sans)', color: 'var(--ink-2)' }}>{english ? 'Select a commit in the graph to read its message, runs and notebook entry.' : 'Pulsa un commit del grafo para leer su mensaje, sus ejecuciones y su entrada del cuaderno.'}</div>}
          {showWt && (
            <Callout tone="info">
              <RichText text={english ? 'From February 19–21 two work directories shared the repository: `../atlas` on main (continuing from table 2) and `../atlas-mixer` on `hip/mixer` (long mixer training), each with its own `.venv`. One `.git`, two code versions at once.' : 'Del 19 al 21 de febrero hubo dos directorios de trabajo del mismo repositorio: `../atlas` en main (donde se seguía trabajando a partir de la tabla 2) y `../atlas-mixer` en `hip/mixer` (los entrenamientos largos del mixer), cada uno con su `.venv`. Un solo `.git`, dos versiones del código a la vez.'} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={english ? 'Commit graph with hypothesis branches, runs, tags and artifacts' : 'Grafo de commits con ramas por hipótesis, ejecuciones, etiquetas y artefactos'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {/* nombres de las ramas */}
          {[
            { lane: 0, t: 0, name: 'main', col: BRANCH_COLOR.main, ab: false },
            { lane: 1, t: 3, name: 'hip/warmup-largo', col: BRANCH_COLOR['hip/warmup-largo'], ab: false },
            { lane: 2, t: 4, name: 'hip/label-smoothing', col: BRANCH_COLOR['hip/label-smoothing'], ab: true },
            { lane: 1, t: 9, name: 'hip/mixer', col: BRANCH_COLOR['hip/mixer'], ab: true },
          ]
            .filter((b) => showAband || !b.ab)
            .map((b) => (
              <text key={b.name} x={px(sx(b.t) - 6)} y={laneY[b.lane] - 13} fontSize={fs} fontWeight={600} fill={b.col} textAnchor={b.t === 0 ? 'start' : 'start'} fontFamily="var(--font-mono)">
                {b.name}
              </text>
            ))}
          {/* aristas */}
          {COMMITS.filter(visible).flatMap((c) =>
            c.parents.map((pid) => {
              const p = C[pid];
              const col = BRANCH_COLOR[c.lane === 0 && p.lane !== 0 ? p.branch : c.branch];
              return <path key={`${pid}-${c.id}`} d={edgePath(p, c)} fill="none" stroke={col} strokeWidth={2.5} strokeDasharray={c.abandoned ? '5 4' : undefined} opacity={dim(c.id) && dim(pid) ? 0.35 : 0.9} />;
            }),
          )}
          {/* worktrees */}
          {showWt &&
            ['m5', 'x2'].map((cid) => {
              const c = C[cid];
              if (!visible(c)) return null;
              return <rect key={cid} x={px(sx(c.t) - 12)} y={laneY[c.lane] - 12} width={24} height={24} rx={6} fill="none" stroke="var(--viz-6)" strokeWidth={1.75} strokeDasharray="3 2" />;
            })}
          {/* conexiones artefacto ← ejecuciones */}
          {artifact &&
            showRuns &&
            artifact.runs.map((rid) => {
              const r = R[rid];
              if (!visible(C[r.commit])) return null;
              const [x, y] = runPos(r, (r.seeds - 1) / 2);
              const i = ARTS.findIndex((q) => q.id === artifact.id);
              return <path key={`l-${rid}`} d={`M${x} ${y + 5} C${x} ${artY - 18} ${slotX(i)} ${y + 40} ${slotX(i)} ${artY - 12}`} fill="none" stroke={r.dirty ? 'var(--viz-8)' : 'var(--ink-2)'} strokeWidth={1.4} strokeDasharray={r.dirty ? '4 3' : undefined} />;
            })}
          {/* ejecuciones */}
          {showRuns &&
            RUNS.filter((r) => visible(C[r.commit])).map((r) =>
              Array.from({ length: r.seeds }, (_, k) => {
                const [x, y] = runPos(r, k);
                const hi = hiRuns.has(r.id);
                return (
                  <rect key={`${r.id}-${k}`} x={px(x - (narrow ? 1.9 : 2.75))} y={px(y - (narrow ? 1.9 : 2.75))} width={narrow ? 3.8 : 5.5} height={narrow ? 3.8 : 5.5} rx={1} fill={r.dirty ? 'none' : hi ? 'var(--ink)' : 'var(--ink-3)'} stroke={r.dirty ? 'var(--viz-8)' : 'none'} strokeWidth={1.4} opacity={artifact && !hi ? 0.45 : 1}>
                    <title>{`runs/${r.dir}/ · ${english ? metricEn(r.metric) : r.metric}`}</title>
                  </rect>
                );
              }),
            )}
          {/* commits */}
          {COMMITS.filter(visible).map((c) => {
            const isSel = selC === c.id;
            const col = BRANCH_COLOR[c.branch];
            return (
              <g key={c.id} style={{ cursor: 'pointer' }} onClick={() => setSelC(isSel ? null : c.id)} opacity={dim(c.id) ? 0.4 : 1}>
                <circle cx={sx(c.t)} cy={laneY[c.lane]} r={13} fill="transparent" />
                <circle cx={sx(c.t)} cy={laneY[c.lane]} r={isSel ? 7.5 : 6} fill={c.parents.length > 1 ? 'var(--viz-surface)' : col} stroke={isSel ? 'var(--ink)' : col} strokeWidth={isSel ? 2.5 : 2} />
                <title>{`${hashOf(c.id)} ${english ? COMMIT_EN[c.id].msg : c.msg}`}</title>
              </g>
            );
          })}
          {/* HEAD */}
          <text x={px(sx(13) + 10)} y={laneY[0] + 4} fontSize={fs} fontWeight={700} fill="var(--ink-2)" textAnchor="start">
            {narrow ? '' : 'HEAD'}
          </text>
          {/* etiquetas */}
          {TAGS.filter((t) => visible(C[t.commit])).map((t) => {
            const c = C[t.commit];
            const x = sx(c.t);
            const y = laneY[c.lane];
            const hi = hiCommits.has(t.commit);
            if (t.kind === 'archive') {
              return (
                <g key={t.name}>
                  <text x={px(x + 15)} y={y + 4} fontSize={fs} fill="var(--ink-2)" fontFamily="var(--font-mono)" fontWeight={hi ? 700 : 400}>
                    {t.name}
                  </text>
                </g>
              );
            }
            const up = t.name === 'res/tabla2-v1' ? 36 : 22;
            const anchor = t.name === 'res/tabla2-v1' ? 'end' : 'start';
            return (
              <g key={t.name}>
                <line x1={x} x2={x} y1={y - 8} y2={y - up + 3} stroke="var(--viz-5)" strokeWidth={1.4} />
                <text x={px(x + (anchor === 'end' ? 4 : -4))} y={y - up} fontSize={fs} fill="var(--viz-5)" fontFamily="var(--font-mono)" fontWeight={hi ? 700 : 500} textAnchor={anchor}>
                  {t.name}
                </text>
              </g>
            );
          })}
          {/* artefactos */}
          {ARTS.map((a, i) => {
            const on = artifact?.id === a.id;
            const bw = narrow ? 66 : 92;
            const dirty = a.runs.some((r) => R[r].dirty);
            return (
              <g key={a.id} style={{ cursor: 'pointer' }} onClick={() => setArt(on ? 'none' : a.id)}>
                <rect x={px(slotX(i) - bw / 2)} y={artY - 12} width={bw} height={24} rx={5} fill={on ? 'var(--accent-softer)' : 'var(--surface-2)'} stroke={on ? (dirty ? 'var(--viz-8)' : 'var(--ink)') : 'var(--line-strong)'} strokeWidth={on ? 1.75 : 1} />
                <text x={slotX(i)} y={artY} fontSize={fs + 0.5} textAnchor="middle" dominantBaseline="middle" fill="var(--ink)" fontWeight={on ? 700 : 500}>
                  {english ? artifactEn(a.label) : narrow ? a.label.replace('Figura', 'Fig.') : a.label}
                </text>
              </g>
            );
          })}
          <text x={mL} y={artY - 22} fontSize={fs} fill="var(--ink-2)">
            {english ? 'report artifacts' : 'artefactos del informe'}
          </text>
          {/* eje de fechas */}
          {[0, 4, 8, 13].map((t) => (
            <text key={t} x={sx(t)} y={16} fontSize={fs} textAnchor={t === 0 ? 'start' : t === 13 ? 'end' : 'middle'} fill="var(--viz-text)">
              {english ? COMMITS.find((c) => c.t === t)!.date.replace('feb', 'Feb') : COMMITS.find((c) => c.t === t)!.date}
            </text>
          ))}
        </svg>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: english ? 'commit (hollow: merge)' : 'commit (hueco: fusión)', color: 'var(--viz-1)', kind: 'dot' },
            { label: english ? 'abandoned branch' : 'rama abandonada', color: 'var(--viz-7)', kind: 'dash' },
            { label: english ? 'run, one mark per seed' : 'ejecución, una marca por semilla', color: 'var(--ink-3)', kind: 'area' },
            { label: english ? 'run with dirty tree' : 'ejecución con árbol sucio', color: 'var(--viz-8)', kind: 'dash' },
            { label: english ? 'result tag' : 'etiqueta de resultado', color: 'var(--viz-5)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
