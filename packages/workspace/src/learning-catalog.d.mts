export const courses:readonly {modules:readonly {lessons:readonly {
 id:string;tasks:readonly {id:string;prompt:Readonly<Record<'ru'|'kk',string>>}[];
}[]}[]}[];

export const searchCourses:(query:string,offset?:number,limit?:number)=>{
 total:number;items:readonly {course:{title:Record<'ru'|'kk',string>};lesson:{id:string;title:Record<'ru'|'kk',string>}}[];
};

export const careerLesson:(id:string,locale:'ru'|'kk')=>{title:string;excerpt:string}|null;

export const subjectLessonHints: Readonly<Record<string,{
 topic:'workshop'|'atlas'|'language'|'data';
 ru:readonly [string,string,string];
 kk:readonly [string,string,string];
}>>;
