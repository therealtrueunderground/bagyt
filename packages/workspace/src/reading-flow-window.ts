/** A bounded view of consecutive pages around the current reading position.
 * The document itself, page identities and annotations are not repaginated. */
export const readingFlowLimit=9
export function readingWindow(total:number,index:number){
 const size=Math.max(0,Math.min(readingFlowLimit,total))
 const start=Math.max(0,Math.min(total-size,index-3))
 return {start,end:start+size}
}
