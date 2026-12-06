// Offline exact computation of the fully adaptive work orders from the real Cedar b=2 prefix.
// The minimax engine is exact; this run is the authoritative source the browser can open on a phone.
import {writeFileSync} from 'node:fs';
import {act,mount} from '../src/amb/session.mjs';
import {compatible,gateId,jointRanges} from '../src/amb/model.mjs';
import {workTree} from '../src/amb/policy.mjs';

const id='AM-CEDA2001';
let state=mount('Cedar',2,id);
state=act(state,{type:'light'});
state=act(state,{type:'expose',gate:'2+ Quick'});
const list=compatible(state);

function summary(node){
  return {
    ticks:node.ticks,
    jointCandidates:node.size,
    worstRemaining:node.worst,
    nextGate:node.gate?gateId(node.gate):null,
    branches:node.branches.map(branch=>({
      actualCode:branch.code,
      survivors:branch.size,
      ticksLeft:branch.ticksLeft,
      worstIfTimeRunsOut:branch.worst,
      nextGate:branch.gate?gateId(branch.gate):null,
      ...(branch.branches?{continue:summary({...branch,ticks:branch.ticksLeft,branches:branch.branches})}:{}),
    })),
  };
}
for(const budget of [3,4]){
  const started=Date.now();
  const node=workTree(state,budget);
  const millis=Date.now()-started;
  const order={
    sourceArchive:'records/ambient-cedar-prefix.json',
    prefix:{total:state.total,reads:state.reads,jointCandidateCount:list.length,ranges:jointRanges(list)},
    budgetTicks:budget,
    worstRemaining:node.worst,
    computedMillis:millis,
    definition:'Worst value = maximum number of complete joint (8 cells, b) candidates that can remain when the time cap is reached, minimaxing over every actually possible code and every chosen continuation. Unshot gates are never counted as evidence.',
    workOrder:summary(node),
  };
  const file=`records/workorder-${budget}tick.json`;
  writeFileSync(new URL(`../${file}`,import.meta.url),JSON.stringify(order,null,2)+'\n');
  console.log(`wrote ${file} · budget ${budget} · worst ${node.worst} · ${millis} ms`);
}
