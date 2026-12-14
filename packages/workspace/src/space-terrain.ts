// Illustrative scenery only: neither the relief nor the structures participate
// in contact detection. Positive screen X is east, depth is toward local south.
import {EARTH_RADIUS,MOON_RADIUS} from './space-physics.ts'

type Ctx=CanvasRenderingContext2D
export type Terrain={
  body:'earth'|'moon';altitude:number;latitude:number;longitude:number
  horizonY:number;curvature:number;sunLight:number;hazeOpacity:number
  texture:HTMLImageElement|null;onPad:boolean
}
const tau=2*Math.PI
const sat=(x:number)=>Math.max(0,Math.min(1,x))
const fade=(a:number,b:number,x:number)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)}
function random(seed:number){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}

// A small tile of deterministic albedo/relief. Grain, low-frequency soils
// and lunar regolith share the same sampling code, not the same palette.
const tiles=new Map<boolean,HTMLCanvasElement>()
function surfaceTile(moon:boolean){
  const cached=tiles.get(moon)
  if(cached)return cached
  const n=256,rand=random(moon?1969:1961)
  const tile=document.createElement('canvas')
  tile.width=tile.height=n
  const g=tile.getContext('2d')
  if(!g)return null
  const img=g.createImageData(n,n),field=new Float32Array(n*n)
  for(const size of [8,16,32,64,128]){
    const grid=Float32Array.from({length:size*size},()=>rand()-.5)
    const at=(x:number,y:number)=>grid[(y%size)*size+x%size]!
    for(let j=0,i=0;j<n;j++){
      const v=j*size/n,y=Math.floor(v),b=v-y
      for(let k=0;k<n;k++,i++){
        const u=k*size/n,x=Math.floor(u),a=u-x
        field[i]=field[i]!+((1-a)*at(x,y)+a*at(x+1,y))*(1-b)+((1-a)*at(x,y+1)+a*at(x+1,y+1))*b
      }
    }
  }
  for(let i=0;i<n*n;i++){
    const grain=(rand()-.5)*(moon?51:31),d=field[i]!
    const k=i*4
    img.data[k]=moon?115+grain+21*d:121+grain+36*d
    img.data[k+1]=moon?113+grain+21*d:120+grain+19*d
    img.data[k+2]=moon?112+grain+22*d:82+grain+12*d
    img.data[k+3]=255
  }
  g.putImageData(img,0,0);tiles.set(moon,tile)
  return tile
}

type Point=[number,number]
function polygon(g:Ctx,color:string,...points:Point[]){
  g.beginPath()
  for(const [x,y] of points)g.lineTo(x,y)
  g.closePath();g.fillStyle=color;g.fill()
}

// Oblique map projection. Each strip follows a tangent of the same curved
// limb as the sky. Reverse the vertical image axis (south lies farther away).
function regionalMap(g:Ctx,d:Terrain,limb:(x:number)=>number,span:number,opacity:number){
  const source=d.texture
  if(!source?.naturalWidth||opacity<=0)return
  const {width:w,height:h}=g.canvas
  // Rotate just the centre of the terrestrial texture crop. This places
  // the visual origin in the wider Baikonur region; it does not change the
  // simulation frame, surface offsets, the schematic map or flight records.
  let {latitude,longitude}=d
  if(d.body==='earth'){
    const tilt=45.6*Math.PI/180
    const x=Math.cos(latitude)*Math.sin(longitude),y=Math.cos(latitude)*Math.cos(longitude),z=Math.sin(latitude)
    const north=y*Math.sin(tilt)+z*Math.cos(tilt),meridian=y*Math.cos(tilt)-z*Math.sin(tilt)
    longitude=Math.atan2(x,meridian)+63.4*Math.PI/180
    latitude=Math.atan2(north,Math.hypot(x,meridian))
  }
  const width=w*tau*Math.max(.18,Math.cos(latitude))/(span*1.85)
  const height=(h-d.horizonY)*Math.PI/span
  const origin=w/2-(.5+longitude/tau)*width
  const centerV=(.5-latitude/Math.PI)*height
  g.save();g.globalAlpha=opacity
  for(let i=0;i<24;i++){
    const a=Math.floor(i*w/24),b=Math.floor((i+1)*w/24)
    const y=limb(a),slope=(limb(b)-y)/(b-a)
    g.save();g.beginPath();g.rect(a,0,b-a,h);g.clip()
    g.transform(1,slope,0,-1,0,h+y-d.horizonY-slope*a+centerV)
    for(let x=origin-width;x<w;x+=width){
      if(x+width>a&&x<b)g.drawImage(source,x,0,width,height)
    }
    g.restore()
  }
  g.restore()
}

