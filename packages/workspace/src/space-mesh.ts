import { PARTS, positions, type Design, type Kind, type Part, type Slot } from './space-engineering.ts'

// Coordinates in metres, +Y along the stack and +Z facing the viewer.
// One mesh is used by the editor, its part palette and the moving vehicle.
export type AssemblyView='solid'|'cut'|'split'
type V=[number,number,number]
type Matrix=[V,V,V]
type Shape={vertices:Float32Array;ranges:{id:string;first:number;end:number;jet:boolean}[];center:V;radius:number}
type Paint={
  nose?:Slot;right?:Slot;zoom?:number;yaw?:number;pitch?:number;roll?:number;exhaust?:number
  offsetX?:number;offsetY?:number;selected?:readonly string[];perspective?:boolean;ground?:number
}
const pi=Math.PI, tau=2*pi
const white:V=[.9,.94,.98], ink:V=[.055,.11,.19], metal:V=[.48,.6,.72], amber:V=[1,.61,.15], teal:V=[.08,.8,.87]
const vector=({x,y,z}:Slot):V=>[x,y,z]
const rgb=(hex:string):V=>[parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255]
const cross=([a,b,c]:V,[x,y,z]:V):V=>[b*z-c*y,c*x-a*z,a*y-b*x]
const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const unit=(p:V):V=>{const n=Math.hypot(...p)||1;return [p[0]/n,p[1]/n,p[2]/n]}
function turn([i,j,k]:Matrix,[x,y,z]:V):V {
  return [i[0]*x+j[0]*y+k[0]*z,i[1]*x+j[1]*y+k[1]*z,i[2]*x+j[2]*y+k[2]*z]
}
function rotation({nose,right,yaw=0,pitch=0,roll=0}:Paint):Matrix{
  const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),d=Math.sin(pitch),e=Math.cos(roll),f=Math.sin(roll)
  const mat:Matrix=[[e*a-f*d*b,f*a+e*d*b,-c*b],[-f*c,e*c,d],[e*b+f*d*a,f*b-e*d*a,c*a]]
  if(!nose||!right)return mat
  const x=vector(right),y=vector(nose)
  return [turn(mat,x),turn(mat,y),turn(mat,cross(x,y))]
}

// Only the exploded display changes the positions, never the persisted design.
export function displayPoint(p:Slot,row:number,mode:AssemblyView):Slot{
  if(mode!=='split')return p
  return {x:p.x*1.5,y:p.y-row*1.15,z:p.z*1.5}
}

