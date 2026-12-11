'use client';

import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

function getFirebaseClientAuth() {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  return getAuth(app);
}

export async function getGoogleSignInIdToken() {
  const auth = getFirebaseClientAuth();
  const googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });

  const result = await signInWithPopup(auth, googleProvider);
  const idToken = await result.user.getIdToken();
  // Immediately clear client-side Firebase session so the server HttpOnly PostgreSQL cookie stays the single session authority
  await signOut(auth).catch(() => {});
  return idToken;
}
