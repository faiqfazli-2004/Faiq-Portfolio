export const seasons = ['Rain', 'Summer', 'Autumn', 'Snow'] as const;
export type Season = typeof seasons[number];
export const viewKey = 'faiq.window';

export function savedSeason(value: string | null): Season {
  return seasons.find(item => item === value) ?? 'Rain';
}
