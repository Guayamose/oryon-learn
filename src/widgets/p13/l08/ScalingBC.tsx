import ScalingCurves from './ScalingCurves';
import rows from './scaling_bc.json';

/** Resultados medidos de BC; se ampliará con las otras familias ejecutadas. */
export default function ScalingBC() {
  return <ScalingCurves rows={rows} />;
}
