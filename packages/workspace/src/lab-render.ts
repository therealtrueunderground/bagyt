/** Small orthographic CAD camera + low-poly solid renderer. WebGL2 uses a depth
 * buffer; the painter fallback uses exactly the same projected geometry. */
import type { Point, Solid, Caption } from './lab-geometry'
import type { Part } from './lab-system-model'

export type Camera = { yaw: number; tilt:number; zoom:number; panX:number; panY:number; focus?:[number,number] }
export const initialView = ():Camera => ({ yaw:.43,tilt:.59,zoom:1,panX:0,panY:0 })
export type Screen = { x:number; y:number; d:number }
export function projection(parts:readonly Part[],camera:Camera,width:number,height:number,compact:boolean) {
  const xs=parts.map(n=>n.col), zs=parts.map(n=>n.row)
  const a=parts.length?Math.min(...xs):1, b=parts.length?Math.max(...xs):7
  const c=parts.length?Math.min(...zs):1, d=parts.length?Math.max(...zs):5
  const centre=camera.focus ?? [(a+b)/2,(c+d)/2]
  const co=Math.cos(camera.yaw),si=Math.sin(camera.yaw),sp=Math.sin(camera.tilt),cp=Math.cos(camera.tilt)
  const spanX=b-a+1.43, spanZ=d-c+1.49
  const fitX=Math.max(spanX*Math.abs(co)+spanZ*Math.abs(si), compact?1.62:3.3)
  const fitY=Math.max((spanX*Math.abs(si)+spanZ*Math.abs(co))*sp+cp*1.5,compact?1.96:2.87)
  const unit=Math.max(1,Math.min((width-12)/fitX,(height-17)/fitY))*camera.zoom
  const ox=width/2+camera.panX,oy=height/2+camera.panY+.48*cp*unit
  const screen=(x:number,y:number,z:number):Screen=>{
    const dx=x-centre[0]!, dz=z-centre[1]!, depth=dx*si+dz*co
    return { x:ox+(dx*co-dz*si)*unit, y:oy+(depth*sp-y*cp)*unit, d:depth*cp+y*sp }
  }
  const world=(x:number,y:number,elevation=0)=>{
    const right=(x-ox)/unit,depth=((y-oy)/unit+elevation*cp)/sp
    return {col:centre[0]!+right*co+depth*si,row:centre[1]!-right*si+depth*co}
  }
  return {screen,world,unit,width,height,si,co,sp,cp}
}
export type Projection = ReturnType<typeof projection>
export type Quad = { points: Screen[]; colour:string; depth:number; id:number }
const tones=new Map<string,string>()
function shade(hex:string,intensity:number) {
  const light=Math.max(0,Math.min(1,Math.round(intensity*40)/40))
  const key=hex+light
  const cached=tones.get(key)
  if(cached)return cached
  const n=Number.parseInt(hex.slice(1),16)
  const bytes=[(n>>16)&255,(n>>8)&255,n&255].map(v=>Math.round(v*light).toString(16).padStart(2,'0'))
  const str='#'+bytes.join('')
  if(tones.size<4096)tones.set(key,str)
  return str
}

export function faces(objects:readonly Solid[],view:Projection): Quad[] {
  const out:Quad[]=[]
  for(const obj of objects) {
    const [x,y,z]=obj.centre,[w,h,d]=obj.size
    const ca=Math.cos(obj.angle),sa=Math.sin(obj.angle)
    const px=(s:number,t:number,u:number)=>view.screen(x+s*ca*w*.5-t*sa*d*.5,y+u*h*.5,z+s*sa*w*.5+t*ca*d*.5)
    const pts=[px(-1,-1,-1),px(1,-1,-1),px(1,1,-1),px(-1,1,-1),px(-1,-1,1),px(1,-1,1),px(1,1,1),px(-1,1,1)]
    const face=(a:number,b:number,c:number,d:number,brightness:number)=>{
      const points=[pts[a]!,pts[b]!,pts[c]!,pts[d]!]
      if(points.every(q=>q.x<0)||points.every(q=>q.x>view.width)||points.every(q=>q.y<0)||points.every(q=>q.y>view.height))return
      const depth=(pts[a]!.d+pts[b]!.d+pts[c]!.d+pts[d]!.d)/4
      out.push({points,colour:shade(obj.colour,brightness),depth:y<=.031?-100+y:depth,id:obj.id})
    }
    face(4,5,6,7,1)
    const right=view.si*ca+view.co*sa,front=view.co*ca-view.si*sa
    const sunX=ca*.16-sa*.075,sunZ=-sa*.16-ca*.075
    if(right>0)face(1,5,6,2,.75-sunX);else face(3,7,4,0,.75+sunX)
    if(front>0)face(2,6,7,3,.75-sunZ);else face(0,4,5,1,.75+sunZ)
  }
  return out
}

