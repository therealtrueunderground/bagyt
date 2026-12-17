/** A finite classroom language. Source is data, never JavaScript or host instructions. */
export const boundaryBudget=Object.freeze({sourceChars:120,draftChars:512,steps:8,outputRows:4,startupMs:3000,runMs:350});
export const boundaryCases=Object.freeze([4,5,6].map(input=>Object.freeze({input,expected:input>=5})));
const answer=(status,cases=[],steps=0)=>({status,cases,steps});
const maxInput=1_000_000; // Signed six-digit threshold and its integer neighbours.

export function checkBoundaryRule(source) {
  if (typeof source!=='string')return answer('format');
  if (source.length>boundaryBudget.sourceChars)return answer('limit');
  if (!source.trim())return answer('incomplete');
  const match=/^x\s*(>=|<=|==|!=|>|<)\s*(-?\d{1,6})$/.exec(source.trim());
  if (!match)return answer('format');
  const [,op,raw]=match,n=Number(raw);
  const test=x=>op==='>='?x>=n:op==='<='?x<=n:op==='=='?x===n:op==='!='?x!==n:op==='>'?x>n:x<n;
  const cases=boundaryCases.map(row=>({...row,actual:test(row.input)}));
  let steps=cases.length;
  if(cases.some(c=>c.actual!==c.expected))return answer('incorrect',cases,steps);
  // A predicate can change only at its threshold. Check those neighbours
  // and both sides of the lesson threshold instead of trusting three examples.
  for(const input of [n-1,n,n+1,3,7]){
    if(steps===boundaryBudget.steps)return answer('limit',[],steps);
    const actual=test(input);steps++;
    const expected=input>=5;
    if(actual!==expected){cases.push({input,expected,actual});return answer('incorrect',cases,steps);}
  }
  return answer('correct',cases,steps);
}

/** Copies only the small, typed result; errors/limits aren't accepted as attempts. */
export function readBoundaryResult(value){
  if(!value||typeof value!=='object'||!Array.isArray(value.cases)||!Number.isSafeInteger(value.steps))return null;
  const {steps,status}=value;
  if(status==='format'||status==='incomplete')return steps===0&&value.cases.length===0?answer(status):null;
  if((status!=='correct'&&status!=='incorrect')||value.cases.length<3||value.cases.length>boundaryBudget.outputRows||
    steps<value.cases.length||steps>boundaryBudget.steps)return null;
  const cases=[];
  for(const row of value.cases){
    if(!row||!Number.isInteger(row.input)||Math.abs(row.input)>maxInput||row.expected!==(row.input>=5)||
       typeof row.actual!=='boolean'||cases.some(c=>c.input===row.input))return null;
    cases.push({input:row.input,expected:row.expected,actual:row.actual});
  }
  if(!boundaryCases.every((row,i)=>cases[i].input===row.input)||cases.every(c=>c.actual===c.expected)!==(status==='correct'))return null;
  return answer(status,cases,steps);
}
