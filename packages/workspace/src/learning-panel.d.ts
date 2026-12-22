import type { ComponentType, ReactNode } from 'react';
import type { FormulaExample } from './learning-formula-model.mjs';
import type {LearningEvidence} from './learning-evidence.mjs';
import type {EvidenceChoice} from './learning-evidence-source';
import type {LabTrack,LabTrackReport} from './learning-lab-tracks.mjs';
type Locale='ru'|'kk';
type Context={ lesson?:string; taskId?:string; assessed?:boolean; attempts?:number };
type Lab='space'|'engineering'|'intelligence';
export const LearningPanel: ComponentType<{
 locale:Locale;
 platform?:'web'|'desktop'|'mobile';
 lessonId?:string;
 onLesson?:(id:string)=>void;
 onPractice?:(route:string,id:string)=>void;
 onStudio?:(intent:{lab:Lab;context:string;tool?:'photometry'})=>void;
 onFormula?:(launch:{lesson:string;point:string;example:FormulaExample})=>Promise<boolean>;
 formulaAvailable?:boolean;
 resumeAt?:string;
 contextTrail?:ReactNode;
 /** The study route that opened this lesson: the way back stays in sight. */
 fromStudy?:string;
 onContext?:(context:Context)=>void;
 loadLearningExperiments?:(lesson:string)=>Promise<EvidenceChoice[]>;
 verifyLearningExperiment?:(lesson:string,choice:EvidenceChoice)=>Promise<LearningEvidence|null>;
 openLabTrack?:(id:LabTrack,report?:LabTrackReport)=>Promise<boolean>;
 readLabReport?:(id:LabTrack,conclusion:string)=>Promise<LabTrackReport|null>;
 evidence?:{target:string;result:string};
}>;
