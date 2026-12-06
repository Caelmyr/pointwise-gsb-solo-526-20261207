import {bucket} from '../stock.mjs';
import {walsh} from '../stock.mjs';

// Independent new bucket rulers. Their darks are physically fitted and hidden until each
// station performs its own full-close read; no ruler borrows the Ambient head or another station.
export const rulers=Object.freeze({
  Clear:{serial:'BX-201',xor:0,dark:2,templates:[4,3],covered:[false,false]},
  Shift:{serial:'BX-247',xor:1,dark:1,templates:[4,3],covered:[false,false]},
  // Cover carries the same two masks as Clear, but the second mask (r3) is physically occluded:
  // no local raw read exists for it until a real mask is supplied.
  Cover:{serial:'BX-293',xor:0,dark:2,templates:[4,3],covered:[false,true]},
});
export function localCells(seal,name){
  const ruler=rulers[name];
  const sourceIndices=seal.cells.map((_,i)=>i^ruler.xor);
  return {sourceIndices,cells:sourceIndices.map(i=>seal.cells[i])};
}
export function expectedPair(seal,row){
  return [bucket(seal.cells,row,1),bucket(seal.cells,row,-1)];
}
// Expected signed values for the sealed plate at mask row r.
export function signedExpected(seal,row){
  const [positive,negative]=expectedPair(seal,row);
  return {positive,negative,difference:positive-negative};
}
// A raw Fine reading is the local masked bucket plus this station's own (already observed) dark.
export function rawFine(cells,row,side,dark){return bucket(cells,row,side)+dark;}
export function correctedPair(readings,dark){
  return readings.map(pair=>pair.map(value=>value-dark));
}
// Each station's own full-close read: it observes its fitted dark directly and never borrows it.
export function closeRuler(name){
  const ruler=rulers[name];
  if(!ruler)throw new Error('Unknown ruler.');
  return {code:ruler.dark,ticks:1,kind:'close'};
}
// Head-independent verification of one scheduled mask. The seal may come from the original
// dark-free bench or an equivalent Ambient seal; only its unique cells and the station's own
// observed dark are used, never any source-head computed local reading.
export function verifyRuler(seal,name,row,index,observedDark){
  const ruler=rulers[name];
  if(!ruler)throw new Error('Unknown ruler.');
  const slot=ruler.templates.indexOf(row);
  if(slot<0)throw new Error('That mask row is not scheduled at this station.');
  if(observedDark!==ruler.dark)throw new Error('Use this station’s own full-close dark read.');
  if(ruler.covered[slot]){
    const {positive,negative}=signedExpected(seal,row);
    return {index,row,status:'Unread',
      note:'second mask physically covered · no local actual read · awaiting a real mask',
      expected:{positive,negative,difference:positive-negative}};
  }
  const {sourceIndices,cells}=localCells(seal,name);
  const raw=[rawFine(cells,row,1,observedDark),rawFine(cells,row,-1,observedDark)];
  const corrected=raw.map(value=>value-observedDark);
  const {positive,negative,difference}=signedExpected(seal,row);
  const status=corrected[0]===positive&&corrected[1]===negative?'Match':'Mismatch';
  return {index,row,xor:ruler.xor,sourceIndices,raw,
    rawNote:'local mask bucket plus this station dark',
    dark:observedDark,corrected,
    expected:{positive,negative,difference},
    difference:corrected[0]-corrected[1],status};
}
export {walsh};
