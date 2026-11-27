import { useState } from 'react';
import { Widget, Slider, Toggle, Readout } from '@/widgets/kit';

/** Sigue la validación, reparación y ejecución de una llamada inocua. */
export default function ToolLifecycle() {
  const [bad, setBad] = useState(true);
  const [step, setStep] = useState(0);
  const rows = [
    ['Esquema en el contexto', '<|im_start|>system\n… <tools> add(a: integer, b: integer) </tools> …<|im_end|>\nIDs: inicio 151644; fin 151645.'],
    ['Llamada serializada', `<|im_start|>assistant\n<tool_call>\n${bad ? '{"name":"add","arguments":{"a":2,"b":"3"}}' : '{"name":"add","arguments":{"a":2,"b":3}}'}\n</tool_call><|im_end|>\nIDs de apertura/cierre de llamada: 151657 / 151658.`],
    ['Validación', bad ? 'arguments.b: se esperaba un entero, no una cadena.' : 'El objeto cumple los tipos y los campos obligatorios.'],
    ['Reparación', bad ? 'El mensaje de error vuelve al modelo. En esta traza ilustrativa propone b=3.' : 'No hace falta reintento.'],
    ['Ejecución y observación', '<|im_start|>user\n<tool_response>\n5\n</tool_response><|im_end|>\n<|im_start|>assistant\nLa etiqueta <tool_response> ocupa cuatro tokens: 27, 14172, 9655, 29.'],
    ['Salida real de un piloto', 'Qwen2.5-7B Q4_K_M, petición «Add 1 and 1», sin gramática:\n{"name":"add","arguments":{"a":1,"b":1}}\nEl servidor registró 16 tokens de salida. El resultado es una llamada propuesta; no se ejecutó en ese piloto.'],
  ];
  return <Widget layout="bottom" hint="Activa el argumento inválido y avanza por el ciclo; la reparación mostrada es un ejemplo, no un resultado medido."
    onReset={() => { setBad(true); setStep(0); }}
    controls={<><Toggle label="Argumento inválido" checked={bad} onChange={v => { setBad(v); setStep(0); }} /><Slider label="Paso del ciclo" min={0} max={5} step={1} value={step} onChange={setStep} format={v => `${v + 1} / 6`} /></>}
    readouts={<Readout label="Estado" value={rows[step][0]} />}>
    <div style={{ padding: '1rem', color: 'var(--ink)', overflowWrap: 'anywhere' }}>
      <strong>{rows[step][0]}</strong><pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', padding: '.75rem', background: 'var(--surface-2)', borderRadius: 6 }}>{rows[step][1]}</pre>
      <p>{step===5 ? 'Esta salida procede del servidor 7B en una prueba real independiente de la secuencia ilustrativa; los IDs de la plantilla anterior corresponden al modelo 0,5B.' : 'La serialización y los IDs corresponden a la plantilla Qwen2.5-0.5B-Instruct fijada; se construyó el mensaje a mano, no se generó con el modelo. Esta plantilla agrupa respuestas de herramienta en un turno de usuario; otras interfaces pueden asociarlas mediante identificadores.'}</p>
    </div>
  </Widget>;
}
