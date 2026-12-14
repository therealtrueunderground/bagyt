import type { ComponentType } from 'react';
type Locale='ru'|'kk';
type Context={ lesson?:string; taskId?:string; assessed?:boolean; attempts?:number };
type Lab='space'|'engineering'|'intelligence';
export const LearningPanel: ComponentType<{
 locale:Locale;
 platform?:'web'|'desktop'|'mobile';
 lessonId?:string;
 onLesson?:(id:string)=>void;
 onPractice?:(route:string,id:string)=>void;
 onStudio?:(intent:{lab:Lab;context:string})=>void;
 onContext?:(context:Context)=>void;
 evidence?:{target:string;result:string};
}>;
