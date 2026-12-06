import {bucket,plates,stations} from './stock.mjs';

export function witness(seal,name,index){
  const station=stations[name];
  if(!station||!Number.isInteger(index)||index<0||index>1)throw new Error('No witness template at this position.');
  const template=station.templates[index];
  if(template===null)return {index:index+1,template:null,status:'Unread'};
  const physical=plates[seal.plate].cells;
  const sourceIndices=physical.map((_,i)=>i^station.xor);
  const local=sourceIndices.map(i=>physical[i]);
  const actual=[bucket(local,template,1),bucket(local,template,-1)];
  const expected=[bucket(seal.cells,template,1),bucket(seal.cells,template,-1)];
  return {index:index+1,template,sourceIndices,actual,expected,difference:actual[0]-actual[1],status:actual.every((v,i)=>v===expected[i])?'Match':'Mismatch'};
}
export function verdict(readings){
  if(readings.some(read=>read.status==='Mismatch'))return 'Rejected';
  if(readings.length!==2||readings.some(read=>read.status==='Unread'))return 'Pending';
  return 'Accepted';
}
