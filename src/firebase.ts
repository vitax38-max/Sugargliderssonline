import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  orderBy,
  serverTimestamp,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { Customization, FriendEntry, MatchRecord, MinigameId, BiomeType, PlayerStats } from './types';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase client appears offline. Verify configuration.');
    }
  }
}

export function generateFriendCode(seed?: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'SG-';
  if (seed && seed.length >= 4) {
    let h = 0;
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    for (let i = 0; i < 4; i++) {
      out += chars[(h + i * 7) % chars.length];
      h = Math.floor(h / chars.length) ^ (i * 13);
    }
    return out;
  }
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export interface LoadedPlayerRecord {
  displayName: string;
  friendCode: string;
  customization: Customization;
  coins: number;
  highScore: number;
  stats: PlayerStats;
}

const DEFAULT_CUSTOMIZATION: Customization = {
  furColor: '#8b6240',
  bellyColor: '#f4e9d6',
  eyeColor: '#1c1b1d',
  earStyle: 'pointed',
  accessory: 'leaf',
  pattern: 'classic',
};

export async function loadOrCreatePlayerRecord(user: User, fallbackCustomization?: Customization): Promise<LoadedPlayerRecord> {
  const uid = user.uid;
  const profilePath = `profiles/${uid}`;
  const accountPath = `accounts/${uid}`;
  const statsPath = `stats/${uid}`;
  const friendCode = generateFriendCode(uid);
  const displayName = (user.displayName || 'Petauro').slice(0, 32);

  try {
    const profileSnap = await getDoc(doc(db, 'profiles', uid));
    const statsSnap = await getDoc(doc(db, 'stats', uid));

    if (!profileSnap.exists()) {
      const cust = fallbackCustomization || DEFAULT_CUSTOMIZATION;
      await setDoc(doc(db, 'profiles', uid), {
        uid,
        displayName,
        friendCode,
        furColor: cust.furColor,
        bellyColor: cust.bellyColor,
        eyeColor: cust.eyeColor,
        pattern: cust.pattern,
        accessory: cust.accessory,
        earStyle: cust.earStyle,
        coins: 50,
        highScore: 0,
        updatedAt: serverTimestamp(),
      });
    }

    const accountSnap = await getDoc(doc(db, 'accounts', uid));
    if (!accountSnap.exists()) {
      const acctData: Record<string, unknown> = {
        uid,
        email: (user.email || '').slice(0, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (user.photoURL) acctData.photoURL = user.photoURL.slice(0, 500);
      await setDoc(doc(db, 'accounts', uid), acctData);
    }

    let stats: PlayerStats = {
      uid,
      glidesTotal: 0,
      fruitsCollected: 0,
      bubblesPopped: 0,
      minigamesWon: 0,
      minigamesPlayed: 0,
    };

    if (!statsSnap.exists()) {
      await setDoc(doc(db, 'stats', uid), {
        ...stats,
        updatedAt: serverTimestamp(),
      });
    } else {
      const sd = statsSnap.data();
      stats = {
        uid,
        glidesTotal: Number(sd.glidesTotal) || 0,
        fruitsCollected: Number(sd.fruitsCollected) || 0,
        bubblesPopped: Number(sd.bubblesPopped) || 0,
        minigamesWon: Number(sd.minigamesWon) || 0,
        minigamesPlayed: Number(sd.minigamesPlayed) || 0,
      };
    }

    const pd = (await getDoc(doc(db, 'profiles', uid))).data();
    return {
      displayName: String(pd?.displayName || displayName),
      friendCode: String(pd?.friendCode || friendCode),
      customization: {
        furColor: String(pd?.furColor || DEFAULT_CUSTOMIZATION.furColor),
        bellyColor: String(pd?.bellyColor || DEFAULT_CUSTOMIZATION.bellyColor),
        eyeColor: String(pd?.eyeColor || DEFAULT_CUSTOMIZATION.eyeColor),
        earStyle: (pd?.earStyle || 'pointed') as Customization['earStyle'],
        accessory: (pd?.accessory || 'leaf') as Customization['accessory'],
        pattern: (pd?.pattern || 'classic') as Customization['pattern'],
      },
      coins: Number(pd?.coins) || 0,
      highScore: Number(pd?.highScore) || 0,
      stats,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${profilePath}|${accountPath}|${statsPath}`);
  }
}

export async function saveProfileToCloud(
  uid: string,
  payload: { displayName: string; customization: Customization; coins: number; highScore: number },
): Promise<void> {
  const path = `profiles/${uid}`;
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      displayName: payload.displayName.slice(0, 32),
      furColor: payload.customization.furColor,
      bellyColor: payload.customization.bellyColor,
      eyeColor: payload.customization.eyeColor,
      pattern: payload.customization.pattern,
      accessory: payload.customization.accessory,
      earStyle: payload.customization.earStyle,
      coins: Math.max(0, Math.floor(payload.coins)),
      highScore: Math.max(0, Math.floor(payload.highScore)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveStatsToCloud(stats: PlayerStats): Promise<void> {
  const path = `stats/${stats.uid}`;
  try {
    await updateDoc(doc(db, 'stats', stats.uid), {
      glidesTotal: Math.max(0, Math.floor(stats.glidesTotal)),
      fruitsCollected: Math.max(0, Math.floor(stats.fruitsCollected)),
      bubblesPopped: Math.max(0, Math.floor(stats.bubblesPopped)),
      minigamesWon: Math.max(0, Math.floor(stats.minigamesWon)),
      minigamesPlayed: Math.max(0, Math.floor(stats.minigamesPlayed)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordMatchToCloud(
  uid: string,
  minigame: MinigameId,
  biome: BiomeType,
  score: number,
  won: boolean,
  durationSec: number,
): Promise<void> {
  const matchId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `stats/${uid}/matches/${matchId}`;
  try {
    await setDoc(doc(db, 'stats', uid, 'matches', matchId), {
      uid,
      minigame,
      biome,
      score: Math.max(0, Math.floor(score)),
      won,
      durationSec: Math.max(0, Math.floor(durationSec)),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadFriends(uid: string): Promise<FriendEntry[]> {
  const path = `accounts/${uid}/friends`;
  try {
    const q = query(collection(db, 'accounts', uid, 'friends'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        friendUid: String(data.friendUid),
        displayName: String(data.displayName),
        friendCode: String(data.friendCode),
        addedAt: data.addedAt?.toDate ? data.addedAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addFriendByCode(uid: string, code: string): Promise<FriendEntry | null> {
  const clean = code.trim().toUpperCase();
  if (!/^[A-Z0-9\-]{4,16}$/.test(clean)) return null;
  try {
    const q = query(collection(db, 'profiles'), where('friendCode', '==', clean), limit(1));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const target = snap.docs[0].data();
    const friendUid = String(target.uid);
    if (friendUid === uid) return null;
    const entry = {
      friendUid,
      displayName: String(target.displayName).slice(0, 32),
      friendCode: String(target.friendCode),
      addedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'accounts', uid, 'friends', friendUid), entry);
    return {
      friendUid,
      displayName: entry.displayName,
      friendCode: entry.friendCode,
      addedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `accounts/${uid}/friends`);
  }
}

export async function removeFriend(uid: string, friendUid: string): Promise<void> {
  const path = `accounts/${uid}/friends/${friendUid}`;
  try {
    await deleteDoc(doc(db, 'accounts', uid, 'friends', friendUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadRecentMatches(uid: string): Promise<MatchRecord[]> {
  const path = `stats/${uid}/matches`;
  try {
    const q = query(collection(db, 'stats', uid, 'matches'), orderBy('createdAt', 'desc'), limit(10));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid),
        minigame: data.minigame as MinigameId,
        biome: data.biome as BiomeType,
        score: Number(data.score) || 0,
        won: Boolean(data.won),
        durationSec: Number(data.durationSec) || 0,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export { signInWithPopup, signOut, onAuthStateChanged };
