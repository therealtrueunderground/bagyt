export type LearningEvidence = {
 version:1; kind:'photometry-v1'; project:string; revision:number; record:string; recordVersion:1; at:string;
 distanceA:number; distanceB:number; luminosityA:number; luminosityB:number; background:number; subtract:boolean;
 signalA:number; signalB:number;
};
export function readLearningEvidence(input:unknown):LearningEvidence|null;
export function photometryOutcome(input:unknown):'unavailable'|'distance'|'luminosity'|'background'|'measurement'|'controlled';
