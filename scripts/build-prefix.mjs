// Builds the real Ambient Cedar (fitted dark b=2) prefix archive:
// an accurate full-light table read of 11 followed by one actual row-2 positive Quick exposure.
import {writeFileSync} from 'node:fs';
import {act,mount,pack} from '../src/amb/session.mjs';
import {compatible,jointRanges} from '../src/amb/model.mjs';
import {advise} from '../src/amb/policy.mjs';

const id='AM-CEDA2001';
let state=mount('Cedar',2,id);
state=act(state,{type:'light'});
state=act(state,{type:'expose',gate:'2+ Quick'});
const list=compatible(state);
const document={
  ...pack(state),
  summary:{
    head:'Ambient',plate:'Cedar',fittedDarkHidden:state.fittedDark,
    fullLightTotal:state.total,
    exposures:state.reads.map(r=>({gate:`${r.row}${r.side===1?'+':'−'} ${r.mode}`,code:r.code,ticks:r.cost})),
    jointCandidateCount:list.length,
    ranges:jointRanges(list),
    note:'Quick code 3 is an actual masked reading; the full-light table 11 is independent and dark-free.',
  },
};
writeFileSync(new URL('../records/ambient-cedar-prefix.json',import.meta.url),JSON.stringify(document,null,2)+'\n');
console.log('wrote records/ambient-cedar-prefix.json');
console.log('total',state.total,'reads',JSON.stringify(state.reads.map(r=>r.code)),'candidates',list.length);
for(const ticks of [3,4]){
  const plan=advise(state,ticks);
  console.log(`ticks ${ticks}: worst ${plan.worst} first ${plan.gate?plan.gate.row+(plan.gate.side===1?'+':'−')+' '+plan.gate.mode:'none'}`);
}
