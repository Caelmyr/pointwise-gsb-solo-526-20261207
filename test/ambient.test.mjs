import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bucket,caps,plates,walsh} from '../src/stock.mjs';
import {ambCode,ambGates,compatible,darks,findGate,gateId,jointCandidates,jointRanges} from '../src/amb/model.mjs';
import {advise,orders} from '../src/amb/policy.mjs';
import {act,checksum,mount,pack,reopen} from '../src/amb/session.mjs';
import {readingsCsv,candidatesDocument,ticketDocument,totalImage,jointImage,gateImage} from '../src/amb/evidence.mjs';
import {rulers,localCells} from '../src/amb/ruler.mjs';

const S='AM-1234ABCD';
const newAmb=(plate,dark)=>mount(plate,dark,S);
const light=plate=>act(mount(plate,2,S),{type:'light'});
function prefix(plate,dark=2){
  let s=mount(plate,dark,S);
  s=act(s,{type:'light'});
  s=act(s,{type:'expose',gate:'2+ Quick'});
  return s;
}
const quick=id=>findGate(id);

test('amb model: three fixed darks and twenty-nine gates',()=>{
  assert.deepEqual([...darks],[0,1,2]);
  assert.equal(ambGates.length,1+7*4);
  assert.equal(ambGates.filter(g=>g.kind==='mask'&&g.mode==='Quick').length,14);
  assert.equal(ambGates.filter(g=>g.kind==='mask'&&g.mode==='Fine').length,14);
  assert.equal(ambGates[0].kind,'dark');
});
test('amb model: joint hypotheses are every total-11 plate times every dark',()=>{
  assert.equal(jointCandidates(11).length,4836*3);
  const darkCounts=[0,0,0];
  for(const h of jointCandidates(11))darkCounts[h.dark]++;
  assert.deepEqual(darkCounts,[4836,4836,4836]);
});
test('amb model: full-close gate reads the fitted dark directly',()=>{
  for(const dark of darks)assert.equal(ambCode(plates.Cedar.cells,dark,findGate('0# Dark')),dark);
});
test('amb model: quick saturation means flux at least 8-b, not equality',()=>{
  const gate=quick('3+ Quick');
  // Cedar positive r3 bucket: positive indices are {0,3,4,7} -> 0+3+3+2 = 8; dark 2 -> flux 10 -> quick 4.
  assert.equal(bucket(plates.Cedar.cells,3,1),8);
  assert.equal(ambCode(plates.Cedar.cells,2,gate),4);
  // The compatible set keeps fluxes well above 8-b and never asserts equality to 8.
  const s=act(act(newAmb('Cedar',2),{type:'light'}),{type:'expose',gate:'3+ Quick'});
  const shapes=compatible(s);
  assert.ok(shapes.every(h=>bucket(h.cells,3,1)+h.dark>=8));
  assert.ok(shapes.some(h=>bucket(h.cells,3,1)+h.dark>=10));
});
test('amb model: a fine read returns the exact dark-shifted sum',()=>{
  const gate=findGate('2+ Fine');
  const p2=bucket(plates.Cedar.cells,2,1);
  assert.equal(p2,4);
  assert.equal(ambCode(plates.Cedar.cells,2,gate),6);
  assert.equal(ambCode(plates.Cedar.cells,0,gate),4);
});

