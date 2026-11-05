import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hoverTarget} from '../three/hover.ts';
test('the nearest sleeve owns hover instead of later sleeve/floor intersections',()=>{
 for(const sleeve of ['WORK','ABOUT','SKILLS','JOURNEY','CONTACT']){
  let stopped=false,selected:string|null=null;
  for(const hit of [sleeve,'CONTACT',null]){
   selected=hoverTarget({pointerType:'mouse',stopPropagation(){stopped=true;}},hit,true);
   if(stopped)break;
  }
  assert.equal(selected,sleeve);
 }
});
test('exit, touch and busy states clear hover; idle re-entry and lamp remain available',()=>{
 const event={pointerType:'mouse',stopPropagation(){}};
 assert.equal(hoverTarget(event,null,true),null);
 assert.equal(hoverTarget({...event,pointerType:'touch'},'WORK',true),null);
 assert.equal(hoverTarget(event,'WORK',false),null);
 assert.equal(hoverTarget(event,'WORK',true),'WORK');
 assert.equal(hoverTarget(event,'LAMP',false),'LAMP');
});
