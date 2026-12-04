import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';

import { getFirebaseFirestore, withTimeout } from '@/data/firebase';
import type { MissionaryDetails, MissionPhase } from '@/data/repository';
import ameliaPhoto from '../../assets/images/missionary-amelia.jpg';
import annabellePhoto from '../../assets/images/missionary-annabelle.png';
import miloPhoto from '../../assets/images/missionary-milo.png';

/**
 * Every missionary gets an 8-digit code, shown as 0000-0000.
 *
 * The person who adds a missionary owns their code. A small public card is saved at
 * missionaryDirectory/{code} so other supporters can find the missionary by code or by
 * name. The card only holds what's needed to add the missionary (name, mission, key
 * dates); updates, photos and the rest stay private in users/{uid}/missionaries.
 */

export const DIRECTORY_COLLECTION = 'missionaryDirectory';
const CODE_LENGTH = 8;
const SEARCH_LIMIT = 8;

/** What another supporter can see when they find a missionary. */
export type DirectoryEntry = {
  /** 8 digits, no dash. */
  code: string;
  title: 'Elder' | 'Sister';
  firstName: string;
  lastName: string;
  name: string;
  missionName: string;
  missionId: string;
  missionLength: string;
  phase: MissionPhase;
  /** MM/DD/YYYY */
  assignedDate?: string;
  /** MM/DD/YYYY */
  mtcDate?: string;
  companion?: string;
  area?: string;
  /** Bundled photo for demo missionaries only. */
  demoPhoto?: number;
  isDemo?: boolean;
};

type StoredDirectoryEntry = Omit<DirectoryEntry, 'demoPhoto' | 'isDemo'> & {
  ownerId: string;
  missionaryId: string;
  /** Lowercase "first last", for name search. */
  searchName: string;
  /** Lowercase last name, so "baker" finds "Amelia Baker". */
  searchLastName: string;
  updatedAt: string;
};

/** Example missionaries anyone can find, even with no Firebase data yet. */
export const demoDirectory: DirectoryEntry[] = [
  {
    code: '12345678',
    title: 'Sister',
    firstName: 'Amelia',
    lastName: 'Baker',
    name: 'Sister Amelia Baker',
    missionName: 'Alaska Anchorage Mission',
    missionId: 'alaska-anchorage',
    missionLength: '18 months',
    phase: 'serving',
    assignedDate: '01/15/2026',
    mtcDate: '04/08/2026',
    companion: 'Sister Lopez',
    area: 'Wasilla',
    demoPhoto: ameliaPhoto,
    isDemo: true,
  },
  {
    code: '24681357',
    title: 'Sister',
    firstName: 'Annabelle',
    lastName: 'Baker',
    name: 'Sister Annabelle Baker',
    missionName: 'Japan Tokyo South Mission',
    missionId: 'japan-tokyo-south',
    missionLength: '18 months',
    phase: 'assigned',
    assignedDate: '10/01/2026',
    mtcDate: '02/03/2027',
    demoPhoto: annabellePhoto,
    isDemo: true,
  },
  {
    code: '13572468',
    title: 'Elder',
    firstName: 'Milo',
    lastName: 'Thatch',
    name: 'Elder Milo Thatch',
    missionName: 'Peru Lima North Mission',
    missionId: 'peru-lima-north',
    missionLength: '24 months',
    phase: 'serving',
    assignedDate: '06/10/2025',
    mtcDate: '09/03/2025',
    companion: 'Elder Quispe',
    area: 'Los Olivos',
    demoPhoto: miloPhoto,
    isDemo: true,
  },
];

/** Preview mode keeps its directory in memory so nothing touches Firebase. */
const previewDirectory = new Map<string, DirectoryEntry>();

/** "12345678" → "1234-5678". Partial input is formatted as far as it goes. */
export function formatMissionaryCode(code?: string): string {
  const digits = (code ?? '').replace(/\D/g, '').slice(0, CODE_LENGTH);
  return digits.length > 4 ? `${digits.slice(0, 4)}-${digits.slice(4)}` : digits;
}