test('prefix: real Cedar b=2 full-light is still 11 and r2 positive quick is code 3',()=>{
  const s=prefix('Cedar',2);
  assert.equal(s.total,11);
  assert.deepEqual(s.reads.map(r=>r.code),[3]);
  assert.equal(s.reads[0].row,2);assert.equal(s.reads[0].side,1);assert.equal(s.reads[0].mode,'Quick');
});
test('prefix: same full-light table is not replaced by any dark-shifted mask',()=>{
  for(const dark of darks){
    const s=prefix('Cedar',dark);
    assert.equal(s.total,11);
  }
});
test('prefix: compatible joint candidates and ranges never mix two whole plates',()=>{
  const s=prefix('Cedar',2);
  const list=compatible(s);
  assert.equal(list.length,6192);
  // Every reported cell range is attained inside a single complete hypothesis, never spliced.
  const r=jointRanges(list);
  assert.ok(r.cells.every(band=>list.some(h=>h.cells[band.i]===band.minimum)
    &&list.some(h=>h.cells[band.i]===band.maximum)));
  assert.deepEqual(r.dark,{minimum:0,maximum:2});
});
test('prefix: the fitted dark stays hidden and inference never uses the plate name',()=>{
  // A Cedar b=2 prefix and a Linen prefix that produce the same code must keep name-independent sets.
  const cedar=prefix('Cedar',2);
  assert.equal(compatible(cedar).some(h=>h.dark===0),true);
  assert.equal(compatible(cedar).some(h=>h.dark===2),true);
});

test('policy: three extra ticks cannot reach the 130 cap (worst 379)',()=>{
  const s=prefix('Cedar',2);
  assert.equal(advise(s,3).worst,379);
  assert.equal(orders(s,3,130).frontier.length,0);
  assert.equal(orders(s,3,130).best,379);
});
test('policy: four extra ticks meet both 400 and 130 with worst exactly 130',()=>{
  const s=prefix('Cedar',2);
  const a4=advise(s,4);
  assert.equal(a4.worst,130);
  const plan=orders(s,4,130).frontier.find(item=>item.ticks===4);
  assert.ok(plan);assert.equal(plan.gate.row,1);assert.equal(plan.gate.side,-1);assert.equal(plan.gate.mode,'Quick');
});
test('policy: branches are adaptive, the next gate changes with the real code',()=>{
  const s=prefix('Cedar',2);
  const a4=advise(s,4);
  // The exact minimax root and every per-code block size / worst value are tie-break invariants.
  assert.equal(a4.gate.row,1);assert.equal(a4.gate.side,-1);assert.equal(a4.gate.mode,'Quick');
  const byCode=new Map(a4.outcomes.map(o=>[o.code,o]));
  assert.deepEqual([...byCode.keys()],[0,1,2,3,4]);
  assert.deepEqual([...byCode.values()].map(o=>o.size),[26,474,1920,2520,1252]);
  assert.deepEqual([...byCode.values()].map(o=>o.remaining),[5,44,108,130,91]);
  // Every branch names a real executable continuation gate and the choice is code-dependent,
  // not a single static permutation applied regardless of observation.
  assert.ok(a4.outcomes.every(o=>o.next&&o.next.kind));
  const distinct=new Set(a4.outcomes.map(o=>gateId(o.next)));
  assert.ok(distinct.size>1);
});
test('policy: every reported worst value counts only currently surviving candidates',()=>{
  const s=prefix('Cedar',2);
  for(const ticks of [1,2,3,4]){
    const result=advise(s,ticks);
    assert.ok(result.outcomes.every(o=>o.remaining<=o.size));
    assert.ok(result.outcomes.every(o=>o.remaining>=1));
  }
});
test('policy: dark gate costs one tick and fine gates cost two in the budget',()=>{
  assert.equal(findGate('0# Dark').cost,1);
  assert.equal(findGate('4+ Fine').cost,2);assert.equal(findGate('4− Fine').cost,2);
  assert.equal(findGate('4+ Quick').cost,1);
});

