import { useGLTF, useTexture } from '@react-three/drei';
import { useLoader } from '@react-three/fiber';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { sections } from '../lib/content';
import { foamArtwork, foamDesigns } from '../lib/foam';

export const worldUrl = '/models/world-v2.glb';
export const occlusionUrl = '/models/desk-occlusion.png';
export const reflectionUrl = '/models/world-v2-reflection.exr';
export const coverUrls = sections.map(section => `/artwork/${section.toLowerCase()}.svg`);
export const foamUrls = foamDesigns.map(foamArtwork);

export function preloadWorld() {
  useGLTF.preload(worldUrl);
  useLoader.preload(EXRLoader, reflectionUrl);
  useTexture.preload(occlusionUrl);
  useTexture.preload(coverUrls);
  useTexture.preload(foamUrls);
}

// A rejected suspense entry otherwise survives a trip through Reading Mode.
export function clearFailedAsset(error: Error) {
  const failed = (url: string) => error.message.startsWith(`Could not load ${url}:`);
  if (failed(worldUrl)) useGLTF.clear(worldUrl);
  if (failed(reflectionUrl)) useLoader.clear(EXRLoader, reflectionUrl);
  if (failed(occlusionUrl)) useTexture.clear(occlusionUrl);
  if (coverUrls.some(failed)) useTexture.clear(coverUrls);
  if (foamUrls.some(failed)) useTexture.clear(foamUrls);
}
