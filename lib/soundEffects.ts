export type SoundEffect = 'uiHover' | 'uiSelect' | 'vinylStart' | 'vinylStop' | 'pageFlip';

type SoundEffectPlayer = Pick<
  HTMLAudioElement,
  'currentTime' | 'volume' | 'preload' | 'play' | 'pause' | 'load' | 'addEventListener' | 'removeEventListener' | 'removeAttribute'
>;

const effects: Record<SoundEffect, { src: string; volume: number }> = {
  uiHover: { src: '/sound%20effect/ui-hover.wav', volume: 0.12 },
  uiSelect: { src: '/sound%20effect/ui-select.mp3', volume: 0.2 },
  vinylStart: { src: '/sound%20effect/vinyl-start.mp3', volume: 0.28 },
  pageFlip: { src: '/sound%20effect/flipping-page.mp3', volume: 0.25 },
  vinylStop: { src: '/sound%20effect/vinyl-stop.mp3', volume: 0.22 },
};

export function createSoundEffects(
  createPlayer: (src: string) => SoundEffectPlayer = src => new Audio(src),
  warn: (message: string, error?: unknown) => void = (message, error) => console.warn(message, error),
) {
  const players = new Map<SoundEffect, SoundEffectPlayer>();
  const errorHandlers = new Map<SoundEffect, EventListener>();
  const unavailable = new Set<SoundEffect>();
  const warned = new Set<SoundEffect>();
  let disposed = false;

  const report = (effect: SoundEffect, reason: string, error?: unknown) => {
    if (warned.has(effect)) return;
    warned.add(effect);
    warn(`Sound effect "${effects[effect].src}" ${reason}.`, error);
  };

  for (const [effect, definition] of Object.entries(effects) as [SoundEffect, (typeof effects)[SoundEffect]][]) {
    try {
      const player = createPlayer(definition.src);
      player.preload = 'auto';
      player.volume = definition.volume;
      const onError: EventListener = () => {
        unavailable.add(effect);
        report(effect, 'could not be loaded');
      };
      players.set(effect, player);
      errorHandlers.set(effect, onError);
      player.addEventListener('error', onError);
      player.load();
    } catch (error) {
      unavailable.add(effect);
      report(effect, 'could not be initialized', error);
    }
  }

  return {
    setVolume(volume: number) {
      // Keep the authored effect balance at the desk's initial 35% setting.
      for (const [name, player] of players) player.volume = Math.min(1, effects[name].volume * volume / .35);
    },
    play(effect: SoundEffect) {
      if (disposed || unavailable.has(effect)) return;
      const player = players.get(effect);
      if (!player) return;
      try {
        player.currentTime = 0;
        void player.play().catch(error => report(effect, 'could not be played', error));
      } catch (error) {
        report(effect, 'could not be played', error);
      }
    },
    stop(effect: SoundEffect) {
      if (disposed) return;
      const player = players.get(effect);
      if (!player) return;
      player.pause();
      player.currentTime = 0;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const [effect, player] of players) {
        const onError = errorHandlers.get(effect);
        if (onError) player.removeEventListener('error', onError);
        player.pause();
        player.removeAttribute('src');
        player.load();
      }
      players.clear();
      errorHandlers.clear();
      unavailable.clear();
    },
  };
}
