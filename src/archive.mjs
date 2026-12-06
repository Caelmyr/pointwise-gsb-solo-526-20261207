import {bucket,code,gateId,gates,plates,stations} from './stock.mjs';
import {compatible,exactWalsh} from './inverse.mjs';
import {advise,orders} from './policy.mjs';
import {verdict,witness} from './receiver.mjs';

const json=JSON.stringify;
export function checksum(text){
  let hash=2166136261;
  for(const c of text)hash=Math.imul(hash^c.charCodeAt(0),16777619);
  return (hash>>>0).toString(16).padStart(8,'0');
}
export function mount(plate,id=`BB-${crypto.randomUUID().slice(0,8).toUpperCase()}`){
  if(!Object.hasOwn(plates,plate)||!/^BB-[0-9A-F]{8}$/.test(id))throw new Error('Choose an actual plate and workpiece serial.');
  return {id,plate,total:null,reads:[],policy:null,seal:null,receiver:null,history:[],actions:[]};
}
const commands={light:[],expose:['gate'],adopt:['ticks','maximum','threshold'],seal:[],dock:['name'],witness:[]};
export function act(previous,action){
  const type=action?.type;
  if(!Object.hasOwn(commands,type)||Object.keys(action).length!==commands[type].length+1||!commands[type].every(k=>Object.hasOwn(action,k)))throw new Error('Unknown bucket bench action.');
  const state=structuredClone(previous);
  const plate=plates[state.plate];
  switch(type){
    case 'light':{
      if(state.total!==null)throw new Error('The full-light exposure already exists.');
      state.total=bucket(plate.cells,0,1);
      break;
    }
    case 'expose':{
      const gate=gates.find(entry=>gateId(entry)===action.gate);
      if(state.total===null||state.seal||!gate||state.reads.some(read=>gateId(read)===action.gate))throw new Error('That physical exposure is unavailable.');
      if(state.policy){
        const next=advise(state,state.policy.left);
        if(!next.gate||gateId(next.gate)!==action.gate)throw new Error('Use the actual next gate in the locked policy.');
        state.policy.left-=gate.cost;
      }
      state.reads.push({...gate,code:code(plate.cells,gate)});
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
      if(shapes.length!==1)throw new Error('Only a uniquely reconstructed plate can be sealed.');
      state.seal={id:state.id,plate:state.plate,serial:plate.serial,total:state.total,cells:shapes[0],reads:state.reads,exact:exactWalsh(state.total,state.reads)};
      break;
    }
    case 'dock':{
      if(!state.seal||!Object.hasOwn(stations,action.name))throw new Error('Dock a real sealed plate at a registered station.');
      state.receiver={name:action.name,serial:stations[action.name].serial,source:state.seal.id,readings:[],verdict:'Pending'};
      break;
    }
    case 'witness':{
      if(!state.receiver||state.receiver.readings.length===2)throw new Error('There is no further actual witness.');
      const current=state.receiver;
      current.readings.push(witness(state.seal,current.name,current.readings.length));
      current.verdict=verdict(current.readings);
      if(current.readings.length===2)state.history.push(current);
      break;
    }
  }
  state.actions.push(action);
  return state;
}
export const pack=(state)=>({version:'bucket-bench-1',state,checksum:checksum(json(state))});
export function reopen(document){
  const {version,state,checksum:seal}=document??{};
  if(version!=='bucket-bench-1'||!state||!Array.isArray(state.actions)||state.actions.length>120||seal!==checksum(json(state)))throw new Error('Invalid Bucket Bench record.');
  let restored=mount(state.plate,state.id);
  for(const command of state.actions)restored=act(restored,command);
  if(json(restored)!==json(state))throw new Error('Saved optics or station data disagree with the physical replay.');
  return restored;
}
