import { useState, type ReactNode } from 'react';
import { Widget, Segmented, Readout, Player, useStepper, RichText } from '@/widgets/kit';
import { PyCode } from './lib';

/* ------------------------------------------------------------------ */
/* Datos: secuencias de mensajes reales del protocolo de Jupyter        */
/* (capturadas con jupyter_client 8 e ipykernel 7; ids abreviados)      */
/* ------------------------------------------------------------------ */

type Lane = 'B' | 'S' | 'K';
type Channel = 'shell' | 'iopub' | 'stdin' | 'rest' | 'signal';

interface Out {
  kind: 'stream' | 'image' | 'error' | 'result';
  text: string;
}
interface CellUi {
  code: string;
  count: string; // ' ', '*', o el número
  outs: Out[];
}
interface Step {
  from: Lane;
  to: Lane;
  channel: Channel;
  type: string;
  msg: string; // JSON del mensaje (resumido)
  note: string;
  busy: boolean;
  cells: CellUi[];
  queue?: string[];
}

const CH_COLOR: Record<Channel, string> = {
  shell: 'var(--viz-1)',
  iopub: 'var(--viz-3)',
  stdin: 'var(--viz-5)',
  rest: 'var(--viz-7)',
  signal: 'var(--viz-8)',
};
const CH_LABEL: Record<Channel, string> = { shell: 'shell', iopub: 'IOPub', stdin: 'stdin', rest: 'REST', signal: 'señal' };

const LANE_X: Record<Lane, number> = { B: 16.67, S: 50, K: 83.33 };

const j = (o: unknown) => JSON.stringify(o, null, 2);
/** Mensaje resumido: las peticiones llevan su propio msg_id y el resto apunta a la petición en parent_header. */
const hdr = (type: string, parent: string, channel: string, content: unknown, id = '…') =>
  type === 'execute_request'
    ? j({ channel, header: { msg_type: type, msg_id: parent }, parent_header: {}, content })
    : j({ channel, header: { msg_type: type, msg_id: id }, parent_header: { msg_id: parent }, content });

