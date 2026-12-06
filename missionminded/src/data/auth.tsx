import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

import { getFirebaseAuth, getFirebaseFirestore } from '@/data/firebase';
import { deletePhoto, savePhoto, type PickedPhoto } from '@/data/photo-store';

export type UserPreferences = { feedNotifications: Record<string, boolean> };
export type User = {
  id: string;
  name: string;
  email: string;
  ward: string;
  profilePhotoUrl?: string;
  profilePhotoPath?: string;
  preferences: UserPreferences;
};

/** Dev-only signed-in user that runs on sample data, no Firebase needed. */
export const PREVIEW_USER_ID = 'preview';

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  setupError: string;
  signIn: (email: string, password: string) => Promise<void>;
  createAccount: (name: string, email: string, password: string) => Promise<void>;
  updateAccountProfile: (profile: { name: string; photo?: PickedPhoto }) => Promise<void>;
  updatePreferences: (preferences: Partial<UserPreferences>) => Promise<void>;
  signOut: () => Promise<void>;
  /** Dev only: skip login and browse the app with sample missionaries. */
  previewWithSampleData: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [setupError, setSetupError] = useState('');

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;

    try {
      unsubscribe = onAuthStateChanged(getFirebaseAuth(), async (firebaseUser) => {
        if (!firebaseUser) {
          setUser(null);
          setLoading(false);
          return;
        }

        try {
          const profileRef = doc(getFirebaseFirestore(), 'users', firebaseUser.uid);
          const profile = await getDoc(profileRef);
          const profileName = profile.data()?.name;
          const fallbackName = firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Supporter';
          const profileWard = profile.data()?.ward;
          const profileData = profile.data() ?? {};
          const savedSettings = profileData.settings && typeof profileData.settings === 'object'
            ? profileData.settings as Record<string, unknown>
            : {};
          const savedFeedNotifications = savedSettings.feedNotifications && typeof savedSettings.feedNotifications === 'object'
            ? savedSettings.feedNotifications as Record<string, unknown>
            : {};

          if (!profile.exists()) {
            await setDoc(profileRef, {
              name: fallbackName,
              ward: '',
              stake: '',
              settings: { feedNotifications: {} },
            });
          }

          setUser({
            id: firebaseUser.uid,
            name: typeof profileName === 'string' && profileName.trim() ? profileName : fallbackName,
            email: firebaseUser.email ?? '',
            ward: typeof profileWard === 'string' ? profileWard : '',
            ...(typeof profileData.profilePhotoUrl === 'string' ? { profilePhotoUrl: profileData.profilePhotoUrl } : {}),
            ...(typeof profileData.profilePhotoPath === 'string' ? { profilePhotoPath: profileData.profilePhotoPath } : {}),
            preferences: {
              feedNotifications: Object.fromEntries(
                Object.entries(savedFeedNotifications).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'),
              ),
            },
          });
        } catch {
          setUser({
            id: firebaseUser.uid,
            name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Supporter',
            email: firebaseUser.email ?? '',
            ward: '',
            preferences: { feedNotifications: {} },
          });
        } finally {
          setLoading(false);
        }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Firebase could not be initialized.';
      queueMicrotask(() => {
        setSetupError(message);
        setLoading(false);
      });
    }

    return () => unsubscribe?.();
  }, []);

  const signIn = async (email: string, password: string) => {
    await signInWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
  };

  const createAccount = async (name: string, email: string, password: string) => {
    const credential = await createUserWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
    const cleanName = name.trim();
    await updateProfile(credential.user, { displayName: cleanName });
    await setDoc(doc(getFirebaseFirestore(), 'users', credential.user.uid), {
      name: cleanName,
      ward: '',
      stake: '',
      settings: { feedNotifications: {} },
    });
  };

  const updateAccountProfile = async ({ name, photo }: { name: string; photo?: PickedPhoto }) => {
    if (!user) throw new Error('Sign in to update your profile.');
    const cleanName = name.trim();
    if (!cleanName) throw new Error('Enter your name.');
    if (user.id === PREVIEW_USER_ID) {
      setUser({ ...user, name: cleanName, ...(photo ? { profilePhotoUrl: photo.uri, profilePhotoPath: undefined } : {}) });
      return;
    }

    const firebaseUser = getFirebaseAuth().currentUser;
    if (!firebaseUser) throw new Error('Sign in to update your profile.');
    const savedPhoto = photo ? await savePhoto(user.id, photo) : undefined;
    try {
      await updateProfile(firebaseUser, { displayName: cleanName });
      await updateDoc(doc(getFirebaseFirestore(), 'users', user.id), {
        name: cleanName,
        ...(savedPhoto ? { profilePhotoUrl: savedPhoto.url, profilePhotoPath: savedPhoto.path } : {}),
      });
    } catch (error) {
      if (savedPhoto) await deletePhoto(savedPhoto.path);
      if (firebaseUser.displayName !== user.name) {
        await updateProfile(firebaseUser, { displayName: user.name }).catch(() => undefined);
      }
      throw error;
    }
    if (savedPhoto && user.profilePhotoPath) await deletePhoto(user.profilePhotoPath);
    setUser({
      ...user,
      name: cleanName,
      ...(savedPhoto ? { profilePhotoUrl: savedPhoto.url, profilePhotoPath: savedPhoto.path } : {}),
    });
  };

  const updatePreferences = async (changes: Partial<UserPreferences>) => {
    if (!user) throw new Error('Sign in to update preferences.');
    const preferences = { ...user.preferences, ...changes };
    if (user.id !== PREVIEW_USER_ID) {
      await updateDoc(doc(getFirebaseFirestore(), 'users', user.id), { settings: preferences });
    }
    setUser({ ...user, preferences });
  };

  const signOut = async () => {
    if (user?.id === PREVIEW_USER_ID) {
      setUser(null);
      return;
    }
    await firebaseSignOut(getFirebaseAuth());
  };

  const previewWithSampleData = () => {
    if (!__DEV__) return;
    setUser({ id: PREVIEW_USER_ID, name: 'Preview', email: '', ward: 'Sample ward', preferences: { feedNotifications: {} } });
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, setupError, signIn, createAccount, updateAccountProfile, updatePreferences, signOut, previewWithSampleData }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
