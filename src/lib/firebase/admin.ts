import {
  cert,
  getApps,
  initializeApp,
  type App,
} from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

function getAdminCredentials() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!projectId || !clientEmail || !rawPrivateKey) {
    return null;
  }
  if (projectId.startsWith("your_") || rawPrivateKey.includes("YOUR_KEY_HERE")) {
    return null;
  }

  return {
    projectId,
    clientEmail,
    privateKey: rawPrivateKey.replace(/\\n/g, "\n"),
  };
}

export function isFirebaseAdminConfigured(): boolean {
  return getAdminCredentials() !== null;
}

export function getFirebaseAdminApp(): App | null {
  const credentials = getAdminCredentials();
  if (!credentials) return null;

  if (getApps().length > 0) {
    return getApps()[0];
  }

  return initializeApp({
    credential: cert(credentials),
    projectId: credentials.projectId,
  });
}

export function getAdminAuth(): Auth | null {
  const app = getFirebaseAdminApp();
  return app ? getAuth(app) : null;
}

export function getAdminDb(): Firestore | null {
  const app = getFirebaseAdminApp();
  return app ? getFirestore(app) : null;
}