/* ---------- escenario 1: imprimir, dibujar y fallar ---------- */
const CODE1 = 'for i in range(4):\n    print("paso", i); time.sleep(0.1)\nplt.plot(perdidas); plt.show()\n1 / 0';
const c1 = (count: string, outs: Out[]): CellUi[] => [{ code: CODE1, count, outs }];
const P1 = '7c1e…';
const OUT_A: Out = { kind: 'stream', text: 'paso 0\npaso 1' };
const OUT_B: Out = { kind: 'stream', text: 'paso 2\npaso 3' };
const OUT_IMG: Out = { kind: 'image', text: '' };
const OUT_ERR: Out = { kind: 'error', text: 'ZeroDivisionError: division by zero' };
const S1: Step[] = [
  {
    from: 'B', to: 'K', channel: 'shell', type: 'execute_request', busy: false, cells: c1('*', []),
    msg: hdr('execute_request', P1, 'shell', { code: 'for i in range(4): …', silent: false, store_history: true, allow_stdin: true, stop_on_error: true }),
    note: 'Shift+Enter: el navegador envía la petición al servidor por WebSocket y el servidor la reenvía al kernel por su socket **shell** (ZeroMQ). El servidor no ejecuta nada: solo enruta. El contador muestra `[*]`: pendiente.',
  },
  {
    from: 'K', to: 'B', channel: 'iopub', type: 'status', busy: true, cells: c1('*', []),
    msg: hdr('status', P1, 'iopub', { execution_state: 'busy' }),
    note: 'El kernel anuncia por **IOPub** que está ocupado. IOPub es un canal de difusión (publicar y suscribir): lo reciben todos los clientes conectados a ese kernel, no solo quien hizo la petición.',
  },
  {
    from: 'K', to: 'B', channel: 'iopub', type: 'execute_input', busy: true, cells: c1('*', []),
    msg: hdr('execute_input', P1, 'iopub', { code: 'for i in range(4): …', execution_count: 7 }),
    note: 'El número de ejecución lo asigna el **kernel** al empezar: es un contador del proceso, que solo crece, no una propiedad del documento.',
  },
  {
    from: 'K', to: 'B', channel: 'iopub', type: 'stream', busy: true, cells: c1('*', [OUT_A]),
    msg: hdr('stream', P1, 'iopub', { name: 'stdout', text: 'paso 0\npaso 1\n' }),
    note: 'Cada `print` no es un mensaje: ipykernel acumula stdout y lo envía, como mucho, cada 0.2 s (`flush_interval`). Por eso la salida llega a trozos mientras la celda sigue corriendo.',
  },
  {
    from: 'K', to: 'B', channel: 'iopub', type: 'stream', busy: true, cells: c1('*', [OUT_A, OUT_B]),
    msg: hdr('stream', P1, 'iopub', { name: 'stdout', text: 'paso 2\npaso 3\n' }),
    note: 'Segundo trozo. Cuántas líneas trae cada uno depende del temporizador, no de tu código.',
  },
  {
    from: 'K', to: 'B', channel: 'iopub', type: 'display_data', busy: true, cells: c1('*', [OUT_A, OUT_B, OUT_IMG]),
    msg: hdr('display_data', P1, 'iopub', { data: { 'image/png': 'iVBORw0KGgoAAAANSUhEUg…', 'text/plain': '<Figure size 640x480 with 1 Axes>' }, metadata: {} }),
    note: 'Una figura viaja como un paquete de varias representaciones (MIME bundle): PNG en base64 y un texto de reserva. El cliente elige la más rica que sabe mostrar. Así funcionan también tablas HTML, LaTeX y widgets.',
  },
  {
    from: 'K', to: 'B', channel: 'iopub', type: 'error', busy: true, cells: c1('*', [OUT_A, OUT_B, OUT_IMG, OUT_ERR]),
    msg: hdr('error', P1, 'iopub', { ename: 'ZeroDivisionError', evalue: 'division by zero', traceback: ['\u001b[31m-----…', '…----> 4 1 / 0', 'ZeroDivisionError: division by zero'] }),
    note: 'La excepción también es un mensaje de datos: nombre, valor y traceback ya formateado (con códigos de color ANSI). Lo que ya se envió, el texto y la figura, se queda en pantalla.',
  },
  {
    from: 'K', to: 'B', channel: 'shell', type: 'execute_reply', busy: true, cells: c1('7', [OUT_A, OUT_B, OUT_IMG, OUT_ERR]),
    msg: hdr('execute_reply', P1, 'shell', { status: 'error', execution_count: 7, ename: 'ZeroDivisionError', evalue: 'division by zero' }),
    note: 'La respuesta vuelve por **shell**, solo a quien preguntó. Va por otro socket que IOPub, así que su orden respecto a los mensajes de IOPub **no está garantizado**: en las capturas reales a veces llega antes que el último trozo de salida.',
  },
  {
    from: 'K', to: 'B', channel: 'iopub', type: 'status', busy: false, cells: c1('7', [OUT_A, OUT_B, OUT_IMG, OUT_ERR]),
    msg: hdr('status', P1, 'iopub', { execution_state: 'idle' }),
    note: 'Inactivo. Un cliente correcto da la celda por terminada cuando tiene **las dos cosas**: `execute_reply` y el `idle` con el mismo `parent_header`. El `msg_id` de la petición enlaza todos estos mensajes.',
  },
];

