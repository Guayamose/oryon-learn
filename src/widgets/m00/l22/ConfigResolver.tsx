import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Widget, Segmented, Select, Readout, Callout, Legend } from '@/widgets/kit';
import { resolveConfig, fmtValue, GROUPS, MONO, useWidth, type Mode, type Origin, type Leaf } from './lib';

/*
  Interactivo 2 de m00-l22: resolución de configuraciones.
  Pregunta: ¿de dónde sale cada valor de la configuración efectiva, y qué errores se detectan antes de entrenar?
  Una configuración al estilo de Hydra: config.yaml con valores por defecto y una lista de grupos (model, data, optim),
  cada uno con un fichero por opción, y una interpolación (sched.max_lr = ${optim.lr}). El lector escribe la línea de
  comandos y ve el árbol resuelto con el origen de cada valor. Tres niveles de validación: un dict.update casero, el
  modo struct de OmegaConf (claves) y una configuración tipada con dataclasses (claves y tipos).
*/

const EXAMPLES: { value: string; label: string; cmd: string }[] = [
  { value: 'ok', label: 'Correcta', cmd: 'model=transformer optim.lr=3e-4 model.n_layers=8 data.batch_size=32' },
  { value: 'typo', label: 'Errata en una clave', cmd: 'model=transformer optim.lrr=3e-4 model.n_layers=8' },
  { value: 'type', label: 'Valor de otro tipo', cmd: 'model=transformer model.n_layers=seis data.augment=no' },
  { value: 'group', label: 'Clave de otro grupo', cmd: 'optim.momentum=0.8 optim.lr=0.05' },
  { value: 'add', label: 'Añadir con +', cmd: '+trainer.compile=true seed=1 steps=50000' },
  { value: 'opt', label: 'Opción inexistente', cmd: 'model=resnet optim=sgd optim.momentum=0.95' },
  { value: 'interp', label: 'Romper la interpolación', cmd: 'optim.lr=3e-4 sched.max_lr=1e-3' },
];

const MODE_LABEL: Record<Mode, string> = { plain: 'dict.update', struct: 'struct', typed: 'tipada' };
const ORIGIN: Record<Origin, { label: string; color: string }> = {
  default: { label: 'por defecto', color: 'var(--ink-3)' },
  group: { label: 'grupo', color: 'var(--viz-3)' },
  cli: { label: 'línea de comandos', color: 'var(--viz-2)' },
  interp: { label: 'interpolación', color: 'var(--viz-7)' },
};
const ORIGIN_EN: Record<Origin, string> = { default: 'default', group: 'group', cli: 'command line', interp: 'interpolation' };
const EXAMPLES_EN: Record<string, string> = { ok: 'Valid', typo: 'Typo in a key', type: 'Value of another type', group: 'Key from another group', add: 'Add with +', opt: 'Nonexistent option', interp: 'Break the interpolation' };

/** Translate generated diagnostic prose without changing any resolved value or token. */
function issueEnglish(s: string): string {
  return s
    .replace(/^El grupo (.*?) no tiene la opción (.*?)\. Opciones:/, 'Group $1 has no option $2. Options:')
    .replace('Sintaxis no reconocida: se espera `clave=valor`, `+clave=valor`, `++clave=valor` o `~clave`.', 'Unrecognized syntax: expected `clave=valor`, `+clave=valor`, `++clave=valor` or `~clave`.')
    .replace(/(.*?) es un nodo con hijos, no un valor; sobrescribe una de sus claves/, '$1 is a node with children, not a value; override one of its keys')
    .replace(/No se puede borrar (.*?): no existe\./, 'Cannot delete $1: it does not exist.')
    .replace(/(.*?) es un campo del esquema: en una configuración tipada no se puede borrar\./, '$1 is a schema field: it cannot be deleted in a typed configuration.')
    .replace(/Se borra (.*?): el código que la lea fallará \(o usará otro valor por defecto\) durante el entrenamiento\./, '$1 is deleted: code reading it will fail (or use another default) during training.')
    .replace(' no está en el esquema.', ' is not in the schema.').replace(' no existe.', ' does not exist.')
    .replace(/ La declara (.*?), pero el grupo (.*?) es (.*?)\./, ' It is declared by $1, but group $2 is $3.')
    .replace(/ ¿Querías decir (.*?)\?/, ' Did you mean $1?')
    .replace(' Una dataclass no admite claves nuevas: hay que declararlas.', ' A dataclass cannot accept new keys: declare them first.')
    .replace(' Para añadirla a propósito, ', ' To add it intentionally, ')
    .replace(' no existía y se ha creado en silencio.', ' did not exist and was silently created.')
    .replace(' El código seguirá leyendo el valor de siempre.', ' The code will continue reading the old value.')
    .replace(/(.*?) ya existe: `\+` solo añade claves nuevas\. Usa (.*?) \(o `\+\+` para «añadir o sobrescribir»\)\./, '$1 already exists: `+` only adds new keys. Use $2 (or `++` to add or override).')
    .replace(/(.*?) es (.*?) y (.*?) no se puede convertir a (.*?)\./, '$1 is $2 and $3 cannot be converted to $4.')
    .replace(/(.*?) queda como (.*?) y el código espera (.*?): el fallo, si llega, llegará al usarla\./, '$1 becomes $2 and the code expects $3: any failure occurs when it is used.')
    .replace(', pero ', ', but ').replace(' no existe.', ' does not exist.')
    .replace('clave nueva: nadie la lee', 'new key: nobody reads it')
    .replace(/^es (.*?), se esperaba (.*)$/, 'is $1, expected $2');
}

