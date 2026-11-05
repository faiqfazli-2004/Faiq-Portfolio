export type Section = 'WORK' | 'ABOUT' | 'SKILLS' | 'JOURNEY' | 'CONTACT';
export type Phase = 'idle' | 'extracting' | 'travelling' | 'placing' | 'ready' | 'starting' | 'open' | 'paused' | 'stopping' | 'stopped' | 'returning';
export type SectionView = 'closed' | 'opening' | 'open' | 'closing';
export type State = { phase: Phase; section: Section; revision: number; pending: Section|null; sectionView: SectionView; viewRevision: number };
export type Action = { type: 'SELECT'; section: Section } | { type: 'DONE'|'SECTION_VIEW_DONE'; revision: number } | { type: 'PLAY' | 'PAUSE' | 'STOP' | 'CLOSE' | 'RESET' | 'HIDE_SECTION' };
export const initial: State = { phase: 'idle', section: 'WORK', revision: 0, pending:null, sectionView:'closed', viewRevision:0 };
export const canSelect=(state:State)=>state.sectionView==='closed'&&(state.phase==='idle'||['open','paused','stopped'].includes(state.phase));
const next: Partial<Record<Phase, Phase>> = { extracting:'travelling', travelling:'placing', placing:'ready', starting:'open', stopping:'stopped', returning:'idle' };
export function reducer(state: State, action: Action): State {
  const go = (phase: Phase, section = state.section):State => ({ ...state, phase, section, revision: state.revision + 1 });
  const view = (sectionView:SectionView):State => ({...state,sectionView,viewRevision:state.viewRevision+1});
  switch (action.type) {
    case 'SELECT':
      if(!canSelect(state))return state;
      if(state.phase==='idle')return go('extracting',action.section);
      if(action.section===state.section)return view('opening');
      return {...go('returning'),pending:action.section};
    case 'DONE':
      if(action.revision!==state.revision||!next[state.phase])return state;
      if(state.phase==='returning'&&state.pending)return {...go('extracting',state.pending),pending:null};
      return go(next[state.phase]!);
    case 'PLAY':
      if(state.phase==='ready')return {...go('starting'),sectionView:'opening',viewRevision:state.viewRevision+1};
      if(state.phase==='stopped')return go('starting');
      return state.phase==='paused'?go('open'):state;
    case 'PAUSE': return state.phase === 'open' ? go('paused') : state;
    case 'STOP': return state.phase === 'starting' || state.phase === 'open' || state.phase === 'paused' ? go('stopping') : state;
    case 'CLOSE':
      if((state.phase==='idle'||state.phase==='returning')&&!state.pending&&state.sectionView==='closed')return state;
      return {...(state.phase!=='idle'&&state.phase!=='returning'?go('returning'):state),pending:null,sectionView:'closed',viewRevision:state.viewRevision+1};
    case 'RESET': return {...go('idle'),pending:null,sectionView:'closed',viewRevision:state.viewRevision+1};
    case 'HIDE_SECTION': return state.sectionView==='opening'||state.sectionView==='open'?view('closing'):state;
    case 'SECTION_VIEW_DONE':
      if(action.revision!==state.viewRevision)return state;
      return state.sectionView==='opening'?view('open'):state.sectionView==='closing'?view('closed'):state;
  }
}
export const durations: Partial<Record<Phase, number>> = { extracting: .9, travelling: 1.2, placing: .5, starting: .75, stopping: .3, returning: 1.7 };
