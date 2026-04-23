import admin from 'firebase-admin';
import { config } from './index.js';

let app;

export function initFirebase() {
  if (app) return app;

  const opts = {};
  if (config.firebase.projectId) opts.projectId = config.firebase.projectId;

  if (config.firebase.serviceAccountJson) {
    const raw = String(config.firebase.serviceAccountJson).trim();
    let sa;
    try {
      if (raw.startsWith('{')) {
        sa = JSON.parse(raw);
      } else {
        sa = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
      }
      opts.credential = admin.credential.cert(sa);
    } catch (err) {
      throw new Error(`FIREBASE_SERVICE_ACCOUNT_JSON parse failed: ${err.message}`);
    }
  } else {
    opts.credential = admin.credential.applicationDefault();
  }

  app = admin.initializeApp(opts);
  return app;
}

export function db() {
  if (!app) initFirebase();
  return admin.firestore();
}

export { admin };
