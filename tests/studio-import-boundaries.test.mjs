// Check the actual executable import edges, not comments or TS-only bridges.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {dirname,resolve,basename} from 'node:path'
import {fileURLToPath} from 'node:url'
import ts from 'typescript'

const root=fileURLToPath(new URL('../packages/workspace/src/',import.meta.url))
function resolveLocal(from,name){
 const path=resolve(dirname(from),name)
 const selected=[path,path+'.ts',path+'.tsx',path+'.mjs'].find(existsSync)
 assert(selected,'Unresolved runtime dependency '+name+' from '+from)
 return selected
}
function edges(file,includeTypes=false){
 const ast=ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true)
 const imports=[]
 const add=x=>{assert(x&&ts.isStringLiteral(x),'Runtime module must be a checked literal in '+file);imports.push(x.text)}
 function visit(n){
  if(ts.isImportDeclaration(n)){
   const c=n.importClause
   const typeNamedOnly=c&&!c.name&&c.namedBindings&&ts.isNamedImports(c.namedBindings)&&c.namedBindings.elements.length>0&&
    c.namedBindings.elements.every(e=>e.isTypeOnly)
   if(includeTypes||(!c?.isTypeOnly&&!typeNamedOnly))add(n.moduleSpecifier)
  }
  if(ts.isExportDeclaration(n)&&n.moduleSpecifier&&(includeTypes||!n.isTypeOnly))add(n.moduleSpecifier)
  if(ts.isCallExpression(n)&&n.expression.kind===ts.SyntaxKind.ImportKeyword)add(n.arguments[0])
  ts.forEachChild(n,visit)
 }
 visit(ast)
 return imports
}
function tree(name){
 const seen=new Set(),externals=new Set()
 function visit(file){
  if(seen.has(file))return
  seen.add(file)
  for(const dep of edges(file)){
   if(dep.startsWith('.'))visit(resolveLocal(file,dep))
   else externals.add(dep)
  }
 }
 visit(resolve(root,name))
 return {files:[...seen].map(x=>basename(x)).sort(),externals:[...externals].sort()}
}

test('physics kernel does not call the Web renderer, workspace history or browser storage',()=>{
 assert.deepEqual(tree('spatial-physics.ts'),{files:['spatial-physics.ts'],externals:['cannon-es']})
 const viewport=resolve(root,'spatial-viewport.tsx')
 assert(edges(viewport,true).some(path=>path==='./spatial-physics'))
 assert(!edges(viewport).some(path=>path==='./spatial-physics'))
})
test('pure virtual Boolean scans do not pull the component catalogue, editor or store',()=>{
 const result=tree('spatial-logic.ts')
 assert.deepEqual(result,{files:['spatial-logic.ts','studio-component-origin.ts','studio-properties.ts'],externals:[]})
 const compose=edges(resolve(root,'spatial-studio.tsx'))
 for(const dep of ['./spatial-physics','./spatial-logic','./spatial-viewport'])assert(compose.includes(dep))
})
test('lesson interpreter, worker adapter and classroom UI are different layers',()=>{
 const runner=tree('learning-code-runner.mjs')
 assert.deepEqual(runner,{files:['learning-code-runner.mjs','learning-code.mjs'],externals:[]})
 const worker=tree('learning-code-worker.mjs')
 assert.deepEqual(worker,{files:['learning-code-worker.mjs','learning-code.mjs'],externals:[]})
 const source=readFileSync(resolve(root,'learning-code-runner.mjs'),'utf8')
 assert.match(source,/new Worker\(new URL\('\.\/learning-code-worker\.mjs',import\.meta\.url\),/)
 assert.match(source,/worker\?\.terminate\(\)/)
})
