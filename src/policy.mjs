import {compatible,projections} from './inverse.mjs';

function count(mask){
  let n=0;
  while(mask){mask&=mask-1n;n++;}
  return n;
}
const cache=new Map();
function solver(shapes){
  const sets=projections(shapes);
  const root=(1n<<BigInt(shapes.length))-1n;
  const memo=Array.from({length:5},()=>new Map());
  const sizes=new Map([[root,shapes.length]]);
  function size(mask){
    if(!sizes.has(mask))sizes.set(mask,count(mask));
    return sizes.get(mask);
  }
  function parts(mask,values){
    return [...values].map(([code,group])=>({code,mask:mask&group})).filter(outcome=>outcome.mask).sort((left,right)=>size(right.mask)-size(left.mask)||left.code-right.code);
  }
  function best(mask,ticks){
    const earlier=memo[ticks].get(mask);
    if(earlier)return earlier;
    let result={worst:size(mask),selection:null};
    if(result.worst>1&&ticks>0){
      for(const projection of sets){
        const {gate,values}=projection;
        const remaining=ticks-gate.cost;
        if(remaining<0)continue;
        const groups=parts(mask,values);
        if(groups.length<2)continue;
        let worst=0;
        for(const group of groups){
          worst=Math.max(worst,best(group.mask,remaining).worst);
          if(worst>=result.worst)break;
        }
        if(worst<result.worst)result={worst,selection:projection};
      }
    }
    memo[ticks].set(mask,result);
    return result;
  }
  function next(ticks){
    const {worst,selection}=best(root,ticks);
    if(!selection)return {ticks,worst,gate:null,outcomes:[]};
    const {gate,values}=selection;
    return {ticks,worst,gate,outcomes:parts(root,values).map(group=>({code:group.code,size:size(group.mask),remaining:best(group.mask,ticks-gate.cost).worst,next:best(group.mask,ticks-gate.cost).selection?.gate??null})).sort((left,right)=>left.code-right.code)};
  }
  return {next};
}
function get(state){
  const key=JSON.stringify({total:state.total,reads:state.reads});
  if(!cache.has(key)){
    if(cache.size>=32)cache.delete(cache.keys().next().value);
    cache.set(key,solver(compatible(state)));
  }
  return cache.get(key);
}
export function advise(state,ticks){
  if(state.total===null||!Number.isInteger(ticks)||ticks<0||ticks>4)throw new Error('Read full light, then use a time allowance from 0 to 4.');
  return get(state).next(ticks);
}
export function orders(state,maximum,threshold){
  if(state.seal||!Number.isInteger(threshold)||threshold<1)throw new Error('Use an open workpiece and a positive ambiguity cap.');
  const last=advise(state,maximum);
  const candidates=Array.from({length:maximum+1},(_,ticks)=>ticks===maximum?last:advise(state,ticks));
  return {best:last.worst,frontier:candidates.filter((item,i)=>item.worst<=threshold&&(i===0||item.worst<candidates[i-1].worst))};
}
