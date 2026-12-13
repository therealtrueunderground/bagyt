import type {Observation} from './nature-model';

// Illustrations encode recorded categories only. A dashed contour is a guide, not data.
export function drawLeaf(canvas:HTMLCanvasElement,page:Observation) {
  const ctx=canvas.getContext('2d');
  if(!ctx) return;
  ctx.save();
  ctx.setTransform(canvas.width/320,0,0,canvas.height/260,0,0);
  ctx.clearRect(0,0,320,260);
  ctx.fillStyle='#dbdec8';
  for(let x=10;x<=310;x+=15) for(let y=10;y<=250;y+=15) ctx.fillRect(x,y,1.4,1.4);
  ctx.translate(160,127);
  ctx.rotate(.23);
  const {shape,edge,veins}=page;
  const wide={oval:68,round:94,narrow:33,unknown:62}[shape];
  const body=new Path2D();
  const steps=120;
  function point(i:number,side:number) {
    const p=i/steps;
    const radius=shape==='round'?Math.sqrt(4*p*(1-p)):Math.sin(Math.PI*p)**(shape==='narrow' ? .98 : .72);
    const tooth=edge==='toothed' ? (i%8)/8*7*Math.sqrt(radius) : 0;
    body.lineTo(side*(wide*radius+tooth),194*p-97);
  }
  body.moveTo(0,-97);
  for(let i=1;i<=steps;i++) point(i,1);
  for(let i=steps-1;i>=0;i--) point(i,-1);
  body.closePath();
  ctx.lineCap='round';
  ctx.strokeStyle='#594d2f';ctx.lineWidth=4;
  ctx.beginPath();ctx.moveTo(0,93);ctx.quadraticCurveTo(0,103,-6,121);ctx.stroke();
  const pigment=ctx.createLinearGradient(-70,-60,60,80);
  pigment.addColorStop(0,'#b1cb72');
  pigment.addColorStop(.49,'#6b9447');
  pigment.addColorStop(.5,'#4a7c47');
  pigment.addColorStop(1,'#1c503d');
  ctx.fillStyle=shape==='unknown'?'#e1e4d3':pigment;
  ctx.fill(body);
  ctx.strokeStyle=shape==='unknown'?'#596650':'#375c37';
  ctx.lineWidth=1.6;
  if(edge==='unknown'||shape==='unknown') ctx.setLineDash([5,5]);
  ctx.stroke(body);ctx.setLineDash([]);
  if(veins!=='unknown'){
    ctx.clip(body);
    ctx.beginPath();ctx.moveTo(0,99);ctx.lineTo(0,-96);
    // Paired ink and light strokes keep the vein pattern legible on both halves.
    ctx.strokeStyle='#173f2e';ctx.lineWidth=5;ctx.stroke();
    ctx.strokeStyle='#f4f9cf';ctx.lineWidth=2.6;ctx.stroke();
    for(const side of [-1,1]){
      ctx.beginPath();
      if(veins==='feather'){
        for(let y=82;y>=-70;y-=21){
          ctx.moveTo(0,y);ctx.quadraticCurveTo(wide*.6*side,y-12,wide*side,y-51);
        }
      }else{
        for(let n=1;n<=4;n++){
          ctx.moveTo(0,95);ctx.quadraticCurveTo(wide*n*.26*side,44,wide*n*.38*side,-111+n*20);
        }
      }
      ctx.strokeStyle='#173f2e';ctx.lineWidth=4;ctx.stroke();
      ctx.strokeStyle='#f4f9cf';ctx.lineWidth=1.9;ctx.stroke();
    }
  }
  ctx.restore();
}
