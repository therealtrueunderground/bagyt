import { FLIGHT_BOUNDS, FLIGHT_FINISH, FLIGHT_GOALS, FLIGHT_OBSTACLES, type FlightState, type LunarDesign } from './lunar-model'
import { paintLunar } from './lunar-render'

type V=[number,number,number]
type Spot={x:number;y:number;z:number;radius:number}
export type Orbit={free:boolean; yaw:number; pitch:number; zoom:number}
const full=Math.PI*2
const sunward:Spot={x:-8,y:-16,z:1,radius:11.7}
const moon:Spot={x:6.4,y:4.2,z:63,radius:9.5}
const vec=({x,y,z}:Omit<Spot,'radius'>):V=>[x,y,z]
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const minus=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const rgb=(hex:string):V=>[parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255]
const zero:V=[0,0,0]
const white:V=[.94,.97,1], metal:V=[.48,.64,.78], ink:V=[.052,.124,.215]
const yellow:V=[1,.66,.06], ice:V=[.19,1,.92], coral:V=[1,.19,.28]

// The camera follows the toy; moving the camera never changes play or input.
// A single world-to-view basis and perspective divide serve both renderers.
export function flightFrame(state:FlightState|null,orbit:Orbit,w:number,h:number){
  const player=state?vec(state):zero
  const {free}=orbit
  const yaw=free?orbit.yaw:0, pitch=free?orbit.pitch:.425
  const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),s=Math.sin(pitch)
  const right:V=[a,0,-b], up:V=[s*b,c,s*a], forward:V=[c*b,-s,c*a]
  const distance=free?5/orbit.zoom:4.65
  const eye:V=[player[0]*(free?1:.81)-forward[0]*distance,player[1]*(free?1:.89)-forward[1]*distance,player[2]-forward[2]*distance]
  const aspect=w/h,focal=Math.min(1.72,1.64*aspect)
  const dx=focal/aspect,dy=focal,lift=free?0:-.402
  const project=(point:V)=>{
    const d=minus(point,eye),z=dot(d,forward)
    return {x:w*(1+dx*dot(d,right)/z)/2,y:h*(1-lift-dy*dot(d,up)/z)/2,z,k:h*dy/(2*z)}
  }
  return {eye,player,right,up,forward,dx,dy,lift,project}
}

const vertex=`#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tint;
uniform vec3 eye,center,screen;
uniform mat3 view,rotation;
uniform float scale;
out vec3 vNormal,vColor,vEye;
void main(){
  vec3 delta=rotation*pos*scale+center-eye;
  vec3 q=view*delta;
  gl_Position=vec4(q.x*screen.x,q.y*screen.y+q.z*screen.z,1.00125*q.z-.200125,q.z);
  gl_PointSize=max(normal.x,1.);
  vEye=-delta;
  vNormal=rotation*normal;
  vColor=tint;
}`
const fragment=`#version 300 es
precision highp float;
in vec3 vNormal,vColor,vEye;
uniform sampler2D surface;
uniform int layer;
out vec4 rgba;
void main(){
  if(layer==4){
    if(distance(gl_PointCoord,vec2(.5))>.49) discard;
    rgba=vec4(vColor,1.);
    return;
  }
  vec3 n=normalize(vNormal),e=normalize(vEye),l=normalize(vec3(-.53,.72,-.47));
  float light=dot(n,l);
  float rim=1.-clamp(dot(n,e),0.,1.);
  vec3 color;
  if(layer==1||layer==2){
    vec2 uv=vec2(.5+atan(n.x,-n.z)/6.283185,.5-asin(clamp(n.y,-1.,1.))/3.141593);
    vec3 map=texture(surface,uv).rgb;
    float day=smoothstep(-.22,.63,light);
    color=map*(.14+1.14*day)+vec3(.025,.054,.128)*(1.-day);
    if(layer==1) color+=vec3(.12,.50,.93)*pow(rim,2.5)+vec3(.014,.05,.11);
    else color+=vec3(.24,.31,.45)*pow(rim,3.);
  }else if(layer==3){
    color=vColor;
  }else{
    float gloss=pow(max(0.,dot(n,normalize(l+e))),36.);
    color=vColor*(.54+.68*max(0.,light)+.10*n.y);
    color+=vec3(.75,.9,1.)*(gloss*.45+rim*rim*.18);
  }
  rgba=vec4(color,1.);
}`

