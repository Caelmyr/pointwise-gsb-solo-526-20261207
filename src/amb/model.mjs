import {bucket, caps, plates, walsh} from '../stock.mjs';
import {candidates} from '../inverse.mjs';

// The Ambient head may be fitted with one of three fixed, initially hidden integer darks.
export const darks=Object.freeze([0,1,2]);
export const darkGate=Object.freeze({kind:'dark',cost:1});
function maskGate(row,side,mode){return {kind:'mask',row,side,mode,cost:mode==='Quick'?1:2};}
// One full-close dark gate plus, for every Walsh row r=1..7, +/- Quick (1 tick) and +/- Fine (2 ticks).
export const ambGates=Object.freeze([
  darkGate,
  ...[1,2,3,4,5,6,7].flatMap(row=>[
    maskGate(row,1,'Quick'),maskGate(row,-1,'Quick'),
    maskGate(row,1,'Fine'),maskGate(row,-1,'Fine'),
  ]),
]);
export function gateId(gate){
  if(gate.kind==='dark')return '0# Dark';
  return `${gate.row}${gate.side===1?'+':'−'} ${gate.mode}`;
}
export function findGate(id){return ambGates.find(g=>gateId(g)===id)??null;}
// Physical Ambient observation. Quick code 4 means the bucket flux is AT LEAST 8-b, never equality.
export function ambCode(cells,dark,gate){
  if(gate.kind==='dark')return dark;
  const flux=bucket(cells,gate.row,gate.side)+dark;
  return gate.mode==='Quick'?Math.min(4,Math.floor(flux/2)):flux;
}
// Every complete joint hypothesis is eight integer cells summing to the true full-light total
// together with one possible dark. The plate name and the fitted dark never enter inference.
export function jointCandidates(total=11){
  const result=[];
  for(const cells of candidates(total))for(const dark of darks)result.push({cells,dark});
  return result;
}
export function compatible(state){
  if(state.total===null)return [];
  return jointCandidates(state.total).filter(
    hypothesis=>state.reads.every(read=>ambCode(hypothesis.cells,hypothesis.dark,read)===read.code),
  );
}
export function jointRanges(list){
  if(!list.length)return {cells:[],dark:null};
  const cells=caps.map((_,i)=>{
    let minimum=Infinity,maximum=-Infinity;
    for(const item of list){minimum=Math.min(minimum,item.cells[i]);maximum=Math.max(maximum,item.cells[i]);}
    return {i,minimum,maximum};
  });
  let darkMin=Infinity,darkMax=-Infinity;
  for(const item of list){darkMin=Math.min(darkMin,item.dark);darkMax=Math.max(darkMax,item.dark);}
  return {cells,dark:{minimum:darkMin,maximum:darkMax}};
}
export {bucket,caps,plates,walsh};
