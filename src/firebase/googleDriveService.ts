import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  User,
} from 'firebase/auth';
import { auth } from './firebaseConfig';

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

export const APP_DRIVE_ROOT_FOLDER_NAME = 'Engineering Monitoring Sync';
export const MAX_DRIVE_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB

const driveProvider = new GoogleAuthProvider();
DRIVE_SCOPES.forEach((scope) => driveProvider.addScope(scope));
driveProvider.setCustomParameters({ prompt: 'select_account' });

export interface DriveAuthSnapshot {
  isChecking: boolean;
  isConnected: boolean; // Has both Google user AND active in-memory access token
  needsReauth: boolean; // Google session exists or expired, token missing in memory
  user: User | null;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

export interface DriveUploadedFile {
  fileId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  webViewLink: string;
  webContentLink?: string;
  modifiedTime?: string;
  parents?: string[];
  sharedPublicly: boolean;
}

export interface DriveFileListItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  webViewLink: string;
  webContentLink?: string;
  modifiedTime: string;
  createdTime?: string;
  shared?: boolean;
  appProperties?: Record<string, string>;
}

export class DriveAuthError extends Error {
  code: 'AUTH_REQUIRED' | 'AUTH_EXPIRED';
  constructor(code: 'AUTH_REQUIRED' | 'AUTH_EXPIRED', message: string) {
    super(message);
    this.name = 'DriveAuthError';
    this.code = code;
  }
}

// Strict in-memory token cache (never stored in localStorage / sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;
let currentGoogleUser: User | null = null;
let isCheckingInitialAuth = true;
const folderIdCache = new Map<string, string>();
const authListeners = new Set<(snapshot: DriveAuthSnapshot) => void>();

function isGoogleProviderUser(user: User | null): boolean {
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'google.com');
}

function buildSnapshot(): DriveAuthSnapshot {
  const isGoogle = isGoogleProviderUser(currentGoogleUser);
  const isConnected = isGoogle && Boolean(cachedAccessToken);
  return {
    isChecking: isCheckingInitialAuth,
    isConnected,
    needsReauth: isGoogle && !cachedAccessToken && !isSigningIn,
    user: isGoogle ? currentGoogleUser : null,
    email: isGoogle ? currentGoogleUser?.email || null : null,
    displayName: isGoogle ? currentGoogleUser?.displayName || null : null,
    photoURL: isGoogle ? currentGoogleUser?.photoURL || null : null,
  };
}

function notifyAuthListeners(): void {
  const snap = buildSnapshot();
  authListeners.forEach((cb) => {
    try {
      cb(snap);
    } catch {
      // ignore subscriber errors
    }
  });
}

if (typeof window !== 'undefined') {
  onAuthStateChanged(auth, (user) => {
    isCheckingInitialAuth = false;
    if (isGoogleProviderUser(user)) {
      currentGoogleUser = user;
      if (!cachedAccessToken && !isSigningIn) {
        cachedAccessToken = null;
      }
    } else {
      currentGoogleUser = null;
      cachedAccessToken = null;
      folderIdCache.clear();
    }
    notifyAuthListeners();
  });
}

export function getDriveAuthSnapshot(): DriveAuthSnapshot {
  return buildSnapshot();
}

export function subscribeDriveAuthState(
  listener: (snapshot: DriveAuthSnapshot) => void
): () => void {
  authListeners.add(listener);
  listener(buildSnapshot());
  return () => {
    authListeners.delete(listener);
  };
}

export async function googleDriveSignIn(): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isSigningIn = true;
    notifyAuthListeners();
    const result = await signInWithPopup(auth, driveProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Tidak dapat memperoleh akses Google Drive. Silakan coba lagi.');
    }
    cachedAccessToken = credential.accessToken;
    currentGoogleUser = result.user;
    folderIdCache.clear();
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
    notifyAuthListeners();
  }
}

export async function googleDriveSignOut(): Promise<void> {
  cachedAccessToken = null;
  currentGoogleUser = null;
  folderIdCache.clear();
  try {
    await auth.signOut();
    // Re-establish anonymous session silently so Firestore continues uninterrupted
    signInAnonymously(auth).catch(() => undefined);
  } finally {
    notifyAuthListeners();
  }
}

export function getDriveAccessToken(): string | null {
  return cachedAccessToken;
}

function handleUnauthorized(): never {
  cachedAccessToken = null;
  folderIdCache.clear();
  notifyAuthListeners();
  throw new DriveAuthError(
    'AUTH_EXPIRED',
    'Sesi Google Drive berakhir. Silakan masuk ulang dengan Google.'
  );
}

