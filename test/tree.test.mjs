import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {act,mount,reopen} from '../src/amb/session.mjs';
import {gateId} from '../src/amb/model.mjs';
import {matchesPrefix,navigate,treeView} from '../src/amb/tree.mjs';

const S='AM-1234ABCD';
function prefix(){
  let state=mount('Cedar',2,S);
  state=act(state,{type:'light'});
  state=act(state,{type:'expose',gate:'2+ Quick'});
  return state;
}
const order4=JSON.parse(readFileSync(new URL('../records/workorder-4tick.json',import.meta.url)));
const order3=JSON.parse(readFileSync(new URL('../records/workorder-3tick.json',import.meta.url)));

test('tree: offline order matches the real prefix and names the first adaptive gate',()=>{
  const state=prefix();
  assert.equal(matchesPrefix(state,order4),true);
  const view=treeView(order4,state);
  assert.equal(view.matches,true);
  assert.equal(view.nextGate,'1− Quick');
  assert.equal(view.worstRemaining,130);
  assert.deepEqual(view.branches.map(b=>b.code),[0,1,2,3,4]);
});
test('tree: following the real physical codes walks to the executed branch without recompute',()=>{
  let state=prefix();
  // Real Cedar b=2 walk: 1- Quick=4 -> 4- Quick=4 -> 3+ Quick=4 -> 6+ Quick=3.
  const path=['1− Quick','4− Quick','3+ Quick','6+ Quick'];
  for(const gate of path){
    const before=treeView(order4,state);
    assert.equal(before.nextGate,gate);
    state=act(state,{type:'expose',gate});
  }
  const node=navigate(order4,state);
  assert.equal(node.ticks,0);
  assert.equal(treeView(order4,state).nextGate,null);
});
test('tree: a different prefix does not match, so a foreign order cannot steer the bench',()=>{
  // A genuinely different physical prefix: another plate/dark exposed through a different gate.
  let other=mount('Linen',2,S);
  other=act(other,{type:'light'});
  other=act(other,{type:'expose',gate:'1+ Quick'});
  assert.equal(matchesPrefix(other,order4),false);
  assert.equal(treeView(order4,other).matches,false);
});
test('tree: identical observations stay name-independent (Cedar b2 and Linen b1 share code 3)',()=>{
  let linen=mount('Linen',1,S);
  linen=act(linen,{type:'light'});
  linen=act(linen,{type:'expose',gate:'2+ Quick'});
  assert.equal(linen.reads[0].code,3);
  // Same gate and code, so the evidence-only matcher treats it as the same information state.
  assert.equal(matchesPrefix(linen,order4),true);
});
test('tree: the resume archive reopens on a fresh machine and continues along the same order',()=>{
  const resume=JSON.parse(readFileSync(new URL('../records/strategy-4tick-resume.json',import.meta.url)));
  const state=reopen(resume);
  const view=treeView(order4,state);
  assert.equal(view.matches,true);
  // One new gate already exposed; the order must point at the next real continuation (4− Quick).
  assert.equal(view.nextGate,'4− Quick');
  assert.equal(state.reads.length,2);
});
test('tree: three-tick order guarantees 379, confirming the 130 limit is unreachable in three',()=>{
  const view=treeView(order3,prefix());
  assert.equal(view.worstRemaining,379);
  assert.ok(view.worstRemaining>130);
});