// Low-relief terrain silhouettes combine independently moving depth bands.
// The vacuum skyline stays sharp. Earth has progressively lighter air layers.
function ridges(g:Ctx,d:Terrain,east:number,south:number,limb:(x:number)=>number,steppe:number){
  const moon=d.body==='moon',rise=(1-fade(0,moon?15000:9000,d.altitude))*(1-steppe)
  if(!rise)return
  const {width:w,height:h}=g.canvas
  const rand=random(moon?87417471:787263)
  const level=.12+.88*sat(d.sunLight)
  const lit=(hex:string)=>'rgb('+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*level)).join(',')+')'
  for(let j=0;j<3;j++){
    const light=moon?['#968f89','#726e6b','#5e5955']:['#8598a2','#6f8890','#536f73']
    const shade=moon?['#514f50','#383739','#343337']:['#6f8798','#57737e','#425e67']
    const amp=h*rise*(moon?.048:.05)*(1-j*.16)
    const freq=(1+j*.6)*(moon?.8:1.14),phases=Array.from({length:7},()=>rand()*tau)
    const curve=(x:number)=>{
      let z=0
      for(let k=0;k<phases.length;k++){
        const u=(x/h+east/(27000/freq))*freq
        z+=Math.cos(u*7.4*2**k+phases[k]!+south/18500)/1.95**k
      }
      return limb(x)-amp*(.96-.36*j+.39*z)
    }
    const step=Math.max(1,Math.ceil(w/440))
    g.save();g.globalAlpha=rise
    let y=curve(0)
    g.beginPath();g.moveTo(0,y)
    for(let x=step;x<=w+step;x+=step)g.lineTo(x,curve(x))
    g.lineTo(w,d.horizonY+amp*.7+d.curvature);g.lineTo(0,d.horizonY+amp*.7+d.curvature)
    g.closePath();g.fillStyle=lit(shade[j]!);g.fill()
    const litFace=lit(light[j]!)
    for(let x=step;x<=w+step;x+=step){
      const p=curve(x),delta=(p-y)/step
      if(delta<0){
        g.globalAlpha=rise*sat(-3*delta)*(.24+rand()*.42)
        const tail=amp*(.35+.55*rand())
        polygon(g,litFace,[x-step,y],[x,p],[x-tail*.7,p+tail],[x-step-tail*.6,y+tail*.7])
      }
      y=p
    }
    g.restore()
  }
}

