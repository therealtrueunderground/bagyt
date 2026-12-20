// Replace only three editorial fields in a private, separately compiled test
// edition. The normal product, catalogue, media and user profile are untouched.
import assert from 'node:assert/strict'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve,join,sep} from 'node:path'
import {build} from 'vite'

const root=resolve('.'),out=resolve(process.argv[2]??''),packageRoot=join(root,'packages/workspace/src');
assert(out.startsWith(resolve('.cache')+sep));
const overrides=new Map(),used=new Set(),editorial=process.argv[3]==='editorial';
const edits=[
 ['station-lessons.mjs',"'https://science.nasa.gov/moon/facts/'","'https://missing-reference.invalid/moon'"],
 ['learning-material-registry.mjs','source: phasesSource,',"source: '',"],
 ['learning-photometry.json','https://imagine.gsfc.nasa.gov/educators/lessons/how_far/','https://missing-reference.invalid/photometry'],
];
if(editorial)edits.push(['learning-programming.json','"editorial": "reviewed"','"editorial": "withdrawn"'],
 ['learning-history.json','"editorial": "reviewed"','"editorial": "in-review"']);
for(const [file,prior,next] of edits){
 const id=join(packageRoot,file),data=await readFile(id,'utf8');
 assert.equal(data.split(prior).length,2,id);
 overrides.set(id,data.replace(prior,next));
}
await mkdir(out,{recursive:true,mode:0o700});
await build({root:join(root,'apps/web'),base:'/app/',configFile:join(root,'apps/web/vite.config.ts'),
 plugins:[{name:'bagyt-synthetic-missing-provenance',enforce:'pre',load(id){
  if(overrides.has(id)){used.add(id);return overrides.get(id);}
 }}],
 build:{outDir:out,emptyOutDir:false}});
assert.equal(used.size,edits.length);
await writeFile(join(out,'fixture.json'),JSON.stringify({kind:'synthetic-declared-source-removal',
 changes:['signal-delay NASA reference is not accepted','moon-phases streaming provenance missing','photometry course formula source is not accepted',...(editorial?['programming withdrawn','history in review']:[])]},null,2)+'\n');
