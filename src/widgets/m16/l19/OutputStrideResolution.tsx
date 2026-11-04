import { OutputStrideResolution, type SegmentationData } from './SegmentationExplorer';
import data from './pet-result.json';

export default function OutputStrideFigure() {
  return <OutputStrideResolution data={data as SegmentationData} />;
}