export function shipMesh(design:Design,mode:AssemblyView='solid',sample?:Kind):Shape{
  const out:number[]=[],ranges:Shape['ranges']=[]
  const physical:Part[]=sample?[{kind:sample,id:'sample',x:0,y:0,z:0,rotation:0}]:positions(design)
  const byId=new Map(design.parts.map(p=>[p.id,p]))
  const activeStage=design.parts.reduce((n,p)=>p.kind==='separator'?Math.max(n,p.y):n,-1)
  const jets:{x:number;y:number;z:number;size:number;id:string}[]=[]
  const segments=sample||physical.length>24?16:32
  const cut=mode==='cut'
  for(const p of physical){
    const part=byId.get(p.id)??p, spec=PARTS[p.kind]
    const {x,y,z}=displayPoint(p,part.y,mode)
    const first=out.length/9,r=spec.radius,h=spec.height,coat=rgb(spec.color)
    const azimuth=(p.x||p.z)?Math.atan2(p.z,p.x):0
    const angle=p.rotation*pi/180
    const a=Math.cos(azimuth+angle),b=Math.sin(azimuth+angle)
    // The primitive coordinates are in fractions of each part's own radius and height.
    const at=(u:number,v:number,w:number):V=>[x+r*(a*u-b*w),y+h*(v-.5),z+r*(a*w+b*u)]
    const vertex=(pos:V,n:V,tint:V)=>out.push(...pos,...n,...tint)
    function face(A:V,B:V,C:V,D:V,tint:V){
      const n=unit(cross(sub(B,A),sub(C,A)))
      vertex(A,n,tint);vertex(B,n,tint);vertex(C,n,tint)
      vertex(A,n,tint);vertex(C,n,tint);vertex(D,n,tint)
    }
    function box(u:number,v:number,w:number,du:number,dv:number,dw:number,tint:V){
      const side=(t:number)=>[at(u-du,v+t,w-dw),at(u-du,v+t,w+dw),at(u+du,v+t,w+dw),at(u+du,v+t,w-dw)] as const
      const lo=side(-dv),hi=side(dv)
      face(...hi,tint);face(lo[3],lo[2],lo[1],lo[0],tint)
      for(let i=0;i<4;i++){const j=(i+1)%4;face(lo[i]!,lo[j]!,hi[j]!,hi[i]!,tint)}
    }
    // Turn a profile about local +Y. The cut removes a half shell, not the fuel
    // or the internal elements. Smooth normals keep the silhouette independent of lighting.
    function band(lo:number,hi:number,rad:number,tint:V,top=rad,open=false){
      const n=open?segments/2:segments, rise=(rad-top)*r/((hi-lo)*h)
      const point=(i:number)=>{
        const t=(open?pi:0)+i*tau/segments,u=Math.cos(t),w=Math.sin(t)
        return {bottom:at(rad*u,lo,rad*w),lid:at(top*u,hi,top*w),normal:unit([a*u-b*w,rise,b*u+a*w])}
      }
      const center=at(0,lo,0),roof=at(0,hi,0),up:V=[0,1,0],down:V=[0,-1,0]
      let L=point(0)
      for(let i=1;i<=n;i++){
        const R=point(i)
        vertex(L.bottom,L.normal,tint);vertex(L.lid,L.normal,tint);vertex(R.lid,R.normal,tint)
        vertex(L.bottom,L.normal,tint);vertex(R.lid,R.normal,tint);vertex(R.bottom,R.normal,tint)
        vertex(roof,up,tint);vertex(R.lid,up,tint);vertex(L.lid,up,tint)
        vertex(center,down,tint);vertex(L.bottom,down,tint);vertex(R.bottom,down,tint)
        L=R
      }
    }
    function bolts(count:number,v:number,distance:number){
      for(let i=0;i<count;i++){
        const t=tau*i/count
        box(Math.sin(t)*distance,v,Math.cos(t)*distance,.038,.026,.038,ink)
      }
    }
    // Distinct, intentionally schematic teaching modules. No construction dimensions
    // other than the virtual envelopes are represented.
    switch(p.kind){
      case 'command':
      case 'lander':{
        const land=p.kind==='lander'
        band(0,.085,.94,ink);band(.085,.15,1,coat)
        band(.15,.85,.98,white,land?.84:.44,cut)
        band(.85,.93,land?.84:.44,metal,land?.78:.4)
        band(.93,1,land?.64:.36,ink)
        if(cut){
          box(0,.29,.14,.64,.09,.45,metal)
          box(0,.45,.15,.37,.1,.23,teal)
          box(0,.62,.15,.31,.04,.21,ink)
        }else{
          for(const side of [-1,1]){
            box(side*.24,.58,land?.795:.61,.187,.115,.065,ink)
            box(side*.24,.59,land?.85:.67,.152,.07,.026,teal)
          }
          box(0,.3,land?.956:.88,.16,.035,.02,coat)
        }
        if(land)for(const i of [-1,1])box(i*.86,.24,0,.11,.19,.25,amber)
        break
      }
      case 'tank':
      case 'body':{
        const tank=p.kind==='tank'
        band(0,.034,.985,metal);band(.034,.066,1,ink)
        band(.066,.94,.988,tank?coat:white,.988,cut)
        band(.94,.975,1,ink);band(.975,1,.98,metal)
        if(cut){
          if(tank){
            const fill=p.fill??1
            if(fill>0)band(.075,.075+.85*fill,.82,teal)
            for(const i of [-1,1])box(i*.88,.5,0,.04,.425,.045,white)
          }else for(const i of [-1,1])box(i*.43,.49,.15,.32,.31,.28,i===1?coat:metal)
        }else{
          for(const side of [-1,1])box(side*.63,.5,.756,.024,.433,.024,metal)
          box(0,.72,.987,.19,.049,.015,ink)
          box(0,.72,1.002,.11,.013,.01,white)
          for(let i=0;i<5;i++)box(0,.13+i*.026,.991,i%2?.062:.13,.004,.009,white)
        }
        break
      }
      case 'engine':
        band(.8,1,1,ink);band(.74,.86,.98,coat)
        band(.52,.74,.595,metal,.76)
        band(.39,.61,.34,amber)
        band(.06,.415,.8,metal,.35);band(0,.055,.84,ink)
        band(-.003,.015,.64,[.075,.15,.21]);bolts(8,.92,.976)
        if(part.y>activeStage)jets.push({x,y:y-h/2,z,size:r,id:p.id})
        break
      case 'adapter':
        band(0,.1,1,metal);band(.1,.88,1,white,.62,cut);band(.88,1,.62,coat)
        break
      case 'separator':
        band(0,1,.91,ink);band(.18,.82,1,coat);bolts(10,.5,.99)
        break
      case 'solar':
        box(0,.5,0,.99,.075,.08,metal)
        box(.08,.5,0,.9,.47,.047,ink)
        for(let i=0;i<6;i++)for(let j=0;j<3;j++){
          box(-.66+i*.295,.19+j*.31,0,.136,.143,.057,[.12+i*.018,.29+j*.05,.68+j*.05])
        }
        break
      case 'battery':
      case 'payload':
      case 'science':{
        box(0,.5,0,.73,.47,.64,coat)
        box(0,.12,0,.76,.075,.645,ink);box(0,.88,0,.76,.075,.645,metal)
        if(p.kind==='battery'){
          for(const i of [-1,0,1])box(i*.35,.5,.66,.125,.19,.035,teal)
        }else if(p.kind==='science'){
          band(.32,1,.36,ink);band(.98,1.003,.28,teal)
          box(0,.52,.66,.41,.18,.075,ink);box(0,.52,.742,.33,.126,.012,teal)
        }else for(const i of [-1,1])box(i*.36,.5,0,.055,.5,.68,white)
        break
      }
      case 'legs':
        box(-.72,.8,0,.2,.16,.19,coat)
        face(at(-.83,.81,-.12),at(.53,.07,-.12),at(.8,.07,-.12),at(-.53,.81,-.12),metal)
        face(at(-.53,.81,.12),at(.8,.07,.12),at(.53,.07,.12),at(-.83,.81,.12),metal)
        face(at(-.53,.81,-.12),at(.8,.07,-.12),at(.8,.07,.12),at(-.53,.81,.12),white)
        face(at(-.83,.81,.12),at(.53,.07,.12),at(.53,.07,-.12),at(-.83,.81,-.12),white)
        box(.6,.06,0,.35,.06,.28,ink)
        break
      case 'shield':
        band(0,.6,.53,ink,1);band(.6,.8,1,metal);band(.8,1,.95,coat)
        break
      case 'parachute':
        band(0,.27,1,ink);band(.27,.86,.97,coat,.7,cut);band(.86,1,.7,white)
        if(cut)for(const i of [-1,0,1])box(.47*i,.49,.24,.19,.19,.25,amber)
        break
      case 'dock':
        band(0,.36,1,metal,.81);band(.36,.95,.77,ink);band(.95,1,.81,white)
        band(.97,1.006,.56,ink);bolts(6,.83,.78)
        break
    }
    if((p.x||p.z)&&!sample&&mode!=='split'){
      const host=physical.find(q=>!q.x&&!q.z&&byId.get(q.id)?.y===part.y)
      if(host){
        // Bracket stays on the joint even if the user turns the component.
        const start=PARTS[host.kind].radius*.52,end=Math.hypot(p.x,p.z)
        const dx=Math.cos(azimuth),dz=Math.sin(azimuth),size=Math.min(r,h)*.12
        const A=(u:number,v:number,w:number):V=>[u*dx-w*dz,y+v,u*dz+w*dx]
        for(const side of [-size,size]){
          face(A(start,side,-size),A(end,side,-size),A(end,side,size),A(start,side,size),metal)
          face(A(start,-size,side),A(start,size,side),A(end,size,side),A(end,-size,side),metal)
        }
      }
    }
    ranges.push({first,end:out.length/9,id:p.id,jet:false})
  }
  const min:V=[Infinity,Infinity,Infinity],max:V=[-Infinity,-Infinity,-Infinity]
  for(let i=0;i<out.length;i+=9)for(const j of [0,1,2] as const){
    min[j]=Math.min(min[j],out[i+j]!);max[j]=Math.max(max[j],out[i+j]!)
  }
  const center:V=physical.length?[(min[0]+max[0])/2,(min[1]+max[1])/2,(min[2]+max[2])/2]:[0,0,0]
  let radius=0
  for(let i=0;i<out.length;i+=9)radius=Math.max(radius,Math.hypot(out[i]!-center[0],out[i+1]!-center[1],out[i+2]!-center[2]))
  for(const {x,y,z,size,id} of jets){
    const first=out.length/9
    for(let i=0;i<12;i++){
      for(const t of [i*tau/12,(i+1)*tau/12])out.push(x+size*.61*Math.cos(t),y-size*.01,z+size*.61*Math.sin(t),0,1,0,1,1,.85)
      out.push(x,y-size*2.4,z,0,1,0,.15,.68,1)
    }
    ranges.push({first,end:out.length/9,id,jet:true})
  }
  return {vertices:new Float32Array(out),ranges,center,radius:radius||2}
}