/** Digits only, or null when the text isn't a full 8-digit code. */
export function parseMissionaryCode(text: string): string | null {
  const digits = text.replace(/[\s-]/g, '');
  return /^\d{8}$/.test(digits) ? digits : null;
}

/** True when the search box looks like someone is typing a code. */
export function looksLikeCode(text: string): boolean {
  return /^[\d\s-]+$/.test(text.trim()) && /\d/.test(text);
}

function randomCode(): string {
  // Never start with 0 so the code always reads as 8 digits.
  let code = String(1 + Math.floor(Math.random() * 9));
  while (code.length < CODE_LENGTH) code += String(Math.floor(Math.random() * 10));
  return code;
}

const isDemoCode = (code: string) => demoDirectory.some((entry) => entry.code === code);

function findCoreDate(missionary: MissionaryDetails, id: 'core-assigned' | 'core-mtc') {
  return missionary.moments.find((moment) => moment.id === id)?.when;
}

function toStoredEntry(ownerId: string, missionary: MissionaryDetails, code: string): StoredDirectoryEntry {
  const assignedDate = findCoreDate(missionary, 'core-assigned');
  const mtcDate = findCoreDate(missionary, 'core-mtc');
  const { companion, area } = missionary.missionDetails;
  return {
    code,
    ownerId,
    missionaryId: missionary.id,
    title: missionary.title === 'Sister' ? 'Sister' : 'Elder',
    firstName: missionary.firstName,
    lastName: missionary.lastName,
    name: missionary.name,
    missionName: missionary.missionName,
    missionId: missionary.missionId,
    missionLength: missionary.missionLength,
    phase: missionary.phase,
    ...(assignedDate ? { assignedDate } : {}),
    ...(mtcDate ? { mtcDate } : {}),
    ...(companion ? { companion } : {}),
    ...(area ? { area } : {}),
    searchName: `${missionary.firstName} ${missionary.lastName}`.trim().toLowerCase(),
    searchLastName: missionary.lastName.trim().toLowerCase(),
    updatedAt: new Date().toISOString(),
  };
}

function fromStored(value: Record<string, unknown>): DirectoryEntry | null {
  const code = typeof value.code === 'string' ? value.code : '';
  const firstName = typeof value.firstName === 'string' ? value.firstName : '';
  if (!code || !firstName) return null;
  const text = (key: string) => (typeof value[key] === 'string' ? value[key] as string : '');
  return {
    code,
    title: text('title') === 'Sister' ? 'Sister' : 'Elder',
    firstName,
    lastName: text('lastName'),
    name: text('name') || `${text('title')} ${firstName} ${text('lastName')}`.trim(),
    missionName: text('missionName'),
    missionId: text('missionId'),
    missionLength: text('missionLength'),
    phase: (text('phase') || 'assigned') as MissionPhase,
    ...(text('assignedDate') ? { assignedDate: text('assignedDate') } : {}),
    ...(text('mtcDate') ? { mtcDate: text('mtcDate') } : {}),
    ...(text('companion') ? { companion: text('companion') } : {}),
    ...(text('area') ? { area: text('area') } : {}),
  };
}

/** Explains a failed directory write in the console, so a rules problem isn't silent. */
export function warnDirectoryError(message: string, error: unknown) {
  if ((error as { code?: string })?.code === 'permission-denied') {
    console.error(
      `${message} Firestore rules are blocking the ${DIRECTORY_COLLECTION} collection. `
      + 'Publish missionminded/firestore.rules in Firebase Console > Firestore Database > Rules.',
      error,
    );
    return;
  }
  console.warn(message, error);
}