/* ---------- escenario 2: kernel ocupado, cola e interrupción ---------- */
const CODE_A = 'for epoca in range(1000):\n    paso(); print(epoca)';
const CODE_B = 'len(datos)';
const PA = 'a41d…';
const PB = 'b902…';
const two = (ca: string, oa: Out[], cb: string, ob: Out[] = []): CellUi[] => [
  { code: CODE_A, count: ca, outs: oa },
  { code: CODE_B, count: cb, outs: ob },
];
const E0: Out = { kind: 'stream', text: '0\n1\n2' };
const E1: Out = { kind: 'stream', text: '3\n4\n5' };
const KI: Out = { kind: 'error', text: 'KeyboardInterrupt' };
const S2: Step[] = [
  {
    from: 'B', to: 'K', channel: 'shell', type: 'execute_request', busy: false, cells: two('*', [], ' '),
    msg: hdr('execute_request', PA, 'shell', { code: 'for epoca in range(1000): …', stop_on_error: true }),
    note: 'Lanzas una celda larga, A.',
  },
  { from: 'K', to: 'B', channel: 'iopub', type: 'status', busy: true, cells: two('*', [], ' '), msg: hdr('status', PA, 'iopub', { execution_state: 'busy' }), note: 'El kernel se pone a trabajar en A.' },
  { from: 'K', to: 'B', channel: 'iopub', type: 'execute_input', busy: true, cells: two('*', [], ' '), msg: hdr('execute_input', PA, 'iopub', { execution_count: 8 }), note: 'A recibe el número 8.' },
  { from: 'K', to: 'B', channel: 'iopub', type: 'stream', busy: true, cells: two('*', [E0], ' '), msg: hdr('stream', PA, 'iopub', { name: 'stdout', text: '0\n1\n2\n' }), note: 'Primeras épocas.' },
  {
    from: 'B', to: 'K', channel: 'shell', type: 'execute_request', busy: true, cells: two('*', [E0], '*'), queue: ['B'],
    msg: hdr('execute_request', PB, 'shell', { code: 'len(datos)', stop_on_error: true }),
    note: 'Mientras tanto ejecutas B. La petición **llega** al kernel, pero espera en la cola de shell: el kernel ejecuta una petición cada vez, en un solo hilo. La interfaz, en cambio, responde con normalidad: es otro proceso.',
  },
  { from: 'K', to: 'B', channel: 'iopub', type: 'stream', busy: true, cells: two('*', [E0, E1], '*'), queue: ['B'], msg: hdr('stream', PA, 'iopub', { name: 'stdout', text: '3\n4\n5\n' }), note: 'A sigue imprimiendo. B sigue en `[*]` sin haber empezado.' },
  {
    from: 'B', to: 'S', channel: 'rest', type: 'POST …/interrupt', busy: true, cells: two('*', [E0, E1], '*'), queue: ['B'],
    msg: j({ method: 'POST', url: '/api/kernels/3f2a…/interrupt' }),
    note: 'Pulsas ■. Interrumpir **no** puede ir por shell, que está atascado detrás de A: el navegador llama a la API REST del servidor.',
  },
  {
    from: 'S', to: 'K', channel: 'signal', type: 'SIGINT', busy: true, cells: two('*', [E0, E1], '*'), queue: ['B'],
    msg: j({ interrupt_mode: 'signal', action: 'SIGINT al proceso del kernel (en Windows, un evento equivalente)' }),
    note: 'El servidor envía una señal al proceso (los kernels con `interrupt_mode: "message"` reciben en su lugar un `interrupt_request` por el canal **control**, que tiene su propia cola). En Python, la señal se convierte en `KeyboardInterrupt` en la siguiente instrucción de bytecode; si el hilo está dentro de una rutina en C larga, puede tardar.',
  },
  { from: 'K', to: 'B', channel: 'iopub', type: 'error', busy: true, cells: two('*', [E0, E1, KI], '*'), queue: ['B'], msg: hdr('error', PA, 'iopub', { ename: 'KeyboardInterrupt', evalue: '' }), note: 'A termina con una excepción.' },
  { from: 'K', to: 'B', channel: 'shell', type: 'execute_reply', busy: true, cells: two('8', [E0, E1, KI], '*'), queue: ['B'], msg: hdr('execute_reply', PA, 'shell', { status: 'error', execution_count: 8 }), note: 'Respuesta de A: `status: "error"`.' },
  { from: 'K', to: 'B', channel: 'iopub', type: 'status', busy: false, cells: two('8', [E0, E1, KI], '*'), queue: ['B'], msg: hdr('status', PA, 'iopub', { execution_state: 'idle' }), note: 'El kernel queda libre…' },
  {
    from: 'K', to: 'B', channel: 'shell', type: 'execute_reply', busy: false, cells: two('8', [E0, E1, KI], ' '), queue: [],
    msg: hdr('execute_reply', PB, 'shell', { status: 'aborted' }),
    note: '…pero B **no se ejecuta**. Como A acabó en error y las peticiones llevaban `stop_on_error`, el kernel descarta lo que esperaba en la cola: B recibe `status: "aborted"` sin número de ejecución (ipykernel lo acompaña de un par `status` busy e idle de B por IOPub, pero no hay `execute_input`). Es lo que hace que «ejecutar todo» se detenga en el primer error.',
  },
];

