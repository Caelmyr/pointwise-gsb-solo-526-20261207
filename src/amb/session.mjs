import {bucket,plates,walsh} from '../stock.mjs';
import {checksum as classicChecksum} from '../archive.mjs';
import {ambCode,ambGates,compatible,findGate,gateId,jointRanges} from './model.mjs';
import {advise,orders} from './policy.mjs';
import {closeRuler,rulers,verifyRuler} from './ruler.mjs';

const json=JSON.stringify;
export function checksum(text){return classicChecksum(text);}
export function mount(plate,fittedDark,id=`AM-${crypto.randomUUID().slice(0,8).toUpperCase()}`){
  if(!Object.hasOwn(plates,plate)||![0,1,2].includes(fittedDark)||!/^AM-[0-9A-F]{8}$/.test(id))
    throw new Error('Choose a real plate, a fitted dark in 0..2 and an Ambient serial.');
  return {id,head:'Ambient',plate,fittedDark,total:null,reads:[],policy:null,seal:null,
    receiver:null,history:[],actions:[]};
}
const commands={light:[],expose:['gate'],adopt:['ticks','maximum','threshold'],seal:[],
  dock:['name'],close:[],witness:['row']};
function coefficients(cells,total){
  // Walsh-Hadamard: W_r = sum_i walsh(r,i) x_i ; the stock sign helper encodes r&i parity.
  return [total,...[1,2,3,4,5,6,7].map(row=>cells.reduce((sum,value,i)=>sum+value*walsh(row,i),0))];
}
export function act(previous,action){
  const type=action?.type;
  if(!Object.hasOwn(commands,type)||Object.keys(action).length!==commands[type].length+1
    ||!commands[type].every(k=>Object.hasOwn(action,k)))throw new Error('Unknown Ambient bench action.');
  const state=structuredClone(previous);
  const plate=plates[state.plate];
  switch(type){
    case 'light':{
      if(state.total!==null)throw new Error('The full-light exposure already exists.');
      // The independent full-light table stays accurate and is never replaced by a dark-shifted mask.
      state.total=bucket(plate.cells,0,1);
      break;
    }
    case 'expose':{
      const gate=findGate(action.gate);
      if(state.total===null||state.seal||!gate||state.reads.some(read=>gateId(read)===action.gate))
        throw new Error('That physical exposure is unavailable.');
      if(state.policy){
        const next=advise(state,state.policy.left);
        if(!next.gate||gateId(next.gate)!==action.gate)throw new Error('Use the actual next gate in the locked policy.');
        state.policy.left-=gate.cost;
      }
      state.reads.push({...gate,code:ambCode(plate.cells,state.fittedDark,gate)});
      break;
    }
    case 'adopt':{
      const {ticks,maximum,threshold}=action;
      if(state.policy)throw new Error('Continue the active policy from the actual exposure.');
      const form=orders(state,maximum,threshold).frontier.find(entry=>entry.ticks===ticks&&entry.gate);
      if(!form)throw new Error('No eligible policy meets those two limits.');
      state.policy={budget:ticks,left:ticks,guarantee:form.worst,at:state.reads.length};
      break;
    }
    case 'seal':{
      if(state.total===null||state.seal)throw new Error('Read a complete actual reconstruction before sealing.');
      const shapes=compatible(state);
      if(shapes.length!==1)throw new Error('Only a uniquely reconstructed joint plate can be sealed.');
      const unique=shapes[0];
      state.seal={id:state.id,head:state.head,plate:state.plate,serial:plate.serial,total:state.total,
        cells:unique.cells,dark:unique.dark,reads:state.reads,
        coefficients:coefficients(unique.cells,state.total)};
      break;
    }
    case 'dock':{
      if(!state.seal||!Object.hasOwn(rulers,action.name))throw new Error('Dock a real sealed plate at a registered ruler.');
      state.receiver={name:action.name,serial:rulers[action.name].serial,source:state.seal.id,
        dark:null,closeRead:null,readings:[],verdict:'Pending'};
      break;
    }
    case 'close':{
      const current=state.receiver;
      if(!current||current.closeRead)throw new Error('There is no full-close read to take.');
      // Each station reads its own dark; it cannot use the head or another station's value.
      current.closeRead=closeRuler(current.name);
      current.dark=current.closeRead.code;
      break;
    }
    case 'witness':{
      const current=state.receiver;
      const ruler=rulers[current?.name];
      if(!current||!current.closeRead)throw new Error('Take this station’s own full-close read first.');
      const row=action.row;
      if(ruler.templates.indexOf(row)<0)throw new Error('That mask row is not scheduled at this station.');
      if(current.readings.some(read=>read.row===row))throw new Error('That mask has already been read.');
      current.readings.push(verifyRuler(state.seal,current.name,row,
        current.readings.length+1,current.dark));
      break;
    }
    default:
      return state;
  }
  const current=state.receiver;
  if(current&&current.readings.length===2){
    current.verdict=current.readings.some(read=>read.status==='Mismatch')?'Rejected'
      :current.readings.some(read=>read.status==='Unread')?'Pending mask':'Accepted';
    state.history.push(current);
    state.receiver=null;
  }
  state.actions.push(action);
  return state;
}
export const pack=(state)=>({version:'bucket-bench-ambient-1',state,checksum:checksum(json(state))});
export function reopen(document){
  const {version,state,checksum:seal}=document??{};
  if(version!=='bucket-bench-ambient-1'||!state||!Array.isArray(state.actions)||state.actions.length>160
    ||seal!==checksum(json(state)))throw new Error('Invalid Ambient record.');
  let restored=mount(state.plate,state.fittedDark,state.id);
  for(const command of state.actions)restored=act(restored,command);
  if(json(restored)!==json(state))throw new Error('Saved optics or ruler data disagree with the physical replay.');
  return restored;
}
export {compatible,jointRanges,gateId};
