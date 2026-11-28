import type { Locale } from '@/lib/i18n';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Widget, Select, Toggle, Readout, Callout, RichText, ControlGroup } from '@/widgets/kit';
import { DRIVERS, WHEELS, GPUS, ccStr, pickSass, driverVsRuntime, driverBranch, driverSupportsGpu, MINOR_COMPAT_MIN, soft, mono, STATUS_COLOR, StatusPill, type Status } from './lib';

/*
  Interactivo 2 de m00-l01: ¿funcionará mi GPU?
  Pregunta: ¿qué tiene que cuadrar entre el driver, la wheel de PyTorch y la GPU para que torch use CUDA?
  Un diagrama de capas (código, PyTorch, kernels compilados, runtime CUDA de la wheel, driver, GPU) con un
  comprobante entre cada par de capas, que se ilumina en verde, ámbar o rojo. Debajo, la sesión de Python que
  obtendrías. El CUDA Toolkit del sistema aparece aparte: activarlo no cambia ningún comprobante.
*/

type ScenarioKey = 'course' | 'pypi' | 'olddriver' | 'minor' | 'pascal' | 'blackwell' | 'volta' | 'dropped' | 'nogpu';
const SCENARIOS: Record<ScenarioKey, { label: string; driver: string; wheel: string; gpu: string }> = {
  pypi: { label: 'uv add torch en Windows', driver: '596', wheel: 'cpu', gpu: '4060' },
  course: { label: 'El portátil del curso', driver: '596', wheel: 'cu128', gpu: '4060' },
  olddriver: { label: 'Driver CUDA 12.6 y cu130', driver: '560', wheel: 'cu130', gpu: '4060' },
  minor: { label: 'Driver 12.0 con cu128', driver: '527', wheel: 'cu128', gpu: '3090' },
  pascal: { label: 'GTX 1080 con cu128', driver: '576', wheel: 'cu128', gpu: '1080' },
  blackwell: { label: 'RTX 5090 con cu126', driver: '596', wheel: 'cu126', gpu: '5090' },
  volta: { label: 'V100 con cu128', driver: '576', wheel: 'cu128', gpu: 'v100' },
  dropped: { label: 'V100 con el driver 596', driver: '596', wheel: 'cu126', gpu: 'v100' },
  nogpu: { label: 'Portátil sin GPU NVIDIA', driver: '596', wheel: 'cu128', gpu: 'none' },
};

const EN_SCENARIOS: Record<ScenarioKey, string> = {
  pypi: 'uv add torch on Windows', course: 'Course laptop', olddriver: 'CUDA 12.6 driver and cu130',
  minor: '12.0 driver with cu128', pascal: 'GTX 1080 with cu128', blackwell: 'RTX 5090 with cu126',
  volta: 'V100 with cu128', dropped: 'V100 with the 596 driver', nogpu: 'Laptop without an NVIDIA GPU',
};

function Layer({ title, sub, status, children }: { title: string; sub?: string; status: Status; children?: ReactNode }) {
  const c = STATUS_COLOR[status];
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '5px minmax(0, 1fr)',
        borderRadius: 8,
        border: '1px solid var(--line)',
        background: status === 'idle' ? 'var(--surface-2)' : soft(c, 7),
        overflow: 'hidden',
        minWidth: 0,
      }}
    >
      <span style={{ background: c }} aria-hidden="true" />
      <div style={{ padding: '0.45rem 0.65rem', display: 'grid', gap: '0.2rem', minWidth: 0 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.2rem 0.6rem' }}>
          <span style={{ font: '650 0.84rem var(--font-sans)', color: status === 'idle' ? 'var(--ink-3)' : 'var(--ink)' }}>{title}</span>
          {sub && <span style={{ ...mono, fontSize: '0.72rem', color: 'var(--ink-2)' }}>{sub}</span>}
        </div>
        {children}
      </div>
    </div>
  );
}

