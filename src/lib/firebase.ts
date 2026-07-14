import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import config from '../../firebase-applet-config.json';

const firebaseConfig = {
  apiKey: config.apiKey,
  authDomain: config.authDomain,
  projectId: config.projectId,
  storageBucket: config.storageBucket,
  messagingSenderId: config.messagingSenderId,
  appId: config.appId,
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export let storage: any = null;
try {
  storage = getStorage(app);
  storage.maxUploadRetryTime = 5000; // 5 seconds max retry to prevent infinite hanging
} catch (e) {
  console.error("Firebase Storage is not available:", e);
}

// Use a specific database ID if provided in config, otherwise default
const dbId = (config as any).firestoreDatabaseId;
export const db = dbId ? getFirestore(app, dbId) : getFirestore(app);

export const authProvider = new GoogleAuthProvider();
authProvider.setCustomParameters({
  prompt: 'select_account'
});
