export type PhotometryExample = {kind:'photometry-pair';distanceA:number;distanceB:number;luminosity:number;background:number;expected:number};
export type MeanExample = {kind:'sample-mean';values:number[];size:number;seed:number;expected:number};
export type FormulaExample = PhotometryExample | MeanExample;
export function readFormulaExample(value:unknown): FormulaExample | null;
