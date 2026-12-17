import { useLayoutEffect, useRef, useState } from 'react';
import { contactLinks } from '../lib/content';
import { emailDraft, letterText } from '../lib/note';
import './PenNote.css';

const recipient = contactLinks.find(link => link.href.startsWith('mailto:'))!.href;
const inks = [['Midnight blue','#1c3855'],['Sepia','#78402c'],['Forest green','#245247']];

function Postmark() {
  return <svg className="pen-postmark" viewBox="0 0 150 96" aria-hidden="true">
    <g transform="rotate(8 106 47)">
      <rect x="74" y="5" width="67" height="82" fill="#7e3628" stroke="#7e3628" strokeWidth="5" strokeDasharray="3 3"/>
      <rect x="78" y="9" width="59" height="74" fill="none" stroke="#ffefce" opacity=".7"/>
      <circle cx="107.5" cy="41" r="23" fill="#fae3ba"/>
      {[20,17,14,11,6].map(r=><circle key={r} cx="107.5" cy="41" r={r} fill="none" stroke="#883e2c" strokeWidth={r===6?6:1}/>)}
      <text x="108" y="77" fontFamily="monospace" fontSize="8" textAnchor="middle" letterSpacing="2" fill="#fff3d7">FAIQ</text>
    </g>
    <g fill="none" stroke="#353a36" strokeWidth="1.5" opacity=".76" transform="rotate(-10 58 56)">
      {[0,6,12,18].map(y=><path key={y} transform={`translate(0 ${y})`} d="M2 45 Q12 39 23 45 T44 45 M81 45 Q91 39 102 45 T123 45"/>)}
      <circle cx="62" cy="54" r="30"/><circle cx="62" cy="54" r="26"/>
      <path d="M45 47h34 M45 61h34"/>
      <text x="63" y="57" textAnchor="middle" fill="#353a36" stroke="none" fontFamily="monospace" fontWeight="bold" fontSize="9" letterSpacing="1">33 RPM</text>
    </g>
  </svg>;
}

export default function PenNote({ open, onClose }: {open:boolean; onClose:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const messageField = useRef<HTMLTextAreaElement>(null);
  const [message,setMessage] = useState('');
  const [name,setName] = useState('');
  const [ink,setInk] = useState(0);
  const [feedback,setFeedback] = useState('');
  useLayoutEffect(()=>{
    if (!open) return;
    const node = dialog.current!;
    const old = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    node.showModal();
    messageField.current?.focus({ preventScroll:true });
    return ()=>{
      node.close();
      document.documentElement.style.overflow = old;
    };
  },[open]);
  if (!open) return null;

  const letter = letterText(message,name);
  const draft = emailDraft(recipient,letter);
  async function copy() {
    try {
      await navigator.clipboard.writeText(letter);
      setFeedback('Note copied');
    } catch {
      messageField.current?.select();
      setFeedback('Select Copy to copy the message');
    }
  }
  function close() {
    setFeedback('');
    onClose();
  }
  return <dialog className="pen-note" ref={dialog} aria-labelledby="pen-greeting"
    onCancel={e=>{e.preventDefault();close();}}
    onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <div className="pen-sheet">
      <div className="pen-head">
        <span>The Vinyl Archive</span>
        <button type="button" aria-label="Close note" onClick={close}>×</button>
      </div>
      <Postmark/>
      <div className="pen-writing" style={{color:inks[ink][1]}}>
        <h2 id="pen-greeting">Dear Faiq,</h2>
        <textarea ref={messageField} aria-label="Your message" placeholder="Write your note here…" maxLength={600}
          value={message} onChange={e=>{setMessage(e.target.value);setFeedback('');}}/>
        <div className="pen-sign">
          <input aria-label="Your name (optional)" placeholder="Your name (optional)" maxLength={60}
            value={name} onChange={e=>{setName(e.target.value);setFeedback('');}}/>
          <span>{message.length} / 600</span>
        </div>
      </div>
      <div className="pen-actions">
        <div role="group" aria-label="Ink colour" className="pen-inks">
          {inks.map(([label,color],index)=><button key={label} title={label} aria-label={label+' ink'} aria-pressed={ink===index}
            onClick={()=>setInk(index)}><span style={{backgroundColor:color}}/></button>)}
        </div>
        <button className="pen-copy" disabled={!letter} onClick={copy}>Copy note</button>
        <a className="pen-email" href={draft} aria-disabled={!draft}>Open email app <span aria-hidden="true">↗</span></a>
      </div>
      <p role="status">{feedback || 'Your draft stays here until you reload.'}</p>
    </div>
  </dialog>;
}
