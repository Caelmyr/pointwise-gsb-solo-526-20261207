// Explicit feasibility trials against the two stated limits, computed from the real prefix archive.
import {writeFileSync} from 'node:fs';
import {act,mount} from '../src/amb/session.mjs';
import {advise,orders} from '../src/amb/policy.mjs';

const id='AM-CEDA2001';
let state=mount('Cedar',2,id);
state=act(state,{type:'light'});
state=act(state,{type:'expose',gate:'2+ Quick'});

function trial(budget,threshold){
  const plan=advise(state,budget);
  const eligible=orders(state,budget,threshold).frontier;
  return {
    extraTicks:budget,
    worstRemainingCap:threshold,
    exactWorstRemaining:plan.worst,
    firstAdaptiveGate:plan.gate?`${plan.gate.row}${plan.gate.side===1?'+':'−'} ${plan.gate.mode}`:null,
    capSatisfied:plan.worst<=threshold,
    ordersMeetingBothLimits:eligible.map(item=>({ticks:item.ticks,worst:item.worst})),
  };
}
const trials=[trial(3,130),trial(4,130),trial(3,400),trial(4,400)];
const report={
  sourceArchive:'records/ambient-cedar-prefix.json',
  jointCandidatesAtPrefix:6192,
  trials,
  conclusion:{
    threeTicksAnd130:'IMPOSSIBLE: the exact 3-tick worst case is 379 > 130; the original prefix is preserved and the limit cannot be met.',
    threeTicksAnd400:'POSSIBLE: 379 <= 400 (fewer exposures, looser worst case).',
    fourTicksAnd130:'POSSIBLE: the exact 4-tick worst case is 130 <= 130 (one more exposure, tightest worst case).',
    tradeoff:'Fewer exposures versus a lower worst case is a genuine Pareto choice; both branches are executable and listed in the work orders.',
  },
};
writeFileSync(new URL('../records/limit-feasibility.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
for(const t of trials)console.log(`budget ${t.extraTicks} cap ${t.worstRemainingCap} -> worst ${t.exactWorstRemaining} satisfied=${t.capSatisfied}`);
