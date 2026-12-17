import { useEffect, useRef, useState, type RefObject } from 'react';
import { initialVolume, level, SpeakerMix, wheelVolume, type Ambience, type SpeakerSide } from '../lib/speakers';
import type { createSoundEffects } from '../lib/soundEffects';

type LayerSetting = { value: number; last: number; status: 'off' | 'loading' | 'on' | 'error' };
type Levels = Partial<Record<Ambience, LayerSetting>>;

export function useSpeakers(audio: RefObject<HTMLAudioElement | null>, effects: RefObject<ReturnType<typeof createSoundEffects> | null>) {
  const [mix] = useState(() => new SpeakerMix());
  const [volume, setVolume] = useState(initialVolume);
  const [levels, setLevels] = useState<Levels>({});
  const settings = useRef<Levels>({});
  const lastVolume = useRef(initialVolume);
  const [panel, setPanel] = useState<SpeakerSide | 'header' | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => () => mix.dispose(), [mix]);

  function changeVolume(value: number) {
    const next = level(value);
    if (next) lastVolume.current = next;
    mix.setVolume(next, audio.current);
    effects.current?.setVolume(next);
    setVolume(next);
  }
  function update(name: Ambience, next: LayerSetting) {
    settings.current = { ...settings.current, [name]: next };
    setLevels(settings.current);
  }
  function changeLayer(name: Ambience, value: number) {
    const previous = settings.current[name];
    const next = level(value);
    const status = next ? (previous?.value ? previous.status : 'loading') : 'off';
    update(name, { value: next, last: next || previous?.last || .45, status });
    // Only a new, still-active source resolves as started. A slider drag can
    // change its level while the file is being fetched and decoded.
    void mix.setLayer(name, next).then(started => {
      const current = settings.current[name];
      if (started && current?.status === 'loading') update(name, { ...current, status: 'on' });
    }, () => {
      const current = settings.current[name];
      if (current?.value) update(name, { ...current, value: 0, status: 'error' });
    });
  }
  function closePanel() {
    setPanel(null);
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }
  function leaveDesk() {
    setPanel(null);
    mix.stopLayers();
    settings.current = {};
    setLevels({});
  }
  return {
    trigger, mix, volume, levels, panel, setPanel, changeLayer, changeVolume, closePanel, leaveDesk,
    mute: () => changeVolume(mix.volume ? 0 : lastVolume.current),
    wheel: (delta: number) => changeVolume(wheelVolume(mix.volume, delta)),
    ambient: Object.values(levels).some(setting => setting.status === 'on' && setting.value > 0),
  };
}

export type SpeakerControls = ReturnType<typeof useSpeakers>;
