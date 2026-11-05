export function hoverTarget<T extends string>(
  event: { pointerType: string; stopPropagation: () => void },
  target: T | null,
  idle: boolean,
): T | null {
  // R3F delivers all ray intersections; farther objects must not overwrite this hit.
  event.stopPropagation();
  return event.pointerType === 'touch' || (!idle && target !== 'LAMP') ? null : target;
}
