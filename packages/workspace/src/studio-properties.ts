/** Units are declarations for existing authored model values, not implicit
 * conversions and not a file-format revision. Different dimensions are kept
 * distinct even where they share a numeric input control. */
export const studioUnits={
 metre:{quantity:'length',label:{ru:'м',kk:'м'}},
 centimetre:{quantity:'length',label:{ru:'см',kk:'см'}},
 millimetre:{quantity:'length',label:{ru:'мм',kk:'мм'}},
 degree:{quantity:'angle',label:{ru:'°',kk:'°'}},
 radian:{quantity:'angle',label:{ru:'рад',kk:'рад'}},
 second:{quantity:'time',label:{ru:'с',kk:'с'}},
 kilogram:{quantity:'mass',label:{ru:'кг',kk:'кг'}},
 speed:{quantity:'speed',label:{ru:'м/с',kk:'м/с'}},
 acceleration:{quantity:'acceleration',label:{ru:'м/с²',kk:'м/с²'}},
 ratio:{quantity:'dimensionless',label:{ru:'',kk:''}},
 count:{quantity:'count',label:{ru:'',kk:''}},
 grid:{quantity:'coordinate',label:{ru:'ед.',kk:'бірл.'}},
 calibratedGrid:{quantity:'length-per-cell',label:{ru:'см/ячейку',kk:'см/ұяшық'}},
} as const
export type StudioUnit=keyof typeof studioUnits
export type StudioScalar=Readonly<{
 unit:StudioUnit;min:number;max:number;step:number
 // If narrower than the stored domain, the authoring control reports this
 // explicitly instead of rounding or rewriting an older imported value.
 compatibleMin?:number;compatibleMax?:number
}>
const scalar=(unit:StudioUnit,min:number,max:number,step=.01,compatibleMin?:number,compatibleMax?:number):StudioScalar=>
 Object.freeze({unit,min,max,step,...(compatibleMin===undefined?{}:{compatibleMin}),...(compatibleMax===undefined?{}:{compatibleMax})})
export const engineeringProperties=Object.freeze({
 position:scalar('metre',-500,500),rotation:scalar('degree',-36000,36000),scale:scalar('ratio',.002,100),
 pivot:scalar('metre',-50,50),size:scalar('metre',.01,100),mass:scalar('kilogram',.01,500),
 mountOffset:scalar('ratio',-.5,.5,.0001),
 roughness:scalar('ratio',0,1),metalness:scalar('ratio',0,1),friction:scalar('ratio',0,1),restitution:scalar('ratio',0,1),
 speed:scalar('speed',-8,8),acceleration:scalar('acceleration',.05,20,.01,.05,30),
 interval:scalar('second',.25,30,.01,.1,120),gravity:scalar('acceleration',0,25),grid:scalar('metre',.01,20),
})
export const astronomyProperties=Object.freeze({angle:scalar('degree',0,360,1),latitude:scalar('degree',-5.2,5.2,.1)})
export const stationProperties=Object.freeze({
 x:scalar('grid',-10,10),y:scalar('grid',0,6),z:scalar('grid',-10,10),
 angle:scalar('degree',astronomyProperties.angle.min,astronomyProperties.angle.max),tilt:scalar('degree',-90,90),roll:scalar('degree',-180,180),
})
export const circleProperties=Object.freeze({angle:scalar('degree',-3600,3600,.1),radius:scalar('grid',.25,20,.25)})
export const trainingProperties=Object.freeze({seed:scalar('count',0,2147483647,1),epochs:scalar('count',1,500,1),rate:scalar('ratio',.001,.25,.001)})
export const geometryProperties=Object.freeze({coordinate:scalar('grid',-16,16),calibration:scalar('calibratedGrid',.01,1000)})
export const unitName=(unit:StudioUnit,lang:'ru'|'kk')=>studioUnits[unit].label[lang]
export const studioLengthUnits=['metre','centimetre','millimetre'] as const
export type StudioLengthUnit=typeof studioLengthUnits[number]
const metres:Record<StudioLengthUnit,number>={metre:1,centimetre:100,millimetre:1000}
export const isStudioLengthUnit=(unit:unknown):unit is StudioLengthUnit=>studioLengthUnits.some(choice=>choice===unit)
// Presentation only. Conversions do not own the source value or a revision.
export const showMetres=(value:number,unit:StudioLengthUnit)=>unit==='metre'?value:Number((value*metres[unit]).toPrecision(15))
export const editMetres=(value:number,unit:StudioLengthUnit)=>value/metres[unit]
/** Convert a displayed measurement, never a saved component. Educational
 * scene coordinates are deliberately incommensurable with physical length. */
export function studioDisplayNumber(value:number,source:StudioUnit,display:StudioUnit):number|undefined{
 if(!Number.isFinite(value))return
 if(source===display)return value
 if(isStudioLengthUnit(source)&&isStudioLengthUnit(display))return showMetres(editMetres(value,source),display)
 if(source==='degree'&&display==='radian')return value*Math.PI/180
 if(source==='radian'&&display==='degree')return value*180/Math.PI
}
export function studioLengthField(spec:StudioScalar,unit:StudioLengthUnit):StudioScalar{
 if(spec.unit!=='metre'||unit==='metre')return spec
 const factor=metres[unit]
 return {unit,min:spec.min*factor,max:spec.max*factor,step:spec.step*factor}
}

export function studioAmount(value:unknown,spec:StudioScalar,scope:'edit'|'document'='edit'):value is number{
 const min=scope==='document'?(spec.compatibleMin??spec.min):spec.min
 const max=scope==='document'?(spec.compatibleMax??spec.max):spec.max
 return typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max
}
/** Arithmetic typed into a numeric field: + - * / and brackets, comma or point. Never evaluated as code. */
export function studioExpression(text:string):number|undefined{
 const tokens=text.replace(/,/g,'.').match(/\d+(?:\.\d*)?|\.\d+|[-+*/()]|\S/g)??[]
 let at=0
 const fail=()=>{throw new SyntaxError('expression')}
 function factor():number{
  const token=tokens[at++]
  if(token==='-')return -factor()
  if(token==='+')return factor()
  if(token==='('){const value=sum();return tokens[at++]===')'?value:fail()}
  return token!==undefined&&/^[\d.]/.test(token)?Number(token):fail()
 }
 function product():number{
  let value=factor()
  while(tokens[at]==='*'||tokens[at]==='/')value=tokens[at++]==='*'?value*factor():value/factor()
  return value
 }
 function sum():number{
  let value=product()
  while(tokens[at]==='+'||tokens[at]==='-')value=tokens[at++]==='+'?value+product():value-product()
  return value
 }
 if(!tokens.length||text.length>80)return
 try{
  const value=sum()
  return at===tokens.length&&Number.isFinite(value)?Number(value.toPrecision(12)):undefined
 }catch{return}
}
const virtualSignalBody='[A-Z][A-Z0-9_]{0,23}'
export const studioVirtualSignal=new RegExp('^'+virtualSignalBody+'$')
export const studioOptionalVirtualSignal=new RegExp('^(?:'+virtualSignalBody+')?$')
