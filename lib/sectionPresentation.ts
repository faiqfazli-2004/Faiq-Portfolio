import type { SectionView } from './machine';

// One reversible clock drives both the camera and editorial reveal.
export function advanceSectionProgress(progress:number,view:SectionView,delta:number,reduced:boolean){
 if(view==='closed')return 0;
 if(view==='open')return 1;
 const step=Math.max(0,delta)/(reduced?.15:2.4);
 return view==='opening'?Math.min(1,progress+step):Math.max(0,progress-step);
}

export function sectionPresentation(progress:number,reduced:boolean){
 const ease=(value:number)=>{const t=Math.max(0,Math.min(1,value));return t*t*(3-2*t);};
 // Finish framing the desk before revealing section content; reverse in that order too.
 return {camera:reduced?0:ease(progress/.7),content:ease(reduced?progress:(progress-.7)/.3)};
}
