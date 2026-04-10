import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

// Import the Firebase configuration
import firebaseAppletConfig from '../firebase-applet-config.json';

console.log('>>> [FIREBASE_INIT] Starting with config:', {
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId,
  hasApiKey: !!(import.meta.env.VITE_FIREBASE_API_KEY || firebaseAppletConfig.apiKey),
});

const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY;
const jsonApiKey = firebaseAppletConfig.apiKey;
const expectedApiKey = 'AIzaSyB4vk9noQ7N4ZS1-55EhuM51YnwBWGArl8';
let resolvedApiKey = envApiKey || jsonApiKey;

console.log('>>> [FIREBASE_INIT] API Key Source:', {
  env: envApiKey ? (envApiKey === 'YOUR_ORIGINAL_API_KEY' ? 'PLACEHOLDER' : 'PRESENT') : 'MISSING',
  json: jsonApiKey ? (jsonApiKey === 'YOUR_ORIGINAL_API_KEY' ? 'PLACEHOLDER' : 'PRESENT') : 'MISSING',
  resolvedFrom: envApiKey ? 'ENV' : 'JSON'
});

console.log('>>> [FIREBASE_INIT] FULL API KEY (BEFORE CORRECTION):', resolvedApiKey);

if (resolvedApiKey !== expectedApiKey) {
  console.warn('>>> [FIREBASE_INIT] API KEY MISMATCH! Forcing expected key.');
  resolvedApiKey = expectedApiKey;
}

console.log('>>> [FIREBASE_INIT] FULL API KEY (FINAL):', resolvedApiKey);

export const firebaseConfig = {
  apiKey: resolvedApiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || firebaseAppletConfig.authDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || firebaseAppletConfig.storageBucket,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseAppletConfig.messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || firebaseAppletConfig.appId,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || firebaseAppletConfig.measurementId,
};

console.log('>>> [FIREBASE_INIT] Resolved Config:', {
  projectId: firebaseConfig.projectId,
  authDomain: firebaseConfig.authDomain,
  storageBucket: firebaseConfig.storageBucket,
  appId: firebaseConfig.appId,
  apiKeyMatch: firebaseConfig.apiKey === 'AIzaSyB4vk9noQ7N4ZS1-55EhuM51YnwBWGArl8',
  apiKeyPrefix: firebaseConfig.apiKey?.substring(0, 10),
  isPlaceholder: firebaseConfig.projectId?.includes('YOUR_ORIGINAL')
});

const firestoreDatabaseId = import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || firebaseAppletConfig.firestoreDatabaseId || '(default)';

// Initialize Firebase SDK
let app;
let db;
let auth;
let storage;

try {
  app = initializeApp(firebaseConfig);
  console.log('>>> [FIREBASE_INIT] App initialized');
  db = getFirestore(app, firestoreDatabaseId);
  auth = getAuth(app);
  console.log('>>> [FIREBASE_INIT] Auth instance created');
  storage = getStorage(app);

  // CRITICAL: Ensure anonymous auth for Storage/Firestore access
  console.log('>>> [FIREBASE_INIT] Attempting anonymous sign-in...');
  signInAnonymously(auth)
    .then(() => console.log('>>> [FIREBASE_INIT] Anonymous sign-in success'))
    .catch(err => console.error(">>> [AUTH] Anonymous sign-in failed:", err));
} catch (initError) {
  console.error('>>> [FIREBASE_INIT] FATAL INITIALIZATION ERROR:', initError);
  throw initError;
}

export { app, db, auth, storage, firestoreDatabaseId };

// CRITICAL: Test Firestore connection
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration. The client is offline.");
    }
    // Skip logging for other errors, as this is simply a connection test.
  }
}
testConnection();
