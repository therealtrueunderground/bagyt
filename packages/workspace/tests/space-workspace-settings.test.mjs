import {test} from 'node:test'
import assert from 'node:assert/strict'
import {defaultLayout,depths,readWorkspace,writeWorkspace} from '../src/space-workspace-settings.ts'

const memory=()=>{const data=new Map();return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),data}}

test('Depth and resized panels persist independently of flight data and fullscreen',()=>{
  const db=memory()
  for(const depth of depths){
    const layout={...defaultLayout,catalog:false,catalogWidth:153,inspectorWidth:347,canvasOnly:true}
    assert(writeWorkspace({depth,layout:{...layout,attempt:'private'},fullscreen:true,notes:'private'},db))
    assert.deepEqual(readWorkspace(db),{depth,layout})
    assert.doesNotMatch([...db.data.values()].join(''),/private|fullscreen|notes/)
  }
  assert.equal(db.data.size,1)
})
test('Corrupt dimensions or an unknown display mode never hide controls',()=>{
  const defaults={depth:'study',layout:defaultLayout}
  for(const raw of ['','not json','{}','{"depth":"kid"}','{"depth":"basic","layout":{"catalog":"yes"}}'])
    assert.deepEqual(readWorkspace({getItem:()=>raw}),defaults)
  const db=memory()
  writeWorkspace({depth:'expert',layout:{...defaultLayout,catalogWidth:-10,inspectorWidth:9999}},db)
  assert.deepEqual(readWorkspace(db),{depth:'expert',layout:defaultLayout})
})
test('Local preference storage can be denied without disabling the workspace',()=>{
  const fail=()=>{throw Error('Storage denied')}
  const store={getItem:fail,setItem:fail}
  const settings=readWorkspace(store)
  assert.equal(settings.depth,'study')
  assert.equal(writeWorkspace(settings,store),false)
})
