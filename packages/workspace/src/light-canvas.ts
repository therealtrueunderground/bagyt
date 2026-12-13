import {project,screen} from './light-model'
import type {Cutout,Point,Scene,Shape} from './light-model'

// Each stencil spans exactly 100 units across. Drawing and picking share
// this path, including the empty space between the sails and the mast.
function stencil(shape:Shape) {
  const path=new Path2D()
  function polygon(...xy:number[]) {
    path.moveTo(xy[0]!,xy[1]!)
    for(let i=2;i<xy.length;i+=2) path.lineTo(xy[i]!,xy[i+1]!)
    path.closePath()
  }
  switch(shape) {
    case 'circle': path.arc(50,50,50,0,2*Math.PI); break
    case 'star':
      path.moveTo(50,0)
      path.bezierCurveTo(54,39,61,46,100,50)
      path.bezierCurveTo(61,54,54,61,50,100)
      path.bezierCurveTo(46,61,39,54,0,50)
      path.bezierCurveTo(39,46,46,39,50,0)
      break
    case 'boat':
      polygon(0,76,100,76,80,92,18,92)
      polygon(45,76,45,8,48,8,48,76)
      polygon(41,16,41,70,5,70)
      path.moveTo(52,9);path.quadraticCurveTo(78,27,91,70);path.lineTo(52,70);path.closePath()
      break
    case 'pine':
      polygon(50,0,75,30,64,30,90,59,74,59,100,85,56,85,56,100,44,100,44,85,
        0,85,26,59,10,59,36,30,25,30)
      break
    case 'peak': polygon(0,100,16,54,23,59,47,10,60,38,68,32,100,100); break
    case 'house':
      polygon(0,48,50,8,72,26,72,18,81,18,81,34,100,48,90,48,90,92,10,92,10,48)
      path.rect(22,56,15,17);path.rect(63,56,15,17)
      break
  }
  return path
}

const colours={
  amber:['#fff5cc','#ffcb78','#ed7556','#543153','#231c34'],
  lagoon:['#fbf4b7','#b2e8c4','#47adb5','#244664','#12293a'],
  iris:['#fff1be','#ffc4b9','#aa82c7','#3b3361','#201d39']
} as const

// The painted paper and colour wash are art direction, not a radiometry model.
export function drawStage(c:CanvasRenderingContext2D, scene:Scene, selected:number) {
  const {width:w,height:h}=c.canvas
  const palette=colours[scene.palette]
  const cx=scene.lamp.x*w/screen.width,cy=scene.lamp.y*h/screen.height
  const wash=c.createRadialGradient(cx,cy,0,cx,cy,w*0.71)
  wash.addColorStop(0,palette[0]);wash.addColorStop(.32,palette[1])
  wash.addColorStop(.65,palette[2]);wash.addColorStop(1,palette[3])
  c.fillStyle=wash;c.fillRect(0,0,w,h)
  c.fillStyle='#fff9e81b'
  for(let i=0;i<w;i+=6) c.fillRect(i,0,1,h)
  c.fillStyle=palette[4]
  const pixels=w/screen.width
  function trace(piece:Cutout,outline:boolean) {
    const p=project(scene.lamp,piece), scale=p.width*pixels/100
    c.save()
    c.translate(p.x*pixels,p.y*pixels)
    c.scale(scale,scale)
    c.translate(-50,-50)
    const path=stencil(piece.shape)
    if(outline) {
      c.lineJoin='round'
      c.lineWidth=5/scale;c.strokeStyle='#2d2739';c.stroke(path)
      c.lineWidth=3/scale;c.strokeStyle='#fff5c7';c.stroke(path)
    } else c.fill(path,'evenodd')
    c.restore()
  }
  for(const piece of scene.pieces) trace(piece,false)
  const active=scene.pieces[selected]
  if(active) trace(active,true)
}

export function pick(c:CanvasRenderingContext2D,scene:Scene,point:Point,selected:number) {
  const contains=(piece:Cutout)=>{
    const p=project(scene.lamp,piece)
    return c.isPointInPath(stencil(piece.shape),
      50+(point.x-p.x)*100/p.width,50+(point.y-p.y)*100/p.width,'evenodd')
  }
  const current=scene.pieces[selected]
  if(current && contains(current)) return selected
  for(let i=scene.pieces.length-1;i>=0;i--) if(contains(scene.pieces[i]!)) return i
  return -1
}

// Top view: draw rays through the horizontal envelope of a single cutout.
// Clip the illuminated cone to the diagram, never clamp the projection.
export function drawRays(c:CanvasRenderingContext2D, lamp:Point, piece:Cutout) {
  const p=project(lamp,piece)
  c.save()
  c.fillStyle='#24243b';c.fillRect(0,0,c.canvas.width,c.canvas.height)
  c.translate(24,16)
  c.scale((c.canvas.width-48)/screen.width,(c.canvas.height-32)/screen.z)
  c.beginPath();c.moveTo(lamp.x,0);c.lineTo(p.x-p.width/2,screen.z)
  c.lineTo(p.x+p.width/2,screen.z);c.closePath()
  c.fillStyle='#fcce772f';c.fill();c.strokeStyle='#ffda87';c.stroke()
  function bar(x:number,z:number,width:number,colour:string) {
    c.fillStyle=colour;c.fillRect(x-width/2,z-1.7,width,3.4)
  }
  bar(piece.x,piece.z,piece.width,'#f79b82')
  bar(screen.width/2,screen.z,screen.width,'#f4f0de')
  c.beginPath();c.rect(0,screen.z-3,screen.width,6);c.clip()
  bar(p.x,screen.z,p.width,'#70dfcc')
  c.restore()
  c.beginPath();c.arc(24+lamp.x*(c.canvas.width-48)/screen.width,16,10,0,Math.PI*2)
  c.fillStyle='#ffda87';c.fill()
}
