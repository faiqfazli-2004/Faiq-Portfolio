import type { Section } from '../lib/machine';
import type { SpeakerSide } from '../lib/speakers';
import type { Transport } from '../lib/player';

export type DeskHover = Transport | Section | 'ALBUM' | 'COFFEE' | 'PENCIL' | 'PEN' | SpeakerSide;

export function hoverTarget<T extends string>(
  event: { pointerType: string; stopPropagation: () => void },
  target: T | null,
  idle: boolean,
): T | null {
  // R3F delivers all ray intersections; farther objects must not overwrite this hit.
  event.stopPropagation();
  return event.pointerType === 'touch' || (!idle && target !== 'LAMP' && target !== 'PENCIL' && target !== 'PEN' && target !== 'left' && target !== 'right') ? null : target;
}
