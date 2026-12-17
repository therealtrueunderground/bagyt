export type LabTrack='engineering'|'space'|'intelligence';
export type LabKind='spatial'|'astro-research'|'int-research';
type LocalText=Readonly<{ru:string;kk:string}>;
export const labTracks:Readonly<Record<LabTrack,{kind:LabKind;first:string;final:string;title:LocalText;question:LocalText;
 work:LocalText;questionForConclusion:LocalText;measures:readonly LocalText[];steps:readonly {lesson:string;id:string}[]}>>;
export type LabTrackReport={version:1;track:LabTrack;project:string;slot:string;revision:number;records:string[];values:number[];conclusion:string};
export function readLabTrackReport(x:unknown,id:LabTrack):LabTrackReport|null;
