// Small editorial models: only data, no expressions or callbacks from a course.
const number=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
const pair=x=>['ru','kk'].every(k=>typeof x?.[k]==='string'&&x[k].trim()&&x[k].length<=260);
const samples=(n,start=0)=>Array.from({length:n},(_,i)=>i+start);

export function validInquiry(m){
 if(!m||!pair(m.label)||!pair(m.question))return false;
 switch(m.kind){
  case 'mass':return number(m.water,40,500)&&number(m.salt,1,20)&&m.salt*5<=m.water-20;
  case 'overlap':return number(m.start,1,14)&&number(m.end,m.start,14)&&number(m.stay,1,7);
  case 'notice':return Array.isArray(m.versions)&&number(m.versions.length,2,6)&&m.versions.every(v=>pair(v?.notice)&&pair(v.feature))&&
   ['ru','kk'].every(locale=>new Set(m.versions.map(v=>v.notice[locale])).size===m.versions.length);
  case 'scale':return Array.isArray(m.segments)&&m.segments.length===2&&m.segments.every(v=>number(v,1,2000));
  case 'allocation':return Array.isArray(m.outputs)&&number(m.outputs.length,3,8)&&m.outputs[0]===0&&
   m.outputs.every((v,i)=>number(v,i?m.outputs[i-1]:0,100))&&number(m.perSlot,1,20)&&number(m.minutes,1,60);
  default:return false;
 }
}
export function inquiryValues(m){
 if(!validInquiry(m))return [];
 switch(m.kind){
  case 'mass':return samples(21);
  case 'overlap':return samples(15-m.stay,1);
  case 'notice':return samples(m.versions.length);
  case 'scale':return [1000,2000,5000];
  case 'allocation':return m.outputs.map((_,i)=>i*m.minutes);
 }
}
export const inquiryOption=(m,v)=>m.kind==='scale'?'1:'+v:m.kind==='notice'?String(v+1):String(v);

export function inquiryResult(m,v,locale){
 if(!inquiryValues(m).includes(v)||!['ru','kk'].includes(locale))return null;
 const t=(ru,kk)=>locale==='kk'?kk:ru;
 const decimal=x=>new Intl.NumberFormat(locale==='kk'?'kk-KZ':'ru-KZ',{maximumFractionDigits:3}).format(x);
 switch(m.kind){
  case 'mass':{
   const liquid=m.water-v+m.salt;
   return [[t('Вода в растворе','Ерітіндідегі су'),(m.water-v)+' г'],[t('Раствор с солью','Тұз қосылған ерітінді'),liquid+' г'],
    [t('Раствор и пар','Ерітінді мен бу'),(liquid+v)+' г']];
  }
  case 'overlap':{
   const days=samples(m.stay,v),shared=days.filter(day=>day>=m.start&&day<=m.end);
   return [[t('Дни остановки','Аялдаған күндер'),days.join(', ')],[t('Общие дни','Ортақ күндер'),shared.join(', ')||t('Нет','Жоқ')],
    [t('Число общих дней','Ортақ күн саны'),String(shared.length)]];
  }
  case 'notice':{
   const option=m.versions[v];
   return [['Русский',option.notice.ru],['Қазақша',option.notice.kk],[t('Наблюдение редактора','Редактор байқаған жайт'),option.feature[locale]]];
  }
  case 'scale':{
   const [a,b]=m.segments,cm=x=>decimal(x*100/v)+' см';
   return [[t('Части пути на плане','Жоспардағы жол бөліктері'),cm(a)+' + '+cm(b)],
    [t('Весь путь на плане','Жоспардағы толық жол'),cm(a+b)],[t('На местности','Жерде'),(a+b)+' м']];
  }
  case 'allocation':{
   const n=v/m.minutes,left=m.outputs.length-1-n;
   return [[t('Время на встречи','Кездесуге қалған уақыт'),(left*m.minutes)+' мин'],
    [t('Встречи','Кездесулер'),String(left*m.perSlot)],[t('Подписи','Жазбалар'),String(m.outputs[n])]];
  }
 }
}

// Recompute both columns from the same versioned model. Never take a stored
// result, a stale edition or a duplicated input as a completed comparison.
export function readInquiryPair(lesson,record){
 if(!lesson||!record||record.schema!==1||Object.keys(record).length!==6||
    !number(record.edition,1,10000)||record.edition!==lesson.editorialVersion||record.a===record.b)return null;
 const step=lesson.steps?.find(s=>s.id===record.step);
 if(!step?.inquiry||step.inquiry.kind!==record.kind)return null;
 const allowed=inquiryValues(step.inquiry);
 if(!allowed.includes(record.a)||!allowed.includes(record.b))return null;
 return {schema:1,edition:record.edition,step:step.id,kind:record.kind,a:record.a,b:record.b};
}
