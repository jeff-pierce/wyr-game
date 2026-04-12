import { initializeApp } from "firebase/app";
import {
  browserSessionPersistence,
  getAuth,
  setPersistence,
  signInAnonymously,
} from "firebase/auth";
import { getFirestore, serverTimestamp } from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const missingFirebaseConfig = Object.entries(firebaseConfig)
  .filter(([, value]) => !value)
  .map(([key]) => key);

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
let persistenceConfigured = false;

// NOTE: Firestore rules are assumed to be in test mode for development.
// Tighten security rules before production deployment.

export async function ensureAnonymousAuth() {
  if (missingFirebaseConfig.length > 0) {
    throw new Error(`Missing Firebase config: ${missingFirebaseConfig.join(", ")}`);
  }

  if (!persistenceConfigured) {
    await setPersistence(auth, browserSessionPersistence);
    persistenceConfigured = true;
    console.log("Firebase auth persistence set to browserSessionPersistence");
  }

  if (auth.currentUser) return auth.currentUser;
  const result = await signInAnonymously(auth);
  console.log("Anonymous auth established", result.user.uid);
  return result.user;
}

export { serverTimestamp };
