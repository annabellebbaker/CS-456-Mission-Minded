import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { getBundledMissionCatalog } from '@/data/mission-catalog';
import { getMissionRegion } from '@/data/mission-regions';
import type { BoundaryState } from '@/data/mission-boundary-loader';
import type { MissionBoundary } from '@/data/repository';
import { loadTemples, templesInBoundary, type Temple } from '@/data/temples';

type CityPoint = { latitude: number; longitude: number };
export type NearestTempleState =
  | { status: 'loading'; temple?: undefined }
  | { status: 'ready'; temple: Temple }
  | { status: 'no-temple'; temple?: undefined }
  | { status: 'unavailable'; temple?: undefined };

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const cityPointCache = new Map<string, CityPoint | null>();
const pendingCityPoints = new Map<string, Promise<CityPoint | null>>();
let lastGeocodeRequest = 0;

function normalize(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function missionCity(missionId: string, missionName: string) {
  const catalogEntry = getBundledMissionCatalog().find((entry) => entry.id === missionId);
  const sourceName = catalogEntry?.sourceName ?? missionName.replace(/\bmission\b/gi, '').trim();
  const region = getMissionRegion(missionName);
  let city = normalize(sourceName);
  if (region) {
    const normalizedRegion = normalize(region);
    if (city.startsWith(`${normalizedRegion} `)) city = city.slice(normalizedRegion.length).trim();
  }
  city = city.replace(/\s+(north|south|east|west|central|northeast|northwest|southeast|southwest)$/, '').trim();
  return city;
}

async function geocodeCity(city: string, region: string) {
  const key = `${city},${normalize(region)}`;
  if (cityPointCache.has(key)) return cityPointCache.get(key) ?? null;
  const pending = pendingCityPoints.get(key);
  if (pending) return pending;

  const request = (async (): Promise<CityPoint | null> => {
    try {
      const stored = await AsyncStorage.getItem(`missionCityPoint:v1:${key}`);
      if (stored) {
        const point = JSON.parse(stored) as CityPoint;
        if (Number.isFinite(point.latitude) && Number.isFinite(point.longitude)) return point;
      }
    } catch {
      // Use the live lookup if the device cache is unavailable.
    }

    const wait = lastGeocodeRequest + 1100 - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastGeocodeRequest = Date.now();
    try {
      const url = `${NOMINATIM_URL}?${new URLSearchParams({
        q: `${city}, ${region}`,
        format: 'jsonv2',
        limit: '1',
      }).toString()}`;
      const response = await fetch(url);
      if (!response.ok) return null;
      const results = await response.json();
      const result = Array.isArray(results) ? results[0] : null;
      const latitude = Number(result?.lat);
      const longitude = Number(result?.lon);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
      const point = { latitude, longitude };
      cityPointCache.set(key, point);
      void AsyncStorage.setItem(`missionCityPoint:v1:${key}`, JSON.stringify(point)).catch(() => undefined);
      return point;
    } catch {
      return null;
    }
  })().then((point) => {
    cityPointCache.set(key, point);
    pendingCityPoints.delete(key);
    return point;
  });
  pendingCityPoints.set(key, request);
  return request;
}

function distanceKm(first: CityPoint, second: CityPoint) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const latitudeDelta = radians(second.latitude - first.latitude);
  const longitudeDelta = radians(second.longitude - first.longitude);
  const a = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(first.latitude)) * Math.cos(radians(second.latitude))
    * Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function findNearestMissionTemple(
  missionId: string,
  missionName: string,
  boundary: MissionBoundary,
): Promise<Temple | null> {
  const temples = templesInBoundary(await loadTemples(), boundary);
  if (!temples.length) return null;
  const city = missionCity(missionId, missionName);
  const region = getMissionRegion(missionName);
  if (!city || !region) return temples[0];
  const cityPoint = await geocodeCity(city, region);
  if (!cityPoint) {
    const exactCityMatches = temples.filter((temple) => normalize(temple.name).startsWith(`${city} `));
    return exactCityMatches[0] ?? temples[0];
  }

  return temples.reduce((closest, temple) => {
    const templeDistance = distanceKm(cityPoint, temple);
    return !closest || templeDistance < distanceKm(cityPoint, closest) ? temple : closest;
  }, null as Temple | null);
}

export function useNearestMissionTemple(
  missionId: string,
  missionName: string,
  boundaryState: BoundaryState,
): NearestTempleState {
  const [state, setState] = useState<NearestTempleState>({ status: 'loading' });
  const boundary = boundaryState.status === 'ready' ? boundaryState.boundary : null;

  useEffect(() => {
    let active = true;
    if (!boundary) {
      setState(boundaryState.status === 'loading' ? { status: 'loading' } : { status: 'unavailable' });
      return () => { active = false; };
    }
    setState({ status: 'loading' });
    void findNearestMissionTemple(missionId, missionName, boundary)
      .then((temple) => {
        if (active) setState(temple ? { status: 'ready', temple } : { status: 'no-temple' });
      })
      .catch(() => { if (active) setState({ status: 'unavailable' }); });
    return () => { active = false; };
  }, [boundary, boundaryState.status, missionId, missionName]);

  return state;
}