/* ---------- escenario 3: input() y el canal stdin ---------- */
const CODE3 = 'semilla = int(input("Semilla: "))\nprint(semilla * 2)';
const P3 = 'e5b0…';
const c3 = (count: string, outs: Out[]): CellUi[] => [{ code: CODE3, count, outs }];
const S3: Step[] = [
  {
    from: 'B', to: 'K', channel: 'shell', type: 'execute_request', busy: false, cells: c3('*', []),
    msg: hdr('execute_request', P3, 'shell', { code: 'semilla = int(input(…))…', allow_stdin: true }),
    note: 'La petición declara `allow_stdin: true`: este cliente sabe responder preguntas.',
  },
  { from: 'K', to: 'B', channel: 'iopub', type: 'status', busy: true, cells: c3('*', []), msg: hdr('status', P3, 'iopub', { execution_state: 'busy' }), note: 'Ocupado.' },
  { from: 'K', to: 'B', channel: 'iopub', type: 'execute_input', busy: true, cells: c3('*', []), msg: hdr('execute_input', P3, 'iopub', { execution_count: 9 }), note: 'Número 9.' },
  {
    from: 'K', to: 'B', channel: 'stdin', type: 'input_request', busy: true, cells: c3('*', [{ kind: 'stream', text: 'Semilla: ▍' }]),
    msg: hdr('input_request', P3, 'stdin', { prompt: 'Semilla: ', password: false }, '9d0e…'),
    note: '`input()` bloquea el kernel y envía la pregunta por el canal **stdin**, dirigido solo al cliente que hizo la petición. Si el cliente no permite stdin, `input()` lanza `StdinNotImplementedError`.',
  },
  {
    from: 'B', to: 'K', channel: 'stdin', type: 'input_reply', busy: true, cells: c3('*', [{ kind: 'stream', text: 'Semilla: 21' }]),
    msg: hdr('input_reply', '9d0e…', 'stdin', { value: '21' }),
    note: 'Escribes 21 y pulsas Intro: la respuesta vuelve por stdin y `input()` devuelve la cadena `"21"`.',
  },
  { from: 'K', to: 'B', channel: 'iopub', type: 'stream', busy: true, cells: c3('*', [{ kind: 'stream', text: 'Semilla: 21' }, { kind: 'stream', text: '42' }]), msg: hdr('stream', P3, 'iopub', { name: 'stdout', text: '42\n' }), note: 'La ejecución sigue.' },
  { from: 'K', to: 'B', channel: 'shell', type: 'execute_reply', busy: true, cells: c3('9', [{ kind: 'stream', text: 'Semilla: 21' }, { kind: 'stream', text: '42' }]), msg: hdr('execute_reply', P3, 'shell', { status: 'ok', execution_count: 9 }), note: 'Respuesta correcta.' },
  { from: 'K', to: 'B', channel: 'iopub', type: 'status', busy: false, cells: c3('9', [{ kind: 'stream', text: 'Semilla: 21' }, { kind: 'stream', text: '42' }]), msg: hdr('status', P3, 'iopub', { execution_state: 'idle' }), note: 'Inactivo. Quinto canal, que no aparece aquí: **heartbeat**, un eco periódico con el que el cliente sabe si el proceso del kernel sigue vivo.' },
];

