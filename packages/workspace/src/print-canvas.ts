import {grid,paper,shapes} from './print-model';
import type {Cover} from './print-model';

export const width=800, height=1000;
const margin=48, side=width-2*margin;
export const top=(layout:Cover['layout'])=>layout==='bottom'?margin:height-margin-side;
export const inset=(layout:Cover['layout'])=>({
  top:top(layout)/height*100+'%',left:margin/width*100+'%',
  width:side/width*100+'%',height:side/height*100+'%'
});

function tile(ctx:CanvasRenderingContext2D,mark:number,size:number) {
  if(!mark) return;
  ctx.beginPath();
  switch(shapes[(mark-1)%shapes.length]) {
    case 'circle': ctx.arc(size/2,size/2,size/2,0,Math.PI*2);break;
    case 'leaf':
      ctx.moveTo(size,0);
      ctx.arc(0,0,size,0,Math.PI/2);
      ctx.arc(size,size,size,Math.PI,Math.PI*1.5);
      break;
    case 'triangle': ctx.moveTo(0,0);ctx.lineTo(size,size);ctx.lineTo(0,size);break;
    case 'square': ctx.rect(0,0,size,size);break;
  }
  ctx.fill();
}

// Keep every character. Prefer word boundaries; a long unbroken title scales to fit.
function heading(ctx:CanvasRenderingContext2D,title:string,mid:number) {
  const words=title.trim().split(/\s+/u);
  ctx.font='900 90px system-ui, sans-serif';
  ctx.textBaseline='middle';
  ctx.fillStyle='#15263a';
  if(words.length===1 || ctx.measureText(title).width<=side) {
    ctx.fillText(title,margin,mid,side);
    return;
  }
  ctx.font='900 74px system-ui, sans-serif';
  let left='',right='',span=Infinity;
  for(let i=1;i<words.length;i++) {
    const a=words.slice(0,i).join(' '),b=words.slice(i).join(' ');
    const widest=Math.max(ctx.measureText(a).width,ctx.measureText(b).width);
    if(widest<span){left=a; right=b;span=widest;}
  }
  ctx.fillText(left,margin,mid-41,side);
  ctx.fillText(right,margin,mid+41,side);
}

// No cost, budget, private decision or account data is included in the cover.
export function drawCover(ctx:CanvasRenderingContext2D,cover:Cover) {
  ctx.save();
  ctx.fillStyle=paper;
  ctx.fillRect(0,0,width,height);
  const size=side/grid;
  cover.tiles.forEach((mark,i)=>{
    ctx.save();
    ctx.translate(margin+(i%grid)*size,top(cover.layout)+Math.floor(i/grid)*size);
    ctx.fillStyle=mark<=shapes.length?cover.ink:cover.accent;
    tile(ctx,mark,size);
    ctx.restore();
  });
  heading(ctx,cover.title,cover.layout==='bottom'?height-126:126);
  ctx.restore();
}
