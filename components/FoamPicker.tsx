import { useEffect, useRef } from 'react';
import { foamArtwork, foamDesigns, type FoamDesign } from '../lib/foam';

export default function FoamPicker({ selected, onChoose, onClose }: {
  selected: FoamDesign; onChoose: (design: FoamDesign) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const picker = dialog.current!;
    picker.showModal();
    picker.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    return () => picker.close();
  }, []);
  return <dialog ref={dialog} className="foam-picker" aria-labelledby="foam-title"
    onCancel={event=>{event.preventDefault();onClose();}}>
    <div className="foam-heading"><h2 id="foam-title">Choose your latte art</h2>
      <button onClick={onClose} aria-label="Close latte art picker">×</button></div>
    <div className="foam-choices">{foamDesigns.map(design=>
      <button key={design} aria-pressed={selected===design} onClick={()=>onChoose(design)}>
        <span className="foam-sample"><img src={foamArtwork(design)} alt=""/></span>
        <span>{design}</span>
      </button>
    )}</div>
  </dialog>;
}
