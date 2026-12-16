import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  addDoc,
  onSnapshot,
  getDocs,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

export const firebaseConfig = {
  apiKey: "AIzaSyAlw--dlQi5izrezE6Yw8fVWDKrXe5iQCc",
  authDomain: "vinzai-frontdesk.firebaseapp.com",
  projectId: "vinzai-frontdesk",
  storageBucket: "vinzai-frontdesk.firebasestorage.app",
  messagingSenderId: "449505540646",
  appId: "1:449505540646:web:d11d0dd238b45cc86a44e7",
  measurementId: "G-B8SFS3STLJ"
};

let db = null;
let auth = null;
let secondaryAuth = null;

try {
  const app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  auth = getAuth(app);

  // Secondary instance so Admins can create receptionist logins without logging themselves out
  const secondaryApp = initializeApp(firebaseConfig, "Secondary");
  secondaryAuth = getAuth(secondaryApp);
} catch (err) {
  console.warn("Firebase init fallback to local mode:", err);
}

export {
  db,
  auth,
  secondaryAuth,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  addDoc,
  onSnapshot,
  getDocs,
  deleteDoc,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
};