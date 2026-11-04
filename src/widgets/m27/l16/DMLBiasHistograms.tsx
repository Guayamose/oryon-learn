import { useState } from 'react';
import { Legend, Readout, Select, Widget, num, r2, useWidth } from '@/widgets/kit';

type Method = 'ingenuo' | 'ortogonal' | 'dml';
// Salida del experimento reproducible descrito en la figura: z = (estimación − 0,5) / EE.
const RESULTS: Record<Method, number[]> = {"ingenuo":[-9.021526,-8.1990327,-7.5103569,-6.3073511,-6.7486569,-5.4700488,-6.5929204,-5.7636868,-6.4787371,-6.6068314,-9.4009363,-6.333719,-9.4083617,-8.2734008,-8.543696,-6.8807724,-5.5182512,-8.252911,-7.4968684,-7.4986268,-7.3036813,-8.0877307,-7.9307496,-8.0484473,-7.8817989,-9.1345668,-8.0027807,-7.5713633,-7.1594169,-8.135448,-4.7946632,-8.7338375,-7.404803,-7.0002272,-7.6115427,-9.2828929,-7.7298078,-8.4216423,-7.3807619,-8.0304288,-8.5464281,-6.2673966,-9.5051991,-7.9352738,-8.6873499,-7.3282175,-6.7368658,-5.6038936,-8.7355772,-5.1252932,-8.7915911,-9.3917317,-8.5530758,-8.5317652,-9.9936618,-9.6718198,-7.6254814,-7.3529734,-8.2010132,-8.1207035,-9.778954,-7.4698079,-8.4368635,-9.3001065,-6.4365892,-7.8106042,-7.5179501,-6.0269034,-8.1962855,-8.0859875,-9.2248027,-7.0383904,-6.5569586,-7.6427242,-5.7309188,-8.9358556,-8.1314749,-8.138174,-8.9411659,-6.8245644,-7.9301021,-7.6180819,-7.3057843,-7.2881618,-5.9984059,-7.8011476,-6.2076007,-8.9133031,-9.3199495,-8.6896587,-6.6895023,-7.8028966,-5.1186811,-5.4478592,-5.6290453,-6.8857467,-7.3454975,-9.4615495,-11.9598669,-7.9425644,-6.5604003,-6.8158366,-5.1177256,-9.9994898,-8.466724,-5.8271554,-6.1696301,-7.7025805,-6.3593824,-6.8140619,-5.146209,-8.4066382,-6.599669,-7.9232378,-8.8331806,-8.1630294,-8.3847231,-7.4808137,-6.8684459,-6.7225746],"ortogonal":[0.4543749,1.0805298,-0.0458543,-0.5682688,1.300586,1.1616246,-0.6658632,0.8776083,-0.6568084,2.1708391,-1.6519264,-0.3926193,-0.3520895,-1.1418228,-1.001639,-0.7625821,-0.3430425,-0.2296706,-0.4544922,-1.1795047,0.0620798,0.1739067,-1.0106184,0.2083681,-0.2011387,-2.594892,-1.6276307,-0.524422,0.1404396,0.3434099,0.9346448,-0.9944711,-0.0431463,0.6211738,-0.6697271,-0.8708715,-0.1011848,-0.4085853,0.1507589,-0.0627829,-0.595415,1.2010445,-1.5028354,-1.7708223,-1.7038294,-0.2905568,0.8338367,0.4550898,-1.7661262,0.0893816,-0.0081404,-0.9478581,-0.5168554,-2.2697973,0.1427962,-1.8795908,1.1123573,0.3329899,-0.2945608,0.0231491,-0.4265663,0.3952138,-1.1084486,-1.4558453,-0.6658034,-0.4496381,1.8886435,2.3035143,-0.9232717,0.9986401,-0.983223,0.7965549,0.2859093,-0.7318509,0.7595795,-1.1467839,-0.1787511,-0.1343133,-0.8950825,0.30054,-0.2390509,-0.0666643,-0.5723239,-0.4049514,0.8957335,0.3130694,0.2555738,-1.19563,-2.3409892,-1.6109179,0.4776437,-0.594252,1.315176,2.5689886,0.8602597,-0.2415921,-0.2484549,-1.7731761,-2.643778,-0.2666526,-0.6339246,0.1190474,0.5901393,-2.4406797,-1.5472071,0.3278133,1.2420359,0.1538106,1.2532754,2.3401869,1.6203664,-0.4602225,-0.0938816,0.2482768,-0.9591967,-1.0370641,0.9922013,0.0332509,-0.2940735,0.0431535],"dml":[1.2213494,2.3256454,-0.4751346,-0.2299129,2.2032381,1.2097517,-0.5562529,1.6500936,-0.0163413,1.8565824,-0.6284303,-0.3248256,-0.1098696,-1.6991033,-1.1521138,-0.5706316,-0.9006097,0.3799941,-0.7448851,-1.0214175,-0.3534978,-0.0488792,-1.0016876,-0.0221708,0.4230022,0.1350677,-1.4495043,-0.6356367,-0.0705316,0.4119894,0.7807916,-0.9713509,-0.3861699,-0.0778804,-0.5279447,-0.4781476,-0.1838579,-0.6801723,0.6676913,-0.3958986,-0.4794127,2.0169328,-1.4523113,-0.6341656,-0.7746345,-0.2930064,1.4436538,0.8028811,-1.2712334,0.1219833,-0.3966142,-1.3482597,-0.3076443,-2.0055599,0.2730276,-2.2098916,1.3172671,0.8247887,0.4806706,0.8756037,-0.8589706,-0.3251485,0.4062381,-1.4496258,0.0670204,-0.2116368,0.9728564,2.5069233,-1.4291797,1.967419,-0.0381406,0.4167278,0.1158368,0.4564619,0.8604865,-0.8920978,-0.0742594,0.6757994,-0.8547249,-0.3974863,-0.7670732,0.1154284,-0.6587773,-0.4332829,1.32249,0.2425063,-1.20262,-0.1863811,-1.8113536,-2.6157436,0.6852873,-0.4145711,1.6722995,4.188967,0.0832677,0.0936384,-0.1338962,-2.476019,-2.7930649,0.8174017,-0.1012432,-0.1491037,0.6283329,-0.981616,-0.0247714,0.1755448,2.403987,-0.0816329,1.9907533,1.3332858,1.0338219,0.2777712,-0.1307969,-0.7123465,-1.9967453,-0.0513625,1.4776573,-0.8714776,0.0950091,-0.1611231]};
const METHODS: Record<Method, string> = { ingenuo: 'Residualizar solo Y', ortogonal: 'Ortogonal en la misma muestra', dml: 'Ortogonal con cross-fitting' };

