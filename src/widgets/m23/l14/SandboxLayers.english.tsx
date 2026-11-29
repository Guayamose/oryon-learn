import { useState } from 'react';
import { Widget, Toggle, Select, Readout } from '@/widgets/kit';

type Scenario = 'loop' | 'memory' | 'file' | 'network' | 'process';
const cases: Record<Scenario, { title: string; observation: string; layer: string }> = {
  loop: { title: "Infinite loop", observation: "The process wrote 'started' and stopped upon reaching the 45-second timeout.", layer: "Host deadline" },
  memory: { title: "Large allocation", observation: "Allocating 200 MiB produced a MemoryError with a limit of 128 MiB.", layer: "Memory limit" },
  file: { title: "Host file", observation: "The host test path did not exist in the ephemeral root.", layer: "Ephemeral root" },
  network: { title: "Network socket", observation: "The creation of the socket returned PermissionError.", layer: "Network namespace and syscall filter" },
  process: { title: "Child process", observation: "The call to fork returned PermissionError.", layer: "Syscall filter" },
};

/** Relaciona pruebas observadas con capas y distingue hipótesis de pruebas ejecutadas. */
export default function SandboxLayers() {
  const [scenario, setScenario] = useState<Scenario>('loop');
  const [active, setActive] = useState(true);
  const item = cases[scenario];
  return <Widget locale="en" layout="bottom" hint="Choose a test. When disabling the layer, a risk hypothesis is shown, not a measurement with that layer disabled."
    onReset={() => { setScenario('loop'); setActive(true); }}
    controls={<><Select label="Test" value={scenario} onChange={v => setScenario(v as Scenario)} options={[
      {value:'loop',label:"Time"}, {value:'memory',label:"Memory"}, {value:'file',label:"File"}, {value:'network',label:"Network"}, {value:'process',label:"Process"},
    ]}/><Toggle label="Enable examined layer" checked={active} onChange={setActive}/></>}
    readouts={<><Readout label="Examined layer" value={item.layer}/><Readout label="Result" value={active ? "Observed test" : "Hypothesis"}/></>}>
    <div style={{padding:'1rem', color:'var(--ink)', overflowWrap:'anywhere'}}>
      <strong>{item.title}</strong>
      <p>{active ? item.observation : "Without this layer, a relevant defense disappears. This view does not assert that the program has escaped nor replaces an isolation test."}</p>
      <p>The observations correspond to the battery of the prototype executed in Ubuntu WSL; passing it does not establish security against arbitrary code.</p>
    </div>
  </Widget>;
}
