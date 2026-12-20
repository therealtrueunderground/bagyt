const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {once}=require('node:events')

module.exports=async function fillActualTmpfs(dir){
 const child=spawn('python3',['tests/chromium-private-fill-a10.py',dir],{stdio:['pipe','pipe','pipe']})
 const exit=once(child,'exit')
 let line='',error=''
 child.stdout.on('data',bytes=>{line+=String(bytes)})
 child.stderr.on('data',bytes=>{error+=String(bytes)})
 const release=async()=>{child.stdin.end();const [code]=await exit;assert.equal(code,0,error)}
 const end=Date.now()+5500
 while(!line.includes('\n')&&!error&&Date.now()<end)await new Promise(r=>setTimeout(r,35))
 if(!line.includes('\n')){await release();throw Error('No kernel ENOSPC proof: '+error)}
 return {proof:JSON.parse(line.trim()),release}
}
