import { useState } from 'react';
import { Legend, Player, Readout, Slider, Widget, num, useStepper, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Arrow3D, PlaneSpan, Scene3D } from '@/widgets/kit/Scene3D';

/** Dos proyecciones de vectores de observaciones, no de puntos individuales. */
export default function TwoStageGeometry() {
  const [strength, setStrength] = useState(1.2);
  const player = useStepper(41, { interval: 100 });
  const colors = useThemeTokens();
  const phase1 = Math.min(player.step / 20, 1);
  const phase2 = Math.max((player.step - 20) / 20, 0);
  const x: Vec3 = [strength, 0, 1.2];
  const y: Vec3 = [1.4, 1.1, 1];
  const projection: Vec3 = [strength, 0, 1.2 * (1 - phase1)];
  const fitted: Vec3 = [1.4, 1.1 * (1 - phase2), 1 * (1 - phase2)];
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.55rem 0' };
  return <Widget layout="bottom" hint="Reproduce las dos proyecciones, cambia la fuerza y gira la escena con el ratón o el dedo."
    onReset={() => { setStrength(1.2); player.reset(); }}
    controls={<>
      <Slider label="Longitud de la primera etapa" min={0.1} max={2} step={0.1} value={strength} onChange={setStrength} format={(v) => num(v, 1)} />
      <Player stepper={player} label={(step) => step < 20 ? 'Primera etapa: proyectar x' : 'Segunda etapa: proyectar y'} />
    </>}
    readouts={<>
      <Readout label="Norma de x proyectada" value={num(strength, 2)} />
      <Readout label="Coeficiente MC2E" value={num(1.4 / strength, 3)} emphasis />
    </>}>
    <p style={paragraph}>Cada flecha representa un vector en el espacio de observaciones. El plano es el espacio de los instrumentos; las coordenadas de esta construcción son explícitas, no una muestra de datos.</p>
    <Scene3D height={320} camera={[4.8, -6.2, 4.2]} extent={3} axisLabels={false} ariaLabel="Proyección de x al plano de instrumentos y de y a la recta generada por x proyectada">
      <PlaneSpan u={[1, 0, 0]} v={[0, 1, 0]} extent={2.4} color={colors.viz[4]} opacity={0.16} />
      <Arrow3D to={x} color={colors.viz[0]} width={0.035} />
      <Arrow3D to={y} color={colors.viz[1]} width={0.035} />
      {player.step > 0 && <Arrow3D to={projection} color={colors.viz[2]} width={0.05} />}
      {player.step > 20 && <Arrow3D to={fitted} color={colors.viz[3]} width={0.05} />}
    </Scene3D>
    <Legend items={[
      { label: 'x original', color: 'var(--viz-1)' },
      { label: 'y original', color: 'var(--viz-2)' },
      { label: 'Proyección de x', color: 'var(--viz-3)' },
      { label: 'Proyección de y sobre x proyectada', color: 'var(--viz-4)' },
      { label: 'Plano de instrumentos', color: 'var(--viz-5)' },
    ]} />
    <p style={paragraph}>Aquí x=(s; 0; 1,2), y=(1,4; 1,1; 1) y el plano instrumental es z=0. Con s positivo, x proyectada es (s; 0; 0), la proyección final es (1,4; 0; 0) y la pendiente vale 1,4/s. El vector y se mantiene fijo al cambiar s: esto ilustra sensibilidad geométrica, no una simulación de un estimador ni una demostración de cobertura.</p>
  </Widget>;
}