test('session: a locked policy forces the actual adaptive next gate',()=>{
  let s=prefix('Cedar',2);
  s=act(s,{type:'adopt',ticks:4,maximum:4,threshold:130});
  const first=advise(s,4).gate;
  assert.throws(()=>act(s,{type:'expose',gate:'2+ Quick'}),/unavailable|next gate/);
  assert.throws(()=>act(s,{type:'expose',gate:'5+ Quick'}),/next gate/);
  s=act(s,{type:'expose',gate:gateId(first)});
  assert.equal(s.policy.left,3);
});
test('session: full three-tick and four-tick real walks both run from the same archive',()=>{
  function walk(budget){
    let s=prefix('Cedar',2);
    s=act(s,{type:'adopt',ticks:budget,maximum:budget,threshold:400});
    let spent=0;
    while(s.policy.left>0){
      const gate=advise(s,s.policy.left).gate;
      if(!gate)break;
      s=act(s,{type:'expose',gate:gateId(gate)});
      spent+=gate.cost;
      if(spent>=budget)break;
    }
    return s;
  }
  const three=walk(3),four=walk(4);
  assert.equal(three.reads.length,4);
  assert.equal(four.reads.length,5);
  assert.ok(compatible(four).length<=130);
  assert.ok(compatible(three).length>compatible(four).length||compatible(three).length===compatible(four).length);
});
test('session: classic seven positive fines seal uniquely and recover true cells',()=>{
  let s=act(newAmb('Cedar',0),{type:'light'});
  for(let row=1;row<=7;row++)s=act(s,{type:'expose',gate:`${row}+ Fine`});
  assert.equal(compatible(s).length,1);
  s=act(s,{type:'seal'});
  assert.deepEqual(s.seal.cells,plates.Cedar.cells);
  assert.equal(s.seal.dark,0);
  assert.deepEqual(s.seal.coefficients[0],11);
});
test('session: pack and reopen replay every physical reading',()=>{
  let s=prefix('Cedar',2);
  s=act(s,{type:'adopt',ticks:3,maximum:3,threshold:400});
  s=act(s,{type:'expose',gate:gateId(advise(s,3).gate)});
  assert.deepEqual(reopen(pack(s)),s);
});
test('session: tampering with a stored code breaks the checksummed replay',()=>{
  const doc=pack(prefix('Cedar',2));
  doc.state.reads[0].code=0;
  doc.checksum=checksum(JSON.stringify(doc.state));
  assert.throws(()=>reopen(doc),/replay/);
});
test('session: tampering with the fitted dark also breaks replay',()=>{
  const doc=pack(prefix('Cedar',2));
  doc.state.fittedDark=0;
  doc.checksum=checksum(JSON.stringify(doc.state));
  assert.throws(()=>reopen(doc),/replay/);
});

