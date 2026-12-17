// A number is graded in the declared quantity and in one canonical unit.
// Aliases are display/input conventions, never factors supplied by a lesson.
const label=(ru,kk=ru)=>Object.freeze({ru,kk});
const definitions={
 distance:{base:label('м'),display:[label('м'),label('см')],aliases:[['м m',1],['см cm',.01]]},
 area:{base:label('м²'),display:[label('м²'),label('см²')],aliases:[['м² m²',1],['см² cm²',.0001]]},
 volume:{base:label('м³'),display:[label('м³'),label('л'),label('L')],aliases:[['м³ м^3 m³ m^3',1],['л l',.001]]},
 current:{base:label('А'),display:[label('А'),label('мА')],aliases:[['а a',1],['ма ma',.001]]},
 'time-hours':{base:label('ч','сағ'),display:[label('ч','сағ'),label('мин')],aliases:[['ч сағ h',1],['мин min',1/60]]},
 'time-seconds':{base:label('с'),display:[label('с'),label('мс')],aliases:[['с s сек',1],['мс ms',.001]]},
 points:{base:label('точек','нүкте'),display:[label('точек','нүкте')],integer:true,aliases:[['точка точки точек нүкте',1]]},
};
const unitKey=x=>x.normalize('NFKC').toLowerCase();
const maxValue=1e9; // Model input guard, not a claimed physical limitation.
export function numericLessonContract(task){
 const unit=task&&typeof task.quantity==='string'&&Object.hasOwn(definitions,task.quantity)?definitions[task.quantity]:null;
 if(!unit||'units'in task||!Number.isFinite(task.expected)||task.expected<0||task.expected>maxValue||
   (unit.integer&&!Number.isInteger(task.expected))||!Number.isFinite(task.tolerance)||task.tolerance<0||
   task.tolerance>maxValue||(unit.integer&&task.tolerance!==0))return null;
 return {base:unit.base,display:[...unit.display],integer:Boolean(unit.integer),tolerance:task.tolerance};
}

export function evaluateLessonQuantity(task,answer){
 const contract=numericLessonContract(task);
 if(!contract)return 'unavailable';
 const m=/^([+\-−]?(?:\d+(?:[.,]\d+)?|[.,]\d+))\s*(\p{L}[\p{L}\p{N}²³^]*)$/u.exec(answer);
 if(!m||answer.length>100)return 'format';
 const key=unitKey(m[2]),spec=definitions[task.quantity];
 const scale=spec.aliases.find(([row])=>row.split(' ').some(item=>unitKey(item)===key))?.[1];
 if(scale===undefined)return 'unit';
 const value=Number(m[1].replace(',','.').replace('−','-'))*scale;
 if(!Number.isFinite(value)||value<0||value>maxValue||contract.integer&&!Number.isInteger(value))return 'range';
 return Math.abs(value-task.expected)<=contract.tolerance+Number.EPSILON*Math.max(1,Math.abs(task.expected))?'correct':'incorrect';
}
