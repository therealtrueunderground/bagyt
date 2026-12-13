import { analyze, planRoute } from '@bagyt/project-domain';
import type { PlanProject as Project } from '@bagyt/project-domain';
self.addEventListener('message', (event: MessageEvent<{job:number;project:Project;clearance?:number}>) => {
 const {job, project,clearance}=event.data;
 try{
  self.postMessage({job,result:clearance===undefined?analyze(project):planRoute(project,clearance)});
 }catch{
  self.postMessage({job,result:null});
 }
});
