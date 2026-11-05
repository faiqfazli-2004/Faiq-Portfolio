export const foamDesigns = ['Love', 'Swan', 'Pegasus', 'Rabbit'] as const;
export type FoamDesign = typeof foamDesigns[number];
export const foamArtwork = (design: FoamDesign) => '/artwork/foam/' + design.toLowerCase() + '.svg';
