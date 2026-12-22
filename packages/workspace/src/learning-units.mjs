// A number is graded in the declared quantity and in one canonical unit.
// Aliases are display/input conventions, never factors supplied by a lesson.
const label=(ru,kk=ru)=>Object.freeze({ru,kk});
const definitions={
 distance:{base:label('м'),display:[label('м'),label('см')],aliases:[['м m',1],['см cm',.01],['км km',1000]]},
 area:{base:label('м²'),display:[label('м²'),label('см²')],aliases:[['м² m²',1],['см² cm²',.0001]]},
 volume:{base:label('м³'),display:[label('м³'),label('л'),label('L')],aliases:[['м³ м^3 m³ m^3',1],['л l',.001]]},
 current:{base:label('А'),display:[label('А'),label('мА')],aliases:[['а a',1],['ма ma',.001]]},
 'time-hours':{base:label('ч','сағ'),display:[label('ч','сағ'),label('мин')],aliases:[['ч сағ h',1],['мин min',1/60]]},
 'time-seconds':{base:label('с'),display:[label('с'),label('мс')],aliases:[['с s сек',1],['мс ms',.001]]},
 resistance:{base:label('Ом'),display:[label('Ом'),label('кОм')],aliases:[['ом ω ohm',1],['ком kω kohm',1000]]},
 voltage:{base:label('В'),display:[label('В'),label('мВ')],aliases:[['в v',1],['мв mv',.001]]},
 power:{base:label('Вт'),display:[label('Вт'),label('кВт')],aliases:[['вт w',1],['квт kw',1000]]},
 speed:{base:label('м/с'),display:[label('м/с'),label('см/с')],aliases:[['м/с m/s',1],['см/с cm/s',.01]]},
 'length-cm':{base:label('см'),display:[label('см'),label('м')],aliases:[['см cm',1],['м m',100],['мм mm',.1]]},
 rotation:{base:label('об/мин','айн/мин'),display:[label('об/мин','айн/мин')],aliases:[['об/мин айн/мин rpm',1]]},
 boxes:{base:label('коробок','қорап'),display:[label('коробок','қорап')],integer:true,aliases:[['коробка коробки коробок қорап шт',1]]},
 checks:{base:label('замера','өлшем'),display:[label('замера','өлшем')],integer:true,aliases:[['замер замера замеров өлшем раз рет',1]]},
 percent:{base:label('%'),display:[label('%')],aliases:[['% процент процента процентов пайыз',1]]},
 money:{base:label('₸'),display:[label('₸')],aliases:[['₸ тг тенге теңге',1]]},
 angle:{base:label('°'),display:[label('°')],aliases:[['° градус градуса градусов',1]]},
 'time-minutes':{base:label('мин'),display:[label('мин'),label('ч','сағ')],aliases:[['мин min минут минуты минута',1],['ч сағ h',60],['с s сек',1/60]]},
 liters:{base:label('л'),display:[label('л'),label('мл')],aliases:[['л l литр литра литров',1],['мл ml',.001],['м³ m³',1000]]},
 years:{base:label('лет','жыл'),display:[label('лет','жыл')],integer:true,aliases:[['год года лет жыл',1]]},
 days:{base:label('дней','күн'),display:[label('дней','күн')],integer:true,aliases:[['день дня дней күн',1]]},
 times:{base:label('раза','есе'),display:[label('раза','есе')],aliases:[['раз раза есе',1]]},
 force:{base:label('Н'),display:[label('Н'),label('кН')],aliases:[['н n',1],['кн kn',1000]]},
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

const numberPattern='[+\\-−]?(?:\\d+(?:[.,]\\d+)?|[.,]\\d+)';
const bareNumber=new RegExp('^'+numberPattern+'$','u');
// A bare number is read in the task's base unit (e.g. «0,25» → 0,25 А). The answer is
// still graded; the panel then recommends writing the unit explicitly.
export function quantityUnitOmitted(task,answer){
 return Boolean(numericLessonContract(task))&&typeof answer==='string'&&answer.length<=100&&bareNumber.test(answer.trim());
}

export function evaluateLessonQuantity(task,answer){
 const contract=numericLessonContract(task);
 if(!contract)return 'unavailable';
 if(typeof answer!=='string'||answer.length>100)return 'format';
 const text=answer.trim();
 const m=new RegExp('^('+numberPattern+')(?:\\s*([%₸°]|\\p{L}[\\p{L}\\p{N}²³^/]*))?$','u').exec(text);
 if(!m)return 'format';
 const spec=definitions[task.quantity];
 const scale=m[2]===undefined?1:spec.aliases.find(([row])=>row.split(' ').some(item=>unitKey(item)===unitKey(m[2])))?.[1];
 if(scale===undefined)return 'unit';
 const value=Number(m[1].replace(',','.').replace('−','-'))*scale;
 if(!Number.isFinite(value)||value<0||value>maxValue||contract.integer&&!Number.isInteger(value))return 'range';
 return Math.abs(value-task.expected)<=contract.tolerance+Number.EPSILON*Math.max(1,Math.abs(task.expected))?'correct':'incorrect';
}