function Link({ status, children }: { status: Status; children: ReactNode }) {
  const c = STATUS_COLOR[status];
  const icon = status === 'ok' ? '✓' : status === 'bad' ? '✗' : status === 'warn' ? '!' : '·';
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.6rem minmax(0, 1fr)', alignItems: 'center', gap: '0.35rem', padding: '0.1rem 0 0.1rem 0.6rem', minWidth: 0 }}>
      <span
        aria-hidden="true"
        style={{
          width: 20,
          height: 20,
          borderRadius: 20,
          display: 'grid',
          placeItems: 'center',
          font: '800 0.7rem var(--font-sans)',
          color: status === 'idle' ? 'var(--ink-3)' : 'var(--on-accent)',
          background: status === 'idle' ? 'var(--surface-3)' : c,
          boxShadow: `0 0 0 3px ${soft(c, 18)}`,
        }}
      >
        {icon}
      </span>
      <span style={{ font: '500 0.74rem/1.35 var(--font-sans)', color: status === 'idle' ? 'var(--ink-3)' : 'var(--ink-2)' }}>{children}</span>
    </div>
  );
}

export default function GpuStack({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [scenario, setScenario] = useState<ScenarioKey>('pypi');
  const [driverId, setDriverId] = useState('596');
  const [wheelId, setWheelId] = useState('cpu');
  const [gpuId, setGpuId] = useState('4060');
  const [toolkit, setToolkit] = useState(false);

  const driver = DRIVERS.find((d) => d.id === driverId)!;
  const wheel = WHEELS.find((w) => w.id === wheelId)!;
  const gpu = GPUS.find((g) => g.id === gpuId)!;

  const applyScenario = (k: ScenarioKey) => {
    const s = SCENARIOS[k];
    setScenario(k);
    setDriverId(s.driver);
    setWheelId(s.wheel);
    setGpuId(s.gpu);
  };

  const hasGpu = gpu.cc > 0;
  // un driver posterior a la rama R580 no reconoce Maxwell, Pascal ni Volta: para él no hay GPU
  const gpuSeen = hasGpu && driverSupportsGpu(driver, gpu);
  const cudaWheel = wheel.cuda !== null;
  // comprobantes
  const linkWheel: Status = cudaWheel ? 'ok' : 'bad';
  const linkDriver: Status = !gpuSeen ? 'idle' : !cudaWheel ? 'idle' : driverVsRuntime(driver, wheel.cuda!);
  const sass = cudaWheel && gpuSeen ? pickSass(wheel.sm, gpu.cc) : null;
  const sameMajor = cudaWheel && hasGpu && wheel.sm.some((s) => Math.floor(s / 10) === Math.floor(gpu.cc / 10));
  const linkArch: Status = !cudaWheel || !gpuSeen ? 'idle' : sass !== null ? 'ok' : 'bad';
  const linkGpu: Status = gpuSeen ? 'ok' : 'bad';
  const minorMin = wheel.cuda ? MINOR_COMPAT_MIN[wheel.cuda.split('.')[0]] : undefined;

  const available = cudaWheel && gpuSeen && linkDriver !== 'bad';
  const works = available && sass !== null;
  // PyTorch 2.11 aplica la regla exacta al inicializar CUDA (_check_capability) y solo emite un UserWarning
  const torchWarnsArch = available && sass === null;

  // sesión de Python simulada
  const lines: { prompt: string; out: string; tone?: Status }[] = [
    { prompt: 'torch.__version__', out: `'2.11.0${wheel.cuda ? '+' + wheel.id : '+cpu'}'` },
    { prompt: 'torch.version.cuda', out: wheel.cuda ? `'${wheel.cuda}'` : 'None', tone: wheel.cuda ? undefined : 'bad' },
    {
      prompt: 'torch.cuda.is_available()',
      out: available ? 'True' : 'False',
      tone: available ? 'ok' : 'bad',
    },
  ];
  if (cudaWheel && hasGpu && linkDriver === 'bad') {
    const found = driver.cuda.split('.').map(Number);
    lines.push({ prompt: '', out: `UserWarning: CUDA initialization: The NVIDIA driver on your system is too old (found version ${found[0] * 1000 + found[1] * 10}).`, tone: 'bad' });
  }
  if (available) {
    lines.push({ prompt: 'torch.cuda.get_device_capability()', out: `(${Math.floor(gpu.cc / 10)}, ${gpu.cc % 10})` });
    if (torchWarnsArch)
      lines.push({
        prompt: '',
        out: `UserWarning: Found GPU0 ${gpu.name} which is of compute capability (CC) ${ccStr(gpu.cc)}. The following list shows the CCs this version of PyTorch was built for and the hardware CCs it supports: ...`,
        tone: 'warn',
      });
    lines.push({ prompt: 'torch.cuda.get_arch_list()', out: `[${wheel.sm.map((s) => `'sm_${s}'`).join(', ')}]` });
    lines.push(
      works
        ? { prompt: "(torch.ones(2, device='cuda') * 3).sum()", out: "tensor(6., device='cuda:0')", tone: 'ok' }
        : { prompt: "(torch.ones(2, device='cuda') * 3).sum()", out: 'torch.AcceleratorError: CUDA error: no kernel image is available for execution on the device', tone: 'bad' },
    );
  }

  const verdict: { tone: 'good' | 'warn' | 'info'; text: string } = !hasGpu
    ? { tone: 'info', text: (en ? "CUDA requires an NVIDIA GPU. PyTorch can still run on the CPU, so check the device before selecting CUDA." : "Sin GPU NVIDIA no hay CUDA, pero PyTorch funciona en CPU con cualquier wheel. El código debe comprobar el dispositivo y no fallar.") }
    : !gpuSeen
      ? {
          tone: 'warn',
          text: (en ? `Driver ${driver.version} belongs to R${driverBranch(driver)}. Branches after R580 no longer recognize ${gpu.arch}. Use an R580 or earlier driver and a wheel supported by that driver.` : `El driver ${driver.version} es de la rama R${driverBranch(driver)}, y las ramas posteriores a la R580 ya no soportan ${gpu.arch}: para él no hay GPU. Hay que quedarse en un driver de la rama R580 (o anterior) y en una wheel que este soporte.`),
        }
      : !cudaWheel
        ? { tone: 'warn', text: (en ? "The installed wheel is CPU-only although the GPU and driver are available. In this Windows setup, get the CUDA wheel from the PyTorch index." : "La wheel instalada es solo CPU: la GPU y el driver están bien, pero PyTorch no trae CUDA. En Windows, PyPI solo publica wheels CPU; hay que pedir la wheel al índice de PyTorch.") }
        : linkDriver === 'bad'
          ? { tone: 'warn', text: (en ? `The wheel includes CUDA ${wheel.cuda}, while the driver supports up to CUDA ${driver.cuda}. Update the driver or choose an older wheel.` : `El runtime de la wheel es CUDA ${wheel.cuda} y el driver solo llega a ${driver.cuda}. Se arregla actualizando el driver (o eligiendo una wheel más antigua), no instalando el CUDA Toolkit.`) }
          : sass === null
            ? {
                tone: 'warn',
                text: en ? `The wheel has no machine code compatible with the ${gpu.name} (sm_${gpu.cc}).${sameMajor ? ` The available sm_${Math.floor(gpu.cc / 10)}x code targets a higher minor version.` : ''} torch.cuda.is_available() can still return True. PyTorch warns during initialization, and the first kernel fails. Choose a compatible wheel.` : `La wheel no contiene código máquina que la ${gpu.name} (sm_${gpu.cc}) pueda ejecutar.${
                  sameMajor ? ` Hay un sm_${Math.floor(gpu.cc / 10)}x, pero de versión menor superior a la de la GPU, y no sirve.` : ''
                } Aun así torch.cuda.is_available() devuelve True: PyTorch solo emite un UserWarning al inicializar CUDA y el error llega con el primer kernel. Hay que elegir otra variante de la wheel.`,
              }
            : linkDriver === 'warn'
              ? { tone: 'warn', text: (en ? `The driver reports CUDA ${driver.cuda}. CUDA ${wheel.cuda!.split('.')[0]} minor-version compatibility lets it run kernels, with PTX JIT and features requiring a newer driver unavailable. Updating the driver resolves those requirements.` : `El driver solo declara CUDA ${driver.cuda}: funciona por la compatibilidad de versión menor de CUDA ${wheel.cuda!.split('.')[0]}, sin JIT de PTX y sin las funciones que exijan un driver más nuevo. Actualizar el driver es lo seguro.`) }
              : { tone: 'good', text: (en ? `Every layer is compatible. The ${gpu.name} runs sm_${sass} code${sass !== gpu.cc ? ` (compatible with sm_${gpu.cc} within the same major version)` : ''}.` : `Toda la cadena encaja. La ${gpu.name} ejecuta el código de sm_${sass}${sass !== gpu.cc ? ` (compatible con sm_${gpu.cc} por ser de la misma versión mayor)` : ''}.`) };

  return (
    <Widget
      onReset={() => {
        applyScenario('pypi');
        setToolkit(false);
      }}
      hint={en ? "Pick a case or change individual parts. The first red check shows where the compatibility chain fails." : "Elige un caso o cambia cada pieza. El comprobante rojo más alto es el que hay que arreglar primero."}
      controls={
        <>
          <Select label={en ? "Case" : "Caso"} value={scenario} options={(Object.keys(SCENARIOS) as ScenarioKey[]).map((k) => ({ value: k, label: en ? EN_SCENARIOS[k] : SCENARIOS[k].label }))} onChange={applyScenario} />
          <ControlGroup title={en ? "Components" : "Piezas"}>
            <Select label={en ? "PyTorch wheel" : "Wheel de PyTorch"} value={wheelId} options={WHEELS.map((w) => ({ value: w.id, label: en && w.id === 'cpu' ? 'torch 2.11 (CPU only)' : w.label }))} onChange={setWheelId} />
            <Select label={en ? "NVIDIA driver (Windows)" : "Driver NVIDIA (Windows)"} value={driverId} options={DRIVERS.map((d) => ({ value: d.id, label: `${d.version} (CUDA ${d.cuda})` }))} onChange={setDriverId} />
            <Select label="GPU" value={gpuId} options={GPUS.map((g) => ({ value: g.id, label: g.cc ? `${g.name} (${ccStr(g.cc)})` : (en ? 'No NVIDIA GPU' : g.name) }))} onChange={setGpuId} />
          </ControlGroup>
          <Toggle label={en ? "CUDA Toolkit 12.4 installed" : "CUDA Toolkit 12.4 instalado"} checked={toolkit} onChange={setToolkit} />
        </>
      }
      readouts={
        <>
          <Readout label="nvidia-smi: CUDA Version" value={hasGpu ? driver.cuda : (en ? "(no GPU)" : "(no hay GPU)")} />
          <Readout label={en ? "CUDA in the wheel" : "CUDA de la wheel"} value={wheel.cuda ?? (en ? "none" : "ninguna")} />
          <Readout label="Compute capability" value={hasGpu ? ccStr(gpu.cc) : '-'} />
          <Readout label={en ? "Machine code used" : "Código máquina usado"} value={sass !== null ? `sm_${sass}` : '-'} emphasis={sass !== null && sass !== gpu.cc} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gap: '0.15rem', minWidth: 0 }}>
        <Layer title={en ? "Your code" : "Tu código"} sub="model.to('cuda')" status={works ? 'ok' : hasGpu ? 'bad' : 'idle'} />
        <Link status={linkWheel}>{cudaWheel ? (en ? `The wheel includes CUDA ${wheel.cuda} (${wheel.index})` : `La wheel trae CUDA ${wheel.cuda} (${wheel.index})`) : (en ? `CPU-only wheel (Windows PyPI or /whl/cpu): torch.version.cuda is None` : `Wheel solo CPU (${wheel.index}): torch.version.cuda es None`)}</Link>
        <Layer title="PyTorch" sub={en && wheel.id === 'cpu' ? 'torch 2.11 (CPU only)' : wheel.label} status={linkWheel}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', alignItems: 'center' }}>
            <span style={{ font: '500 0.7rem var(--font-sans)', color: 'var(--ink-3)', marginRight: '0.2rem' }}>{cudaWheel ? (en ? "CUDA kernels compiled for" : "kernels de CUDA compilados para") : (en ? "no CUDA kernels" : "sin kernels de CUDA")}</span>
            {cudaWheel ? (
              wheel.sm.map((s) => {
                const used = s === sass;
                return (
                  <span
                    key={s}
                    style={{
                      ...mono,
                      fontSize: '0.7rem',
                      padding: '0.05rem 0.35rem',
                      borderRadius: 5,
                      border: `1.5px solid ${used ? 'var(--status-good)' : 'var(--line-strong)'}`,
                      background: used ? soft('var(--status-good)', 22) : 'var(--surface)',
                      fontWeight: used ? 700 : 500,
                    }}
                  >
                    sm_{s}
                  </span>
                );
              })
            ) : (
              <span />
            )}
          </div>
        </Layer>
        <Link status={cudaWheel ? 'ok' : 'idle'}>{en ? "The wheel includes CUDA DLLs in torch/lib" : "Las DLL de CUDA viajan dentro de la wheel (torch/lib)"}</Link>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 0.8fr)', gap: '0.5rem', alignItems: 'stretch', minWidth: 0 }}>
          <Layer title={en ? "CUDA runtime, cuBLAS, cuDNN" : "Runtime CUDA, cuBLAS, cuDNN"} sub={cudaWheel ? `CUDA ${wheel.cuda}` : (en ? "omitted" : "no incluido")} status={cudaWheel ? 'ok' : 'idle'} />
          <div
            style={{
              borderRadius: 8,
              border: '1.5px dashed var(--line-strong)',
              padding: '0.4rem 0.55rem',
              opacity: toolkit ? 1 : 0.55,
              display: 'grid',
              alignContent: 'center',
              gap: '0.15rem',
              minWidth: 0,
            }}
          >
            <span style={{ font: '650 0.76rem var(--font-sans)', color: 'var(--ink-2)' }}>{en ? 'System CUDA Toolkit' : 'CUDA Toolkit del sistema'}</span>
            <span style={{ font: '500 0.68rem/1.3 var(--font-sans)', color: 'var(--ink-3)' }}>{toolkit ? (en ? "nvcc 12.4 is present. PyTorch uses its bundled runtime." : "nvcc 12.4 instalado: PyTorch no lo usa") : (en ? "optional and absent" : "no instalado (no hace falta)")}</span>
          </div>
        </div>
        <Link status={linkDriver}>
          {!gpuSeen || !cudaWheel
            ? (en ? "Driver-to-runtime check skipped" : "Driver frente a runtime: no se comprueba")
            : linkDriver === 'ok'
              ? (en ? `Driver ${driver.version} supports up to CUDA ${driver.cuda} ≥ ${wheel.cuda}` : `Driver ${driver.version} soporta hasta CUDA ${driver.cuda} ≥ ${wheel.cuda}`)
              : linkDriver === 'warn'
                ? (en ? `CUDA ${driver.cuda} < ${wheel.cuda} with the same major version and driver ≥ ${minorMin}, so minor-version compatibility applies` : `CUDA ${driver.cuda} < ${wheel.cuda}, pero misma versión mayor y driver ≥ ${minorMin}: compatibilidad de versión menor`)
                : (en ? `Driver ${driver.version} supports up to CUDA ${driver.cuda} < ${wheel.cuda}` : `Driver ${driver.version} solo llega a CUDA ${driver.cuda} < ${wheel.cuda}`)}
        </Link>
        <Layer title={en ? "NVIDIA driver" : "Driver NVIDIA"} sub={`${driver.version}, ${en ? (driver.id === '596' ? 'course laptop driver' : `minimum for CUDA ${driver.cuda}`) : driver.note}`} status={gpuSeen ? (linkDriver === 'idle' ? 'ok' : linkDriver) : hasGpu ? 'bad' : 'idle'} />
        <Link status={linkGpu === 'bad' ? 'bad' : linkArch === 'idle' ? 'ok' : linkArch}>
          {!hasGpu
            ? (en ? "No NVIDIA GPU is available" : "No hay GPU NVIDIA que gestionar")
            : !gpuSeen
              ? (en ? `R${driverBranch(driver)} dropped ${gpu.arch}. R580 is the last supported branch.` : `La rama R${driverBranch(driver)} ya no soporta ${gpu.arch}: la última que lo hace es la R580`)
            : !cudaWheel
              ? (en ? `The driver detects ${gpu.name}` : `GPU detectada por el driver: ${gpu.name}`)
              : sass !== null
                ? (en ? `Compatible GPU code: sm_${sass} runs on sm_${gpu.cc}` : `Hay código para la GPU: sm_${sass} corre en sm_${gpu.cc}`)
                : (en ? `No code for sm_${gpu.cc}. A compatible sm_${Math.floor(gpu.cc / 10)}x target needs minor version ≤ ${gpu.cc % 10}.` : `No hay código para sm_${gpu.cc}: ningún sm_${Math.floor(gpu.cc / 10)}x con versión menor ≤ ${gpu.cc % 10}`)}
        </Link>
        <Layer title="GPU" sub={hasGpu ? `${gpu.name}, ${gpu.arch}, compute capability ${ccStr(gpu.cc)}` : (en ? "none" : "ninguna")} status={hasGpu ? (linkArch === 'bad' ? 'bad' : 'ok') : 'bad'} />

        {/* sesión de Python */}
        <div
          style={{
            marginTop: '0.5rem',
            borderRadius: 8,
            border: '1px solid var(--line)',
            background: 'var(--surface-sunken)',
            padding: '0.5rem 0.65rem',
            display: 'grid',
            gap: '0.1rem',
            minWidth: 0,
            overflowWrap: 'anywhere',
          }}
          aria-live="polite"
        >
          <span style={{ font: '650 0.7rem var(--font-sans)', color: 'var(--ink-3)', marginBottom: '0.15rem' }}>{en ? "What Python would show" : "Lo que verías en Python"}</span>
          <span style={{ ...mono, fontSize: '0.72rem', color: 'var(--ink-2)' }}>{'>>> import torch'}</span>
          {lines.map((l, i) => (
            <span key={i} style={{ ...mono, fontSize: '0.72rem', lineHeight: 1.45 } as CSSProperties}>
              {l.prompt && <span style={{ color: 'var(--ink-2)', display: 'block' }}>{`>>> ${l.prompt}`}</span>}
              <span style={{ color: l.tone === 'bad' ? 'var(--danger-ink)' : l.tone === 'ok' ? 'var(--success-ink)' : 'var(--ink)', display: 'block' }}>{l.out}</span>
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.35rem' }}>
          <StatusPill status="ok">{en ? 'compatible' : 'encaja'}</StatusPill>
          <StatusPill status="warn">{en ? "works with caveats" : "funciona con reservas"}</StatusPill>
          <StatusPill status="bad">{en ? "fails here" : "se rompe aquí"}</StatusPill>
          <StatusPill status="idle">{en ? "not reached" : "no se llega a comprobar"}</StatusPill>
        </div>
      </div>
    </Widget>
  );
}