function requireToken(): string {
  if (!cachedAccessToken) {
    throw new DriveAuthError(
      'AUTH_REQUIRED',
      'Hubungkan Google Drive terlebih dahulu untuk menyinkronkan file.'
    );
  }
  return cachedAccessToken;
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function sanitizeFolderName(name: string): string {
  return String(name || 'Umum')
    .trim()
    .replace(/[<>:"/\\|?*]+/g, '_')
    .slice(0, 80) || 'Umum';
}

async function driveFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = requireToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    handleUnauthorized();
  }
  return res;
}

async function findOrCreateFolder(name: string, parentId?: string): Promise<string> {
  const safeName = sanitizeFolderName(name);
  const cacheKey = `${parentId || 'root'}::${safeName}`;
  const cached = folderIdCache.get(cacheKey);
  if (cached) return cached;

  const parentClause = parentId ? `'${escapeDriveQueryValue(parentId)}' in parents and ` : `'root' in parents and `;
  const query = `${parentClause}name = '${escapeDriveQueryValue(safeName)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const searchRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name)&pageSize=5`
  );
  if (!searchRes.ok) {
    const errText = await searchRes.text().catch(() => '');
    throw new Error(`Gagal mencari folder Google Drive "${safeName}" (${searchRes.status}). ${errText}`);
  }
  const searchData = (await searchRes.json()) as { files?: Array<{ id: string; name: string }> };
  if (searchData.files && searchData.files.length > 0) {
    const id = searchData.files[0].id;
    folderIdCache.set(cacheKey, id);
    return id;
  }

  const createRes = await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: safeName,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });
  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => '');
    throw new Error(`Gagal membuat folder Google Drive "${safeName}" (${createRes.status}). ${errText}`);
  }
  const created = (await createRes.json()) as { id: string };
  folderIdCache.set(cacheKey, created.id);
  return created.id;
}

export async function ensureDriveFolderPath(subfolders: string[] = []): Promise<string> {
  let parentId = await findOrCreateFolder(APP_DRIVE_ROOT_FOLDER_NAME);
  for (const seg of subfolders) {
    const clean = seg.trim();
    if (!clean) continue;
    parentId = await findOrCreateFolder(clean, parentId);
  }
  return parentId;
}

export async function setDriveFilePublicRead(fileId: string): Promise<boolean> {
  try {
    const res = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'anyone',
          role: 'reader',
        }),
      }
    );
    return res.ok;
  } catch (err) {
    if (err instanceof DriveAuthError) throw err;
    console.warn('Could not apply public reader permission:', err);
    return false;
  }
}

export interface UploadToDriveOptions {
  subfolderPath?: string[];
  shareAnyoneWithLink?: boolean;
  appProperties?: Record<string, string>;
  onProgress?: (percent: number) => void;
}

