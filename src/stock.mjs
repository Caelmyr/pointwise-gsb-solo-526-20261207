export const caps=Object.freeze([3,3,3,3,3,2,3,2]);
export const plates=Object.freeze({
  Cedar:{serial:'CD-33',cells:[0,0,0,3,3,1,2,2]},
  Linen:{serial:'LN-67',cells:[0,0,1,0,3,2,3,2]},
});
export const stations=Object.freeze({
  Clear:{serial:'BX-17',xor:0,templates:[4,3]},
  Shift:{serial:'BX-52',xor:1,templates:[4,3]},
  Cover:{serial:'BX-90',xor:0,templates:[4,null]},
});
export const rows=Object.freeze([1,2,3,4,5,6,7]);
export function walsh(row,index){
  let bits=row&index;
  let sign=1;
  while(bits){sign=-sign;bits&=bits-1;}
  return sign;
}
export function bucket(cells,row,side){
  return cells.reduce((sum,value,index)=>sum+(walsh(row,index)===side?value:0),0);
}
export const encode=(flux,mode)=>mode==='Quick'?Math.min(4,Math.floor(flux/2)):flux;
export const gates=Object.freeze(rows.flatMap(row=>[
  {row,side:1,mode:'Quick',cost:1},{row,side:-1,mode:'Quick',cost:1},{row,side:1,mode:'Fine',cost:2},
]));
export const gateId=({row,side,mode})=>`${row}${side===1?'+':'−'} ${mode}`;
export function code(cells,gate){return encode(bucket(cells,gate.row,gate.side),gate.mode);}
