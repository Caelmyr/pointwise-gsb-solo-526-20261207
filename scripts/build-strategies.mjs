// Runs the genuinely adaptive 3-tick and 4-tick orders from the real Cedar b=2 prefix.
// Every new exposure is an actual reading for fitted dark b=2; the next gate always comes from
// the exact minimax policy for the codes observed so far (no hidden cells choose the gate).
import {writeFileSync} from 'node:fs';
import {act,mount,pack} from '../src/amb/session.mjs';
import {compatible,gateId,jointRanges} from '../src/amb/model.mjs';
import {advise} from '../src/amb/policy.mjs';

const id='AM-CEDA2001';
function prefix(){
  let state=mount('Cedar',2,id);
  state=act(state,{type:'light'});
  state=act(state,{type:'expose',gate:'2+ Quick'});
  return state;
}
function run(budget,stopAfterNew=null){
  let state=prefix();
  const trace=[];
  let spent=0,newGates=0;
  while(spent<budget){
    const plan=advise(state,budget-spent);
    if(!plan.gate)break;
    const before=compatible(state).length;
    const gate=plan.gate;
    state=act(state,{type:'expose',gate:gateId(gate)});
    spent+=gate.cost;newGates+=1;
    const code=state.reads.at(-1).code;
    const after=compatible(state);
    trace.push({step:newGates,gate:gateId(gate),ticks:gate.cost,actualCode:code,
      candidatesBefore:before,candidatesAfter:after.length,
      policyWorstForThisCode:plan.outcomes.find(o=>o.code===code)?.remaining});
    if(stopAfterNew&&newGates===stopAfterNew)break;
  }
  return {state,trace,spent};
}
function archive(state,trace,budget,kind){
  const list=compatible(state);
  return {
    ...pack(state),
    walk:{budgetTicks:budget,kind,ticksUsed:state.reads.slice(1).reduce((sum,r)=>sum+r.cost,0),
      trace,jointCandidateCount:list.length,ranges:jointRanges(list)},
  };
}
const three=run(3);
writeFileSync(new URL('../records/strategy-3tick.json',import.meta.url),JSON.stringify(archive(three.state,three.trace,3,'full 3-tick adaptive walk'),null,2)+'\n');
console.log('3-tick worst plan',advise(prefix(),3).worst,'walk candidates',compatible(three.state).length);

const four=run(4);
writeFileSync(new URL('../records/strategy-4tick.json',import.meta.url),JSON.stringify(archive(four.state,four.trace,4,'full 4-tick adaptive walk'),null,2)+'\n');

const partial=run(4,1);
const resumeDoc={
  ...archive(partial.state,partial.trace,4,'resume after first new gate · open on an independent phone'),
  resume:{remainingTicks:4-partial.spent,threshold:130,
    instruction:'Open this ordinary JSON in ambient.html on any phone; continue exposing the advised gates.'},
};
writeFileSync(new URL('../records/strategy-4tick-resume.json',import.meta.url),JSON.stringify(resumeDoc,null,2)+'\n');
for(const [name,result] of Object.entries({'3tick':three,'4tick':four,'4tick-resume':partial})){
  console.log(name,result.trace.map(t=>`${t.gate}=${t.actualCode}`).join(' -> '),
    '| final candidates',compatible(result.state).length,'| ticks',result.spent);
}