export function viewTransform(mesh:Shape,width:number,height:number,opt:Paint){
  const basis=rotation(opt)
  const k=.4*Math.min(width,height)*(opt.zoom??1)/mesh.radius
  const cx=width/2+(opt.offsetX??0),cy=height/2+(opt.offsetY??0)
  const depth=(opt.perspective===false?0:.18)/mesh.radius
  function project(point:Slot){
    const [x,y,z]=turn(basis,sub(vector(point),mesh.center)),s=k/(1-z*depth)
    return {x:cx+x*s,y:cy-y*s,z}
  }
  function pick(x:number,y:number){
    let best=-Infinity,hit:string|null=null
    for(const range of mesh.ranges){
      if(range.jet)continue
      for(let i=9*range.first;i<9*range.end;i+=27){
        const [a,b,c]=[i,i+9,i+18].map(j=>project({x:mesh.vertices[j]!,y:mesh.vertices[j+1]!,z:mesh.vertices[j+2]!})) as [Slot,Slot,Slot]
        const det=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
        if(Math.abs(det)<1e-9)continue
        const u=((x-a.x)*(c.y-a.y)-(y-a.y)*(c.x-a.x))/det
        const v=((b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x))/det
        if(u<0||v<0||u+v>1)continue
        const z=a.z+(b.z-a.z)*u+(c.z-a.z)*v
        if(z>best){best=z;hit=range.id}
      }
    }
    return hit
  }
  return {basis,k,cx,cy,depth,project,pick}
}
type Camera=ReturnType<typeof viewTransform>

