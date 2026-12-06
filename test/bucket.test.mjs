import {test} from 'node:test';
import assert from 'node:assert/strict';
import {caps,code,gates,gateId,plates,stations,walsh,bucket} from '../src/stock.mjs';
import {candidates,compatible,exactWalsh,ranges} from '../src/inverse.mjs';
import {advise,orders} from '../src/policy.mjs';
import {act,checksum,mount,pack,reopen} from '../src/archive.mjs';
import {verdict,witness} from '../src/receiver.mjs';
import {oldImage,readings,ticket} from '../src/evidence.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
const cmd=(s,type,fields={})=>act(s,{type,...fields});
const build=(plate,calls)=>calls.reduce((s,c)=>cmd(s,'expose',{gate:c}),cmd(mount(plate,'BB-1234ABCD'),'light'));
const allFine=['1+ Fine','2+ Fine','3+ Fine','4+ Fine','5+ Fine','6+ Fine','7+ Fine'];
const all=plate=>allFine.reduce((s,gate)=>cmd(s,'expose',{gate}),cmd(mount(plate,'BB-1234ABCD'),'light'));

test('stock: eight cells have physical upper limits',()=>{assert.deepEqual(caps,[3,3,3,3,3,2,3,2]);assert.equal(Object.values(plates).every(p=>p.cells.length===8),true);});
test('stock: full light is one actual integrated read',()=>{for(const plate of Object.values(plates))assert.equal(bucket(plate.cells,0,1),11);});
test('stock: Walsh signs are deterministic',()=>{assert.equal(walsh(1,0),1);assert.equal(walsh(1,1),-1);assert.equal(walsh(3,3),1);});
test('stock: gate codes retain quick saturation',()=>{assert.equal(code(plates.Cedar.cells,{row:2,side:1,mode:'Quick'}),2);assert.equal(code(plates.Cedar.cells,{row:3,side:1,mode:'Quick'}),4);});
test('stock: gate costs separate quick and fine',()=>{assert.equal(gates.find(g=>g.mode==='Quick').cost,1);assert.equal(gates.find(g=>g.mode==='Fine').cost,2);});

test('inverse: total eleven has the exact candidate count',()=>assert.equal(candidates(11).length,4836));
test('inverse: candidate ranges preserve all possible integer values',()=>{const shape=candidates(11);const r=ranges(shape);assert.deepEqual(r[0],{i:0,minimum:0,maximum:3});assert.deepEqual(r[5],{i:5,minimum:0,maximum:2});});
test('inverse: a saturated gate keeps every compatible flux at least eight',()=>{const state=build('Cedar',['3+ Quick']);assert.equal(state.reads[0].code,4);const shapes=compatible(state);assert.ok(shapes.some(shape=>bucket(shape,3,1)>=10));assert.ok(shapes.every(shape=>bucket(shape,3,1)>=8));});
test('inverse: fine Walsh reads are enough for a unique plate',()=>{const s=all('Cedar');assert.equal(compatible(s).length,1);assert.deepEqual(compatible(s)[0],plates.Cedar.cells);});
test('inverse: exact coefficients recover the original cells',()=>{const s=all('Cedar');const e=exactWalsh(s.total,s.reads);assert.deepEqual(e.cells,plates.Cedar.cells);});

test('policy: one quick read leaves the measured worst ambiguity',()=>{const s=cmd(mount('Cedar','BB-1234ABCD'),'light');assert.equal(advise(s,1).worst,1940);});
test('policy: adaptive four-read guarantee is 122',()=>{const s=cmd(mount('Cedar','BB-1234ABCD'),'light');assert.equal(advise(s,4).worst,122);});
test('policy: the next gate differs after a different actual second code',()=>{const next=plate=>{let state=cmd(mount(plate,'BB-1234ABCD'),'light');assert.equal(advise(state,3).gate.row,2);state=cmd(state,'adopt',{ticks:3,maximum:3,threshold:350});assert.throws(()=>cmd(state,'expose',{gate:'1+ Quick'}),/next gate/);for(let i=0;i<2;i++)state=cmd(state,'expose',{gate:gateId(advise(state,state.policy.left).gate)});return [state.reads.map(r=>r.code),advise(state,state.policy.left).gate.row]};assert.deepEqual(next('Cedar'),[[2,4],4]);assert.deepEqual(next('Linen'),[[2,2],6]);});
test('policy: three reads cannot claim the four-read guarantee',()=>{const s=cmd(mount('Cedar','BB-1234ABCD'),'light');assert.equal(advise(s,3).worst,309);assert.ok(advise(s,3).worst>122);});
test('policy: an unmeasured plate cannot be planned',()=>assert.throws(()=>advise(mount('Cedar','BB-1234ABCD'),4),/full light/));

