import {ambGates,compatible,gateId,jointRanges} from './model.mjs';
import {advise,orders} from './policy.mjs';
import {act,mount,pack,reopen} from './session.mjs';
import {candidatesDocument,gateImage,jointImage,readingsCsv,ticketDocument,totalImage} from './evidence.mjs';
import {plates} from '../stock.mjs';
import {matchesPrefix,treeView} from './tree.mjs';

const id=name=>document.getElementById(name);
let state=mount('Cedar',2);
let orderResult=null;
let treeDoc=null;
try{
  const saved=sessionStorage.getItem('bucket-bench-ambient');
  if(saved)state=reopen(JSON.parse(saved));
}catch(error){id('message').textContent=error.message;}
const num=name=>id(name).valueAsNumber;
const fittedDark=()=>Number(id('dark-select').value);
const nextGate=()=>state.policy?advise(state,state.policy.left).gate:null;
function save(){sessionStorage.setItem('bucket-bench-ambient',JSON.stringify(pack(state)));}
function transition(command){
  try{
    state=act(state,command);
    if(['light','expose','adopt','dock','close','witness'].includes(command.type))orderResult=null;
    save();id('message').textContent='';render();
  }catch(error){id('message').textContent=error.message;}
}
function replace(next){state=next;orderResult=null;treeDoc=null;save();render();}
function download(data,name,type){
  const url=URL.createObjectURL(new Blob([data],{type}));
  const a=document.createElement('a');a.href=url;a.download=`${state.id}-${name}`;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function saveJson(data,name){download(JSON.stringify(data,null,2)+'\n',`${name}.json`,'application/json');}
function saveCanvas(name){
  const link=document.createElement('a');link.href=id(name).toDataURL();link.download=`${state.id}-${name}.png`;link.click();
}
for(const gate of ambGates){
  const button=document.createElement('button');
  button.textContent=gateId(gate);button.dataset.gate=gateId(gate);
  button.addEventListener('click',()=>transition({type:'expose',gate:gateId(gate)}));
  id('gates').append(button);
}
function render(){
  id('serial').textContent=`${state.id} · ${plates[state.plate].serial} · ${state.plate} · Ambient · fitted dark hidden (inference always starts from all b=0,1,2)`;
  id('current').textContent=state.total===null?'No full-light reading'
    :`${state.total} total · ${state.reads.length} Ambient readings · ${state.seal?'sealed':state.policy?`policy has ${state.policy.left} ticks left`:'open'}`;
  id('light').disabled=state.total!==null;
  id('seal').disabled=state.total===null||state.seal||compatible(state).length!==1;
  const upcoming=nextGate();
  for(const button of id('gates').querySelectorAll('button')){
    const read=state.reads.some(read=>gateId(read)===button.dataset.gate);
    button.dataset.read=read;
    button.dataset.next=Boolean(upcoming&&gateId(upcoming)===button.dataset.gate);
    button.disabled=Boolean(read||state.seal||state.policy&&(!upcoming||gateId(upcoming)!==button.dataset.gate));
  }
  id('expose').disabled=state.total===null||state.seal||Boolean(state.policy&&!upcoming);
  id('last-gate').textContent=state.reads.length
    ?`Last actual ${gateId(state.reads.at(-1))} · code ${state.reads.at(-1).code}`:'No Ambient exposure yet';
  id('policy').textContent=state.policy
    ?`Locked adaptive policy · guarantee ≤${state.policy.guarantee} joint candidates · ${state.policy.left} ticks remaining`:'';
  const list=state.total===null?[]:compatible(state);
  totalImage(id('old'),state.total);
  jointImage(id('cells'),list);
  gateImage(id('mask'),state.reads.at(-1));
  id('candidate-count').textContent=state.total===null?'No actual candidates yet'
    :`${list.length} complete joint (8 cells, b) candidates`;
  const ranges=jointRanges(list);
  id('dark-range').textContent=ranges.dark
    ?(ranges.dark.minimum===ranges.dark.maximum?`Dark b = ${ranges.dark.maximum} (evidenced)`
      :`Dark b range ${ranges.dark.minimum}–${ranges.dark.maximum}`):'';
  id('ranges').textContent=ranges.cells.length
    ?'Cell ranges: '+ranges.cells.map(r=>`#${r.i}:${r.minimum}–${r.maximum}`).join('  '):'';
  id('walsh').textContent=state.seal?`Sealed Walsh coefficients: ${state.seal.coefficients.join(', ')}`:'';
  id('expose').disabled=!upcoming||Boolean(state.seal);
  id('stations').querySelectorAll('button').forEach(button=>button.disabled=!state.seal);
  id('close').disabled=!state.receiver||state.receiver.closeRead;
  id('witness-r4').disabled=!state.receiver||!state.receiver.closeRead||state.receiver.readings.length>=1;
  id('witness-r3').disabled=!state.receiver||!state.receiver.closeRead||state.receiver.readings.length!==1;
  const r=state.receiver;
  id('station').textContent=r
    ?`${r.name} · ${r.serial} · source ${r.source} · ${r.closeRead?`own dark read b=${r.dark}`:'dark unread'} · ${r.verdict}`
    :(state.seal?'Dock a sealed joint plate at a new ruler.':'Seal a unique joint plate first.');
  id('witnesses').replaceChildren();
  for(const read of r?.readings??[]){
    const item=document.createElement('li');
    if(read.status==='Unread')item.textContent=`Covered mask · awaiting physical mask`;
    else item.textContent=`r${read.row} raw [${read.raw.join(', ')}] · dark ${read.dark} · corrected [${read.corrected.join(', ')}] · expected +${read.expected.positive}/−${read.expected.negative} · ${read.status}`;
    id('witnesses').append(item);
  }
  id('history').replaceChildren();
  for(const record of state.history){
    const item=document.createElement('li');
    const detail=document.createElement('details');
    const summary=document.createElement('summary');
    summary.textContent=`${record.name} · ${record.serial} · ${record.verdict}`;
    const text=document.createElement('p');
    text.textContent=`own dark b=${record.dark} · `+record.readings.map(read=>read.status==='Unread'
      ?'second mask covered: pending'
      :`r${read.row}: raw [${read.raw.join('/')}] corrected [${read.corrected.join('/')}] expected [${read.expected.positive}/${read.expected.negative}] ${read.status}`).join(' · ');
    detail.append(summary,text);item.append(detail);id('history').append(item);
  }
  id('orders').replaceChildren();
  for(const item of orderResult?.frontier??[]){
    const card=document.createElement('div');card.className='order';
    const title=document.createElement('div');
    title.textContent=`${item.ticks} ticks · worst ${item.worst} · first ${item.gate?gateId(item.gate):'none'}`;
    card.append(title);
    const info=document.createElement('div');
    info.textContent=item.outcomes.map(b=>`code ${b.code}: ≤${b.remaining}${b.next?` via ${gateId(b.next)}`:''}`).join(' · ');
    card.append(info);
    if(item.gate){
      const adopt=document.createElement('button');adopt.dataset.budget=item.ticks;adopt.textContent='Adopt';
      adopt.addEventListener('click',()=>transition({type:'adopt',ticks:item.ticks,maximum:orderResult.maximum,threshold:orderResult.threshold}));
      card.append(adopt);
    }
    id('orders').append(card);
  }
  renderTree();
}
function renderTree(){
  const note=id('tree-note'),branches=id('tree-branches'),expose=id('tree-expose');
  if(!treeDoc){note.textContent='No offline exact work order loaded.';branches.textContent='';expose.disabled=true;return;}
  const view=treeView(treeDoc,state);
  if(!view.matches){note.textContent='Loaded work order does not match the current real prefix.';branches.textContent='';expose.disabled=true;return;}
  note.textContent=`Exact ${view.budgetTicks}-tick order · ${view.ticks} ticks left · worst remaining ≤${view.worstRemaining} · next ${view.nextGate??'none'}`;
  branches.textContent=view.branches.length
    ?'Possible actual codes: '+view.branches.map(b=>`code ${b.code} → ${b.survivors} survive, worst ≤${b.worstIfTimeRunsOut}, then ${b.nextGate??'stop'}`).join('  ·  ')
    :'Time cap reached; unshot gates are not counted as evidence.';
  expose.disabled=state.seal||!view.nextGate;
}
id('new-cedar').onclick=()=>replace(mount('Cedar',fittedDark()));
id('new-linen').onclick=()=>replace(mount('Linen',fittedDark()));
id('light').onclick=()=>transition({type:'light'});
id('seal').onclick=()=>transition({type:'seal'});
id('save').onclick=()=>saveJson(pack(state),'ambient-record');
id('open').onchange=async event=>{
  const file=event.target.files[0];if(!file)return;
  try{replace(reopen(JSON.parse(await file.text())));}catch(error){id('message').textContent=error.message;}
  event.target.value='';
};
id('order').onclick=()=>{
  try{
    const maximum=num('budget'),threshold=num('threshold');
    orderResult={...orders(state,maximum,threshold),maximum,threshold};
    id('message').textContent=orderResult.frontier.length?'':`No order meets the limit. Best worst-case ${orderResult.best}.`;
    render();
  }catch(error){id('message').textContent=error.message;}
};
id('limits').onsubmit=event=>{
  event.preventDefault();
  try{
    const ticks=num('budget'),threshold=num('threshold');
    const plan=orders(state,ticks,threshold).frontier.find(item=>item.ticks===ticks);
    if(!plan)throw new Error('No order meets the selected worst-case limit.');
    transition({type:'adopt',ticks,maximum:ticks,threshold});
  }catch(error){id('message').textContent=error.message;}
};
id('expose').onclick=()=>{const gate=nextGate();if(gate)transition({type:'expose',gate:gateId(gate)});};
async function loadTree(uri){
  try{
    const doc=await (await fetch(uri)).json();
    if(!matchesPrefix(state,doc))throw new Error('That work order belongs to a different real prefix.');
    treeDoc=doc;id('message').textContent='';render();
  }catch(error){id('message').textContent=error.message;}
}
id('load-tree4').onclick=()=>loadTree('/records/workorder-4tick.json');
id('load-tree3').onclick=()=>loadTree('/records/workorder-3tick.json');
id('open-tree').onchange=async event=>{
  const file=event.target.files[0];if(!file)return;
  try{
    const doc=JSON.parse(await file.text());
    if(!matchesPrefix(state,doc))throw new Error('That work order belongs to a different real prefix.');
    treeDoc=doc;id('message').textContent='';render();
  }catch(error){id('message').textContent=error.message;}
  event.target.value='';
};
id('tree-expose').onclick=()=>{
  const view=treeDoc&&treeView(treeDoc,state);
  if(view?.matches&&view.nextGate)transition({type:'expose',gate:view.nextGate});
};
id('stations').onclick=event=>{if(event.target.dataset.station)transition({type:'dock',name:event.target.dataset.station});};
id('close').onclick=()=>transition({type:'close'});
id('witness-r4').onclick=()=>transition({type:'witness',row:4});
id('witness-r3').onclick=()=>transition({type:'witness',row:3});
for(const name of ['old','cells','mask'])id(`${name}-png`).onclick=()=>saveCanvas(name);
id('candidate-json').onclick=()=>saveJson(candidatesDocument(state),'ambient-candidates');
id('policy-json').onclick=()=>saveJson({source:state.id,reads:state.reads,current:state.policy,
  next:state.policy?advise(state,state.policy.left):null,orders:orderResult},'ambient-policy');
id('csv').onclick=()=>download(readingsCsv(state),'ambient-readings.csv','text/csv');
id('ticket').onclick=()=>saveJson(ticketDocument(state),'ruler-ticket');
render();
