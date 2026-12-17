// Seek bounds for the authored constant-frame-rate classroom clips.
// The stop image is the last frame belonging to this half-open interval.
const valid=(part,fps)=>part&&Number.isFinite(fps)&&fps>0&&
 Number.isFinite(part.start)&&Number.isFinite(part.end)&&part.start>=0&&part.end-part.start>=1/fps;
export const originalFrame=(part,fps)=>valid(part,fps)?part.end-1/fps:null;
export function originalSeek(time,part,fps){
 const last=originalFrame(part,fps);
 if(last===null||!Number.isFinite(time))return {position:null,boundary:'invalid'};
 if(time<part.start-.001)return {position:part.start,boundary:'before'};
 if(time>last+.001)return {position:last,boundary:'after'};
 return {position:time,boundary:null};
}
