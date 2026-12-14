import type {SpaceBuilderLayout} from './space-builder'

// Only presentation preferences belong here. Never put notes, projects,
// saved attempts or a request to enter fullscreen in browser storage.
const KEY='bagyt.space-workspace.v1'
export const depths=['basic','study','expert'] as const
export type WorkspaceSettings={depth:typeof depths[number];layout:SpaceBuilderLayout}
export const defaultLayout:SpaceBuilderLayout={catalog:true,inspector:true,canvasOnly:false}
type StorageLike=Pick<Storage,'getItem'|'setItem'>

export function readWorkspace(storage?:StorageLike):WorkspaceSettings{
  const defaults:WorkspaceSettings={depth:'study',layout:{...defaultLayout}}
  try{
    const data=JSON.parse((storage??window.localStorage).getItem(KEY)??'null')
    if(!data||!depths.includes(data.depth))return defaults
    const {catalog,inspector,canvasOnly,catalogWidth,inspectorWidth}=data.layout
    if([catalog,inspector,canvasOnly].some(v=>typeof v!=='boolean'))return defaults
    const layout:SpaceBuilderLayout={catalog,inspector,canvasOnly}
    if(Number.isInteger(catalogWidth)&&catalogWidth>=125&&catalogWidth<=230)layout.catalogWidth=catalogWidth
    if(Number.isInteger(inspectorWidth)&&inspectorWidth>=224&&inspectorWidth<=380)layout.inspectorWidth=inspectorWidth
    return {depth:data.depth,layout}
  }catch{return defaults}
}
export function writeWorkspace({depth,layout}:WorkspaceSettings,storage?:StorageLike){
  try{
    const {catalog,inspector,canvasOnly,catalogWidth,inspectorWidth}=layout
    const target=storage??window.localStorage
    target.setItem(KEY,JSON.stringify({depth,layout:{catalog,inspector,canvasOnly,catalogWidth,inspectorWidth}}))
    return true
  }catch{return false}
}
