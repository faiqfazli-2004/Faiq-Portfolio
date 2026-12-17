import { useEffect, useMemo, useRef, type RefObject } from 'react';
import type { Object3D } from 'three';
import type { Deck, Finish, Player, PlayerChoice } from '../lib/player';
import type { PlayerDeck } from './playerDeck';

// Keep the live room, lights, camera, desk interactions and audio graph mounted.
// Detaching the old roots also removes them from pointer raycasts.
export function useDeskPlayer(scene:Object3D,requested:Player,finish:Finish,report:(choice:PlayerChoice)=>void,
  refresh:()=>void,invalidate:()=>void,audio:RefObject<HTMLAudioElement|null>) {
  const active=useRef<PlayerDeck|null>(null);
  const vinyl=useMemo(()=>['TURNTABLE_Root','VINYL_RECORD_Root','VINYL_COLLECTION_Root'].map(name=>{
    const part=scene.getObjectByName(name)!;
    return {part,parent:part.parent!};
  }),[scene]);
  const library=useMemo(()=>new Map<Deck,Promise<PlayerDeck>>(),[scene]);
  useEffect(()=>()=>{
    active.current?.scene.removeFromParent();
    active.current=null;
    for(const {part,parent} of vinyl)if(!part.parent)parent.add(part);
    for(const deck of library.values())void deck.then(d=>d.dispose(),()=>{});
    library.clear();
  },[library,vinyl]);

  useEffect(()=>{
    let cancelled=false;
    function swap(next:PlayerDeck|null) {
      if(cancelled)return;
      next?.setFinish(finish);
      if(active.current===next){
        invalidate();
        return;
      }
      active.current?.scene.removeFromParent();
      for(const {part,parent} of vinyl){
        if(next)part.removeFromParent();
        else parent.add(part);
      }
      active.current=next;
      if(next)scene.add(next.scene);
      scene.updateMatrixWorld(true);
      refresh();
      report({current:requested,requested});
      invalidate();
    }
    if(requested==='turntable')swap(null);
    else{
      let promise=library.get(requested);
      if(!promise){
        promise=import('./playerDeck').then(module=>module.loadDeck(requested));
        library.set(requested,promise);
      }
      promise.then(swap,()=>{
        library.delete(requested);
        if(cancelled)return;
        const current=active.current?.format??'turntable';
        report({current,requested:current,failed:requested});
      });
    }
    return ()=>{cancelled=true;};
  },[scene,requested,finish,library,report,refresh,vinyl,invalidate]);

  // Reduced motion uses demand rendering. Audio events still advance the clock
  // when there is no continuous animation, including after a paused seek.
  useEffect(()=>{
    const player=audio.current;
    if(!player)return;
    const update=()=>{if(active.current)invalidate();};
    const events=['timeupdate','seeked','emptied','ended','pause'];
    for(const event of events)player.addEventListener(event,update);
    return ()=>{for(const event of events)player.removeEventListener(event,update);};
  },[audio,invalidate]);
  return active;
}