export async function uploadFileToGoogleDrive(
  file: File,
  options: UploadToDriveOptions = {}
): Promise<DriveUploadedFile> {
  if (file.size > MAX_DRIVE_UPLOAD_BYTES) {
    throw new Error(
      `Ukuran file "${file.name}" (${(file.size / 1024 / 1024).toFixed(1)} MB) melebihi batas unggah 100 MB.`
    );
  }

  const token = requireToken();
  const folderId = await ensureDriveFolderPath(options.subfolderPath || []);
  const mimeType = file.type || 'application/octet-stream';
  const metadata: Record<string, unknown> = {
    name: file.name,
    mimeType,
    parents: [folderId],
  };
  if (options.appProperties) {
    metadata.appProperties = options.appProperties;
  }

  let uploadedId = '';

  if (file.size <= 5 * 1024 * 1024) {
    // Multipart upload for fast uploads <= 5 MB
    const boundary = `-------eng_sync_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const metaPart = JSON.stringify(metadata);
    const body = new Blob(
      [
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metaPart}\r\n`,
        `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
        file,
        `\r\n--${boundary}--`,
      ],
      { type: `multipart/related; boundary=${boundary}` }
    );
    options.onProgress?.(25);
    const res = await driveFetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink,webContentLink,modifiedTime,parents',
      {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body,
      }
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Upload "${file.name}" ke Google Drive gagal (${res.status}). ${errText}`);
    }
    options.onProgress?.(88);
    const data = (await res.json()) as { id: string };
    uploadedId = data.id;
  } else {
    // Resumable upload with real progress % for large CAD / PDF / archive files
    const initRes = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,webViewLink,webContentLink,modifiedTime,parents',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': mimeType,
          'X-Upload-Content-Length': String(file.size),
        },
        body: JSON.stringify(metadata),
      }
    );
    if (initRes.status === 401) handleUnauthorized();
    if (!initRes.ok) {
      const errText = await initRes.text().catch(() => '');
      throw new Error(`Gagal memulai upload "${file.name}" (${initRes.status}). ${errText}`);
    }
    const uploadUrl = initRes.headers.get('Location');
    if (!uploadUrl) {
      throw new Error('Google Drive tidak mengembalikan lokasi upload.');
    }

    uploadedId = await new Promise<string>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', uploadUrl, true);
      xhr.setRequestHeader('Content-Type', mimeType);
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          const pct = Math.min(90, Math.round((ev.loaded / ev.total) * 90));
          options.onProgress?.(pct);
        }
      };
      xhr.onload = () => {
        if (xhr.status === 401) {
          try {
            handleUnauthorized();
          } catch (e) {
            reject(e);
          }
          return;
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const parsed = JSON.parse(xhr.responseText) as { id?: string };
            if (parsed.id) resolve(parsed.id);
            else reject(new Error('Respons Google Drive tidak memiliki ID file.'));
          } catch {
            reject(new Error('Gagal membaca respons upload Google Drive.'));
          }
        } else {
          reject(new Error(`Upload gagal (${xhr.status}): ${xhr.statusText || 'Error'}`));
        }
      };
      xhr.onerror = () => reject(new Error('Koneksi terputus saat mengunggah ke Google Drive.'));
      xhr.send(file);
    });
  }

  let sharedPublicly = false;
  if (options.shareAnyoneWithLink) {
    sharedPublicly = await setDriveFilePublicRead(uploadedId);
  }

  const metaRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(uploadedId)}?fields=id,name,mimeType,size,webViewLink,webContentLink,modifiedTime,parents`
  );
  if (!metaRes.ok) {
    throw new Error(`File terunggah tetapi gagal mengambil tautan Drive (${metaRes.status}).`);
  }
  const finalMeta = (await metaRes.json()) as {
    id: string;
    name: string;
    mimeType: string;
    size?: string;
    webViewLink?: string;
    webContentLink?: string;
    modifiedTime?: string;
    parents?: string[];
  };

  options.onProgress?.(100);

  return {
    fileId: finalMeta.id,
    name: finalMeta.name || file.name,
    mimeType: finalMeta.mimeType || mimeType,
    sizeBytes: Number(finalMeta.size || file.size),
    webViewLink: finalMeta.webViewLink || `https://drive.google.com/file/d/${finalMeta.id}/view`,
    webContentLink: finalMeta.webContentLink || `https://drive.google.com/uc?export=download&id=${finalMeta.id}`,
    modifiedTime: finalMeta.modifiedTime || new Date().toISOString(),
    parents: finalMeta.parents,
    sharedPublicly,
  };
}

export async function listAppDriveFiles(pageSize = 100): Promise<DriveFileListItem[]> {
  const query = `mimeType != 'application/vnd.google-apps.folder' and trashed = false`;
  const fields = 'files(id,name,mimeType,size,webViewLink,webContentLink,modifiedTime,createdTime,shared,appProperties)';
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&orderBy=modifiedTime%20desc&pageSize=${pageSize}&fields=${encodeURIComponent(fields)}`
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gagal memuat daftar file Google Drive (${res.status}). ${errText}`);
  }
  const data = (await res.json()) as {
    files?: Array<{
      id: string;
      name: string;
      mimeType: string;
      size?: string;
      webViewLink?: string;
      webContentLink?: string;
      modifiedTime?: string;
      createdTime?: string;
      shared?: boolean;
      appProperties?: Record<string, string>;
    }>;
  };
  return (data.files || []).map((f) => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType || 'application/octet-stream',
    size: Number(f.size || 0),
    webViewLink: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`,
    webContentLink: f.webContentLink || `https://drive.google.com/uc?export=download&id=${f.id}`,
    modifiedTime: f.modifiedTime || f.createdTime || new Date().toISOString(),
    createdTime: f.createdTime,
    shared: Boolean(f.shared),
    appProperties: f.appProperties,
  }));
}

export async function downloadDriveFileBlob(fileId: string): Promise<{
  blob: Blob;
  mimeType: string;
}> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`
  );
  if (!res.ok) {
    throw new Error(`Gagal mengunduh file dari Google Drive (${res.status}).`);
  }
  const blob = await res.blob();
  return {
    blob,
    mimeType: blob.type || res.headers.get('Content-Type') || 'application/octet-stream',
  };
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    { method: 'DELETE' }
  );
  if (!res.ok && res.status !== 404) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gagal menghapus file dari Google Drive (${res.status}). ${errText}`);
  }
}

export function getDrivePreviewEmbedUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
}

export function extractDriveFileIdFromUrl(url?: string): string | null {
  if (!url) return null;
  const m1 = url.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m1) return m1[1];
  const m2 = url.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (m2) return m2[1];
  return null;
}
