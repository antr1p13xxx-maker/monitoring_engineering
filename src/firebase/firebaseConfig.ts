import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  enableNetwork,
  doc,
  getDocFromServer,
  Firestore
} from 'firebase/firestore';
import { getAuth, signInAnonymously } from 'firebase/auth';
import configData from '../../firebase-applet-config.json';

export interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  storageBucket: string;
  messagingSenderId: string;
  measurementId?: string;
  oAuthClientId?: string;
  recaptchaSiteKey?: string;
  firestoreDatabaseId?: string;
}

const typedConfigData = configData as FirebaseAppletConfig;

// Read active config (with optional localStorage override for flexible in-app configuration)
const getActiveConfig = (): FirebaseAppletConfig => {
  if (typeof localStorage === 'undefined') return typedConfigData;
  try {
    const saved = localStorage.getItem('custom_firebase_config');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.projectId === typedConfigData.projectId && parsed.apiKey) {
        return { ...typedConfigData, ...parsed };
      }
    }
  } catch (e) {
    console.warn('Error reading custom firebase config from localStorage:', e);
  }
  return typedConfigData;
};

export const firebaseConfig: FirebaseAppletConfig = getActiveConfig();

// Initialize Firebase App
export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Initialize Firestore with IndexedDB persistent local cache (multi-tab safe)
const namedDatabaseId = (firebaseConfig.firestoreDatabaseId || '').trim();
const hasNamedDatabase = namedDatabaseId !== '' && namedDatabaseId !== '(default)';

const isBrowser = typeof window !== 'undefined';

function createFirestoreInstance(): Firestore {
  // Force HTTPS long-polling in browsers to avoid WebChannel streaming stalls
  // behind proxies, antivirus scanners, or iframe environments (10s timeout errors).
  const transportSettings = isBrowser
    ? {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: {
          timeoutSeconds: 25
        }
      }
    : {};

  try {
    const localCache = isBrowser
      ? persistentLocalCache({
          tabManager: persistentMultipleTabManager()
        })
      : memoryLocalCache();
    const settings = {
      localCache,
      ...transportSettings
    };
    return hasNamedDatabase
      ? initializeFirestore(app, settings, namedDatabaseId)
      : initializeFirestore(app, settings);
  } catch (err) {
    console.warn('Persistent Firestore cache unavailable, falling back to memory cache:', err);
    try {
      const fallbackSettings = {
        localCache: memoryLocalCache(),
        ...transportSettings
      };
      return hasNamedDatabase
        ? initializeFirestore(app, fallbackSettings, namedDatabaseId)
        : initializeFirestore(app, fallbackSettings);
    } catch {
      return hasNamedDatabase
        ? getFirestore(app, namedDatabaseId)
        : getFirestore(app);
    }
  }
}

export const db = createFirestoreInstance();

// Initialize Firebase Auth
export const auth = getAuth(app);

// Auto-authenticate anonymously to support authenticated rules (handles disabled state gracefully)
if (isBrowser) {
  signInAnonymously(auth).catch((err) => {
    console.info('Firebase anonymous auth status (optional):', err.message);
  });
}

export type FirestoreConnectionStatus = 'connecting' | 'connected' | 'offline' | 'quota_exceeded';

let currentFirestoreStatus: FirestoreConnectionStatus =
  typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'connecting';
const firestoreStatusListeners = new Set<(status: FirestoreConnectionStatus) => void>();

function setFirestoreStatus(next: FirestoreConnectionStatus): void {
  if (currentFirestoreStatus === next) return;
  currentFirestoreStatus = next;
  firestoreStatusListeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // Ignore listener error
    }
  });
}

export function getFirestoreStatus(): FirestoreConnectionStatus {
  return currentFirestoreStatus;
}

export function isFirestoreQuotaExceeded(): boolean {
  return currentFirestoreStatus === 'quota_exceeded';
}

export function subscribeFirestoreStatus(
  listener: (status: FirestoreConnectionStatus) => void
): () => void {
  firestoreStatusListeners.add(listener);
  listener(currentFirestoreStatus);
  return () => {
    firestoreStatusListeners.delete(listener);
  };
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: string }).code || '').toLowerCase();
  const msg = String((err as { message?: string }).message || '').toLowerCase();
  return (
    code === 'resource-exhausted' ||
    msg.includes('quota exceeded') ||
    msg.includes('resource_exhausted')
  );
}

export function reportFirestoreError(err: unknown): void {
  if (isQuotaExceededError(err)) {
    setFirestoreStatus('quota_exceeded');
    return;
  }
  const code = String((err as { code?: string }).code || '').toLowerCase();
  const msg = String((err as { message?: string }).message || '').toLowerCase();
  if (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore')
  ) {
    if (currentFirestoreStatus !== 'quota_exceeded') {
      setFirestoreStatus('offline');
    }
  }
}

export function reportFirestoreConnected(): void {
  setFirestoreStatus('connected');
}

export function saveCustomFirebaseConfig(newConfig: Partial<FirebaseAppletConfig>): void {
  try {
    const merged = { ...firebaseConfig, ...newConfig };
    localStorage.setItem('custom_firebase_config', JSON.stringify(merged));
    window.location.reload();
  } catch (e) {
    console.error('Failed to save custom firebase config:', e);
  }
}

export function resetToDefaultFirebaseConfig(): void {
  try {
    localStorage.removeItem('custom_firebase_config');
    window.location.reload();
  } catch (e) {
    console.error('Failed to reset firebase config:', e);
  }
}

let activeConnectionCheck: Promise<boolean> | null = null;
let hasRetriedInitialHandshake = false;

// Test Connection to Firestore (Skill Mandatory Requirement)
export async function testFirestoreConnection(): Promise<boolean> {
  if (!isBrowser) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    setFirestoreStatus('offline');
    return false;
  }
  if (activeConnectionCheck) {
    return activeConnectionCheck;
  }
  activeConnectionCheck = (async () => {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      hasRetriedInitialHandshake = false;
      setFirestoreStatus('connected');
      console.info('Firebase Firestore connected successfully to project:', firebaseConfig.projectId);
      return true;
    } catch (error: unknown) {
      reportFirestoreError(error);
      const msg = error instanceof Error ? error.message : String(error);
      if (isQuotaExceededError(error)) {
        console.warn('Firestore daily Spark quota exceeded. Operating with local cache until quota resets.');
      } else if (msg.includes('the client is offline') || msg.includes('Could not reach Cloud Firestore')) {
        console.warn('Firebase client is offline or network issue:', msg);
        if (!hasRetriedInitialHandshake && typeof navigator !== 'undefined' && navigator.onLine) {
          hasRetriedInitialHandshake = true;
          window.setTimeout(() => {
            enableNetwork(db)
              .catch(() => undefined)
              .finally(() => {
                void testFirestoreConnection();
              });
          }, 2500);
        }
      } else {
        console.info('Firestore handshake:', msg);
      }
      return false;
    } finally {
      activeConnectionCheck = null;
    }
  })();
  return activeConnectionCheck;
}

if (isBrowser) {
  window.addEventListener('online', () => {
    hasRetriedInitialHandshake = false;
    setFirestoreStatus('connecting');
    enableNetwork(db)
      .catch(() => undefined)
      .finally(() => {
        void testFirestoreConnection();
      });
  });
  window.addEventListener('offline', () => {
    if (currentFirestoreStatus !== 'quota_exceeded') {
      setFirestoreStatus('offline');
    }
  });
  // Run initial test connection check
  void testFirestoreConnection();
}
