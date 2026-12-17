/** Inert identity carried in reusable documents, logs and virtual programs. */
export type LibraryOrigin=Readonly<{id:string;revision:number}>
export function isLibraryOrigin(value:unknown):value is LibraryOrigin{
 if(!value||typeof value!=='object'||Object.getPrototypeOf(value)!==Object.prototype)return false
 const record=value as Record<string,unknown>
 return Object.keys(record).length===2&&typeof record.id==='string'&&
  /^(?:stock:[a-z0-9-]{1,35}|[A-Za-z0-9_-]{1,96})$/.test(record.id)&&
  Number.isSafeInteger(record.revision)&&(record.revision as number)>=1&&(record.revision as number)<=9999
}
