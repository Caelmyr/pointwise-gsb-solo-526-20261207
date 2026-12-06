// Real independent bucket-ruler verification.
// Provenance: the ORIGINAL dark-free bench produces the unique seal from seven positive Fine reads.
// Continuity: an equivalent dark-free Ambient seal (b=0, identical cells/coefficients) drives the
// replayable session archives that ambient.html can open on an ordinary phone. Every new ruler
// takes its OWN full-close dark read (never borrowing a head or another station) before r4 and r3.
import {writeFileSync} from 'node:fs';
import {act as actClassic,mount as mountClassic,pack as packClassic,reopen as reopenClassic} from '../src/archive.mjs';
import {bucket,plates} from '../src/stock.mjs';
import {act as actAmb,mount as mountAmb,pack as packAmb,reopen as reopenAmb} from '../src/amb/session.mjs';
import {rulers} from '../src/amb/ruler.mjs';

const classicId='BB-CEDA2001',ambientId='AM-CEDA2001';
// 1) Original dark-free bench seal.
let classic=mountClassic('Cedar',classicId);
classic=actClassic(classic,{type:'light'});
for(let row=1;row<=7;row++)classic=actClassic(classic,{type:'expose',gate:`${row}+ Fine`});
classic=actClassic(classic,{type:'seal'});
const classicSeal=classic.seal;
if(JSON.stringify(classicSeal.cells)!==JSON.stringify(plates.Cedar.cells))throw new Error('Original seal mismatch.');

// 2) Equivalent dark-free Ambient workpiece; its seal must equal the original bench seal.
let amb=mountAmb('Cedar',0,ambientId);
amb=actAmb(amb,{type:'light'});
for(let row=1;row<=7;row++)amb=actAmb(amb,{type:'expose',gate:`${row}+ Fine`});
amb=actAmb(amb,{type:'seal'});
if(JSON.stringify(amb.seal.cells)!==JSON.stringify(classicSeal.cells)
  ||JSON.stringify(amb.seal.coefficients)!==JSON.stringify(classicSeal.exact.coefficients))
  throw new Error('Ambient dark-free seal is not identical to the original bench seal.');

function runRuler(previous,name){
  let state=actAmb(previous,{type:'dock',name});
  state=actAmb(state,{type:'close'});                 // this station's own dark, one tick
  state=actAmb(state,{type:'witness',row:4});
  state=actAmb(state,{type:'witness',row:3});
  return {state,record:state.history.at(-1)};
}
let cursor=amb;
const order=['Clear','Shift','Cover'];
const perRuler={};
const archives={};
for(const name of order){
  const {state,record}=runRuler(cursor,name);
  perRuler[name]=record;cursor=state;
  archives[name]=packAmb(state);
  if(name==='Clear')writeFileSync(new URL('../records/ruler-after-clear.json',import.meta.url),
    JSON.stringify(archives[name],null,2)+'\n');
}
writeFileSync(new URL('../records/ruler-final.json',import.meta.url),JSON.stringify(archives.Cover,null,2)+'\n');
// Both replay archives must re-open identically on a fresh machine.
if(JSON.stringify(reopenAmb(archives.Clear))!==JSON.stringify(archives.Clear.state))throw new Error('Clear replay mismatch');
if(JSON.stringify(reopenAmb(archives.Cover))!==JSON.stringify(archives.Cover.state))throw new Error('Final replay mismatch');
if(JSON.stringify(reopenClassic(packClassic(classic)))!==JSON.stringify(packClassic(classic).state))throw new Error('Classic replay mismatch');

function describe(record){
  return {
    station:record.name,serial:record.serial,sourceSeal:record.source,
    geometry:rulers[record.name].xor===0?'local i -> original i':'local i -> original i xor 1',
    verdict:record.verdict,ownFullCloseDark:record.dark,
    masks:record.readings.map(read=>read.status==='Unread'?{
      intendedRow:read.row,status:'Unread',reason:read.note,sealExpectation:read.expected,
      localRaw:null,localCorrected:null,
    }:{
      row:read.row,geometryXor:read.xor,sourceIndices:read.sourceIndices,
      localRawFine:read.raw,stationDark:read.dark,localCorrected:read.corrected,
      sealExpected:read.expected,signedDifference:read.difference,status:read.status,
    }),
  };
}
const document={
  producedBy:'original dark-free classic bench (seven positive Fine gates), mirrored by a b=0 Ambient seal',
  provenance:{classicSealId:classicSeal.id,ambientSealId:amb.seal.id,
    cellsEqual:JSON.stringify(classicSeal.cells)===JSON.stringify(amb.seal.cells),
    walshEqual:JSON.stringify(classicSeal.exact.coefficients)===JSON.stringify(amb.seal.coefficients)},
  seal:{id:classicSeal.id,plate:classicSeal.plate,serial:classicSeal.serial,total:classicSeal.total,
    cells:classicSeal.cells,walshCoefficients:classicSeal.exact.coefficients},
  physicalChecks:Object.fromEntries(order.map(name=>[name,describe(perRuler[name])])),
  rule:'Corrected value (raw minus this station full-close dark) equals the exact seal signed bucket; Cover r3 has no local raw read and stays pending.',
};
writeFileSync(new URL('../records/ruler-tickets.json',import.meta.url),JSON.stringify(document,null,2)+'\n');
for(const name of order){
  const r=perRuler[name];
  console.log(name,'dark',r.dark,'verdict',r.verdict,
    r.readings.map(x=>x.status==='Unread'?`r${x.row}:Unread`:`r${x.row}:${x.status}`).join(' '));
}
console.log('seal',classicSeal.cells.join(','),'· all replay checks OK · tickets written');
