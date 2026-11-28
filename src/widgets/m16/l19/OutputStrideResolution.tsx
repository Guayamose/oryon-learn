import { OutputStrideResolution, type SegmentationData } from './SegmentationExplorer';
import data from './pet-result.json';

export default function OutputStrideFigure({locale='es'}:{locale?:'es'|'en'}) {
  return <OutputStrideResolution locale={locale} data={data as SegmentationData} />;
}
