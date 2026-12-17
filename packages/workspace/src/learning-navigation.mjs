import {createCourseIndex} from './learning-course-schema.mjs';

// Group course IDs, not translated labels or the position in an edition.
// Unclassified independent materials remain searchable and usable.
const directions=[
 ['nature','Природа и космос','Табиғат және ғарыш',['space','stellar-photometry','water-changes','season-signals','city-geography']],
 ['technology','Математика и технологии','Математика және технологиялар',['engineering','programming','sampling-data']],
 ['expression','Языки и искусство','Тілдер және өнер',['russian','clear-writing','design']],
 ['society','Общество и экономика','Қоғам және экономика',['history-evidence','time-economics']],
 ['independent','Отдельные материалы','Жеке материалдар',[]],
];
const groups=new Map(directions.flatMap(([id,,,members])=>members.map(key=>[key,id])));
const linked=l=>l.projectLink||l.studio||l.practice?.route==='cover:design';

export function createLearningMap(courses){
 const sections=directions.map(([id,ru,kk])=>({
  id,label:{ru,kk},courses:courses.filter(c=>(groups.get(c.id)??'independent')===id),
 })).filter(d=>d.courses.length);
 const byCourse=new Map(sections.flatMap(d=>d.courses.map(c=>[c,d])));
 const rows=courses.flatMap(course=>{
  const direction=byCourse.get(course);
  const lessons=course.modules.flatMap(m=>m.lessons);
  const project=lessons.filter(linked).at(-1);
  let i=0;
  return course.modules.flatMap((module,m)=>module.lessons.map(lesson=>{
   const position=i++;
   return {direction,course,module,lesson,project,lessons,number:position+1,
    moduleNumber:m+1,previous:lessons[position-1],next:lessons[position+1]};
  }));
 });
 const byLesson=new Map(rows.map(r=>[r.lesson.id,r]));
 const index=createCourseIndex(courses.map(c=>{
  const {label}=byCourse.get(c);
  return {...c,subject:{ru:label.ru+' '+c.subject.ru,kk:label.kk+' '+c.subject.kk}};
 }));
 function search(query,offset,limit){
  const result=index(query,offset,limit);
  return {total:result.total,items:result.items.map(item=>byLesson.get(item.lesson.id))};
 }
 return {sections,rows,search};
}

// Show only what is known. A visit, bookmark or launch does not certify
// completion, and editing an earlier checked attempt creates a new draft.
export function taskState(record){
 const last=record?.attempts?.at(-1);
 if(!last||last.value!==record.draft)return record?.draft?.trim()?'draft':'empty';
 if(last.status==='correct'||last.status==='reflected'||last.status==='review')return last.status;
 return last.status==='incomplete'?'empty':'revise';
}

export function lessonSteps(lesson,snapshot,{canLaunch=false,comparison=null}={}){
 const saved=snapshot.lessons[lesson.id];
 const rows=[{point:'theory',kind:'theory',state:'material'}];
 if(lesson.video)rows.push({point:'video',kind:'video',state:'material'});
 rows.push({point:'observe',kind:'observe',state:'activity'});
 for(const step of lesson.steps??[]){
  const point='step:'+step.id;
  const pinned=saved?.references?.some(r=>r.point===point&&r.edition===lesson.editorialVersion);
  const compared=step.inquiry&&comparison?.step===step.id;
  rows.push({point,kind:'step',title:step.title,state:compared?'compared':pinned?'pinned':'material'});
 }
 for(const task of lesson.tasks){
  rows.push({point:'task:'+task.id,kind:task.kind,title:task.prompt,
   state:taskState(saved?.tasks[task.id]),optional:!!task.optional});
 }
 if(lesson.projectLink||(lesson.studio&&canLaunch))rows.push({point:'project',kind:'project',state:'activity'});
 return rows;
}
