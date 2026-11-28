import { UNetSkipAblation, type SegmentationData } from './SegmentationExplorer';
import data from './pet-result.json';

export default function UNetSkipFigure({locale='es'}:{locale?:'es'|'en'}) {
  return <UNetSkipAblation locale={locale} data={data as SegmentationData} />;
}
