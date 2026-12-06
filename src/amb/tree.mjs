import {gateId} from './model.mjs';

// An offline exact work order is a fully adaptive tree keyed by actually observed codes.
// Navigating it needs no minimax recompute, so it runs instantly on an ordinary phone.
export function matchesPrefix(state,doc){
  if(!doc?.prefix||!Array.isArray(doc.prefix.reads))return false;
  if(state.total!==doc.prefix.total)return false;
  const prefixReads=doc.prefix.reads;
  if(state.reads.length<prefixReads.length)return false;
  return prefixReads.every((read,index)=>gateId(read)===gateId(state.reads[index])&&read.code===state.reads[index].code);
}
// Returns the node reached by following every real exposure taken after the prefix, or null
// when the current readings leave the tree (which cannot happen for genuine physical codes).
export function navigate(doc,state){
  if(!matchesPrefix(state,doc))return null;
  const extra=state.reads.slice(doc.prefix.reads.length);
  let node=doc.workOrder;
  for(const read of extra){
    const branch=node.branches?.find(item=>item.actualCode===read.code);
    if(!branch)return null;
    if(!branch.continue){
      // Terminal branch: normalize to the same node shape (ticks in place of ticksLeft).
      return {ticks:branch.ticksLeft,jointCandidates:branch.survivors,
        worstRemaining:branch.worstIfTimeRunsOut,nextGate:branch.nextGate,branches:[]};
    }
    node=branch.continue;
  }
  return node;
}
export function treeView(doc,state){
  const node=navigate(doc,state);
  if(!node)return {matches:false};
  return {
    matches:true,
    budgetTicks:doc.budgetTicks,
    ticks:node.ticks,
    jointCandidates:node.jointCandidates,
    worstRemaining:node.worstRemaining,
    nextGate:node.nextGate,
    branches:(node.branches??[]).map(branch=>({
      code:branch.actualCode,
      survivors:branch.survivors,
      ticksLeft:branch.ticksLeft,
      worstIfTimeRunsOut:branch.worstIfTimeRunsOut,
      nextGate:branch.nextGate,
    })),
  };
}
