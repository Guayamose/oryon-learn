import SandboxLayersEnglish from './SandboxLayers.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Toggle, Select, Readout } from '@/widgets/kit';

type Scenario = 'loop' | 'memory' | 'file' | 'network' | 'process';
const cases: Record<Scenario, { title: string; observation: string; layer: string }> = {
  loop: { title: 'Bucle sin fin', observation: 'El proceso escribió «started» y se detuvo al alcanzar el plazo de 45 segundos.', layer: 'Plazo del anfitrión' },
  memory: { title: 'Reserva grande', observation: 'La reserva de 200 MiB produjo MemoryError con un límite de 128 MiB.', layer: 'Límite de memoria' },
  file: { title: 'Archivo del anfitrión', observation: 'La ruta de prueba del anfitrión no existía en la raíz efímera.', layer: 'Raíz efímera' },
  network: { title: 'Socket de red', observation: 'La creación del socket devolvió PermissionError.', layer: 'Red y filtro de llamadas' },
  process: { title: 'Proceso hijo', observation: 'La llamada a fork devolvió PermissionError.', layer: 'Filtro de llamadas' },
};

/** Relaciona pruebas observadas con capas y distingue hipótesis de pruebas ejecutadas. */
function SandboxLayersSpanish() {
  const [scenario, setScenario] = useState<Scenario>('loop');
  const [active, setActive] = useState(true);
  const item = cases[scenario];
  return <Widget layout="bottom" hint="Elige una prueba. Al desactivar la capa se muestra una hipótesis de riesgo, no una medición con esa capa desactivada."
    onReset={() => { setScenario('loop'); setActive(true); }}
    controls={<><Select label="Prueba" value={scenario} onChange={v => setScenario(v as Scenario)} options={[
      {value:'loop',label:'Tiempo'}, {value:'memory',label:'Memoria'}, {value:'file',label:'Archivo'}, {value:'network',label:'Red'}, {value:'process',label:'Proceso'},
    ]}/><Toggle label="Capa examinada activa" checked={active} onChange={setActive}/></>}
    readouts={<><Readout label="Capa examinada" value={item.layer}/><Readout label="Resultado" value={active ? 'Prueba observada' : 'Hipótesis'}/></>}>
    <div style={{padding:'1rem', color:'var(--ink)', overflowWrap:'anywhere'}}>
      <strong>{item.title}</strong>
      <p>{active ? item.observation : 'Sin esta capa desaparece una defensa relevante. Esta vista no afirma que el programa haya escapado ni sustituye una prueba de aislamiento.'}</p>
      <p>Las observaciones corresponden a la batería del prototipo ejecutada en Ubuntu WSL; superarla no demuestra seguridad frente a cualquier código.</p>
    </div>
  </Widget>;
}


export default function SandboxLayers({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <SandboxLayersEnglish /> : <SandboxLayersSpanish />;
}
