import {contestStorage} from './contest-storage'
import {studioComponents} from './studio-components'
import {validSpatialNodes} from './spatial-envelope'
export const engineeringLibraryKey='bagyt-spatial-components-v1'
export const engineeringComponents=studioComponents('engineering-assembly',validSpatialNodes,row=>validSpatialNodes(row.nodes)?row.nodes:null)
export const readEngineeringLibrary=()=>contestStorage.get(engineeringLibraryKey).then(engineeringComponents.read)