// Same indexed part ranges for both backends. Only the vertex data changes
// after an edit; rotating a model never recompiles a shader.
function gpu(gl:WebGL2RenderingContext){
  const program=gl.createProgram(),buffer=gl.createBuffer()
  const dispose=()=>{gl.deleteProgram(program);gl.deleteBuffer(buffer)}
  if(!program||!buffer){dispose();throw Error('WebGL unavailable')}
  const vs=`#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 albedo;
uniform mat3 basis;
uniform vec3 center;
uniform vec4 frame;
uniform vec2 clip;
out vec3 n,tint;
void main(){
  vec3 q=basis*(pos-center);
  float w=1.-clip.x*q.z;
  gl_Position=vec4(q.xy*frame.xy+frame.zw*w,-q.z*clip.y,w);
  n=basis*normal;
  tint=albedo;
}`
  const fs=`#version 300 es
precision highp float;
in vec3 n,tint;
uniform float selected,jet;
out vec4 rgba;
void main(){
  vec3 N=normalize(n);
  if(N.z<0.)N=-N;
  vec3 key=normalize(vec3(-.73,.68,.58));
  float light=max(0.,dot(key,N));
  float rim=pow(1.-N.z,2.7);
  float gloss=pow(max(0.,dot(N,normalize(key+vec3(.0,.0,1.)))),24.);
  vec3 lum=tint*(.44+.63*light+.06*N.y)+vec3(.1,.2,.29)*rim+vec3(.26,.27,.29)*gloss;
  lum+=vec3(.72,.46,.05)*selected*(.12+.97*rim);
  if(jet>0.)lum=tint*(.6+.65*jet);
  rgba=vec4(lum,1.);
}`
  try{
    for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]] as const){
      const shader=gl.createShader(type)
      if(!shader)throw Error('No shader')
      gl.shaderSource(shader,src);gl.compileShader(shader);gl.attachShader(program,shader);gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)??'Program failed')
    gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL)
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    for(let i=0;i<3;i++){
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12)
    }
    const uniform=(key:string)=>gl.getUniformLocation(program,key)
    const center=uniform('center'),basis=uniform('basis'),frame=uniform('frame'),clip=uniform('clip')
    const selected=uniform('selected'),jet=uniform('jet')
    let cached:Shape|undefined
    return {dispose,draw(mesh:Shape,cam:Camera,opt:Paint){
      if(cached!==mesh){gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);cached=mesh}
      const {drawingBufferWidth:w,drawingBufferHeight:h}=gl
      gl.viewport(0,0,w,h)
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      gl.uniform3f(center,...mesh.center)
      gl.uniformMatrix3fv(basis,false,cam.basis.flat())
      gl.uniform4f(frame,cam.k*2/w,cam.k*2/h,2*cam.cx/w-1,1-2*cam.cy/h)
      gl.uniform2f(clip,cam.depth,.35/mesh.radius)
      for(const range of mesh.ranges){
        if(range.jet&&!opt.exhaust)continue
        gl.uniform1f(jet,range.jet?opt.exhaust??0:0)
        gl.uniform1f(selected,opt.selected?.includes(range.id)?1:0)
        gl.drawArrays(gl.TRIANGLES,range.first,range.end-range.first)
      }
    }}
  }catch(e){dispose();throw e}
}