// Physical metres project from a virtual observer behind the vehicle.
// The opaque deck top meets the base of the vehicle at the launch state.
type Project=(x:number,z:number,y?:number)=>Point
// Stylised civic buildings in the dry steppe. No surveyed layout or pad
// identifiers. The near view is in the local teaching frame, not georeferenced.
function launchSite(g:Ctx,p:Project){
  const rect=(color:string,x:number,z:number,w:number,l:number,y=0)=>
    polygon(g,color,p(x,z,y),p(x+w,z,y),p(x+w,z+l,y),p(x,z+l,y))
  const front=(color:string,x:number,z:number,w:number,y:number,h:number)=>
    polygon(g,color,p(x,z,y),p(x+w,z,y),p(x+w,z,y+h),p(x,z,y+h))
  const box=(x:number,z:number,w:number,l:number,y:number,roof:string,wall:string)=>{
    polygon(g,'#51391f48',p(x,z),p(x+w,z),p(x+w+y*1.45,z+2),p(x+w+y*1.45,z+l),p(x,z+l))
    const side=x>0?x:x+w
    polygon(g,x>0?'#dacbb2':'#736f64',p(side,z),p(side,z+l),p(side,z+l,y),p(side,z,y))
    if(p(0,z+l,y)[1]<p(0,z,y)[1])rect(roof,x,z,w,l,y)
    front(wall,x,z,w,0,y)
  }
  // Glimpses of the town beyond the open land. A straight, lightly
  // travelled access road crosses the foreground of the service yard.
  const rng=random(19610412)
  for(let j=0;j<18;j++){
    const x=(rng()-.5)*760,z=350+rng()*200
    const width=4+rng()*13
    rect('#a7895b40',x-2,z-5,width+5,20)
    front(j%3?'#918b7b71':'#a3947866',x,z,width,0,1+rng()*5)
  }
  rect('#a5987f',-190,61,380,17)
  rect('#7a766b',-165,65,340,7)
  rect('#d2c6aa',-165,65,340,.3)
  for(let x=-130;x<=130;x+=8)rect('#efdfb8',x,68.45,3,.23)
  // Long, low workshops and a turquoise fascia on the visitor building.
  box(48,116,46,12,5.6,'#dbccad','#afa592')
  box(-84,109,38,13,4.5,'#ead7b7','#baaf9c')
  for(let i=2;i>=0;i--){
    const x=18+i*10
    box(x,92,9.6,16,5.8,'#d3c5b1','#ebe2cb')
    polygon(g,'#c8bda5',p(x,92,5.8),p(x+4.8,92,7.35),p(x+9.6,92,5.8))
    front('#6a7474',x+.85,92,7.9,0,4.9)
    for(let j=0;j<6;j++)front('#88928f',x+1,92,7.6,.5+.7*j,.12)
    front('#944731',x+.85,92,7.9,5,.33)
  }
  box(-44,87,28,12,7.8,'#d2c7ab','#ddd5bf')
  front('#39515a',-43.5,87,27,4.5,2.2)
  for(let i=0;i<12;i++)front('#738d90',-43.25+2.22*i,87,1.74,4.85,1.65)
  front('#126874',-44,87,28,1.8,2.4)
  front('#e2b158',-44,87,28,1.48,.32)
  front('#e8dec8',-44.5,87,29,7.61,.38)
  for(let j=0;j<3;j++)front('#5b6665',-42+j*10,87,3.4,0,1.45)
  const [tx,ty]=p(-30,87,3),labelWidth=p(-18,87)[0]-p(-42,87)[0]
  if(labelWidth>=65){
    g.fillStyle='#fdf6de';g.font='bold '+Math.min(21,labelWidth*.076)+'px system-ui'
    g.textAlign='center';g.textBaseline='middle';g.fillText('БАЙҚОҢЫР',tx,ty,labelWidth)
  }
  // A distant windsock and an open-frame observation mast stay clear of
  // the ship. Their projected bases and shadows move with the ground.
  front('#736456',-14,59,.18,0,11)
  for(let j=0;j<5;j++){
    const x=-14-j*.68,y=10.85-j*.18
    polygon(g,j%2?'#f5e8cd':'#b95732',p(x,59,y),p(x-.69,59,y-.18),p(x-.69,59,y-1.1+j*.1),p(x,59,y-1.02+j*.1))
  }
  const x=17,z=54
  polygon(g,'#49361f52',p(x-1,z),p(x+1,z),p(x+20,z+4),p(x+18,z+4))
  for(let j=0;j<6;j++){
    const a=x-1.43+j*.122,b=x+1.43-j*.122,y=j*2.5
    const c=j%2?'#f6ebd8':'#b54b32'
    front(c,a,z,.2,y,2.55);front(c,b,z,.2,y,2.55)
    polygon(g,'#705f53',p(a,z,y),p(a+.16,z,y),p(b,z,y+2.5),p(b-.16,z,y+2.5))
    polygon(g,'#88766c',p(b,z,y),p(b+.15,z,y),p(a+.18,z,y+2.5),p(a,z,y+2.5))
    front('#706763',a,z,b-a,.02+y,.12)
  }
  front('#555a59',x-2,z,4,14.6,1.42)
  for(let j=0;j<4;j++)front('#f4ead3',x-1.83+j*.96,z,.74,14.79,.95)
  front('#98442e',x-.12,z,.24,16,1.8)
  // Concrete apron, narrow service rail and timber sleepers. Draw the
  // platform last so the rails and ground seams are occluded by its lip.
  rect('#978f7a',-13,12,26,43)
  rect('#666a66',-11,11,22,37)
  for(let i=-5;i<=5;i++)rect('#51534f',i*2,11,.035,37)
  for(let i=12;i<48;i+=3)rect('#4f544f',-11,i,22,.05)
  rect('#706355',-10.15,11,3.2,77)
  for(let j=11;j<88;j+=1.15)rect('#433c34',-9.95,j,2.8,.37)
  for(const edge of [-9.36,-7.74]){
    rect('#3b3732',edge-.12,11,.25,77)
    rect('#c6bfb1',edge-.08,11,.13,77,.1)
  }
  for(const side of [-1,1]){
    rect('#ddd8b0',side*10.4,11,.08,32)
    for(let i=13;i<44;i+=2)rect('#f3bf60',side*6.8-.22,i,.44,1)
  }
  box(-7,23,14,12,.72,'#818583','#303a40')
  rect('#454f53',-6.7,23.3,13.4,11.4,.73)
  for(let i=-5;i<=5;i++)rect('#343b40',i,23.4,.04,11.1,.74)
  for(let i=24;i<34;i++)rect('#343b40',-6.7,i,13.4,.05,.74)
  for(let x=-6.5;x<6;x+=1)rect('#f7bc52',x,23.38,.58,.3,.75)
  for(const radius of [4.76,4.48,2.7]){
    g.beginPath()
    for(let i=0;i<=64;i++)g.lineTo(...p(Math.cos(i*tau/64)*radius,29+Math.sin(i*tau/64)*radius,.76))
    g.strokeStyle=radius===4.48?'#e4a74a':'#e8dfbb';g.lineWidth=Math.max(1,g.canvas.height*.002);g.stroke()
  }
  polygon(g,'#151f29a3',p(-1,29,.78),p(.8,29,.78),p(6,32,.78),p(5.8,33,.78))
}