test('archive: a full-light record reopens exactly',()=>{const s=cmd(mount('Cedar','BB-1234ABCD'),'light');assert.deepEqual(reopen(pack(s)),s);});
test('archive: a partial policy resumes from its current gate',()=>{let s=cmd(mount('Cedar','BB-1234ABCD'),'light');const first=advise(s,4).gate;s=cmd(s,'adopt',{ticks:4,maximum:4,threshold:130});s=cmd(s,'expose',{gate:gateId(first)});const restored=reopen(pack(s));assert.equal(restored.policy.left,3);assert.deepEqual(restored.reads,s.reads);});
test('archive: duplicate masks are rejected',()=>{let s=build('Cedar',['1+ Quick']);assert.throws(()=>cmd(s,'expose',{gate:'1+ Quick'}),/unavailable/);});
test('archive: a nonunique plate cannot seal',()=>assert.throws(()=>cmd(cmd(mount('Cedar','BB-1234ABCD'),'light'),'seal'),/uniquely/));
test('archive: changing the total breaks physical replay',()=>{const doc=pack(cmd(mount('Cedar','BB-1234ABCD'),'light'));doc.state.total=12;doc.checksum=checksum(JSON.stringify(doc.state));assert.throws(()=>reopen(doc),/replay/);});

test('receiver: Clear repeats the sealed plate at both templates',()=>{const s=cmd(all('Cedar'),'seal');const first=witness(s.seal,'Clear',0),second=witness(s.seal,'Clear',1);assert.equal(first.status,'Match');assert.equal(second.status,'Match');});
test('receiver: Shift changes the second physical mask',()=>{const s=cmd(all('Cedar'),'seal');const first=witness(s.seal,'Shift',0),second=witness(s.seal,'Shift',1);assert.equal(first.status,'Match');assert.equal(second.status,'Mismatch');});
test('receiver: Cover keeps the hidden mark unread',()=>{const s=cmd(all('Cedar'),'seal');const read=witness(s.seal,'Cover',1);assert.equal(read.status,'Unread');assert.equal(Object.hasOwn(read,'actual'),false);});
test('receiver: verdict requires two matching readings',()=>{const s=cmd(all('Cedar'),'seal');assert.equal(verdict([witness(s.seal,'Clear',0)]),'Pending');assert.equal(verdict([witness(s.seal,'Clear',0),witness(s.seal,'Clear',1)]),'Accepted');assert.equal(verdict([witness(s.seal,'Shift',0),witness(s.seal,'Shift',1)]),'Rejected');});
test('receiver: one receiver ticket is bound to one seal',()=>{const s=cmd(all('Cedar'),'seal');let d=cmd(s,'dock',{name:'Clear'});d=cmd(d,'witness');assert.equal(d.receiver.source,s.seal.id);assert.equal(d.receiver.readings.length,1);});

test('evidence: readings CSV contains actual codes only',()=>{const s=build('Cedar',['2+ Quick','3+ Quick']);assert.equal(readings(s),'type,row,side,mode,code,ticks\ntotal,0,1,Full,11,0\nmasked,2,1,Quick,2,1\nmasked,3,1,Quick,4,1\n');});
test('evidence: ticket names the sealed source',()=>{const s=cmd(all('Cedar'),'seal');const d=cmd(cmd(s,'dock',{name:'Clear'}),'witness');assert.equal(ticket(d).active.source,s.seal.id);});
test('evidence: history retains prior stations',()=>{let s=cmd(all('Cedar'),'seal');for(const name of ['Clear','Shift','Cover']){s=cmd(s,'dock',{name});s=cmd(s,'witness');s=cmd(s,'witness');}assert.deepEqual(s.history.map(x=>x.name),['Clear','Shift','Cover']);});
test('evidence: actual old drawing depends only on observed total',()=>{const render=plate=>{const output=[];const ctx=new Proxy({}, {get:(_,k)=>(...args)=>output.push([k,...args]),set:(_,k,v)=>{output.push([k,v]);return true;}});oldImage({width:440,height:170,getContext:()=>ctx},cmd(mount(plate,'BB-1234ABCD'),'light').total);return output;};assert.deepEqual(render('Cedar'),render('Linen'));assert.notDeepEqual(exactWalsh(11,all('Cedar').reads).cells,exactWalsh(11,all('Linen').reads).cells);});
test('evidence: unknown source has no native mask reading',()=>{const s=mount('Cedar','BB-1234ABCD');assert.equal(readings(s),'type,row,side,mode,code,ticks\n');});
