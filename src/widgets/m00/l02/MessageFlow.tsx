import type { Locale } from '@/lib/i18n';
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
  noteEn: string;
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
    note: 'Shift+Enter: el navegador envía la petición al servidor por WebSocket y el servidor la reenvía al kernel por su socket **shell** (ZeroMQ). El servidor no ejecuta nada: solo enruta. El contador muestra `[*]`: pendiente.', noteEn: "Shift+Enter sends the request from the browser to the server over WebSocket. The server routes it to the kernel on the **shell** socket (ZeroMQ). The `[*]` counter means the run is pending.",
  },
  {
    from: 'K', to: 'B', channel: 'iopub', type: 'status', busy: true, cells: c1('*', []),
    msg: hdr('status', P1, 'iopub', { execution_state: 'busy' }),
    note: 'El kernel anuncia por **IOPub** que está ocupado. IOPub es un canal de difusión (publicar y suscribir): lo reciben todos los clientes conectados a ese kernel, no solo quien hizo la petición.', noteEn: "The kernel announces its busy state over **IOPub**. This publish–subscribe channel broadcasts to all clients connected to the kernel.",
  },
  {
    from: 'K', to: 'B', channel: 'iopub', type: 'execute_input', busy: true, cells: c1('*', []),
    msg: hdr('execute_input', P1, 'iopub', { code: 'for i in range(4): …', execution_count: 7 }),
    note: 'El número de ejecución lo asigna el **kernel** al empezar: es un contador del proceso, que solo crece, no una propiedad del documento.', noteEn: "The **kernel** assigns the execution number when it starts. This is a monotonically increasing counter for the process.",
  },
  {
    from: 'K', to: 'B', channel: 'iopub', type: 'stream', busy: true, cells: c1('*', [OUT_A]),
    msg: hdr('stream', P1, 'iopub', { name: 'stdout', text: 'paso 0\npaso 1\n' }),
    note: 'Cada `print` no es un mensaje: ipykernel acumula stdout y lo envía, como mucho, cada 0.2 s (`flush_interval`). Por eso la salida llega a trozos mientras la celda sigue corriendo.', noteEn: "ipykernel batches stdout from `print` calls and sends at most one chunk per 0.2 s (`flush_interval`). Output can arrive in chunks while the cell is still running.",
  },
  {
    from: 'K', to: 'B', channel: 'iopub', type: 'stream', busy: true, cells: c1('*', [OUT_A, OUT_B]),
    msg: hdr('stream', P1, 'iopub', { name: 'stdout', text: 'paso 2\npaso 3\n' }),
    note: 'Segundo trozo. Cuántas líneas trae cada uno depende del temporizador, no de tu código.', noteEn: "Second chunk. The timer determines how many lines each chunk contains.",
  },
  {
    from: 'K', to: 'B', channel: 'iopub', type: 'display_data', busy: true, cells: c1('*', [OUT_A, OUT_B, OUT_IMG]),
    msg: hdr('display_data', P1, 'iopub', { data: { 'image/png': 'iVBORw0KGgoAAAANSUhEUg…', 'text/plain': '<Figure size 640x480 with 1 Axes>' }, metadata: {} }),
    note: 'Una figura viaja como un paquete de varias representaciones (MIME bundle): PNG en base64 y un texto de reserva. El cliente elige la más rica que sabe mostrar. Así funcionan también tablas HTML, LaTeX y widgets.', noteEn: "A figure travels as a MIME bundle with several representations, including base64 PNG and fallback text. The client chooses the richest representation it can display. HTML tables, LaTeX, and widgets use the same mechanism.",
  },
  {
    from: 'K', to: 'B', channel: 'iopub', type: 'error', busy: true, cells: c1('*', [OUT_A, OUT_B, OUT_IMG, OUT_ERR]),
    msg: hdr('error', P1, 'iopub', { ename: 'ZeroDivisionError', evalue: 'division by zero', traceback: ['\u001b[31m-----…', '…----> 4 1 / 0', 'ZeroDivisionError: division by zero'] }),
    note: 'La excepción también es un mensaje de datos: nombre, valor y traceback ya formateado (con códigos de color ANSI). Lo que ya se envió, el texto y la figura, se queda en pantalla.', noteEn: "The exception is another data message, containing its name, value, and a formatted traceback with ANSI color codes. The text and figure that arrived earlier stay visible.",
  },
  {
    from: 'K', to: 'B', channel: 'shell', type: 'execute_reply', busy: true, cells: c1('7', [OUT_A, OUT_B, OUT_IMG, OUT_ERR]),
    msg: hdr('execute_reply', P1, 'shell', { status: 'error', execution_count: 7, ename: 'ZeroDivisionError', evalue: 'division by zero' }),
    note: 'La respuesta vuelve por **shell**, solo a quien preguntó. Va por otro socket que IOPub, así que su orden respecto a los mensajes de IOPub **no está garantizado**: en las capturas reales a veces llega antes que el último trozo de salida.', noteEn: "The reply goes back over **shell** to the requesting client only. It uses a different socket from IOPub, so ordering across the channels is **not guaranteed**. In captures it sometimes arrives before the last output chunk.",
  },
  {
    from: 'K', to: 'B', channel: 'iopub', type: 'status', busy: false, cells: c1('7', [OUT_A, OUT_B, OUT_IMG, OUT_ERR]),
    msg: hdr('status', P1, 'iopub', { execution_state: 'idle' }),
    note: 'Inactivo. Un cliente correcto da la celda por terminada cuando tiene **las dos cosas**: `execute_reply` y el `idle` con el mismo `parent_header`. El `msg_id` de la petición enlaza todos estos mensajes.', noteEn: "Idle. A client marks the cell complete after receiving **both** `execute_reply` and `idle` with the same `parent_header`. The request's `msg_id` links these messages.",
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
    note: 'Lanzas una celda larga, A.', noteEn: "You start a long-running cell, A.",
  },
  { from: 'K', to: 'B', channel: 'iopub', type: 'status', busy: true, cells: two('*', [], ' '), msg: hdr('status', PA, 'iopub', { execution_state: 'busy' }), note: 'El kernel se pone a trabajar en A.', noteEn: "The kernel starts working on A." },
  { from: 'K', to: 'B', channel: 'iopub', type: 'execute_input', busy: true, cells: two('*', [], ' '), msg: hdr('execute_input', PA, 'iopub', { execution_count: 8 }), note: 'A recibe el número 8.', noteEn: "A is assigned execution number 8." },
  { from: 'K', to: 'B', channel: 'iopub', type: 'stream', busy: true, cells: two('*', [E0], ' '), msg: hdr('stream', PA, 'iopub', { name: 'stdout', text: '0\n1\n2\n' }), note: 'Primeras épocas.', noteEn: "First epochs." },
  {
    from: 'B', to: 'K', channel: 'shell', type: 'execute_request', busy: true, cells: two('*', [E0], '*'), queue: ['B'],
    msg: hdr('execute_request', PB, 'shell', { code: 'len(datos)', stop_on_error: true }),
    note: 'Mientras tanto ejecutas B. La petición **llega** al kernel, pero espera en la cola de shell: el kernel ejecuta una petición cada vez, en un solo hilo. La interfaz, en cambio, responde con normalidad: es otro proceso.', noteEn: "You also run B. Its request **reaches** the kernel and waits in the shell queue. The kernel runs one request at a time on one thread. The interface stays responsive in a separate process.",
  },
  { from: 'K', to: 'B', channel: 'iopub', type: 'stream', busy: true, cells: two('*', [E0, E1], '*'), queue: ['B'], msg: hdr('stream', PA, 'iopub', { name: 'stdout', text: '3\n4\n5\n' }), note: 'A sigue imprimiendo. B sigue en `[*]` sin haber empezado.', noteEn: "A is still printing. B still shows `[*]` and has yet to start." },
  {
    from: 'B', to: 'S', channel: 'rest', type: 'POST …/interrupt', busy: true, cells: two('*', [E0, E1], '*'), queue: ['B'],
    msg: j({ method: 'POST', url: '/api/kernels/3f2a…/interrupt' }),
    note: 'Pulsas ■. Interrumpir **no** puede ir por shell, que está atascado detrás de A: el navegador llama a la API REST del servidor.', noteEn: "You press ■. The shell queue is blocked behind A, so the browser requests an interrupt through the server's REST API.",
  },
  {
    from: 'S', to: 'K', channel: 'signal', type: 'SIGINT', busy: true, cells: two('*', [E0, E1], '*'), queue: ['B'],
    msg: j({ interrupt_mode: 'signal', action: 'SIGINT al proceso del kernel (en Windows, un evento equivalente)' }),
    note: 'El servidor envía una señal al proceso (los kernels con `interrupt_mode: "message"` reciben en su lugar un `interrupt_request` por el canal **control**, que tiene su propia cola). En Python, la señal se convierte en `KeyboardInterrupt` en la siguiente instrucción de bytecode; si el hilo está dentro de una rutina en C larga, puede tardar.', noteEn: "The server signals the process. Kernels with `interrupt_mode: \"message\"` receive an `interrupt_request` over the separately queued **control** channel. Python raises `KeyboardInterrupt` at the next bytecode instruction. A long C routine can delay it.",
  },
  { from: 'K', to: 'B', channel: 'iopub', type: 'error', busy: true, cells: two('*', [E0, E1, KI], '*'), queue: ['B'], msg: hdr('error', PA, 'iopub', { ename: 'KeyboardInterrupt', evalue: '' }), note: 'A termina con una excepción.', noteEn: "A ends with an exception." },
  { from: 'K', to: 'B', channel: 'shell', type: 'execute_reply', busy: true, cells: two('8', [E0, E1, KI], '*'), queue: ['B'], msg: hdr('execute_reply', PA, 'shell', { status: 'error', execution_count: 8 }), note: 'Respuesta de A: `status: "error"`.', noteEn: "A replies with `status: \"error\"`." },
  { from: 'K', to: 'B', channel: 'iopub', type: 'status', busy: false, cells: two('8', [E0, E1, KI], '*'), queue: ['B'], msg: hdr('status', PA, 'iopub', { execution_state: 'idle' }), note: 'El kernel queda libre…', noteEn: "The kernel becomes available…" },
  {
    from: 'K', to: 'B', channel: 'shell', type: 'execute_reply', busy: false, cells: two('8', [E0, E1, KI], ' '), queue: [],
    msg: hdr('execute_reply', PB, 'shell', { status: 'aborted' }),
    note: '…pero B **no se ejecuta**. Como A acabó en error y las peticiones llevaban `stop_on_error`, el kernel descarta lo que esperaba en la cola: B recibe `status: "aborted"` sin número de ejecución (ipykernel lo acompaña de un par `status` busy e idle de B por IOPub, pero no hay `execute_input`). Es lo que hace que «ejecutar todo» se detenga en el primer error.', noteEn: "…and the kernel **skips B**. A ended in error with `stop_on_error`, so the kernel discards queued work. B gets `status: \"aborted\"` without an execution number. ipykernel sends busy and idle `status` messages on IOPub for B and omits `execute_input`. This is how Run All stops at the first error.",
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
    note: 'La petición declara `allow_stdin: true`: este cliente sabe responder preguntas.', noteEn: "The request declares `allow_stdin: true`, indicating this client can answer prompts.",
  },
  { from: 'K', to: 'B', channel: 'iopub', type: 'status', busy: true, cells: c3('*', []), msg: hdr('status', P3, 'iopub', { execution_state: 'busy' }), note: 'Ocupado.', noteEn: "Busy." },
  { from: 'K', to: 'B', channel: 'iopub', type: 'execute_input', busy: true, cells: c3('*', []), msg: hdr('execute_input', P3, 'iopub', { execution_count: 9 }), note: 'Número 9.', noteEn: "Execution number 9." },
  {
    from: 'K', to: 'B', channel: 'stdin', type: 'input_request', busy: true, cells: c3('*', [{ kind: 'stream', text: 'Semilla: ▍' }]),
    msg: hdr('input_request', P3, 'stdin', { prompt: 'Semilla: ', password: false }, '9d0e…'),
    note: '`input()` bloquea el kernel y envía la pregunta por el canal **stdin**, dirigido solo al cliente que hizo la petición. Si el cliente no permite stdin, `input()` lanza `StdinNotImplementedError`.', noteEn: "`input()` blocks the kernel and sends a prompt over **stdin** to the requesting client. If that client disallows stdin, `input()` raises `StdinNotImplementedError`.",
  },
  {
    from: 'B', to: 'K', channel: 'stdin', type: 'input_reply', busy: true, cells: c3('*', [{ kind: 'stream', text: 'Semilla: 21' }]),
    msg: hdr('input_reply', '9d0e…', 'stdin', { value: '21' }),
    note: 'Escribes 21 y pulsas Intro: la respuesta vuelve por stdin y `input()` devuelve la cadena `"21"`.', noteEn: "You enter 21 and press Enter. The reply goes over stdin and `input()` returns the string `\"21\"`.",
  },
  { from: 'K', to: 'B', channel: 'iopub', type: 'stream', busy: true, cells: c3('*', [{ kind: 'stream', text: 'Semilla: 21' }, { kind: 'stream', text: '42' }]), msg: hdr('stream', P3, 'iopub', { name: 'stdout', text: '42\n' }), note: 'La ejecución sigue.', noteEn: "Execution continues." },
  { from: 'K', to: 'B', channel: 'shell', type: 'execute_reply', busy: true, cells: c3('9', [{ kind: 'stream', text: 'Semilla: 21' }, { kind: 'stream', text: '42' }]), msg: hdr('execute_reply', P3, 'shell', { status: 'ok', execution_count: 9 }), note: 'Respuesta correcta.', noteEn: "Successful reply." },
  { from: 'K', to: 'B', channel: 'iopub', type: 'status', busy: false, cells: c3('9', [{ kind: 'stream', text: 'Semilla: 21' }, { kind: 'stream', text: '42' }]), msg: hdr('status', P3, 'iopub', { execution_state: 'idle' }), note: 'Inactivo. Quinto canal, que no aparece aquí: **heartbeat**, un eco periódico con el que el cliente sabe si el proceso del kernel sigue vivo.', noteEn: "Idle. The diagram omits **heartbeat**, a fifth channel that periodically echoes to let the client tell whether the kernel process is alive." },
];

