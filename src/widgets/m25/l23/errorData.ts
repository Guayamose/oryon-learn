import data from './errorData.json';

type Dataset = 'MNIST' | 'PathMNIST';
type Model = 'CNN' | 'C4' | 'C8' | 'D8' | 'SO2';

/** Measured outputs, exported without interpolation; provenance accompanies the data. */
export const curves: Record<Dataset, Record<Model, number[]>> = data.curves;