// Canvas fallback rasterises the same arbitrary triangles with a Z-buffer.
// It is also used for tiny library views, avoiding a WebGL context per button.
function software(ctx:CanvasRenderingContext2D){
  let image:ImageData|undefined,zbuf=new Float32Array(0)
  return {dispose(){image=undefined;zbuf=new Float32Array(0)},draw(mesh:Shape,cam:Camera,opt:Paint){
    const {width:w,height:h}=ctx.canvas
    if(image?.width!==w||image.height!==h){image=ctx.createImageData(w,h);zbuf=new Float32Array(w*h)}
    const px=image.data
    px.fill(0);zbuf.fill(-Infinity)
    const v=mesh.vertices
    const screen=(i:number)=>cam.project({x:v[i]!,y:v[i+1]!,z:v[i+2]!})
    for(const range of mesh.ranges){
      if(range.jet&&!opt.exhaust)continue
      const selected=opt.selected?.includes(range.id)
      for(let i=9*range.first;i<9*range.end;i+=27){
        const a=screen(i),b=screen(i+9),c=screen(i+18)
        const x0=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),x1=Math.min(w-1,Math.ceil(Math.max(a.x,b.x,c.x)))
        const y0=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),y1=Math.min(h-1,Math.ceil(Math.max(a.y,b.y,c.y)))
        const dx=b.x-a.x,dy=b.y-a.y,ex=c.x-a.x,ey=c.y-a.y,D=dx*ey-dy*ex
        if(x0>x1||y0>y1||Math.abs(D)<.0001)continue
        const [nx,ny,nz]=turn(cam.basis,[v[i+3]!,v[i+4]!,v[i+5]!])
        const light=range.jet?1:.45+.57*Math.max(0,(-.73*nx+.68*ny+.58*nz)*(nz<0?-1:1))
        const rim=Math.max(0,1-Math.abs(nz))**2,accent=selected?30+174*rim:0
        const r=255*v[i+6]!*light+accent+rim*25,g=255*v[i+7]!*light+accent*.65+rim*50,bv=255*v[i+8]!*light+rim*73
        for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
          const s=x+.5-a.x,t=y+.5-a.y,u=(s*ey-t*ex)/D,l=(dx*t-dy*s)/D
          if(u<0||l<0||u+l>1)continue
          const index=y*w+x,z=a.z+(b.z-a.z)*u+(c.z-a.z)*l
          if(z<zbuf[index]!)continue
          zbuf[index]=z
          px[index*4]=r;px[index*4+1]=g;px[index*4+2]=bv;px[index*4+3]=255
        }
      }
    }
    ctx.putImageData(image,0,0)
  }}
}

