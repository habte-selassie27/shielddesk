// src/features/session.ts
// Feature facade for Firebase Auth. Pages never import firebase/* directly.

import { onAuthStateChanged, signInAnonymously, signOut, type User } from "firebase/auth";
import { getFirebaseAuth } from "@/src/inference/firebaseClient";

export type { User };

export function observeAuth(callback: (user: User | null) => void): () => void {
  const auth = getFirebaseAuth();
  if (!auth) return () => undefined;
  return onAuthStateChanged(auth, callback);
}

export async function signInAnonymouslyNow(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error("Firebase is not configured.");
  await signInAnonymously(auth);
}

export async function signOutNow(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  await signOut(auth);
}