/** Picks an unused code and saves the missionary's directory card. Returns the code. */
export async function claimMissionaryCode(ownerId: string, missionary: MissionaryDetails, isPreview: boolean): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode();
    if (isDemoCode(code)) continue;
    if (isPreview) {
      if (previewDirectory.has(code)) continue;
      const stored = toStoredEntry(ownerId, missionary, code);
      previewDirectory.set(code, fromStored(stored)!);
      return code;
    }
    const reference = doc(getFirebaseFirestore(), DIRECTORY_COLLECTION, code);
    const existing = await withTimeout(getDoc(reference), 10_000, 'directory-timeout');
    if (existing.exists()) continue;
    await withTimeout(setDoc(reference, toStoredEntry(ownerId, missionary, code)), 10_000, 'directory-timeout');
    return code;
  }
  throw new Error('Could not pick a missionary code. Try again.');
}

/** Keeps the public card in step after the owner edits the missionary. Best effort. */
export async function syncDirectoryEntry(ownerId: string, missionary: MissionaryDetails, isPreview: boolean) {
  const code = missionary.code;
  if (!code || !missionary.isCodeOwner) return;
  if (isPreview) {
    previewDirectory.set(code, fromStored(toStoredEntry(ownerId, missionary, code))!);
    return;
  }
  try {
    await setDoc(doc(getFirebaseFirestore(), DIRECTORY_COLLECTION, code), toStoredEntry(ownerId, missionary, code));
  } catch (error) {
    warnDirectoryError('Could not update the missionary directory.', error);
  }
}

/** Removes the public card when the owner deletes the missionary. Best effort. */
export async function deleteDirectoryEntry(missionary: MissionaryDetails | undefined, isPreview: boolean) {
  if (!missionary?.code || !missionary.isCodeOwner) return;
  if (isPreview) {
    previewDirectory.delete(missionary.code);
    return;
  }
  try {
    await deleteDoc(doc(getFirebaseFirestore(), DIRECTORY_COLLECTION, missionary.code));
  } catch (error) {
    warnDirectoryError('Could not remove the missionary from the directory.', error);
  }
}

/**
 * Finds missionaries by 8-digit code (exact) or by first/last name (starts with).
 * Demo missionaries are always included so the search works on a fresh account.
 */
export async function searchMissionaryDirectory(text: string, isPreview: boolean): Promise<DirectoryEntry[]> {
  const search = text.trim().toLowerCase().replace(/\s+/g, ' ');
  const code = parseMissionaryCode(search);
  const nameMatches = (entry: DirectoryEntry) => {
    const full = `${entry.firstName} ${entry.lastName}`.toLowerCase();
    return full.startsWith(search) || entry.lastName.toLowerCase().startsWith(search)
      || entry.name.toLowerCase().startsWith(search);
  };
  const local = [...demoDirectory, ...previewDirectory.values()]
    .filter((entry) => (code ? entry.code === code : nameMatches(entry)));

  if (isPreview || (!code && search.length < 2)) return local.slice(0, SEARCH_LIMIT);

  const db = getFirebaseFirestore();
  const remote: DirectoryEntry[] = [];
  try {
    if (code) {
      const snapshot = await withTimeout(getDoc(doc(db, DIRECTORY_COLLECTION, code)), 10_000, 'directory-timeout');
      const entry = snapshot.exists() ? fromStored(snapshot.data()) : null;
      if (entry) remote.push(entry);
    } else {
      const directory = collection(db, DIRECTORY_COLLECTION);
      const prefix = (field: string) => query(
        directory,
        where(field, '>=', search),
        where(field, '<=', `${search}\uf8ff`),
        limit(SEARCH_LIMIT),
      );
      const [byName, byLastName] = await withTimeout(
        Promise.all([getDocs(prefix('searchName')), getDocs(prefix('searchLastName'))]),
        10_000,
        'directory-timeout',
      );
      for (const item of [...byName.docs, ...byLastName.docs]) {
        const entry = fromStored(item.data());
        if (entry) remote.push(entry);
      }
    }
  } catch (error) {
    warnDirectoryError('Missionary search failed.', error);
    if (!local.length) throw error;
  }

  const seen = new Set<string>();
  return [...local, ...remote]
    .filter((entry) => !seen.has(entry.code) && seen.add(entry.code))
    .slice(0, SEARCH_LIMIT);
}
