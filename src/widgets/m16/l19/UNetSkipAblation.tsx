import { UNetSkipAblation, type SegmentationData } from './SegmentationExplorer';
import data from './pet-result.json';

export default function UNetSkipFigure() {
  return <UNetSkipAblation data={data as SegmentationData} />;
}
