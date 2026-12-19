import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  VALIDATION_LIMITS,
} from './data/content';
import {
  OperationType,
  type FirestoreErrorInfo,
  type Gender,
  type LightingMode,
  type ReflectionEntry,
  type ReflectionTag,
  type SubmissionSummary,
  type UserProgressData,
} from './types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  const res = await signInWithPopup(auth, googleProvider);
  return res.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function isVerifiedAdminUser(user: User | null, hasAdminMarker: boolean): boolean {
  if (!user || !user.emailVerified) return false;
  return user.email === ADMIN_BOOTSTRAP_EMAIL || hasAdminMarker;
}

export async function checkAdminMarker(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    // Non-admin or unverified users simply receive false
    return false;
  }
}

function sanitizeDisplayName(name: string | null | undefined): string {
  const trimmed = (name ?? 'לומד/ת').trim();
  if (!trimmed) return 'לומד/ת';
  return trimmed.slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX);
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned.slice(0, 128) || 'entry_1';
}

function toMillis(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  if (typeof val === 'number') return val;
  return Date.now();
}

export async function loadCloudUserBundle(uid: string): Promise<{
  progress: UserProgressData | null;
  reflections: ReflectionEntry[];
}> {
  const userPath = `users/${uid}`;
  let progress: UserProgressData | null = null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const data = snap.data();
      progress = {
        ownerId: uid,
        displayName: sanitizeDisplayName(data.displayName),
        gender: data.gender === 'male' ? 'male' : 'female',
        lightingMode: (Number.isInteger(data.lightingMode) ? data.lightingMode : 0) as LightingMode,
        completedStations: (Array.isArray(data.completedStations) && data.completedStations.length === 4
          ? data.completedStations.map(Boolean)
          : [false, false, false, false]) as [boolean, boolean, boolean, boolean],
        riddlesSolved: (Array.isArray(data.riddlesSolved) && data.riddlesSolved.length === 8
          ? data.riddlesSolved.map(Boolean)
          : [false, false, false, false, false, false, false, false]) as [
          boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean,
        ],
        gateUnlocked: Boolean(data.gateUnlocked),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const refPath = `users/${uid}/reflections`;
  let reflections: ReflectionEntry[] = [];
  try {
    const q = query(
      collection(db, 'users', uid, 'reflections'),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    reflections = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: uid,
        tag: data.tag as ReflectionTag,
        title: String(data.title ?? ''),
        text: String(data.text ?? ''),
        riddleNumber: Number.isInteger(data.riddleNumber) ? data.riddleNumber : 0,
        createdAtMs: toMillis(data.createdAt),
        synced: true,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, refPath);
  }

  return { progress, reflections };
}

export async function saveCloudProgress(
  user: User,
  progress: Omit<UserProgressData, 'ownerId' | 'displayName'>,
  reflectionCount: number,
  latestTag: string,
  latestReflection: string,
): Promise<void> {
  if (!user.emailVerified) return;
  const uid = user.uid;
  const displayName = sanitizeDisplayName(user.displayName || user.email?.split('@')[0]);
  const userRef = doc(db, 'users', uid);
  const subRef = doc(db, 'submissions', uid);

  const completedStations: [boolean, boolean, boolean, boolean] = [
    Boolean(progress.completedStations[0]),
    Boolean(progress.completedStations[1]),
    Boolean(progress.completedStations[2]),
    Boolean(progress.completedStations[3]),
  ];
  const riddlesSolved: [boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean] = [
    Boolean(progress.riddlesSolved[0]),
    Boolean(progress.riddlesSolved[1]),
    Boolean(progress.riddlesSolved[2]),
    Boolean(progress.riddlesSolved[3]),
    Boolean(progress.riddlesSolved[4]),
    Boolean(progress.riddlesSolved[5]),
    Boolean(progress.riddlesSolved[6]),
    Boolean(progress.riddlesSolved[7]),
  ];
  const gender: Gender = progress.gender === 'male' ? 'male' : 'female';
  const lightingMode = Math.max(0, Math.min(3, Math.trunc(progress.lightingMode)));
  const safeReflectionCount = Math.max(0, Math.min(VALIDATION_LIMITS.MAX_REFLECTIONS, Math.trunc(reflectionCount)));
  const safeLatestTag = latestTag.slice(0, VALIDATION_LIMITS.LATEST_TAG_MAX);
  const safeLatestText = latestReflection.slice(0, VALIDATION_LIMITS.LATEST_REFLECTION_MAX);

  try {
    const existing = await getDoc(userRef);
    if (!existing.exists()) {
      await setDoc(userRef, {
        ownerId: uid,
        displayName,
        gender,
        lightingMode,
        completedStations,
        riddlesSolved,
        gateUnlocked: Boolean(progress.gateUnlocked),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        gender,
        lightingMode,
        completedStations,
        riddlesSolved,
        gateUnlocked: Boolean(progress.gateUnlocked),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  try {
    const existingSub = await getDoc(subRef);
    const stationsCount = completedStations.filter(Boolean).length;
    const riddlesCount = riddlesSolved.filter(Boolean).length;
    if (!existingSub.exists()) {
      await setDoc(subRef, {
        ownerId: uid,
        displayName,
        completedStationsCount: stationsCount,
        riddlesSolvedCount: riddlesCount,
        gateUnlocked: Boolean(progress.gateUnlocked),
        reflectionCount: safeReflectionCount,
        latestTag: safeLatestTag,
        latestReflection: safeLatestText,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(subRef, {
        displayName,
        completedStationsCount: stationsCount,
        riddlesSolvedCount: riddlesCount,
        gateUnlocked: Boolean(progress.gateUnlocked),
        reflectionCount: safeReflectionCount,
        latestTag: safeLatestTag,
        latestReflection: safeLatestText,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `submissions/${uid}`);
  }
}

export async function addCloudReflection(
  user: User,
  entry: { id: string; tag: ReflectionTag; title: string; text: string; riddleNumber: number },
  progress: Omit<UserProgressData, 'ownerId' | 'displayName'>,
  totalReflectionsAfter: number,
): Promise<void> {
  if (!user.emailVerified) return;
  const uid = user.uid;
  const safeId = sanitizeId(entry.id);
  const safeTitle = entry.title.trim().slice(0, VALIDATION_LIMITS.REFLECTION_TITLE_MAX);
  const safeText = entry.text.trim().slice(0, VALIDATION_LIMITS.REFLECTION_TEXT_MAX);
  const safeRiddle = Math.max(0, Math.min(8, Math.trunc(entry.riddleNumber)));

  if (!safeTitle || !safeText) return;

  // Ensure parent user document exists first (required by Master Gate exists() rule)
  await saveCloudProgress(user, progress, totalReflectionsAfter, entry.tag, safeText);

  const refPath = `users/${uid}/reflections/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'reflections', safeId), {
      ownerId: uid,
      tag: entry.tag,
      title: safeTitle,
      text: safeText,
      riddleNumber: safeRiddle,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, refPath);
  }
}

export async function deleteCloudReflection(uid: string, reflectionId: string): Promise<void> {
  const safeId = sanitizeId(reflectionId);
  const refPath = `users/${uid}/reflections/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'reflections', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, refPath);
  }
}

export async function fetchAllSubmissionsForAdmin(): Promise<SubmissionSummary[]> {
  const path = 'submissions';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ownerId: String(data.ownerId ?? d.id),
        displayName: sanitizeDisplayName(data.displayName),
        completedStationsCount: Number(data.completedStationsCount ?? 0),
        riddlesSolvedCount: Number(data.riddlesSolvedCount ?? 0),
        gateUnlocked: Boolean(data.gateUnlocked),
        reflectionCount: Number(data.reflectionCount ?? 0),
        latestTag: String(data.latestTag ?? ''),
        latestReflection: String(data.latestReflection ?? ''),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStudentReflectionsForAdmin(studentUid: string): Promise<ReflectionEntry[]> {
  const safeUid = sanitizeId(studentUid);
  const path = `users/${safeUid}/reflections`;
  try {
    const q = query(
      collection(db, 'users', safeUid, 'reflections'),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: safeUid,
        tag: data.tag as ReflectionTag,
        title: String(data.title ?? ''),
        text: String(data.text ?? ''),
        riddleNumber: Number.isInteger(data.riddleNumber) ? data.riddleNumber : 0,
        createdAtMs: toMillis(data.createdAt),
        synced: true,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
