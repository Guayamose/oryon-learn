import { useState } from 'react';
import { Label3D, Scene3D } from '@/widgets/kit/Scene3D';
import { Legend, Readout, Segmented, Select, Widget, num, useThemeTokens } from '@/widgets/kit';
import { C, EPS, indices, shares, statistics, type Index, type Method } from './normAxes';

/** Visualiza los índices que comparten estadísticas en BN, LN, IN y GN. */
export default function NormalizationAxes({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [method, setMethod] = useState<Method>('batch');
  const [groups, setGroups] = useState('2');
  const [sample, setSample] = useState('0');
  const [channel, setChannel] = useState('1');
  const [position, setPosition] = useState('0');
  const colors = useThemeTokens();
  const anchor: Index = { n:Number(sample), c:Number(channel), h:Math.floor(Number(position)/2), w:Number(position)%2 };
  const groupCount = Number(groups);
  const result = statistics(method, groupCount, anchor);
  const select = (i: Index) => { setSample(String(i.n)); setChannel(String(i.c)); setPosition(String(i.h*2+i.w)); };
  const axisDescription: Record<Method, string> = {
    batch: 'Para cada canal se promedia sobre N, H y W, usando estadísticas del lote en entrenamiento.',
    layer: 'Para cada ejemplo se promedia sobre C, H y W, como LayerNorm((C,H,W)).',
    instance: 'Para cada ejemplo y canal se promedia sobre H y W.',
    group: `Para cada ejemplo se promedia sobre H, W y ${C/groupCount === 1 ? 'el canal' : `los ${C/groupCount} canales`} del mismo grupo.`,
  };
  const englishDescription: Record<Method, string> = {
    batch: 'For each channel, average over N, H, and W using batch statistics during training.',
    layer: 'For each example, average over C, H, and W, as in LayerNorm((C,H,W)).',
    instance: 'For each example and channel, average over H and W.',
    group: `For each example, average over H, W, and ${C/groupCount === 1 ? 'the channel' : `the ${C/groupCount} channels`} in the same group.`,
  };
  return <Widget layout="bottom"
    hint={en ? 'Choose a method and element. Rotate the figure to see which elements share its statistics.' : 'Elige el método y un elemento. Gira la figura para ver cuáles comparten sus estadísticas.'}
    onReset={() => { setMethod('batch'); setGroups('2'); setSample('0'); setChannel('1'); setPosition('0'); }}
    controls={<>
      <Segmented<Method> label={en ? 'Normalization' : 'Normalización'} value={method} onChange={setMethod} options={[
        { value:'batch', label:'Batch' }, { value:'layer', label:'Layer' },
        { value:'instance', label:'Instance' }, { value:'group', label:'Group' },
      ]} />
      <Select label={en ? 'GroupNorm groups' : 'Grupos de GroupNorm'} value={groups} onChange={setGroups} options={[
        {value:'1',label:en ? '1 group' : '1 grupo'}, {value:'2',label:en ? '2 groups' : '2 grupos'}, {value:'4',label:en ? '4 groups' : '4 grupos'},
      ]} />
      <Select label={en ? 'Example n' : 'Ejemplo n'} value={sample} onChange={setSample} options={['0','1'].map(v => ({value:v,label:v}))} />
      <Select label={en ? 'Channel c' : 'Canal c'} value={channel} onChange={setChannel} options={['0','1','2','3'].map(v => ({value:v,label:v}))} />
      <Select label={en ? 'Position (h, w)' : 'Posición (h, w)'} value={position} onChange={setPosition} options={[
        {value:'0',label:'(0, 0)'}, {value:'1',label:'(0, 1)'}, {value:'2',label:'(1, 0)'}, {value:'3',label:'(1, 1)'},
      ]} />
    </>}
    readouts={<>
      <Readout label={en ? 'Selected index (n, c, h, w)' : 'Índice seleccionado (n, c, h, w)'} value={`(${anchor.n}, ${anchor.c}, ${anchor.h}, ${anchor.w})`} />
      <Readout label={en ? 'Elements sharing statistics' : 'Elementos que comparten estadísticas'} value={String(result.members.length)} emphasis />
      <Readout label={en ? 'Mean and variance' : 'Media y varianza'} value={`${num(result.mean, 3)}; ${num(result.variance, 3)}`} />
      <Readout label={en ? 'Normalized element value' : 'Valor normalizado del elemento'} value={num(result.normalized, 3)} />
    </>}
  >
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-sm)' }}>{en ? 'Tensor shape (N,C,H,W) = (2,4,2,2). Height represents channel, depth H, and width W; the two marked sets correspond to different examples. Select an element with controls or click a block.' : 'Tensor con forma (N,C,H,W) = (2,4,2,2). La altura representa el canal, la profundidad H y la anchura W; los dos conjuntos marcados corresponden a ejemplos distintos. Puedes elegir el elemento con los controles o tocar un bloque.'}</p>
    <Legend items={[
      { label:en ? 'Selected element' : 'Elemento seleccionado', color:'var(--viz-2)', kind:'dot' },
      { label:en ? 'Shares mean and variance' : 'Comparte media y varianza', color:'var(--viz-1)', kind:'dot' },
      { label:en ? 'Does not share statistics' : 'No comparte estadísticas', color:'var(--ink-3)', kind:'dot' },
    ]} />
    <Scene3D height={320} camera={[3.6,-5.04,2.88]} extent={2} grid={false} axes={false} ariaLabel={en ? 'Two tensor examples; blocks selected by normalization axes' : 'Dos ejemplos del tensor; bloques seleccionados según los ejes de normalización'}>
      {indices.map(i => {
        const selected = i.n===anchor.n && i.c===anchor.c && i.h===anchor.h && i.w===anchor.w;
        const shared = shares(method, groupCount, anchor, i);
        const color = selected ? colors.viz[1] : shared ? colors.viz[0] : colors.ink2;
        return <mesh key={`${i.n}-${i.c}-${i.h}-${i.w}`} position={[(i.n-.5)*2.6+(i.w-.5)*.7, (i.h-.5)*.7, (i.c-1.5)*.6]} onClick={e => { e.stopPropagation(); select(i); }}>
          <boxGeometry args={[.46,.46,.46]} />
          <meshStandardMaterial color={color} transparent opacity={shared ? 1 : .25} />
        </mesh>;
      })}
      <Label3D at={[-1.3,0,1.55]} text="n = 0" color={colors.ink2} />
      <Label3D at={[1.3,0,1.55]} text="n = 1" color={colors.ink2} />
    </Scene3D>
    <p style={{ color:'var(--ink)', fontSize:'var(--text-sm)' }}>{en ? englishDescription[method] : axisDescription[method]}</p>
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-xs)' }}>{en ? 'To check calculations, each block contains x[n,c,h,w] = 16n + 4c + 2h + w. Variance uses denominator M; (x−μ)/√(v+' : 'Para verificar las cuentas, cada bloque contiene x[n,c,h,w] = 16n + 4c + 2h + w. La varianza usa denominador M; se muestra (x−μ)/√(v+'}{EPS}) {en ? 'is shown before the affine transform with the same ε for all. The selected element is included in the count.' : 'antes del afín, con la misma ε para todos. El elemento seleccionado también forma parte del conjunto contado.'}</p>
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-xs)' }}>{en ? 'GroupNorm with G=1 shares statistics with LayerNorm((C,H,W)); with G=C it shares InstanceNorm per-channel statistics. Equal statistics do not always imply equal output: LayerNorm can learn γ and β for each (c,h,w), while GroupNorm learns them per channel. For G=C, GN and IN outputs match with equal ε and per-channel affine parameters and input statistics; InstanceNorm2d defaults to affine=False in PyTorch. BatchNorm in eval can use running statistics instead of the current batch.' : 'GroupNorm con G=1 comparte las estadísticas de LayerNorm((C,H,W)); con G=C comparte las de InstanceNorm por canal. La igualdad de estadísticas no implica siempre igualdad de salida: LayerNorm puede aprender γ y β para cada (c,h,w), mientras GroupNorm los aprende por canal. Para G=C, las salidas de GN e IN coinciden con ε y afines por canal iguales y usando estadísticas de entrada; InstanceNorm2d usa affine=False por defecto en PyTorch. BatchNorm en eval puede usar estadísticas móviles en vez del lote actual.'}</p>
  </Widget>;
}
