/** A small common timeline for prepared, finite visual sequences.
 * Callers render a frame (SVG, still, or an explicitly loaded video adapter). */
export function admittedFrame(input:unknown,last:number):number|null {
 return Number.isSafeInteger(input)&&typeof input==='number'&&input>=0&&input<=last?input:null
}
export function frameAfter(start:number,elapsed:number,last:number,duration:number):number {
 return Math.min(last,start+Math.floor(Math.max(0,elapsed)/duration*last))
}
