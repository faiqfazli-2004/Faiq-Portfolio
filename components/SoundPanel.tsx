import { useEffect, useRef, type CSSProperties } from 'react';
import { ambiences, type Ambience, type SpeakerMix } from '../lib/speakers';
import type { SpeakerControls } from './useSpeakers';
import './SoundPanel.css';

const icons = {
  rain: 'M6 14a4 4 0 0 1 0-8 6 6 0 0 1 11.5 1.5A3.5 3.5 0 1 1 18 14 M8 12l-2 6m7-6-3 9m7-5-1 3',
  cafe: 'M4 9h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6z M17 10h2a3 3 0 0 1 0 6h-2M8 6c2-2-2-2 0-4m5 4c2-2-2-2 0-4',
  city: 'M2 21h20M4 21V10h6v11m0-12V4h7v17m0-9h4v9M13 4V2M7 13v1m0 3v1m6-11v1m0 3v1m0 3v1',
  fire: 'M11 2c2 6-7 7-7 13a8 7 0 1 0 16-1c0-2-1-4-3-6 0 3-1 4-2 4 1-4-1-8-4-10zM12 13c0 2-3 3-3 6a3 3 0 0 0 6 0c0-2-1-3-3-6z',
  vinyl: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0M5.5 11A7 7 0 0 1 11 5.5M13 18.5a7 7 0 0 0 5.5-5.5',
  sound: 'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q6 6 0 12',
  muted: 'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
  close: 'M5 5l14 14M19 5 5 19',
  wave: 'M2 12h2m2-4v8m3-11v14m3-17v20m3-15v10m3-8v6m2-3h2',
};

export function SoundIcon({ name }: { name: keyof typeof icons }) {
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.55" aria-hidden="true"><path d={icons[name]}/></svg>;
}

function Meter({ mix, side, active }: { mix: SpeakerMix; side: number; active: boolean }) {
  const needle = useRef<SVGLineElement>(null);
  useEffect(() => {
    const element = needle.current!;
    if (!active) {
      element.setAttribute('transform', 'rotate(-43 75 88)');
      return;
    }
    const samples = new Float32Array(2048);
    let frame = 0, value = 0, last = performance.now();
    function tick(time: number) {
      const target = mix.meter(side, samples);
      const tau = target > value ? 62 : 210;
      value += (target - value) * (1 - Math.exp(-Math.max(0,time - last) / tau));
      last = time;
      element.setAttribute('transform', 'rotate(' + (value * 86 - 43) + ' 75 88)');
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [mix, side, active]);
  return <svg aria-hidden="true" className="sound-meter" viewBox="0 0 150 72">
    <path d="M21 33 Q75 -12 129 33" fill="none" stroke="#492f19" strokeWidth=".65"/>
    {Array.from({ length: 25 }, (_, i) =>
      <line key={i} x1="75" y1="12" x2="75" y2={i%4 ? 16 : 20}
        transform={`rotate(${(i-12)*3.55} 75 88)`} strokeWidth={i%4 ? .8 : 1.5} stroke={i>=20?'#aa351c':'#493017'}/>)}
    <g textAnchor="middle" fill="#402912" fontFamily="monospace" fontSize="8">
      <text x="34" y="43">−60</text><text x="51" y="33">−45</text>
      <text x="75" y="29">−30</text><text x="99" y="33">−15</text>
      <text x="117" y="43" fill="#992a0e">0</text>
      <text x="75" y="53" fontSize="11" letterSpacing="2">{side ? 'R' : 'L'}</text>
    </g>
    <line ref={needle} x1="75" y1="88" x2="75" y2="14" stroke="#2d190d" strokeWidth="1.6" transform="rotate(-43 75 88)"/>
    <circle cx="75" cy="81" r="14" fill="#382415"/>
  </svg>;
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const percent = Math.round(value * 100) + '%';
  return <input type="range" min={0} max={100} step={1} value={Math.round(value * 100)}
    style={{ '--level': percent } as CSSProperties} aria-label={label} aria-valuetext={percent}
    onChange={e => onChange(e.currentTarget.valueAsNumber / 100)}/>;
}

export default function SoundPanel({ sound, active, reduced }: { sound: SpeakerControls; active: boolean; reduced: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const outside = useRef(false);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    node.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
    return () => node.close();
  }, []);
  const { volume, levels, changeLayer } = sound;
  return <dialog className="sound-panel" data-anchor={sound.panel} ref={dialog} aria-labelledby="sound-title"
    onCancel={e => { e.preventDefault(); sound.closePanel(); }}
    onPointerDown={e => { outside.current = e.target === e.currentTarget; }}
    onClick={e => { if (outside.current && e.target === e.currentTarget) sound.closePanel(); }}>
    <div className="sound-console">
      <div className="sound-heading">
        <h2 id="sound-title">Sound</h2>
        <button aria-label="Close sound controls" onClick={sound.closePanel}><SoundIcon name="close"/></button>
      </div>
      <div className="sound-meters">
        {[0, 1].map(side => <Meter key={side} side={side} mix={sound.mix} active={active && !reduced && volume>0}/>)}
      </div>
      <div className="sound-master">
        <button onClick={sound.mute} aria-label={volume ? 'Mute all sound' : 'Unmute all sound'}>
          <SoundIcon name={volume ? 'sound' : 'muted'}/>
        </button>
        <Slider label="Master volume" value={volume} onChange={sound.changeVolume}/>
        <span>{volume ? Math.round(volume * 100) + '%' : 'Mute'}</span>
      </div>
      <div className="ambient-heading">
        <h3>Ambience</h3>
        <button disabled={!Object.values(levels).some(layer => layer.value)} onClick={() => {
          for (const key of Object.keys(levels) as Ambience[]) changeLayer(key, 0);
        }}>All off</button>
      </div>
      {(Object.keys(ambiences) as Ambience[]).map(key => {
        const item = levels[key], value = item?.value ?? 0;
        const label = ambiences[key];
        return <div className="ambient-channel" key={key} data-active={value>0}>
          <button aria-pressed={value>0} onClick={() => changeLayer(key, value ? 0 : item?.last || .45)}>
            <SoundIcon name={key}/>{label}
          </button>
          <Slider label={label + ' level'} value={value} onChange={v => changeLayer(key, v)}/>
          <span aria-hidden="true">{item?.status === 'loading' ? '…' : value ? Math.round(value * 100) + '%' : 'Off'}</span>
          {item?.status === 'error' && <p role="alert">{label} couldn’t load. Tap to retry.</p>}
        </div>;
      })}
    </div>
  </dialog>;
}
