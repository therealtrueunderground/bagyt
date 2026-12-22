import {showMetres,type StudioLengthUnit} from './studio-properties.ts'

/** What the viewport tells its overlays after a drawn frame. */
export type ViewState={
 // CSS matrix of the view cube: the camera rotation with the screen's downward Y.
 cube:string
 // At the camera target. A perspective picture has no single scale for the whole screen.
 metresPerPixel:number
 // Screen position of the dimension label, if it is in front of the camera.
 measure:{x:number;y:number}|null
}
export const simulationRates=[.25,.5,1,2] as const
export type SimulationRate=typeof simulationRates[number]
export const angleSteps=[5,15,45] as const
export type AngleStep=typeof angleSteps[number]
export const pivotModes=['median','bounds','origin'] as const
export type PivotMode=typeof pivotModes[number]
export const shadings=['material','solid','wire'] as const
export type Shading=typeof shadings[number]
/** Length of a velocity arrow: half a metre for each metre a second, readable at any speed of the model. */
export const arrowLength=(speed:number)=>speed<.02?0:Math.min(4,Math.max(.18,speed*.5))

/** The longest 1-2-5 length that fits, in the unit the inspector uses. */
export function scaleBar(metresPerPixel:number,unit:StudioLengthUnit,maxPixels=110){
 if(!Number.isFinite(metresPerPixel)||metresPerPixel<=0)return null
 const factor=showMetres(1,unit),room=maxPixels*metresPerPixel*factor
 const power=10**Math.floor(Math.log10(room)),lead=room/power
 const value=Number(((lead>=5?5:lead>=2?2:1)*power).toPrecision(3)),metres=value/factor
 return {value,metres,pixels:metres/metresPerPixel}
}
export function simulationClock(seconds:number){
 const hundredths=Math.max(0,Math.round(seconds*100)),pad=(n:number)=>String(n).padStart(2,'0')
 return pad(Math.floor(hundredths/6000))+':'+pad(Math.floor(hundredths/100)%60)+'.'+pad(hundredths%100)
}
/** Camera rotation elements (column-major, already inverted) to a CSS matrix3d. */
export function cubeMatrix(e:readonly number[]){
 const flip=new Set([1,4,6,9])
 return 'matrix3d('+e.map((v,i)=>Number((flip.has(i)?-v:v).toFixed(5))).join(',')+')'
}