export default function DMLBiasHistograms() {
  const [method, setMethod] = useState<Method>('ingenuo');
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const values = RESULTS[method], n = values.length;
  const mean = values.reduce((a,b) => a+b, 0) / n;
  const sd = Math.sqrt(values.reduce((a,b) => a+(b-mean)**2, 0) / (n-1));
  const coverage = values.filter(z => Math.abs(z)<=1.96).length / n;
  const low=-12, high=4, bins=32, step=(high-low)/bins;
  const counts=Array(bins).fill(0) as number[];
  values.forEach(z => counts[Math.min(bins-1,Math.max(0,Math.floor((z-low)/step)))]++);
  const normal=(z:number)=>Math.exp(-z*z/2)/Math.sqrt(2*Math.PI);
  const ymax=Math.max(.1, ...counts.map(c=>c/n), normal(0)*step)*1.1;
  const left=42,right=width-15,top=15,bottom=208;
  const x=(z:number)=>left+(z-low)/(high-low)*(right-left);
  const y=(v:number)=>bottom-v/ymax*(bottom-top);
  const normalPath=Array.from({length:161},(_,i)=>{const z=low+(high-low)*i/160;return (i?'L ':'M ')+r2(x(z))+' '+r2(y(normal(z)*step));}).join(' ');
  const textStyle={fontSize:'var(--text-sm)',color:'var(--ink-2)'};
  return <Widget layout="bottom" ariaLabel="Tres estimadores en simulaciones con bosque" hint="Compara los tres estimadores con la referencia normal; la cobertura es descriptiva para esta simulación."
    onReset={()=>setMethod('ingenuo')}
    controls={<Select label="Estimador" value={method} onChange={(v:Method)=>setMethod(v)} options={Object.entries(METHODS).map(([value,label])=>({value:value as Method,label}))}/>}
    readouts={<><Readout label="Media de z" value={num(mean,3)} emphasis/><Readout label="Desviación de z" value={num(sd,3)}/><Readout label="Cobertura observada" value={num(coverage*100,1)+' %'}/><Readout label="Réplicas" value={String(n)}/></>}>
    <p style={textStyle}>Cada barra cuenta estimaciones estandarizadas por su propio error estándar. La curva es la normal estándar a la misma escala de frecuencias; la línea vertical señala cero. Valores fuera del eje se acumulan en sus extremos.</p>
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width="100%" height="250" viewBox={'0 0 '+width+' 250'} role="img" aria-label="Histograma del estimador estandarizado y normal estándar">
        {counts.map((c,i)=><rect key={i} x={r2(x(low+i*step))} y={r2(y(c/n))} width={r2((right-left)/bins-1)} height={r2(bottom-y(c/n))} fill="var(--viz-1)" opacity=".7"/>)}
        <path d={normalPath} fill="none" stroke="var(--viz-2)" strokeWidth="2.5"/>
        <line x1={r2(x(0))} x2={r2(x(0))} y1={top} y2={bottom} stroke="var(--ink)" strokeDasharray="4 3"/>
        <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--line-strong)"/>
        {[-12,-8,-4,0,4].map(z=><text key={z} x={r2(x(z))} y="227" textAnchor="middle" fontSize="11" fill="var(--ink-2)">{z}</text>)}
        <text x={r2((left+right)/2)} y="247" textAnchor="middle" fontSize="11" fill="var(--ink)">z = (θ estimado − θ verdadero) / EE</text>
      </svg>
    </div>
    <Legend items={[{label:'Réplicas simuladas',color:'var(--viz-1)',kind:'area'},{label:'Normal estándar',color:'var(--viz-2)',kind:'line'},{label:'Cero',color:'var(--ink)',kind:'dash'}]}/>
    <p style={textStyle}>Simulación propia: 120 muestras i.i.d. de n=300 y semilla NumPy 16261. X tiene cinco normales estándar independientes; T=sin(X₀)+0,3X₁+V y Y=0,5T+1,5sin(X₀)+0,4X₁²+ε, con V y ε normales independientes. La verdad es θ=0,5. Bosques de 32 árboles, hoja mínima 4 y max_features=0,8 ajustan E[Y|X] y E[T|X]; se usa una semilla de bosque distinta por réplica.</p>
    <p style={textStyle}>El primer método residualiza Y pero no T y divide por la media de T²; incluso con el modelo de Y perfecto su límite suele estar sesgado. El segundo usa la puntuación ortogonal con los dos bosques ajustados en los mismos datos. El tercero usa dos pliegues con permutación y predicciones fuera de pliegue. Los errores estándar son los de las respectivas puntuaciones tratadas como fijas; para los métodos sin cross-fitting su validez no está garantizada. La cobertura cuenta |z|≤1,96; con 120 réplicas tiene incertidumbre Monte Carlo y no demuestra cobertura universal. Esta simulación no reproduce numéricamente la figura del artículo.</p>
  </Widget>;
}