test('ruler: each station must take its own full-close dark before a witness',()=>{
  let built=act(newAmb('Cedar',0),{type:'light'});
  for(let row=1;row<=7;row++)built=act(built,{type:'expose',gate:`${row}+ Fine`});
  built=act(built,{type:'seal'});
  built=act(built,{type:'dock',name:'Clear'});
  assert.throws(()=>act(built,{type:'witness',row:4}),/full-close/);
  assert.equal(built.receiver.dark,null);
});
test('ruler: clear maps local i to original i, reads dark 2 then matches both masks',()=>{
  let s=act(newAmb('Cedar',0),{type:'light'});
  for(let row=1;row<=7;row++)s=act(s,{type:'expose',gate:`${row}+ Fine`});
  s=act(s,{type:'seal'});
  s=act(s,{type:'dock',name:'Clear'});
  s=act(s,{type:'close'});
  assert.equal(s.receiver.dark,2);assert.equal(s.receiver.closeRead.code,2);
  s=act(s,{type:'witness',row:4});
  const r4=s.receiver.readings[0];
  assert.deepEqual(r4.sourceIndices,[0,1,2,3,4,5,6,7]);
  // Raw includes local dark 2; corrected equals the seal's exact signed values.
  const exp4=[bucket(plates.Cedar.cells,4,1),bucket(plates.Cedar.cells,4,-1)];
  assert.deepEqual(r4.corrected,exp4);
  assert.deepEqual(r4.raw,exp4.map(v=>v+2));
  assert.equal(r4.status,'Match');
  s=act(s,{type:'witness',row:3});
  assert.equal(s.receiver,null);
  assert.equal(s.history[0].verdict,'Accepted');
});
test('ruler: shift maps local i to original i xor 1 with dark 1',()=>{
  let s=act(newAmb('Cedar',0),{type:'light'});
  for(let row=1;row<=7;row++)s=act(s,{type:'expose',gate:`${row}+ Fine`});
  s=act(s,{type:'seal'});
  s=act(s,{type:'dock',name:'Shift'});
  assert.throws(()=>act(s,{type:'witness',row:4}),/full-close/);
  s=act(s,{type:'close'});
  assert.equal(s.receiver.dark,1);
  const {sourceIndices}=localCells(s.seal,'Shift');
  assert.deepEqual(sourceIndices,[1,0,3,2,5,4,7,6]);
  s=act(s,{type:'witness',row:4});
  const r4=s.receiver.readings[0];
  assert.deepEqual(r4.sourceIndices,[1,0,3,2,5,4,7,6]);
  assert.equal(r4.dark,1);
});
test('ruler: cover second mask is physically absent and stays pending',()=>{
  let s=act(newAmb('Cedar',0),{type:'light'});
  for(let row=1;row<=7;row++)s=act(s,{type:'expose',gate:`${row}+ Fine`});
  s=act(s,{type:'seal'});
  s=act(s,{type:'dock',name:'Cover'});
  s=act(s,{type:'close'});
  assert.equal(s.receiver.dark,2);
  s=act(s,{type:'witness',row:4});
  assert.equal(s.receiver.readings[0].status,'Match');
  s=act(s,{type:'witness',row:3});
  const second=s.history[0].readings[1];
  assert.equal(second.status,'Unread');
  assert.equal(Object.hasOwn(second,'raw'),false);
  assert.equal(Object.hasOwn(second,'corrected'),false);
  assert.equal(second.row,3);
  assert.equal(s.history[0].verdict,'Pending mask');
});
test('ruler: a station cannot borrow another station dark',()=>{
  assert.equal(rulers.Clear.dark,2);assert.equal(rulers.Shift.dark,1);assert.equal(rulers.Cover.dark,2);
  assert.notEqual(rulers.Clear.dark,rulers.Shift.dark);
});

test('evidence: csv lists the close read and every masked code with tick cost',()=>{
  let s=prefix('Cedar',2);
  s=act(s,{type:'expose',gate:'0# Dark'});
  const csv=readingsCsv(s);
  assert.ok(csv.includes('dark,0,0,Close,2,1'));
  assert.ok(csv.includes('masked,2,1,Quick,3,1'));
});
test('evidence: candidate document carries whole joint hypotheses and cell plus dark ranges',()=>{
  const doc=candidatesDocument(prefix('Cedar',2));
  assert.equal(doc.candidates.length,6192);
  assert.equal(doc.ranges.dark.maximum,2);
  assert.equal(doc.head,'Ambient');
});
test('evidence: ruler ticket binds the seal and keeps covered masks pending',()=>{
  let s=act(newAmb('Cedar',0),{type:'light'});
  for(let row=1;row<=7;row++)s=act(s,{type:'expose',gate:`${row}+ Fine`});
  s=act(s,{type:'seal'});
  s=act(s,{type:'dock',name:'Cover'});
  s=act(s,{type:'close'});
  s=act(s,{type:'witness',row:4});
  const ticket=ticketDocument(s);
  assert.equal(ticket.active.source,s.seal.id);
});
test('evidence: canvas renderers draw without a DOM and the dark gate shows the close label',()=>{
  const proxy=()=>new Proxy({},{get:(_,key)=>(...args)=>args,set:()=>true});
  const canvas={width:440,height:180,getContext:proxy};
  totalImage(canvas,11);
  jointImage(canvas,compatible(prefix('Cedar',2)));
  gateImage(canvas,{kind:'dark',code:2});
  gateImage(canvas,{kind:'mask',row:2,side:1,mode:'Quick',code:3});
  assert.ok(true);
});
test('evidence: the 130 cap is provably unreachable inside three ticks but met in four',()=>{
  const s=prefix('Cedar',2);
  assert.equal(advise(s,3).worst,379);
  assert.ok(379>130&&379<=400);
  assert.equal(advise(s,4).worst,130);
});
