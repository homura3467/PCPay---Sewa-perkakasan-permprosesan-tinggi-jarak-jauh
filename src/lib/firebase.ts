import { initializeApp, getApps, getApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, type Auth } from 'firebase/auth';

const firebaseConfig: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId:
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID &&
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID !== 'none'
      ? import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
      : undefined,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
);

let authInstance: Auth | null = null;
if (isFirebaseConfigured) {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  authInstance = getAuth(app);
} else {
  console.warn('[AI Studio] Firebase client config not set — login is disabled until VITE_FIREBASE_* env vars are configured.');
}

export const auth: Auth | null = authInstance;
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const signInWithGoogle = () => {
  if (!auth) {
    return Promise.reject(new Error('Konfigurasi Firebase belum ditetapkan.'));
  }
  return signInWithPopup(auth, googleAuthProvider);
};

export const logOut = () => {
  if (!auth) return Promise.resolve();
  return signOut(auth);
};

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  if (!auth) {
    throw new Error('Konfigurasi Firebase belum ditetapkan.');
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sila log masuk terlebih dahulu.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
