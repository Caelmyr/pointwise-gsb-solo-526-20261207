import {caps,code,gates,walsh} from './stock.mjs';

export function candidates(total){
  if(!Number.isInteger(total)||total<0||total>caps.reduce((sum,n)=>sum+n,0))throw new Error('Invalid physical total.');
  const result=[];
  function fill(row,remainder,prior){
    if(row===caps.length){if(remainder===0)result.push(prior);return;}
    for(let value=0;value<=Math.min(remainder,caps[row]);value++)fill(row+1,remainder-value,[...prior,value]);
  }
  fill(0,total,[]);
  return result;
}
export function compatible(state){
  if(state.total===null)return [];
  return candidates(state.total).filter(cells=>state.reads.every(read=>code(cells,read)===read.code));
}
export function ranges(shapes){
  if(!shapes.length)return [];
  return shapes[0].map((_,i)=>{
    let minimum=Infinity,maximum=-Infinity;
    for(const shape of shapes){minimum=Math.min(minimum,shape[i]);maximum=Math.max(maximum,shape[i]);}
    return {i,minimum,maximum};
  });
}
export function exactWalsh(total,reads){
  const coefficients=[total];
  for(let row=1;row<=7;row++){
    const read=reads.find(item=>item.row===row&&item.side===1&&item.mode==='Fine');
    if(!read)return null;
    coefficients.push(2*read.code-total);
  }
  return {coefficients,cells:caps.map((_,i)=>coefficients.reduce((sum,n,row)=>sum+n*walsh(row,i),0)/8)};
}
export function projections(shapes){
  return gates.map(gate=>{
    const values=new Map();
    shapes.forEach((cells,index)=>{
      const reading=code(cells,gate);
      values.set(reading,(values.get(reading)??0n)|(1n<<BigInt(index)));
    });
    return {gate,values};
  });
}
