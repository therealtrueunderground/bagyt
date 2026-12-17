/** A small, data-only scientific attachment. Source, model and rows are made
 * by the recording tool, not by the importing file or the current UI state.
 * Each tool supplies only allow-listed scalars, never a project or file path. */
export type ObservationRow=readonly [key:string,value:number|string,unit:string]
type Rows=readonly ObservationRow[]
export type ObservationSheet=Readonly<{
 schema:1;module:string;model:string;record:string;at:string
 attachment:Readonly<{format:'measurement-table-v1';parameters:Rows;results:Rows}>
}>
const own=(rows:Rows):Rows=>Object.freeze(rows.map(([k,v,u])=>Object.freeze([k,v,u] as const)))
export function observationSheet(module:string,model:string,record:string,at:string,parameters:Rows,results:Rows):ObservationSheet{
 return Object.freeze({schema:1,module,model,record,at,
  attachment:Object.freeze({format:'measurement-table-v1',parameters:own(parameters),results:own(results)})})
}
function shape(raw:unknown,count:number):raw is Record<string,unknown>{
 return !!raw&&typeof raw==='object'&&!Array.isArray(raw)&&Object.keys(raw).length===count
}
function matchRows(raw:unknown,expected:Rows,derived:boolean){
 if(!Array.isArray(raw)||raw.length!==expected.length)return false
 return expected.every(([k,v,u],i)=>{
  const row:unknown=raw[i]
  if(!Array.isArray(row)||row.length!==3||row[0]!==k||row[2]!==u)return false
  // atan2/hypot may round differently on another engine. Never relax
  // identity, input parameters, categorical values, zero or units.
  const actual:unknown=row[1]
  return actual===v||(derived&&typeof v==='number'&&typeof actual==='number'&&
   Number.isFinite(actual)&&Math.abs(v-actual)<=Math.abs(v)*Number.EPSILON*8)
 })
}
/** Compare to the actual record using a bounded, ordered table. No generic
 * traversal/stringification of extra or nested data. A legacy row has no
 * sheet at all: never silently manufacture one when opening an older project. */
export function matchesObservation(raw:unknown,expected:ObservationSheet,derived=false):raw is ObservationSheet{
 if(!shape(raw,6)||raw.schema!==1||raw.module!==expected.module||raw.model!==expected.model||
    raw.record!==expected.record||raw.at!==expected.at||!shape(raw.attachment,3))return false
 const table=raw.attachment
 return table.format==='measurement-table-v1'&&matchRows(table.parameters,expected.attachment.parameters,false)&&
  matchRows(table.results,expected.attachment.results,derived)
}