export function paintPartIcon(node:HTMLCanvasElement,kind:Kind){
  const ctx=node.getContext('2d')
  if(!ctx)return
  const mesh=shipMesh({parts:[]},'solid',kind)
  software(ctx).draw(mesh,viewTransform(mesh,node.width,node.height,{yaw:-.46,pitch:.31,zoom:1.12}),{})
}
export function createShipRenderer(node:HTMLCanvasElement,design:Design,mode:AssemblyView='solid'){
  let mesh=shipMesh(design,mode)
  const gl=node.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:false})
  const fallback=gl?null:node.getContext('2d')
  if(!gl&&!fallback)throw Error('No drawing context')
  let layer=gl?gpu(gl):software(fallback!)
  let last:Paint={}
  function draw(opt:Paint={}){
    last=opt
    let cam=viewTransform(mesh,node.width,node.height,opt)
    if(opt.ground!==undefined&&Number.isFinite(opt.ground)){
      let bottom=-Infinity,left=node.width/2,right=left
      for(const range of mesh.ranges){
        if(range.jet)continue
        for(let j=9*range.first;j<9*range.end;j+=9){
          const p=cam.project({x:mesh.vertices[j]!,y:mesh.vertices[j+1]!,z:mesh.vertices[j+2]!})
          if(p.y>bottom+.1){bottom=p.y;left=p.x;right=p.x}
          else if(p.y>=bottom-.1){left=Math.min(left,p.x);right=Math.max(right,p.x);bottom=Math.max(bottom,p.y)}
        }
      }
      if(Number.isFinite(bottom))cam=viewTransform(mesh,node.width,node.height,{...opt,
        offsetX:(opt.offsetX??0)+(node.width-left-right)/2,
        offsetY:(opt.offsetY??0)+opt.ground-bottom})
    }
    if(!gl?.isContextLost())layer.draw(mesh,cam,opt)
    return cam
  }
  function lost(e:Event){e.preventDefault()}
  function restore(){
    if(gl)layer=gpu(gl)
    draw(last)
  }
  node.addEventListener('webglcontextlost',lost)
  node.addEventListener('webglcontextrestored',restore)
  return {
    draw,accelerated:!!gl,
    update(next:Design,view:AssemblyView){mesh=shipMesh(next,view)},
    dispose(){
      node.removeEventListener('webglcontextlost',lost)
      node.removeEventListener('webglcontextrestored',restore)
      layer.dispose()
    },
  }
}