// A moving window of seeded, metric patches. Passing a cell boundary adds
// neighbours outside the frame; it never re-rolls the relief under the craft.
function regolith(g:Ctx,d:Terrain,p:Project,east:number,south:number){
  const h=g.canvas.height,w=g.canvas.width,eye=6+d.altitude
  for(const scale of [5400,1700,540,170,54,17,5.4]){
    const opacity=fade(scale*.002,scale*.02,eye)*(1-fade(scale*.5,scale*2.4,eye))
    if(!opacity)continue
    const col=Math.floor(east/scale),row=Math.floor(south/scale)
    for(let z=row+3;z>=row;z--)for(let x=col-4;x<=col+4;x++){
      const seed=Math.imul(x,73856093)^Math.imul(z,19349663)^Math.imul(Math.round(scale*10),403381)
      for(let i=0;i<6;i++){
        const rand=random(seed^Math.imul(i+1,587381))
        const depth=(z+rand())*scale-south
        if(depth<eye*1.5)continue
        const a=(x+rand())*scale-east,[u,v]=p(a,depth)
        const stone=i>1,r=scale*(stone?.006+.012*rand():.043+.091*rand())
        const rx=p(a+r,depth)[0]-u,ry=Math.max(.4,(v-p(a,depth+r)[1]))
        if(u+rx<0||u-rx>w||v-ry>h||rx<1.15||depth>38*eye)continue
        g.save();g.globalAlpha=opacity*fade(4,2,depth/scale)*fade(38,12,depth/eye)
        if(stone){
          polygon(g,'#1b1c22bc',[u-rx,v],[u+rx*.45,v-rx*.48],[u+2.6*rx,v-ry],[u+rx,v+ry])
          const top:Point=[u+rx*(rand()-.5),v-rx*(.4+rand()*.4)]
          const edge:Point=[u+rx*.65,v-rx*(.24+rand()*.26)]
          polygon(g,'#a39e96',[u-rx,v],[u-rx*.68,v-rx*.34],top,edge,[u+rx,v],[u,v+ry])
          polygon(g,'#4b4949',[u,v+ry],top,edge,[u+rx,v])
        }else{
          // A raised outer rim, a reversed interior gradient and a shadow
          // crescent give opposite slopes visibly different illumination.
          g.translate(u,v);g.scale(rx,ry);g.rotate((rand()-.5)*.3)
          const shape=Array.from({length:24},()=>.95+rand()*.1)
          g.globalAlpha*=.81
          const bowl=(k:number,x:number,y:number,a:string,b:string)=>{
            const grad=g.createLinearGradient(-k,0,k,0);grad.addColorStop(0,a);grad.addColorStop(1,b)
            g.beginPath()
            for(let j=0;j<shape.length;j++){
              const angle=j*tau/shape.length,r=k*shape[j]!
              g.lineTo(x+r*Math.cos(angle),y+r*.94*Math.sin(angle))
            }
            g.closePath();g.fillStyle=grad;g.fill()
          }
          bowl(1.17,0,0,'#c7c1b9ac','#34343891')
          bowl(1,0,-.14,'#ece4da','#555253')
          bowl(.87,0,-.14,'#15171b','#bab6af')
          bowl(.48,.06,.1,'#44444a80','#6a666111')
        }
        g.restore()
      }
    }
  }
}

