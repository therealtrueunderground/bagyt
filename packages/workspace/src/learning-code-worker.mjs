import {checkBoundaryRule} from './learning-code.mjs';

// The message is text for a finite parser, not a program with any host API.
self.addEventListener('message',({data})=>{
 self.postMessage({type:'result',result:checkBoundaryRule(data)});
},{once:true});
self.postMessage({type:'ready'});