export function pick(polygons:readonly Quad[],x:number,y:number) {
  let id=0,depth=-Infinity
  for(const poly of polygons) {
    if(!poly.id)continue
    const pts=poly.points
    let pos=false,neg=false
    for(let i=0;i<4;i++) {
      const p=pts[i]!, q=pts[(i+1)%4]!
      const cross=(q.x-p.x)*(y-p.y)-(q.y-p.y)*(x-p.x)
      pos ||= cross>1e-6; neg ||= cross< -1e-6
    }
    if(pos && neg)continue
    const a=pts[0]!,b=pts[1]!,c=pts[3]!
    const det=(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y)
    if(Math.abs(det)<.001)continue
    const u=((x-a.x)*(c.y-a.y)-(y-a.y)*(c.x-a.x))/det
    const v=((b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x))/det
    const hit=a.d+u*(b.d-a.d)+v*(c.d-a.d)
    if(hit>depth){depth=hit;id=poly.id}
  }
  return id
}

export type Renderer = {
  draw: (polygons:Quad[],width:number,height:number,dpr:number)=>void
  dispose:()=>void
  mode:'webgl2'|'canvas'
}
export function gpu(canvas:HTMLCanvasElement): Renderer | undefined {
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,depth:true,powerPreference:'low-power'})
  if(!gl)return undefined
  const program=gl.createProgram(), buffer=gl.createBuffer()
  function dispose(){if(buffer)gl!.deleteBuffer(buffer);if(program)gl!.deleteProgram(program)}
  if(!program||!buffer){dispose();return undefined}
  for (const [type,source] of [
    [gl.VERTEX_SHADER,'#version 300 es\nlayout(location=0) in vec3 p; layout(location=1) in vec3 rgb; out vec3 c; void main(){gl_Position=vec4(p,1.0);c=rgb;}'],
    [gl.FRAGMENT_SHADER,'#version 300 es\nprecision mediump float; in vec3 c; out vec4 color; void main(){color=vec4(c,1.0);}'],
  ] as const) {
    const shader=gl.createShader(type)
    if(!shader){dispose();return undefined}
    gl.shaderSource(shader,source);gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);dispose();return undefined}
    gl.attachShader(program,shader);gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){dispose();return undefined}
  gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12)
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL)
  gl.clearColor(239/255,243/255,246/255,1)
  let data=new Float32Array(0)
  const indices=[0,1,2,0,2,3]
  return {mode:'webgl2',dispose,draw(polygons,width,height){
    if(gl.isContextLost())return
    const length=polygons.length*36
    if(data.length<length)data=new Float32Array(Math.ceil(length/4096)*4096)
    let offset=0
    for(const {points,colour} of polygons) {
      const n=Number.parseInt(colour.slice(1),16),r=((n>>16)&255)/255,g=((n>>8)&255)/255,b=(n&255)/255
      for(const i of indices) {
        const p=points[i]!
        data[offset++]=2*p.x/width-1;data[offset++]=1-2*p.y/height;data[offset++]=-p.d/32
        data[offset++]=r;data[offset++]=g;data[offset++]=b
      }
    }
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW,0,length)
    gl.drawArrays(gl.TRIANGLES,0,length/6)
  }}
}

/** Community thumbnails use this path (no extra WebGL contexts). */
export function painter(ctx:CanvasRenderingContext2D):Renderer {
  return {mode:'canvas',dispose(){},draw(polygons,width,height,dpr) {
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.fillStyle='#eff3f6';ctx.fillRect(0,0,width,height)
    ctx.lineWidth=.48
    for(const poly of [...polygons].sort((a,b)=>a.depth-b.depth)) {
      const pts=poly.points
      ctx.beginPath();ctx.moveTo(pts[0]!.x,pts[0]!.y)
      for(let i=1;i<4;i++)ctx.lineTo(pts[i]!.x,pts[i]!.y)
      ctx.closePath();ctx.fillStyle=poly.colour;ctx.fill()
      ctx.strokeStyle=poly.colour;ctx.stroke()
    }
  }}
}
export function captions(ctx:CanvasRenderingContext2D,view:Projection,labels:Caption[],selected?:number) {
  const occupied:Point[]=[]
  ctx.font='600 12px system-ui, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
  for (const label of [...labels].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected))) {
    const {x,y}=view.screen(...label.p)
    const w=ctx.measureText(label.text).width+13
    if(x-w/2<2||x+w/2>view.width-2||y<10||y>view.height-10) continue
    if(occupied.some(([a,b,c])=>Math.abs(x-a)<(w+c)/2+4 && Math.abs(y-b)<22))continue
    occupied.push([x,y,w])
    ctx.fillStyle=label.colour;ctx.fillRect(Math.round(x-w/2),Math.round(y-10),Math.ceil(w),20)
    ctx.fillStyle='#fff';ctx.fillText(label.text,x,y+.2)
  }
}