const NEAR_FOCUS=.88, CAMERA_HEIGHT=6, CONTACT_DEPTH=29
export const terrainContactY=(horizon:number,height:number)=>horizon+CAMERA_HEIGHT*NEAR_FOCUS*height/CONTACT_DEPTH

export function paintTerrain(g:Ctx,d:Terrain){
  const {width:w,height:h}=g.canvas
  const y=d.horizonY,drop=d.curvature
  if(w<24||!h||y>=h)return
  const moon=d.body==='moon',radius=moon?MOON_RADIUS:EARTH_RADIUS
  const radiusPx=drop>0?((w/2)**2+drop**2)/(2*drop):Infinity
  const limb=(x:number)=>{
    const r2=(x-w/2)**2
    return y+r2/(radiusPx+Math.sqrt(Math.max(0,radiusPx**2-r2)))
  }
  const eye=d.altitude+CAMERA_HEIGHT,focus=NEAR_FOCUS*h
  const east=radius*d.longitude*Math.cos(d.latitude),south=-radius*d.latitude
  const span=Math.acos(radius/(radius+eye))
  const far=fade(moon?2500:2800,moon?18000:35000,d.altitude)
  const gain=sat(d.sunLight)
  const project:Project=(x,z,up=0)=>[w*.5+x*focus/z,y+(eye-up)*focus/z]
  g.save()
  const steppe=moon?0:1-fade(12000,75000,Math.hypot(east,south))
  ridges(g,d,east,south,limb,steppe)
  g.beginPath()
  for(let i=0;i<=80;i++)g.lineTo(i*w/80,limb(i*w/80))
  g.lineTo(w,h);g.lineTo(0,h);g.closePath();g.clip()
  const ground=g.createLinearGradient(0,y,0,h)
  // Interpolate the base underneath the translucent texture. A palette
  // switch at 50% would flash even though the map itself fades smoothly.
  ground.addColorStop(0,moon?'#a6a29c':'rgb('+(110-54*far)+','+(129-30*far)+','+(121+17*far)+')')
  ground.addColorStop(1,moon?'#696661':'rgb('+(138-128*far)+','+(120-75*far)+',85)')
  g.fillStyle=ground;g.fillRect(0,y,w,h-y)
  const tile=far<1&&typeof document!=='undefined'?surfaceTile(moon):null
  if(tile){
    const pattern=g.createPattern(tile,'repeat')
    if(pattern){
      // Parallel strips implement a perspective plane, with two fixed
      // world scales cross-fading before individual grains become subpixel.
      g.save();g.fillStyle=pattern
      const dy=Math.max(1,Math.ceil((h-y)/180))
      const coarse=fade(15,260,d.altitude)
      const broad=fade(120,800,d.altitude)
      for(const [metres,alpha] of [[12100,broad],[980,coarse*(1-broad)],[52,1-coarse]] as const){
        if(!alpha)continue
        for(let v=Math.ceil(y)+dy;v<h;v+=dy){
          const depth=focus*eye/(v-y),scale=metres*focus/depth/256
          const offset=w/2-(east%metres)*focus/depth
          const row=((south+depth)%metres)*256/metres
          g.globalAlpha=(1-far)*alpha*fade(0,.09,(v-y)/h)
          g.setTransform(scale,0,0,1,offset,v-row)
          g.fillRect(-offset/scale,row,w/scale,dy)
        }
      }
      g.restore()
    }
  }
  // Dry grass and wind-scoured patches. Sparse
  // features are anchored in local metres; altitude only changes visibility.
  if(steppe>0&&far<1){
    g.save()
    g.globalAlpha=steppe*(1-far)
    const dust=g.createLinearGradient(0,y,0,h)
    dust.addColorStop(0,'#e1ca9ed9');dust.addColorStop(1,'#f9bd6482')
    g.fillStyle=dust;g.fillRect(0,y,w,h-y)
    const rand=random(425)
    for(const scale of [24,250,2200]){
      const strength=fade(.025,.15,eye/scale)*(1-fade(.95,2.1,eye/scale))
      if(!strength)continue
      const col=Math.floor(east/scale),row=Math.floor(south/scale)
      for(let j=0;j<210;j++){
        const x=(col+rand()*7-3)*scale-east,z=(row+rand()*5)*scale-south
        const length=scale*(.008+rand()*.15),width=length*(.08+rand()*.31)
        if(z<eye*1.8||Math.abs(x)>z*w/focus)continue
        g.globalAlpha=steppe*(1-far)*strength*.46
        polygon(g,j%3?'#7a723b':'#e7cf9e',project(x-length,z),project(x,z+width),project(x+length,z),project(x+width,z-width))
      }
    }
    g.restore()
  }
  regionalMap(g,d,limb,span,far)
  if(moon)regolith(g,d,project,east,south)
  // Looking obliquely through Earth's atmosphere: retain a narrow blue
  // scattering rim at altitude. There is no atmospheric veil on the Moon.
  if(!moon){
    const haze=sat(d.hazeOpacity)
    const thickness=h*(.11+.18*haze)
    const tint=drop>.5&&radiusPx>thickness?
      g.createRadialGradient(w/2,y+radiusPx,radiusPx,w/2,y+radiusPx,radiusPx-thickness):
      g.createLinearGradient(0,y,0,y+thickness)
    tint.addColorStop(0,'#a9d4e7');tint.addColorStop(.24,'#96bedb85');tint.addColorStop(1,'#91adca00')
    g.globalAlpha=.63+.32*haze;g.fillStyle=tint;g.fillRect(0,y,w,h-y)
    g.globalAlpha=1
  }
  g.fillStyle='rgba(5,11,24,'+(.86*(1-gain))+')';g.fillRect(0,y,w,h-y)
  g.restore()
  if(!moon&&d.onPad&&d.altitude<90){
    g.save()
    g.globalAlpha=(1-fade(55,90,d.altitude))*(1-fade(7,14,Math.hypot(east,south)))
    launchSite(g,(x,z,v)=>project(x-east,Math.max(1,z-south),v))
    g.restore()
  }
  if(d.altitude<10){
    g.save()
    g.translate(...project(0,CONTACT_DEPTH,!moon&&d.onPad?.76:0))
    g.scale(h*.081,h*.018)
    const shadow=g.createRadialGradient(0,0,0,0,0,1)
    shadow.addColorStop(0,'#090b12ac');shadow.addColorStop(1,'#090b1200')
    g.globalAlpha=1-fade(0,10,d.altitude);g.fillStyle=shadow;g.fillRect(-1,-1,2,2)
    g.restore()
  }
}