/** Texto con `código` entre comillas invertidas (sin pasar por KaTeX: los mensajes contienen ${...}). */
function Code({ text }: { text: string }) {
  const parts = text.split('`');
  return (
    <>
      {parts.map((s, i) =>
        i % 2 ? (
          <code key={i} style={{ ...MONO, fontSize: '0.92em', background: 'var(--surface-sunken)', padding: '0 0.2em', borderRadius: 3 }}>
            {s}
          </code>
        ) : (
          <Fragment key={i}>{s}</Fragment>
        ),
      )}
    </>
  );
}

export default function ConfigResolver({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [cmd, setCmd] = useState(EXAMPLES[0].cmd);
  const [ex, setEx] = useState('ok');
  const [mode, setMode] = useState<Mode>('typed');
  const [ref, W] = useWidth<HTMLDivElement>(640);
  const narrow = W < 500;

  const r = useMemo(() => resolveConfig(cmd, mode), [cmd, mode]);
  const counts = useMemo(() => {
    const c: Record<Origin, number> = { default: 0, group: 0, cli: 0, interp: 0 };
    for (const l of r.leaves) c[l.origin]++;
    return c;
  }, [r]);

  // filas agrupadas por sección
  const sections = useMemo(() => {
    const out: { head: string; source?: string; leaves: Leaf[] }[] = [];
    for (const l of r.leaves) {
      const parts = l.path.split('.');
      const head = parts.length > 1 ? parts[0] : '';
      let s = out.find((o) => o.head === head);
      if (!s) {
        s = { head, source: head in GROUPS ? `${head}/${r.groups[head]}.yaml` : undefined, leaves: [] };
        out.push(s);
      }
      s.leaves.push(l);
    }
    return out;
  }, [r]);

  const blocked = r.errors.length > 0 && mode !== 'plain';
  const status: { tone: 'good' | 'warn' | 'info'; body: ReactNode } = english ? (blocked
    ? { tone: 'good', body: <>The launcher refuses to train: {r.errors.length} error{r.errors.length === 1 ? '' : 's'} detected in milliseconds, before allocating the GPU.</> }
    : r.errors.length ? { tone: 'warn', body: <Code text="Syntax or group errors cannot even be applied by `dict.update`: the rest is applied and training starts anyway." /> }
    : r.latent.length ? { tone: 'warn', body: <>Training starts, but {r.latent.length} latent problem{r.latent.length === 1 ? '' : 's'} remain: they may be discovered midway through training or never.</> }
    : { tone: 'good', body: <>Valid configuration. The resolved configuration fingerprint names the run directory.</> }) : blocked
    ? { tone: 'good', body: <>El lanzador se niega a entrenar: {r.errors.length === 1 ? 'un error detectado' : `${r.errors.length} errores detectados`} en milisegundos, antes de reservar la GPU.</> }
    : r.errors.length
      ? { tone: 'warn', body: <Code text="Hay errores de sintaxis o de grupo, que ni siquiera un `dict.update` puede aplicar: el resto se aplica y el entrenamiento arranca igual." /> }
      : r.latent.length
        ? { tone: 'warn', body: <>El entrenamiento arranca, pero {r.latent.length === 1 ? 'queda un problema latente' : `quedan ${r.latent.length} problemas latentes`}: se descubrirán a mitad del entrenamiento o nunca.</> }
        : { tone: 'good', body: <>Configuración válida. La huella de la configuración resuelta da nombre al directorio de la ejecución.</> };

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setCmd(EXAMPLES[0].cmd);
        setEx('ok');
        setMode('typed');
      }}
      hint={english ? 'Edit the command line or choose an example. Switch validation between dict.update, struct and typed on the same example to compare what is detected before training.' : 'Edita la línea de comandos o elige un ejemplo. Cambia la validación entre dict.update, struct y tipada con el mismo ejemplo y compara qué se detecta antes de entrenar.'}
      readouts={
        <>
          <Readout label={english ? 'Errors before training' : 'Errores antes de entrenar'} value={String(r.errors.length)} emphasis={blocked} />
          <Readout label={english ? 'Latent problems' : 'Problemas latentes'} value={String(r.latent.length)} />
          <Readout label={english ? 'Origin: default / group / CLI / interp.' : 'Origen: defecto / grupo / CLI / interp.'} value={`${counts.default} / ${counts.group} / ${counts.cli} / ${counts.interp}`} />
          <Readout label={english ? 'Run directory' : 'Directorio de la ejecución'} value={r.errors.length && mode !== 'plain' ? (english ? 'not created' : 'no se crea') : `runs/20261027-140311-${r.hash}`} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem 1.25rem', alignItems: 'flex-end', marginBottom: '0.7rem' }}>
          <div style={{ flex: '1 1 260px', minWidth: 0 }}>
          <Select
            label={english ? 'Example' : 'Ejemplo'}
            value={ex}
            options={[...EXAMPLES.map((e) => ({ value: e.value, label: english ? EXAMPLES_EN[e.value] : e.label })), ...(ex === 'custom' ? [{ value: 'custom', label: english ? 'Edited manually' : 'Editado a mano' }] : [])]}
            onChange={(k) => {
              setEx(k);
              const e = EXAMPLES.find((x) => x.value === k);
              if (e) setCmd(e.cmd);
            }}
          />
          </div>
          <div style={{ flex: '0 1 auto', minWidth: 0 }}>
            <Segmented label={english ? 'Validation' : 'Validación'} value={mode} options={(['plain', 'struct', 'typed'] as Mode[]).map((m) => ({ value: m, label: english && m === 'typed' ? 'typed' : MODE_LABEL[m] }))} onChange={setMode} />
          </div>
        </div>
        <label style={{ display: 'block', font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.25rem' }} htmlFor="cfg-cmd">
          {english ? 'Command line' : 'Línea de comandos'}
        </label>
        <div style={{ display: 'flex', alignItems: 'stretch', minWidth: 0, border: '1px solid var(--line-strong)', borderRadius: 'var(--r-sm)', background: 'var(--surface-sunken)', overflow: 'hidden' }}>
          {!narrow && (
            <span style={{ ...MONO, fontSize: '0.82rem', color: 'var(--ink-3)', padding: '0.45rem 0 0.45rem 0.6rem', whiteSpace: 'nowrap' }}>python train.py</span>
          )}
          <textarea
            id="cfg-cmd"
            value={cmd}
            rows={narrow ? 3 : 1}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => {
              setCmd(e.target.value);
              setEx('custom');
            }}
            style={{ ...MONO, flex: '1 1 auto', minWidth: 0, fontSize: '0.82rem', lineHeight: 1.45, color: 'var(--ink)', background: 'transparent', border: 'none', outline: 'none', padding: '0.45rem 0.6rem', resize: 'none', overflow: 'hidden' }}
          />
        </div>

        {(r.errors.length > 0 || r.latent.length > 0) && (
          <div style={{ marginTop: '0.5rem', display: 'grid', gap: '0.3rem' }}>
            {r.errors.map((e, i) => (
              <Issue key={`e${i}`} kind="error" token={e.token} msg={english ? issueEnglish(e.message) : e.message} english={english} />
            ))}
            {r.latent.map((e, i) => (
              <Issue key={`l${i}`} kind="latent" token={e.token} msg={english ? issueEnglish(e.message) : e.message} english={english} />
            ))}
          </div>
        )}

        <div style={{ marginTop: '0.6rem' }}>
          <Callout tone={status.tone}>{status.body}</Callout>
        </div>

        <div style={{ marginTop: '0.6rem', font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>{english ? 'Resolved configuration' : 'Configuración resuelta'}</div>
        <div
          style={{
            marginTop: '0.25rem',
            border: '1px solid var(--line)',
            borderRadius: 'var(--r-sm)',
            background: 'var(--surface)',
            padding: '0.35rem 0.5rem',
            display: 'grid',
            gridTemplateColumns: narrow ? 'minmax(0, 1fr) auto' : 'minmax(0, 1.1fr) minmax(0, 1fr) minmax(0, 0.55fr) minmax(0, 1.25fr)',
            columnGap: '0.6rem',
            rowGap: '0.12rem',
            alignItems: 'baseline',
            fontSize: '0.8rem',
          }}
        >
          {sections.map((s) => (
            <Fragment key={s.head || 'root'}>
              {s.head && (
                <div style={{ gridColumn: '1 / -1', ...MONO, color: 'var(--ink)', fontWeight: 600, marginTop: '0.3rem' }}>
                  {s.head}:{s.source && <span style={{ fontWeight: 400, color: 'var(--ink-3)' }}>{`  # ${s.source}`}</span>}
                </div>
              )}
              {s.leaves.map((l) => (
                <Row key={l.path} l={l} indent={!!s.head} narrow={narrow} english={english} />
              ))}
            </Fragment>
          ))}
        </div>
        <div style={{ marginTop: '0.4rem' }}>
          <Legend items={(Object.keys(ORIGIN) as Origin[]).map((o) => ({ label: english ? ORIGIN_EN[o] : ORIGIN[o].label, color: ORIGIN[o].color, kind: 'dot' as const }))} />
        </div>
      </div>
    </Widget>
  );
}

function Row({ l, indent, narrow, english }: { l: Leaf; indent: boolean; narrow: boolean; english: boolean }) {
  const key = l.path.split('.').slice(-1)[0];
  const o = ORIGIN[l.origin];
  const val = fmtValue(l.value, l.kind);
  const keyCell = (
    <span style={{ ...MONO, color: l.declared ? 'var(--ink-2)' : 'var(--ink)', paddingLeft: indent ? '1.1em' : 0, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
      {key}:{narrow && <span style={{ color: 'var(--ink)' }}>{` ${val}`}</span>}
    </span>
  );
  const originCell = (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--ink-2)', fontSize: '0.76rem', minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden' }}>
      <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: o.color, flex: '0 0 auto' }} />
      {narrow ? (english ? ORIGIN_EN[l.origin].replace('command line', 'CLI') : o.label.replace('línea de comandos', 'CLI')) : l.origin === 'group' || l.origin === 'interp' ? `${english ? ORIGIN_EN[l.origin] : o.label}: ${l.source}` : english ? ORIGIN_EN[l.origin] : o.label}
    </span>
  );
  if (narrow)
    return (
      <>
        <span style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
          {keyCell}
          {l.latent && <span aria-label={english ? issueEnglish(l.latent) : l.latent} title={english ? issueEnglish(l.latent) : l.latent} style={{ width: 7, height: 7, borderRadius: 4, background: 'var(--status-warning)', flex: '0 0 auto' }} />}
        </span>
        {originCell}
      </>
    );
  return (
    <>
      {keyCell}
      <span style={{ ...MONO, color: 'var(--ink)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{val}</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'var(--ink-3)', fontSize: '0.74rem', minWidth: 0 }}>
        {l.latent && <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 4, background: 'var(--status-warning)', flex: '0 0 auto' }} />}
        <span style={{ color: l.latent ? 'var(--ink)' : 'var(--ink-3)' }}>{l.kind}</span>
      </span>
      {originCell}
    </>
  );
}

function Issue({ kind, token, msg, english }: { kind: 'error' | 'latent'; token: string; msg: string; english: boolean }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: '0.45rem', alignItems: 'start', fontSize: '0.8rem', lineHeight: 1.4, color: 'var(--ink)' }}>
      <span
        style={{
          font: '700 0.7rem var(--font-sans)',
          color: 'var(--ink)',
          border: `1.5px solid ${kind === 'error' ? 'var(--status-critical)' : 'var(--status-warning)'}`,
          borderRadius: 'var(--r-pill)',
          padding: '0.05rem 0.45rem',
          marginTop: '0.05rem',
          whiteSpace: 'nowrap',
        }}
      >
        {kind === 'error' ? 'error' : english ? 'latent' : 'latente'}
      </span>
      <span style={{ minWidth: 0 }}>
        <code style={{ ...MONO, fontSize: '0.92em', color: 'var(--ink-2)' }}>{token}</code>
        {': '}
        <Code text={msg} />
      </span>
    </div>
  );
}
