import { collection, getDocs } from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { getFirebaseFirestore } from '@/data/firebase';
import type { MissionBoundary } from '@/data/repository';

export type Temple = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  status?: string;
  sourceUrl?: string;
};

const TEMPLE_COLLECTION = 'temples';
let templeCache: Temple[] | null = null;
let templeRequest: Promise<Temple[]> | null = null;

function isTemple(value: unknown, id: string): value is Temple {
  if (!value || typeof value !== 'object') return false;
  const temple = value as Partial<Temple>;
  return typeof temple.name === 'string'
    && typeof temple.latitude === 'number'
    && Number.isFinite(temple.latitude)
    && typeof temple.longitude === 'number'
    && Number.isFinite(temple.longitude)
    && temple.latitude >= -90 && temple.latitude <= 90
    && temple.longitude >= -180 && temple.longitude <= 180
    && (temple.status === undefined || typeof temple.status === 'string')
    && (temple.sourceUrl === undefined || typeof temple.sourceUrl === 'string')
    && !!id;
}

/** Reads the public temple directory, cached for this app session. */
export function loadTemples(): Promise<Temple[]> {
  if (templeCache) return Promise.resolve(templeCache);
  if (templeRequest) return templeRequest;

  templeRequest = getDocs(collection(getFirebaseFirestore(), TEMPLE_COLLECTION))
    .then((snapshot) => snapshot.docs
      .filter((item) => isTemple(item.data(), item.id))
      .map((item) => ({ id: item.id, ...item.data() }) as Temple)
      .sort((a, b) => a.name.localeCompare(b.name)))
    .then((temples) => {
      templeCache = temples;
      return temples;
    })
    .catch((error) => {
      console.warn('Could not load temple markers from Firestore. Check the temples collection and its read rules.', error);
      return [];
    })
    .finally(() => { templeRequest = null; });
  return templeRequest;
}

function missionLongitude(longitude: number, boundary: MissionBoundary) {
  return boundary.bbox[0] < -180 && longitude > 0 ? longitude - 360 : longitude;
}

function containsPoint(ring: number[][], longitude: number, latitude: number) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects = (yi > latitude) !== (yj > latitude)
      && longitude < ((xj - xi) * (latitude - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/** Mission boundary polygons are approximate; this is a best-effort marker filter. */
export function templesInBoundary(temples: Temple[], boundary: MissionBoundary) {
  return temples.filter((temple) => {
    const longitude = missionLongitude(temple.longitude, boundary);
    const [west, south, east, north] = boundary.bbox;
    if (longitude < west || longitude > east || temple.latitude < south || temple.latitude > north) return false;
    return boundary.geometry.coordinates.some((polygon) => containsPoint(polygon[0], longitude, temple.latitude));
  });
}

export function useMissionTemples(boundary: MissionBoundary) {
  const [temples, setTemples] = useState<Temple[]>(() => templeCache ? templesInBoundary(templeCache, boundary) : []);

  useEffect(() => {
    let active = true;
    void loadTemples().then((allTemples) => {
      if (active) setTemples(templesInBoundary(allTemples, boundary));
    });
    return () => { active = false; };
  }, [boundary]);

  return temples;
}
