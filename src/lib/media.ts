/**
 * SEREIN — approved production imagery.
 *
 * This module is the single bridge between the approved asset collection
 * (SER-CS-001 §6, SER-ASSET-001 v1.0 — Hybrid Path C) and the pages.
 * Masters stay untouched in `src/assets/images/`; Astro generates all
 * responsive derivatives at build time.
 *
 * SER-IMG-001 … 007 are owner-approved generated imagery and are
 * illustrative. SER-IMG-008 … 009 are licensed supporting photographs and are
 * never presented as documentation of SEREIN.
 */

import type { ImageMetadata } from 'astro';

import type { ImageSlotId } from '../config/serein.config';

import arrival from '../assets/images/ser-img-001-arrival.png';
import threshold from '../assets/images/ser-img-002-threshold.png';
import gardenSuite from '../assets/images/ser-img-003-garden-suite.png';
import suiteDetail from '../assets/images/ser-img-004-suite-detail.png';
import poolResidence from '../assets/images/ser-img-005-pool-residence.png';
import residenceInterior from '../assets/images/ser-img-006-residence-interior.png';
import beyondTheRetreat from '../assets/images/ser-img-007-beyond-the-retreat.jpg';
import dailyRitual from '../assets/images/ser-img-008-daily-ritual.jpg';
import materialLight from '../assets/images/ser-img-009-material-light.jpg';

export type MediaKind = 'generated' | 'licensed';

export interface MediaEntry {
  readonly id: ImageSlotId;
  readonly src: ImageMetadata;
  /** Descriptive alternative text. Never announces "image of". */
  readonly alt: string;
  /** CSS aspect-ratio value for the display frame. */
  readonly ratio: string;
  /** Desktop object-position, chosen from the inspected master. */
  readonly focal: string;
  /** Narrow-viewport object-position where the crop must shift. */
  readonly focalMobile?: string;
  readonly kind: MediaKind;
  /** Required credit line for licensed photography. */
  readonly credit?: string;
}

export const MEDIA: Record<ImageSlotId, MediaEntry> = {
  'SER-IMG-001': {
    id: 'SER-IMG-001',
    src: arrival,
    alt: 'Morning light across a limestone pavilion, its dark timber roof reflected in a still pool at the edge of the garden.',
    ratio: '16 / 9',
    focal: '58% 50%',
    focalMobile: '66% 52%',
    kind: 'generated',
  },
  'SER-IMG-002': {
    id: 'SER-IMG-002',
    src: threshold,
    alt: 'A stone threshold between garden and interior, framed by timber screens, with a shallow reflecting pool and a warm lamp glowing in the shade.',
    ratio: '4 / 5',
    focal: '62% 48%',
    focalMobile: '64% 46%',
    kind: 'generated',
  },
  'SER-IMG-003': {
    id: 'SER-IMG-003',
    src: gardenSuite,
    alt: 'A garden suite bedroom with ivory linen and dark teak, opening through timber screens onto a private courtyard pool.',
    ratio: '4 / 3',
    focal: '55% 53%',
    kind: 'generated',
  },
  'SER-IMG-004': {
    id: 'SER-IMG-004',
    src: suiteDetail,
    alt: 'A suite interior in low morning light: a timber doorway, a stone vanity, folded linen and a branch reflected in a mirror.',
    ratio: '4 / 5',
    focal: '60% 50%',
    kind: 'generated',
  },
  'SER-IMG-005': {
    id: 'SER-IMG-005',
    src: poolResidence,
    alt: 'A pool residence at mid-morning, with a green stone pool, a planted tree and open pavilions for dining and rest.',
    ratio: '16 / 9',
    focal: '44% 55%',
    focalMobile: '38% 55%',
    kind: 'generated',
  },
  'SER-IMG-006': {
    id: 'SER-IMG-006',
    src: residenceInterior,
    alt: 'An open living pavilion in a pool residence, with a linen sofa, a teak table and the pool beyond.',
    ratio: '4 / 3',
    focal: '52% 56%',
    kind: 'generated',
  },
  'SER-IMG-007': {
    id: 'SER-IMG-007',
    src: beyondTheRetreat,
    alt: 'Morning mist and golden sunlight filtering through tropical foliage over terraced rice fields and palm trees.',
    ratio: '16 / 9',
    focal: '50% 50%',
    focalMobile: '52% 50%',
    kind: 'generated',
  },
  'SER-IMG-008': {
    id: 'SER-IMG-008',
    src: dailyRitual,
    alt: 'A small ceramic cup of coffee on a teak table, with the shadow of a hand across a sunlit wall.',
    ratio: '4 / 5',
    focal: '48% 55%',
    kind: 'licensed',
    credit: 'Cup of Couple / Pexels',
  },
  'SER-IMG-009': {
    id: 'SER-IMG-009',
    src: materialLight,
    alt: 'The shadow of a tree across a pale wall, shifting between leaf and light.',
    ratio: '4 / 5',
    focal: '52% 50%',
    kind: 'licensed',
    credit: 'Dominic Kurniawan Suryaputra / Unsplash',
  },
};

export function media(id: ImageSlotId): MediaEntry {
  return MEDIA[id];
}