// Static meshes for this exhibit only. Upload once per design, never per tick.
// Builder y runs down the grid; in this view it points toward negative z.
function geometry(design:LunarDesign){
  const data:number[]=[]
  const count=()=>data.length/9
  const section=(make:()=>void)=>{const start=count();make();return {start,length:count()-start}}
  function put(p:V,n:V,color:V){data.push(...p,...n,...color)}
  function face(a:V,b:V,c:V,color:V,d?:V){
    const [x,y,z]=minus(b,a),[u,v,w]=minus(c,a)
    const n:V=[y*w-z*v,z*u-x*w,x*v-y*u]
    put(a,n,color);put(b,n,color);put(c,n,color)
    if(d){put(a,n,color);put(c,n,color);put(d,n,color)}
  }
  function sphere(center:V,r:number,sides:number,rows:number,color:V,cap=false){
    const point=(i:number,j:number):V=>{
      const a=i*full/sides,b=Math.PI*(cap?j/rows/2:j/rows-.5)
      return [Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b)]
    }
    const add=(n:V)=>put([center[0]+r*n[0],center[1]+r*n[1],center[2]+r*n[2]],n,color)
    for(let i=0;i<sides;i++)for(let j=0;j<rows;j++){
      const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1)
      add(a);add(b);add(c);add(a);add(c);add(d)
    }
  }
  const planet=section(()=>sphere(zero,1,80,44,white))
  const toy=section(()=>{
    const xs=design.parts.map(p=>p.x),ys=design.parts.map(p=>p.y)
    const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2
    const size=Math.min(1.16,2.36/(1+2*Math.max(Math.max(...xs)-cx,Math.max(...ys)-cy)))
    for(const p of design.parts){
      const color=rgb(p.color)
      const a=p.rotation*Math.PI/2,u=Math.cos(a),v=Math.sin(a)
      const xyz=(x:number,y:number,z:number):V=>[(p.x-cx+x*u+z*v)*size,(y-.20)*size,(cy-p.y+z*u-x*v)*size]
      function solid(profile:[number,number][],base:number,h:number,tone:V){
        const bottom=profile.map(([x,z])=>xyz(x,base,z))
        const top=profile.map(([x,z])=>xyz(x,base+h,z))
        const mid=xyz(0,base+h,0),under=xyz(0,base,0)
        for(let i=0;i<profile.length;i++){
          const j=(i+1)%profile.length
          face(bottom[i]!,top[i]!,top[j]!,tone,bottom[j]!)
          face(mid,top[j]!,top[i]!,tone)
          face(under,bottom[i]!,bottom[j]!,tone)
        }
      }
      function block(a:number,b:number,base:number,h:number,tone:V){
        const r=Math.min(.075,a/3,b/3)
        solid([[-a+r,-b],[a-r,-b],[a,-b+r],[a,b-r],[a-r,b],[-a+r,b],[-a,b-r],[-a,-b+r]],base,h,tone)
      }
      function disc(r:number,base:number,h:number,tone:V) {
        solid(Array.from({length:28},(_,i)=>[r*Math.cos(full*i/28),r*Math.sin(full*i/28)]),base,h,tone)
      }
      function label(x:number,y:number,z:number,a:number,b:number,tone:V){
        face(xyz(x-a,y,z-b),xyz(x-a,y,z+b),xyz(x+a,y,z+b),tone,xyz(x+a,y,z-b))
      }
      block(.45,.45,0,.097,ink)
      block(.483,.483,.097,.104,color)
      block(.32,.50,.001,.059,metal)
      block(.50,.32,.001,.059,metal)
      if(p.kind==='panel'){
        block(.422,.401,.201,.045,ink)
        for(let i=0;i<3;i++)for(let j=0;j<4;j++)
          label((i-1)*.254,.248,(j-1.5)*.182,.113,.08,[.18+.047*j,.4+.035*i,.83])
      }else if(p.kind==='shell'){
        block(.461,.461,.201,.23,metal)
        block(.446,.446,.431,.1,white)
        block(.382,.382,.531,.055,color)
        disc(.258,.586,.044,ink)
        const tooth=(i:number):V=>{
          const r=i%2 ? .07 : .20
          return xyz(Math.cos(full*i/8)*r,.633,Math.sin(full*i/8)*r)
        }
        for(let i=0;i<8;i++)face(xyz(0,.633,0),tooth(i+1),tooth(i),white)
        label(0,.587,-.32,.14,.024,ink)
      }else if(p.kind==='box'){
        block(.401,.368,.201,.23,color)
        block(.41,.372,.431,.048,ink)
        block(.416,.388,.479,.115,color)
        for(const x of [-.23,.23])label(x,.598,0,.047,.358,white)
        label(0,.598,0,.131,.059,ink)
        label(0,.602,0,.09,.022,yellow)
      }else{
        const dome=p.kind==='dome',lens=p.kind==='lens'
        const r=dome ? .386 : lens ? .334 : .266
        const seat=lens ? .491 : .346
        disc(r+.05,.201,seat-.201,color);disc(r+.026,seat,.048,metal)
        if(lens){
          disc(r,seat+.048,.077,ink)
          disc(.226,seat+.125,.016,[.21,.27,.78])
          disc(.157,seat+.141,.027,ink)
        }else sphere(xyz(0,seat+.048,0),r*size,20,10,dome?[.13,.72,.89]:[1,.72,.16],true)
      }
      label(0,.204,-.446,.11,.024,white)
      label(0,.204,.446,.055,.024,ink)
    }
  })
  function hoop(radius:number,width:number,color:V,n=72,breaks=0){
    const v=(i:number,r:number):V=>[r*Math.cos(i*full/n),r*Math.sin(i*full/n),0]
    for(let i=0;i<n;i++)if(!breaks||i%breaks)
      face(v(i,radius),v(i+1,radius),v(i+1,radius-width),color,v(i,radius-width))
  }
  const gate=section(()=>{
    hoop(1,.068,ice);hoop(1.15,.027,[.16,.65,.82],80,5);hoop(.91,.023,white,72,9)
  })
  const halo=section(()=>{hoop(1,.042,yellow,60,10);hoop(.92,.014,[1,.89,.45])})
  const star=section(()=>{
    const v=(i:number):V=>{
      const a=full*i/10+Math.PI/2,r=i%2 ? .27 : .563
      return [Math.cos(a)*r,Math.sin(a)*r,0]
    }
    for(let i=0;i<10;i++){
      face([0,0,-.24],v(i),v(i+1),i%2?yellow:[1,.9,.31])
      face([0,0,.24],v(i+1),v(i),yellow)
    }
  })
  const bumper=section(()=>{
    sphere(zero,.76,12,7,[.64,.11,.24])
    hoop(1,.05,coral,48,6)
    for(const f of [-1,1])for(const z of [-.78,.78])
      face([-.34,-.46*f,z],[.46,.34*f,z],[.34,.46*f,z],[1,.89,.86],[-.46,-.34*f,z])
  })
  const limits=section(()=>{
    const {x,y,z}=FLIGHT_BOUNDS
    for(const i of [-x,x])for(const j of [-y,y]){
      for(let k=0;k<z;k+=4){
        const a:V=[i,j,k],b:V=[i,j,k+3.12]
        face(a,b,[i*.989,j,k+3.12],[.095,.29,.43],[i*.989,j,k])
        const accent:V=k%8===0?[.21,.66,.76]:[.14,.41,.52]
        face(a,[i*.83,j,k],[i*.83,j*.98,k],accent,[i,j*.98,k])
        face(a,[i,j*.81,k],[i*.987,j*.81,k],accent,[i*.987,j,k])
      }
    }
  })
  const stars=section(()=>{
    for(let i=0;i<1900;i++){
      const a=i*2.39996,b=Math.asin(1-2*(i+.5)/1900)
      put([119*Math.sin(a)*Math.cos(b),119*Math.sin(b),119*Math.cos(a)*Math.cos(b)],
        [i%19?1.4:2.5,0,0],i%11?[.48,.68,.81]:[1,.94,.79])
    }
  })
  return {vertices:new Float32Array(data),planet,toy,gate,halo,star,bumper,limits,stars}
}