const SCEN: Record<string, { steps: Step[]; initial: CellUi[]; intro: string; introEn: string }> = {
  one: { steps: S1, initial: c1(' ', []), intro: 'Una celda que imprime en un bucle, dibuja una figura y lanza una excepción. Ves la secuencia completa: pulsa ▶ para reproducirla o recórrela paso a paso.', introEn: "A cell prints in a loop, draws a figure, and raises an exception. Press ▶ to replay the sequence or step through it." },
  busy: { steps: S2, initial: two(' ', [], ' '), intro: 'Una celda larga (A) y, mientras corre, otra (B). Después interrumpes.', introEn: "Start a long-running cell (A), then submit another (B), and interrupt execution." },
  stdin: { steps: S3, initial: c3(' ', []), intro: 'Una celda que pide un dato con `input()`.', introEn: "A cell prompts for a value with `input()`." },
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

function CellPreview({ cell, label, locale }: { cell: CellUi; label?: string; locale: Locale }) {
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
              <svg key={i} viewBox="0 0 120 44" width={120} height={44} style={{ display: 'block', marginTop: 4, background: 'var(--surface)', borderRadius: 4, border: '1px solid var(--line)' }} aria-label={locale === 'en' ? 'Figure' : 'Figura'}>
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
export default function MessageFlow({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [scen, setScen] = useState<ScenKey>('one');
  const { steps, initial, intro, introEn } = SCEN[scen];
  const channelLabel = (channel: Channel) => en && channel === 'signal' ? 'signal' : CH_LABEL[channel];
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
    { key: 'B', name: (en ? "Browser" : "Navegador"), sub: 'JupyterLab' },
    { key: 'S', name: (en ? "Server" : "Servidor"), sub: 'jupyter_server' },
    { key: 'K', name: 'Kernel', sub: 'ipykernel' },
  ];

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={en ? "Step through the messages. Watch each arrow's channel and when the cell counter changes." : "Avanza mensaje a mensaje. Fíjate en el canal de cada flecha y en cuándo cambia el contador de la celda."}
      onReset={() => choose('one')}
      controls={
        <Segmented
          label={en ? "Scenario" : "Escenario"}
          value={scen}
          onChange={(v) => choose(v as ScenKey)}
          options={[
            { value: 'one', label: (en ? "Output, figure, error" : "Salida, figura, error") },
            { value: 'busy', label: (en ? "Busy kernel" : "Kernel ocupado") },
            { value: 'stdin', label: 'input()' },
          ]}
        />
      }
      readouts={
        <>
          <Readout label={en ? "Messages sent" : "Mensajes enviados"} value={`${k} ${en ? 'of' : 'de'} ${steps.length}`} />
          <Readout label={en ? "Kernel state" : "Estado del kernel"} value={busy ? (en ? "busy" : "ocupado") : (en ? "idle" : "inactivo")} color={busy ? 'var(--viz-2)' : undefined} emphasis={busy} />
          <Readout label={en ? "Shell queue" : "Cola de shell"} value={queue.length ? queue.join(', ') : (en ? "empty" : "vacía")} />
          {scen === 'busy' && <Readout label={en ? "Interface" : "Interfaz"} value={en ? "responsive (separate process)" : "responde (otro proceso)"} />}
        </>
      }
    >
      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', margin: '0 0.15rem 0.6rem' }}>
        <RichText text={en ? introEn : intro} />
      </div>

      {/* cabeceras de las tres calles */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.4rem', textAlign: 'center' }}>
        {lanes.map((l) => (
          <div key={l.key} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '0.3rem 0.2rem', background: 'var(--surface-2)', minWidth: 0 }}>
            <div style={{ fontWeight: 650, fontSize: 'var(--text-sm)', color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              {l.name}
              {l.key === 'K' && (
                <span
                  title={busy ? (en ? "busy" : "ocupado") : (en ? "idle" : "inactivo")}
                  style={{ width: 10, height: 10, borderRadius: '50%', border: '2px solid var(--ink-2)', background: busy ? 'var(--ink-2)' : 'transparent', display: 'inline-block' }}
                />
              )}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--ink-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.sub}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', fontSize: '0.68rem', color: 'var(--ink-3)', textAlign: 'center', margin: '0.2rem 0 0' }}>
        <span>{en ? 'WebSocket and HTTP (JSON)' : 'WebSocket y HTTP (JSON)'}</span>
        <span>{en ? 'ZeroMQ (5 channels)' : 'ZeroMQ (5 canales)'}</span>
      </div>

      {/* diagrama de secuencia */}
      <div style={{ position: 'relative', marginTop: '0.2rem' }}>
        <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
          {(['B', 'S', 'K'] as Lane[]).map((l) => (
            <line key={l} x1={`${LANE_X[l]}%`} x2={`${LANE_X[l]}%`} y1={0} y2="100%" stroke="var(--line-strong)" strokeDasharray="3 4" />
          ))}
        </svg>
        <div style={{ position: 'relative', minHeight: ROW_H * steps.length }} role="list" aria-label={en ? "Messages sent" : "Mensajes enviados"}>
          {steps.slice(0, k).map((s, i) => (
            <div key={`${scen}-${i}`} role="listitem" aria-label={`${s.type} ${en ? 'via' : 'por'} ${channelLabel(s.channel)}`}>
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
              {en ? 'queued' : 'en cola'}: {queue.join(', ')}
            </div>
          )}
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 0.9rem', margin: '0.4rem 0.15rem 0.6rem' }}>
        {(['shell', 'iopub', 'stdin', 'rest', 'signal'] as Channel[])
          .filter((c) => steps.some((s) => s.channel === c))
          .map((c) => (
            <Chip key={c} color={CH_COLOR[c]}>
              {channelLabel(c)}
            </Chip>
          ))}
      </div>

      <Player locale={locale} stepper={stepper} label={(s) => (s === 0 ? (en ? "before Shift+Enter" : "antes de Shift+Enter") : `${s}. ${steps[s - 1].type}`)} />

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
        <RichText text={cur ? (en ? cur.noteEn : cur.note) : (en ? "The browser has not sent anything yet. The kernel is idle and waiting." : "Nada ha salido todavía del navegador. El kernel está inactivo y esperando.")} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: '0.7rem', marginTop: '0.7rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.3rem' }}>{en ? 'What the notebook displays' : 'Lo que ves en el notebook'}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {cells.map((c, i) => (
              <CellPreview key={i} cell={c} locale={locale} label={cells.length > 1 ? String.fromCharCode(65 + i) : undefined} />
            ))}
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.3rem' }}>{en ? 'Current message (summary)' : 'Mensaje actual (resumido)'}</div>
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
            {cur ? cur.msg : (en ? "(none)" : "(ninguno)")}
          </pre>
        </div>
      </div>
    </Widget>
  );
}
