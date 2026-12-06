import {ambCode,ambGates,compatible,gateId} from './model.mjs';

function count(mask){
  let n=0;
  while(mask){mask&=mask-1n;n++;}
  return n;
}
const cache=new Map();
// Exact minimax over actual possible outputs. Future unshot gates are never counted as evidence:
// the worst value is the largest joint-candidate block that can still remain when the cap is hit.
// Gates are tried cheapest and most balanced first so a strong incumbent prunes later gates.
function solver(shapes){
  const n=shapes.length;
  // Precompute, once per gate, its outcome blocks as bit masks over the candidate index space.
  const projections=ambGates.map(gate=>{
    const buckets=new Map();
    shapes.forEach((hypothesis,index)=>{
      const code=gate.kind==='dark'?hypothesis.dark:ambCode(hypothesis.cells,hypothesis.dark,gate);
      buckets.set(code,(buckets.get(code)??0n)|(1n<<BigInt(index)));
    });
    const blocks=[...buckets].map(([code,mask])=>({code,mask}))
      .sort((left,right)=>count(right.mask)-count(left.mask)||left.code-right.code);
    const balance=count(blocks[0].mask);
    return {gate,blocks,balance};
  }).sort((left,right)=>left.gate.cost-right.gate.cost
    ||left.balance-right.balance
    ||left.gate.row-right.gate.row
    ||left.gate.side-right.side);
  const root=(1n<<BigInt(n))-1n;
  const memo=Array.from({length:5},()=>new Map());
  const sizes=new Map([[root,n]]);
  function size(mask){
    let value=sizes.get(mask);
    if(value===undefined){value=count(mask);sizes.set(mask,value);}
    return value;
  }
  function best(mask,ticks){
    const earlier=memo[ticks].get(mask);
    if(earlier)return earlier;
    const total=size(mask);
    let result={worst:total,selection:null};
    if(total>1&&ticks>0){
      for(const projection of projections){
        const remaining=ticks-projection.gate.cost;
        if(remaining<0)continue;
        const parts=[];
        for(const block of projection.blocks){
          const part=mask&block.mask;
          if(part)parts.push({code:block.code,mask:part});
        }
        // A single outcome carries no information. No numeric pre-prune is valid: a large
        // block can still be split by the remaining ticks, so only full recursion is exact.
        if(parts.length<2)continue;
        let worst=0;
        for(const part of parts){
          worst=Math.max(worst,best(part.mask,remaining).worst);
          if(worst>=result.worst)break;
        }
        if(worst<result.worst)result={worst,selection:projection};
      }
    }
    memo[ticks].set(mask,result);
    return result;
  }
  // Full adaptive branch tree: every node names its real next gate and every actually possible
  // code, the joint candidates that survive that code and the exact worst value if time runs out.
  function tree(mask,ticks,depth=0){
    const {worst,selection}=best(mask,ticks);
    if(!selection||ticks<=0||size(mask)<=1)return {ticks,size:size(mask),worst,gate:null,branches:[]};
    const remaining=ticks-selection.gate.cost;
    const branches=selection.blocks
      .map(block=>({part:mask&block.mask,code:block.code}))
      .filter(group=>group.part)
      .map(group=>{
        const child=tree(group.part,remaining,depth+1);
        return {code:group.code,size:size(group.part),ticksLeft:remaining,
          worst:child.worst,gate:child.gate,...(child.branches.length?{branches:child.branches}:{})};
      }).sort((left,right)=>left.code-right.code);
    return {ticks,size:size(mask),worst,gate:selection.gate,branches};
  }
  return {
    next:ticks=>describe(root,ticks),
    tree:ticks=>tree(root,ticks),
  };
  function describe(mask,ticks){
    const {worst,selection}=best(mask,ticks);
    if(!selection)return {ticks,worst,gate:null,outcomes:[]};
    const remaining=ticks-selection.gate.cost;
    return {
      ticks,worst,gate:selection.gate,
      outcomes:selection.blocks.map(block=>({part:mask&block.mask,code:block.code}))
        .filter(group=>group.part)
        .map(group=>({
          code:group.code,
          size:size(group.part),
          remaining:best(group.part,remaining).worst,
          next:best(group.part,remaining).selection?.gate??null,
        })).sort((left,right)=>left.code-right.code),
    };
  }
}
function get(state){
  const key=JSON.stringify({total:state.total,reads:state.reads.map(({row,side,mode,kind,code})=>({row,side,mode,kind,code}))});
  if(!cache.has(key)){
    if(cache.size>=16)cache.delete(cache.keys().next().value);
    cache.set(key,solver(compatible(state)));
  }
  return cache.get(key);
}
export function advise(state,ticks){
  if(state.total===null||!Number.isInteger(ticks)||ticks<0||ticks>4)
    throw new Error('Read full light, then use a time allowance from 0 to 4.');
  return get(state).next(ticks);
}
export function workTree(state,budget){
  if(state.total===null||!Number.isInteger(budget)||budget<0||budget>4)
    throw new Error('Read full light, then build a work tree for a time allowance from 0 to 4.');
  return solver(compatible(state)).tree(budget);
}
export function orders(state,maximum,threshold){
  if(state.seal||!Number.isInteger(threshold)||threshold<1)throw new Error('Use an open workpiece and a positive ambiguity cap.');
  const last=advise(state,maximum);
  const candidates=Array.from({length:maximum+1},(_,ticks)=>ticks===maximum?last:advise(state,ticks));
  return {best:last.worst,frontier:candidates.filter((item,i)=>item.worst<=threshold&&(i===0||item.worst<candidates[i-1].worst))};
}
export {gateId};
