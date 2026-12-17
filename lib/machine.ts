export type Section = 'WORK' | 'ABOUT' | 'SKILLS' | 'JOURNEY' | 'CONTACT';
export type Phase = 'idle' | 'extracting' | 'travelling' | 'placing' | 'ready' | 'starting' | 'open' | 'paused' | 'stopping' | 'stopped' | 'returning';
export type SectionView = 'closed' | 'opening' | 'open' | 'closing';
export type State = { phase: Phase; section: Section; revision: number; pending: Section|null; sectionView: SectionView; viewRevision: number };
export type Action = { type: 'SELECT'; section: Section; seated?: boolean } | { type:'CHANGE_TRACK'; section:Section } | { type: 'DONE'|'SECTION_VIEW_DONE'; revision: number } | { type: 'PLAY' | 'PAUSE' | 'STOP' | 'CLOSE' | 'RESET' | 'HIDE_SECTION' };
export const initial: State = { phase: 'idle', section: 'WORK', revision: 0, pending:null, sectionView:'closed', viewRevision:0 };
export const canSelect=(state:State)=>state.sectionView==='closed'&&(state.phase==='idle'||['open','paused','stopped'].includes(state.phase));
export const canChangeRecord=(state:State)=>canSelect(state)||['ready','open','stopped','paused'].includes(state.phase);
export const canChangeTrack=(state:State)=>canChangeRecord(state)||state.phase==='starting'||state.phase==='stopping';
const next: Partial<Record<Phase, Phase>> = { extracting:'travelling', travelling:'placing', placing:'ready', starting:'open', stopping:'stopped', returning:'idle' };
function hideSection(state:State):State {
  if(state.sectionView==='closed'||state.sectionView==='closing')return state;
  return {...state,sectionView:'closing',viewRevision:state.viewRevision+1};
}

export function reducer(state: State, action: Action): State {
  const go = (phase: Phase, section = state.section):State => ({ ...state, phase, section, revision: state.revision + 1 });
  const view = (sectionView:SectionView):State => ({...state,sectionView,viewRevision:state.viewRevision+1});
  const loadTrack = (section:Section):State => ({...go('extracting',section),pending:null,sectionView:'closed'});
  switch (action.type) {
    case 'CHANGE_TRACK':
      if(!canChangeTrack(state))return state;
      if(state.phase==='idle')return loadTrack(action.section);
      if(action.section===state.section)return state;
      // Start the same reversible exit as Close while the old disc goes home.
      return hideSection({...go('returning'),pending:action.section});
    case 'SELECT':
      if(action.seated && canChangeRecord(state) && state.phase!=='idle'){
        if(state.section===action.section)return state;
        return {...go('returning'),sectionView:'closed',viewRevision:state.viewRevision+1,pending:action.section};
      }
      if(!canSelect(state))return state;
      if(state.phase==='idle')return go('extracting',action.section);
      if(action.section===state.section)return view('opening');
      return {...go('returning'),pending:action.section};
    case 'DONE':
      if(action.revision!==state.revision||!next[state.phase])return state;
      // Load only after both the mechanical return and the panel exit finish.
      if(state.phase==='returning'&&state.pending&&state.sectionView==='closed')return loadTrack(state.pending);
      return go(next[state.phase]!);
    case 'PLAY':
      if(state.phase==='ready')return {...go('starting'),sectionView:'opening',viewRevision:state.viewRevision+1};
      if(state.phase==='stopped')return go('starting');
      return state.phase==='paused'?go('open'):state;
    case 'PAUSE': return state.phase === 'open' ? go('paused') : state;
    case 'STOP': return state.phase === 'starting' || state.phase === 'open' || state.phase === 'paused' ? go('stopping') : state;
    case 'CLOSE': {
      // Eject starts the return and reverses the panel/camera from their current
      // progress. A second press must not restart either animation.
      const returning=state.phase==='idle'||state.phase==='returning'?state:go('returning');
      return hideSection(returning.pending?{...returning,pending:null}:returning);
    }
    case 'RESET': return {...go('idle'),pending:null,sectionView:'closed',viewRevision:state.viewRevision+1};
    case 'HIDE_SECTION': return hideSection(state);
    case 'SECTION_VIEW_DONE':
      if(action.revision!==state.viewRevision)return state;
      // Reduced motion can finish the disc return before the outgoing text fades.
      if(state.sectionView==='closing'&&state.phase==='idle'&&state.pending)return loadTrack(state.pending);
      return state.sectionView==='opening'?view('open'):state.sectionView==='closing'?view('closed'):state;
  }
}
export const durations: Partial<Record<Phase, number>> = { extracting: 1.2, travelling: 1.6, placing: .95, starting: .75, stopping: .3, returning: 2.65 };