export type Pose={yaw:number;pitch:number;roll:number}
export type FlightDraw={flight:FlightState|null; orbit:Orbit; pose?:Pose}
const straight:Pose={yaw:0,pitch:0,roll:0}

// Display pose only, independent of motion and scoring.
function spin({yaw,pitch,roll}:Pose,state:FlightState|null){
  const y=yaw+(state?.yaw??0),p=pitch+(state?.pitch??0),r=roll-(state?.yaw??0)*.5
  const a=Math.cos(y),b=Math.sin(y),c=Math.cos(p),d=Math.sin(p),e=Math.cos(r),f=Math.sin(r)
  return [a*e-b*d*f,c*f,-b*e-a*d*f,-a*f-b*d*e,c*e,b*f-a*d*e,b*c,d,a*c]
}

export function flightGPU(gl:WebGL2RenderingContext,design:LunarDesign){
  const program=gl.createProgram(),buffer=gl.createBuffer()
  const maps=[gl.createTexture(),gl.createTexture()]
  function dispose(){
    maps.forEach(t=>gl.deleteTexture(t))
    gl.deleteBuffer(buffer);gl.deleteProgram(program)
  }
  try{
    if(!program||!buffer||!maps[0]||!maps[1])throw Error('WebGL unavailable')
    for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
      const shader=gl.createShader(kind)
      if(!shader)throw Error('No shader')
      gl.shaderSource(shader,source);gl.compileShader(shader)
      gl.attachShader(program,shader);gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)??'Link failed')
    gl.useProgram(program)
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL)
    gl.clearColor(0,0,0,0)
    const {vertices,...mesh}=geometry(design)
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW)
    for(let i=0;i<3;i++){
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,12*i)
    }
    maps.forEach((t,i)=>{
      gl.bindTexture(gl.TEXTURE_2D,t)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,
        new Uint8Array(i?[171,172,185,255]:[58,112,167,255]))
      gl.generateMipmap(gl.TEXTURE_2D)
    })
    if(gl.getError()!==gl.NO_ERROR)throw Error('Buffer unavailable')
    const get=(key:string)=>gl.getUniformLocation(program,key)
    const center=get('center'),rotation=get('rotation'),size=get('scale'),surface=get('layer')
    const view=get('view'),eye=get('eye'),screen=get('screen')
    const identity=spin(straight,null)
    function paint(part:typeof mesh.toy,at:V,scale=1,layer=0){
      gl.uniform3f(center,...at);gl.uniform1f(size,scale);gl.uniform1i(surface,layer)
      gl.drawArrays(layer===4?gl.POINTS:gl.TRIANGLES,part.start,part.length)
    }
    return {
      dispose,
      image(i:number,img:HTMLImageElement){
        gl.bindTexture(gl.TEXTURE_2D,maps[i]!)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
        gl.generateMipmap(gl.TEXTURE_2D)
        if(gl.getError()!==gl.NO_ERROR)throw Error('Texture unavailable')
      },
      draw({flight,orbit,pose}:FlightDraw){
        const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
        const f=flightFrame(flight,orbit,w,h),{right:r,up:u,forward:v}=f
        gl.viewport(0,0,w,h)
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
        gl.uniformMatrix3fv(view,false,[r[0],u[0],v[0],r[1],u[1],v[1],r[2],u[2],v[2]])
        gl.uniformMatrix3fv(rotation,false,identity)
        gl.uniform3f(screen,f.dx,f.dy,f.lift);gl.uniform3f(eye,...f.eye)
        paint(mesh.stars,f.eye,1,4)
        gl.bindTexture(gl.TEXTURE_2D,maps[0]!)
        paint(mesh.planet,vec(sunward),sunward.radius,1)
        gl.bindTexture(gl.TEXTURE_2D,maps[1]!)
        paint(mesh.planet,vec(moon),moon.radius,2)
        paint(mesh.limits,zero,1,3)
        paint(mesh.gate,vec(FLIGHT_FINISH),FLIGHT_FINISH.radius,3)
        FLIGHT_GOALS.forEach((p,i)=>{
          if(flight?.goals.includes(i))return
          paint(mesh.halo,vec(p),p.radius,3);paint(mesh.star,vec(p),p.radius,3)
        })
        FLIGHT_OBSTACLES.forEach((p,i)=>{
          if(!flight?.hits.includes(i))paint(mesh.bumper,vec(p),p.radius)
        })
        gl.uniformMatrix3fv(rotation,false,spin(pose??straight,flight))
        paint(mesh.toy,f.player)
      },
    }
  }catch(err){dispose();throw err}
}