const SCEN: Record<string, { steps: Step[]; initial: CellUi[]; intro: string }> = {
  one: { steps: S1, initial: c1(' ', []), intro: 'Una celda que imprime en un bucle, dibuja una figura y lanza una excepción. Ves la secuencia completa: pulsa ▶ para reproducirla o recórrela paso a paso.' },
  busy: { steps: S2, initial: two(' ', [], ' '), intro: 'Una celda larga (A) y, mientras corre, otra (B). Después interrumpes.' },
  stdin: { steps: S3, initial: c3(' ', []), intro: 'Una celda que pide un dato con `input()`.' },
};
type ScenKey = keyof typeof SCEN;

/* ------------------------------------------------------------------ */
/* Dibujo                                                               */
/* ------------------------------------------------------------------ */

const ROW_H = 30;

function Arrow({ step, state }: { step: Step; state: 'current' | 'past' }) {
  const x1 = LANE_X[step.from];
  const x2 = LANE_X[step.to];
  const color = CH_COLOR[step.channel];
  const dir = x2 > x1 ? 1 : -1;
  const via = Math.abs(x2 - x1) > 50; // pasa por el servidor
  const op = state === 'current' ? 1 : 0.45;
  const y = 21;
  const mid = (x1 + x2) / 2;
  return (
    <svg width="100%" height={ROW_H} style={{ display: 'block', overflow: 'visible' }} aria-hidden="true">
      <line x1={`${x1}%`} x2={`${x2}%`} y1={y} y2={y} stroke={color} strokeWidth={state === 'current' ? 2.4 : 1.5} strokeDasharray={step.channel === 'signal' || step.channel === 'rest' ? '5 3' : undefined} opacity={op} />
      {/* punta de flecha: un triángulo anclado en x2, con la orientación de la flecha */}
      <svg x={`${x2}%`} y={y - 5} width={1} height={10} overflow="visible">
        <polygon points={dir > 0 ? '-8,0 0,5 -8,10' : '8,0 0,5 8,10'} fill={color} opacity={op} />
      </svg>
      {via && (
        <circle cx="50%" cy={y} r={3.2} fill="var(--surface)" stroke={color} strokeWidth={1.5} opacity={op} />
      )}
      <text
        x={`${mid}%`}
        y={y - 6}
        textAnchor="middle"
        style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fill: 'var(--ink)', paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3, strokeLinejoin: 'round' }}
        opacity={state === 'current' ? 1 : 0.6}
        fontWeight={state === 'current' ? 700 : 400}
      >
        {step.type}
      </text>
    </svg>
  );
}

function Chip({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
      <span style={{ width: 14, height: 3, borderRadius: 2, background: color }} aria-hidden="true" />
      {children}
    </span>
  );
}

