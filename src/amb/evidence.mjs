import {compatible,gateId,jointRanges,walsh} from './model.mjs';

function base(canvas,text){
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#f9f5e9';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#1d2936';ctx.font='15px monospace';ctx.fillText(text,14,21);
  return ctx;
}
export function totalImage(canvas,total){
  const ctx=base(canvas,'Ambient full-light table · independent, no dark');
  if(total===null)return;
  const gray=245-Math.min(205,total*10);
  ctx.fillStyle=`rgb(${gray},${gray},${gray})`;ctx.fillRect(16,34,canvas.width-32,canvas.height-51);
  ctx.fillStyle='#fff9ec';ctx.fillText(`Total ${total}`,26,62);
}
export function jointImage(canvas,list){
  const ctx=base(canvas,'Joint (cells,b) candidates · per-cell ranges');
  const ranges=jointRanges(list);
  for(const {i,minimum,maximum} of ranges.cells){
    const x=14+(i%4)*85;const y=36+(i>>2)*54;
    ctx.fillStyle=minimum===maximum?['#f6efe0','#b8d4c6','#6fa297','#356560'][minimum]:'#e5c988';
    ctx.fillRect(x,y,78,48);
    ctx.fillStyle=minimum===maximum&&minimum>=2?'#ffffff':'#1d2936';
    ctx.fillText(minimum===maximum?String(minimum):`${minimum}–${maximum}`,x+15,y+27);
  }
  if(ranges.dark){
    const d=ranges.dark;
    ctx.fillStyle='#25364b';ctx.fillRect(358,150,68,22);ctx.fillStyle='#fff9ec';
    ctx.fillText(d.minimum===d.maximum?`dark b=${d.minimum}`:`dark ${d.minimum}–${d.maximum}`,363,166);
  }
}
export function gateImage(canvas,gate){
  const ctx=base(canvas,gate?`Last physical gate · ${gateId(gate)} · code ${gate.code}`:'Last physical gate');
  if(!gate||gate.kind==='dark'){
    if(gate)ctx.fillText('Full close: dark b observed directly',20,52);
    return;
  }
  for(let i=0;i<8;i++){
    ctx.fillStyle=walsh(gate.row,i)===gate.side?'#e6a57b':'#25364b';
    ctx.fillRect(14+(i%4)*85,36+(i>>2)*39,78,33);
  }
}
export function readingsCsv(state){
  const lines=['type,row,side,mode,code,ticks'];
  if(state.total!==null)lines.push(`total,0,1,Full,${state.total},0`);
  for(const read of state.reads){
    if(read.kind==='dark')lines.push(`dark,0,0,Close,${read.code},1`);
    else lines.push(`masked,${read.row},${read.side},${read.mode},${read.code},${read.cost}`);
  }
  return lines.join('\n')+'\n';
}
export function candidatesDocument(state){
  const list=state.total===null?[]:compatible(state);
  return {source:state.id,head:state.head,total:state.total,reads:state.reads,
    candidates:list,ranges:jointRanges(list),seal:state.seal};
}
export function ticketDocument(state){
  return {source:state.seal?.id??null,seal:state.seal,active:state.receiver,history:state.history};
}