// When WebGL is unavailable the user still gets the same moving world, not
// a stored frame. Depth sorting and the existing builder stand in for meshes.
export function flightCanvas(ctx:CanvasRenderingContext2D,design:LunarDesign){
  const maps:HTMLImageElement[]=[]
  return {
    image(i:number,img:HTMLImageElement){maps[i]=img},
    dispose(){maps.length=0},
    draw({flight,orbit,pose=straight}:FlightDraw){
      const {width:w,height:h}=ctx.canvas
      const {project,player}=flightFrame(flight,orbit,w,h)
      ctx.clearRect(0,0,w,h)
      for(let i=1;i<145;i++){
        ctx.fillStyle=i%7?'#8bb7cf99':'#ecfbff'
        ctx.fillRect(w*((i*.61729+orbit.yaw/full)%1),h*((i*i*.39206+orbit.pitch/full)%1),1.4,1.4)
      }
      const objects:{z:number;show:()=>void}[]=[]
      function add(p:Spot,paint:(r:number)=>void){
        const {x,y,z,k}=project(vec(p)),r=k*p.radius
        if(z<=.30||x+r<0||x-r>w||y+r<0||y-r>h)return
        objects.push({z,show:()=>{ctx.save();ctx.translate(x,y);paint(r);ctx.restore()}})
      }
      function disk(r:number,color:string|CanvasGradient,edge?:string){
        ctx.beginPath();ctx.arc(0,0,r,0,full);ctx.fillStyle=color;ctx.fill()
        if(edge){ctx.lineWidth=Math.max(1,r*.055);ctx.strokeStyle=edge;ctx.stroke()}
      }
      ;[sunward,moon].forEach((planet,index)=>add(planet,r=>{
        disk(r,index?'#c4c9d7':'#216fbd','#abdffa')
        ctx.clip()
        const image=maps[index]
        if(image)ctx.drawImage(image,-r*2,-r,r*4,r*2)
        const g=ctx.createRadialGradient(-r*.42,-r*.45,0,-r*.36,-r*.42,r*1.53)
        g.addColorStop(0,'#eefcff26');g.addColorStop(.57,'#23467232');g.addColorStop(1,'#010b27ef')
        disk(r,g)
      }))
      for(const x of [-FLIGHT_BOUNDS.x,FLIGHT_BOUNDS.x])for(const y of [-FLIGHT_BOUNDS.y,FLIGHT_BOUNDS.y])
        for(let z=0;z<=FLIGHT_BOUNDS.z;z+=4)add({x,y,z,radius:.09},r=>disk(r,'#6dc8ea'))
      add(FLIGHT_FINISH,r=>{disk(r,'#48eed421','#45f7cf');disk(r*.86,'#ffffff05','#e5fff8')})
      FLIGHT_GOALS.forEach((p,i)=>{
        if(flight?.goals.includes(i))return
        add(p,r=>{
          disk(r,'#fac82210','#ffc63f');ctx.beginPath()
          for(let j=0;j<10;j++){
            const a=Math.PI*j/5-Math.PI/2,len=r*(j%2 ? .268 : .59)
            ctx.lineTo(Math.cos(a)*len,Math.sin(a)*len)
          }
          ctx.closePath();ctx.fillStyle='#ffcc47';ctx.fill()
        })
      })
      FLIGHT_OBSTACLES.forEach((p,i)=>{
        if(flight?.hits.includes(i))return
        add(p,r=>{
          disk(r,'#39193650','#e55264');disk(r*.77,'#bd2643')
          ctx.strokeStyle='#ffede7';ctx.lineWidth=r*.165;ctx.beginPath()
          for(const f of [-1,1]){ctx.moveTo(-r*.36,-r*.36*f);ctx.lineTo(r*.36,r*.36*f)}
          ctx.stroke()
        })
      })
      add({x:player[0],y:player[1],z:player[2],radius:1.36},r=>{
        ctx.rotate(-pose.roll)
        ctx.translate(-r,-r)
        const yaw=(orbit.free?orbit.yaw:0)-pose.yaw-(flight?.yaw??0)
        const pitch=(orbit.free?orbit.pitch:.425)+pose.pitch+(flight?.pitch??0)
        paintLunar(ctx,r*2,r*2,design,{yaw:yaw*360/full,pitch:Math.max(12,Math.min(86,pitch*360/full)),zoom:1},'solid')
      })
      objects.sort((a,b)=>b.z-a.z).forEach(o=>o.show())
    },
  }
}