function CellPreview({ cell, label }: { cell: CellUi; label?: string }) {
  return (
    <div style={{ background: 'var(--surface-2)', borderRadius: 6, padding: '0.35rem 0.45rem', minWidth: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '2.4rem minmax(0, 1fr)', gap: '0.35rem' }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', color: cell.count === '*' ? 'var(--viz-2)' : 'var(--ink-3)', textAlign: 'right', paddingTop: 2 }}>
          {label ? `${label} ` : ''}[{cell.count}]
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ overflowX: 'auto', fontSize: '0.74rem', lineHeight: 1.45 }}>
            <PyCode src={cell.code} />
          </div>
          {cell.outs.map((o, i) =>
            o.kind === 'image' ? (
              <svg key={i} viewBox="0 0 120 44" width={120} height={44} style={{ display: 'block', marginTop: 4, background: 'var(--surface)', borderRadius: 4, border: '1px solid var(--line)' }} aria-label="Figura">
                <polyline points="6,8 24,20 42,27 60,31 78,34 96,35 114,36" fill="none" stroke="var(--viz-1)" strokeWidth={2} />
                <line x1={6} y1={40} x2={114} y2={40} stroke="var(--ink-3)" strokeWidth={0.8} />
              </svg>
            ) : (
              <pre
                key={i}
                style={{
                  margin: '0.2rem 0 0',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.72rem',
                  lineHeight: 1.35,
                  whiteSpace: 'pre-wrap',
                  color: o.kind === 'error' ? 'var(--danger-ink)' : 'var(--ink-2)',
                  background: o.kind === 'error' ? 'color-mix(in srgb, var(--danger-ink) 8%, transparent)' : 'transparent',
                  padding: o.kind === 'error' ? '0.1rem 0.3rem' : 0,
                  borderRadius: 4,
                }}
              >
                {o.text}
              </pre>
            ),
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Interactivo 2 de m00-l02: qué viaja cuando pulsas Shift+Enter.
 * Diagrama de secuencia entre navegador, servidor y kernel con los mensajes reales del protocolo (execute_request,
 * status, execute_input, stream, display_data, error, execute_reply, input_request...). A la vez se ve la celda tal
 * como la pinta el cliente y el JSON del mensaje actual. Tres escenarios: salida, figura y error; kernel ocupado con
 * cola e interrupción; y petición de datos por stdin.
 */
export default function MessageFlow() {
  const [scen, setScen] = useState<ScenKey>('one');
  const { steps, initial, intro } = SCEN[scen];
  // estado inicial: la secuencia completa ya dibujada; ▶ la repite desde el principio
  const stepper = useStepper(steps.length + 1, { interval: 1500, startAtEnd: true });
  const k = stepper.step; // 0 = antes de pulsar; k = mensajes ya enviados
  const cur = k > 0 ? steps[k - 1] : null;
  const cells = cur ? cur.cells : initial;
  const busy = cur ? cur.busy : false;
  const queue = cur?.queue ?? [];

  const choose = (v: ScenKey) => {
    setScen(v);
    stepper.setPlaying(false);
    stepper.setStep(SCEN[v].steps.length);
  };

  const lanes: { key: Lane; name: string; sub: string }[] = [
    { key: 'B', name: 'Navegador', sub: 'JupyterLab' },
    { key: 'S', name: 'Servidor', sub: 'jupyter_server' },
    { key: 'K', name: 'Kernel', sub: 'ipykernel' },
  ];

  return (
    <Widget
      layout="bottom"
      hint="Avanza mensaje a mensaje. Fíjate en el canal de cada flecha y en cuándo cambia el contador de la celda."
      onReset={() => choose('one')}
      controls={
        <Segmented
          label="Escenario"
          value={scen}
          onChange={(v) => choose(v as ScenKey)}
          options={[
            { value: 'one', label: 'Salida, figura, error' },
            { value: 'busy', label: 'Kernel ocupado' },
            { value: 'stdin', label: 'input()' },
          ]}
        />
      }
      readouts={
        <>
          <Readout label="Mensajes enviados" value={`${k} de ${steps.length}`} />
          <Readout label="Estado del kernel" value={busy ? 'ocupado' : 'inactivo'} color={busy ? 'var(--viz-2)' : undefined} emphasis={busy} />
          <Readout label="Cola de shell" value={queue.length ? queue.join(', ') : 'vacía'} />
          {scen === 'busy' && <Readout label="Interfaz" value="responde (otro proceso)" />}
        </>
      }
    >
      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', margin: '0 0.15rem 0.6rem' }}>
        <RichText text={intro} />
      </div>

      {/* cabeceras de las tres calles */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.4rem', textAlign: 'center' }}>
        {lanes.map((l) => (
          <div key={l.key} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '0.3rem 0.2rem', background: 'var(--surface-2)', minWidth: 0 }}>
            <div style={{ fontWeight: 650, fontSize: 'var(--text-sm)', color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              {l.name}
              {l.key === 'K' && (
                <span
                  title={busy ? 'ocupado' : 'inactivo'}
                  style={{ width: 10, height: 10, borderRadius: '50%', border: '2px solid var(--ink-2)', background: busy ? 'var(--ink-2)' : 'transparent', display: 'inline-block' }}
                />
              )}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--ink-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.sub}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', fontSize: '0.68rem', color: 'var(--ink-3)', textAlign: 'center', margin: '0.2rem 0 0' }}>
        <span>WebSocket y HTTP (JSON)</span>
        <span>ZeroMQ (5 canales)</span>
      </div>

      {/* diagrama de secuencia */}
      <div style={{ position: 'relative', marginTop: '0.2rem' }}>
        <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
          {(['B', 'S', 'K'] as Lane[]).map((l) => (
            <line key={l} x1={`${LANE_X[l]}%`} x2={`${LANE_X[l]}%`} y1={0} y2="100%" stroke="var(--line-strong)" strokeDasharray="3 4" />
          ))}
        </svg>
        <div style={{ position: 'relative', minHeight: ROW_H * steps.length }} role="list" aria-label="Mensajes enviados">
          {steps.slice(0, k).map((s, i) => (
            <div key={`${scen}-${i}`} role="listitem" aria-label={`${s.type} por ${CH_LABEL[s.channel]}`}>
              <Arrow step={s} state={i === k - 1 ? 'current' : 'past'} />
            </div>
          ))}
          {queue.length > 0 && (
            <div
              style={{
                position: 'absolute',
                right: 0,
                bottom: 4,
                fontSize: 'var(--text-xs)',
                border: '1px dashed var(--viz-1)',
                borderRadius: 6,
                padding: '0.1rem 0.4rem',
                background: 'var(--surface)',
                color: 'var(--ink-2)',
              }}
            >
              en cola: {queue.join(', ')}
            </div>
          )}
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 0.9rem', margin: '0.4rem 0.15rem 0.6rem' }}>
        {(['shell', 'iopub', 'stdin', 'rest', 'signal'] as Channel[])
          .filter((c) => steps.some((s) => s.channel === c))
          .map((c) => (
            <Chip key={c} color={CH_COLOR[c]}>
              {CH_LABEL[c]}
            </Chip>
          ))}
      </div>

      <Player stepper={stepper} label={(s) => (s === 0 ? 'antes de Shift+Enter' : `${s}. ${steps[s - 1].type}`)} />

      {/* explicación, celda y mensaje */}
      <div
        style={{
          margin: '0.6rem 0 0',
          padding: '0.5rem 0.65rem',
          borderLeft: `3px solid ${cur ? CH_COLOR[cur.channel] : 'var(--line)'}`,
          background: 'var(--surface-2)',
          borderRadius: 6,
          fontSize: 'var(--text-sm)',
          color: 'var(--ink)',
          minHeight: '3.2rem',
        }}
      >
        <RichText text={cur ? cur.note : 'Nada ha salido todavía del navegador. El kernel está inactivo y esperando.'} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: '0.7rem', marginTop: '0.7rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.3rem' }}>Lo que ves en el notebook</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {cells.map((c, i) => (
              <CellPreview key={i} cell={c} label={cells.length > 1 ? String.fromCharCode(65 + i) : undefined} />
            ))}
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.3rem' }}>Mensaje actual (resumido)</div>
          <pre
            style={{
              margin: 0,
              fontFamily: 'var(--font-mono)',
              fontSize: '0.7rem',
              lineHeight: 1.4,
              background: 'var(--surface-sunken)',
              border: '1px solid var(--line)',
              borderRadius: 6,
              padding: '0.45rem 0.55rem',
              overflowX: 'auto',
              color: 'var(--ink-2)',
              maxHeight: 260,
            }}
          >
            {cur ? cur.msg : '(ninguno)'}
          </pre>
        </div>
      </div>
    </Widget>
  );
}
