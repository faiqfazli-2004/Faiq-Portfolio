import { defaultAim, desk, type LampAim } from '../lib/lamp';

export default function LampControls({ aim, onAim }: { aim: LampAim; onAim: (point: LampAim) => void }) {
  return <details className="lamp-controls" onKeyDown={event=>{
    if (event.key==='Escape' && event.currentTarget.open) {
      event.preventDefault();
      event.currentTarget.open=false;
      event.currentTarget.querySelector('summary')?.focus();
    }
  }}>
    <summary>Aim lamp</summary>
    <div className="lamp-adjust">
      <p>Drag the lamp head toward a spot on the desk, or use these controls.</p>
      <label>Left to right<input type="range" min={desk.left} max={desk.right} step=".005" value={aim.x}
        onChange={event=>onAim({...aim,x:event.currentTarget.valueAsNumber})}/></label>
      <label>Back to front<input type="range" min={desk.back} max={desk.front} step=".005" value={aim.z}
        onChange={event=>onAim({...aim,z:event.currentTarget.valueAsNumber})}/></label>
      <button onClick={()=>onAim(defaultAim)}>Reset lamp</button>
    </div>
  </details>;
}
