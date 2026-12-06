import {gateId,walsh} from './stock.mjs';
import {ranges} from './inverse.mjs';

function base(canvas,text){
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#f9f5e9';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#1d2936';ctx.font='15px monospace';ctx.fillText(text,14,21);
  return ctx;
}
export function oldImage(canvas,total){
  const ctx=base(canvas,'Full light · integrated bucket');
  if(total===null)return;
  const gray=245-Math.min(205,total*10);
  ctx.fillStyle=`rgb(${gray},${gray},${gray})`;ctx.fillRect(16,34,canvas.width-32,canvas.height-51);
  ctx.fillStyle='#fff9ec';ctx.fillText(`Total ${total}`,26,62);
}
export function plateImage(canvas,shapes){
  const ctx=base(canvas,'Cells · minimum to maximum');
  for(const {i,minimum,maximum} of ranges(shapes)){
    const x=14+(i%4)*85;const y=36+(i>>2)*54;
    ctx.fillStyle=minimum===maximum?['#f6efe0','#b8d4c6','#6fa297','#356560'][minimum]:'#e5c988';ctx.fillRect(x,y,78,48);
    ctx.fillStyle=minimum===maximum&&minimum>=2?'#ffffff':'#1d2936';
    ctx.fillText(minimum===maximum?String(minimum):`${minimum}–${maximum}`,x+15,y+27);
  }
}
export function gateImage(canvas,gate){
  const ctx=base(canvas,gate?`Last physical gate · ${gateId(gate)} · code ${gate.code}`:'Last physical gate');
  if(!gate)return;
  for(let i=0;i<8;i++){
    ctx.fillStyle=walsh(gate.row,i)===gate.side?'#e6a57b':'#25364b';
    ctx.fillRect(14+(i%4)*85,36+(i>>2)*39,78,33);
  }
}
export function readings(state){
  return ['type,row,side,mode,code,ticks',...(state.total===null?[]:[`total,0,1,Full,${state.total},0`]),...state.reads.map(read=>`masked,${read.row},${read.side},${read.mode},${read.code},${read.cost}`)].join('\n')+'\n';
}
export const ticket=(state)=>({source:state.seal?.id??null,seal:state.seal,active:state.receiver,history:state.history});
