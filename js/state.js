import {
  db,
  auth,
  secondaryAuth,
  collection,
  addDoc,
  updateDoc,
  doc,
  setDoc,
  getDoc,
  onSnapshot,
  getDocs,
  deleteDoc,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut
} from "./firebase.js";

export function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export const TODAY = getTodayStr();

const DATA_COLLECTIONS = ["appointments", "customers", "staff", "services", "payments", "shiftNotes"];
const SYNC_COLLECTIONS = [...DATA_COLLECTIONS, "users"];

const SAMPLE_DATA = {
  staff: [
    { name: "Dr. Kavita Rao", role: "Lead Consultant", specialty: "General & Diagnostics", status: "Available" },
    { name: "Ananya Desai", role: "Senior Specialist", specialty: "Operations & Care", status: "Busy" },
    { name: "Vikram Malhotra", role: "Client Specialist", specialty: "Onboarding", status: "Available" }
  ],
  services: [
    { name: "Executive Consultation", category: "Consultation", duration: 30, price: 1200, active: true },
    { name: "Full Assessment", category: "Diagnostics", duration: 60, price: 2500, active: true },
    { name: "Follow-Up Session", category: "Follow-Up", duration: 20, price: 700, active: true }
  ],
  appointments: [
    { customer: "Meera Kapoor", phone: "+91 98201 44120", service: "Executive Consultation", staff: "Dr. Kavita Rao", date: TODAY, time: "10:30", status: "Checked In", fee: 1200, notes: "Morning slot" },
    { customer: "Siddharth Joshi", phone: "+91 98112 77890", service: "Full Assessment", staff: "Ananya Desai", date: TODAY, time: "11:45", status: "Upcoming", fee: 2500, notes: "First-time visitor" },
    { customer: "Nandini Pillai", phone: "+91 97654 33210", service: "Follow-Up Session", staff: "Vikram Malhotra", date: TODAY, time: "09:15", status: "Done", fee: 700, notes: "Completed" }
  ],
  customers: [
    { name: "Meera Kapoor", phone: "+91 98201 44120", email: "meera.k@example.com", visits: 4, notes: "Prefers mornings" },
    { name: "Siddharth Joshi", phone: "+91 98112 77890", email: "sid.joshi@example.com", visits: 1, notes: "New visitor" },
    { name: "Nandini Pillai", phone: "+91 97654 33210", email: "nandini.p@example.com", visits: 7, notes: "Regular client" }
  ],
  payments: [
  { invoiceNo: "INV-1041", customer: "Nandini Pillai", service: "Follow-Up Session", amount: 700, method: "UPI", status: "Paid", date: getTodayStr() },
  { invoiceNo: "INV-1042", customer: "Meera Kapoor", service: "Executive Consultation", amount: 1200, method: "Card", status: "Pending", date: getTodayStr() }
],
shiftNotes: [
  { author: "Admin", date: getTodayStr(), time: "08:45 AM", text: "Morning desk opened and ready for visitors." }
]
};

export const state = {
  cloudConnected: false,
  currentUser: null,
  activeReceptionist: "Desk Staff",
  activeTab: "dashboard",
  apptFilter: "All",
  calMode: "week",
  brand: {
    brandName: "VinzAI",
    currency: "₹"
  },
  appointments: [],
  customers: [],
  staff: [],
  services: [],
  payments: [],
  shiftNotes: [],
  users: []
};

let onUpdateCallback = () => {};
let listenersAttached = false;

export function registerRenderCallback(fn) {
  onUpdateCallback = fn;
}

export function showToast(msg) {
  const el = document.getElementById("toastBox");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove("show"), 3000);
}

function updateCloudBadge(connected) {
  state.cloudConnected = connected;
  const dots = [document.getElementById("loginCloudDot"), document.getElementById("sidebarCloudDot")];
  const labels = [document.getElementById("loginCloudLabel"), document.getElementById("sidebarCloudLabel")];
  dots.forEach((d) => d && d.classList.toggle("offline", !connected));
  labels.forEach((l) => {
    if (l) l.textContent = connected ? "Live Cloud Synced" : "Offline Local Mode";
  });
}

function saveLocalSnapshot() {
  localStorage.setItem(
    "vinzai_skeleton_data",
    JSON.stringify({
      appointments: state.appointments,
      customers: state.customers,
      staff: state.staff,
      services: state.services,
      payments: state.payments,
      shiftNotes: state.shiftNotes
    })
  );
}

function loadLocalFallback() {
  const cached = localStorage.getItem("vinzai_skeleton_data");
  if (cached) {
    const parsed = JSON.parse(cached);
    DATA_COLLECTIONS.forEach((col) => (state[col] = parsed[col] || []));
  } else {
    DATA_COLLECTIONS.forEach((col) => {
      state[col] = SAMPLE_DATA[col].map((item, idx) => ({ id: `local_${col}_${idx}`, ...item }));
    });
    saveLocalSnapshot();
  }
  onUpdateCallback();
}

async function seedSampleData() {
  for (const colName of DATA_COLLECTIONS) {
    for (const item of SAMPLE_DATA[colName]) {
      await addDoc(collection(db, colName), item);
    }
  }
}

export async function connectDatabase() {
  if (!db) {
    updateCloudBadge(false);
    loadLocalFallback();
    return;
  }

  try {
    const staffSnap = await getDocs(collection(db, "staff"));
    if (staffSnap.empty) {
      await seedSampleData();
    }

    updateCloudBadge(true);

    if (!listenersAttached) {
      listenersAttached = true;
      SYNC_COLLECTIONS.forEach((colName) => {
        onSnapshot(collection(db, colName), (snapshot) => {
          state[colName] = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
          onUpdateCallback();
        });
      });
    }
  } catch (err) {
    console.warn("Firestore unreachable or awaiting auth:", err);
    updateCloudBadge(false);
    loadLocalFallback();
  }
}

// ==================== AUTH & RECEPTIONIST ACCESS ====================

export async function loadUserProfile(uid) {
  if (!db) throw new Error("Database not initialized.");
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) {
    await signOut(auth);
    throw new Error("User profile not found in Firestore 'users' collection.");
  }
  const profile = snap.data();
  if (profile.active === false) {
    await signOut(auth);
    throw new Error("This account has been deactivated by an Admin.");
  }
  state.currentUser = { uid, ...profile };
  state.activeReceptionist = profile.name || profile.email;
  return state.currentUser;
}

export async function loginUser(email, password) {
  if (!auth) throw new Error("Firebase Auth not available.");
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return await loadUserProfile(cred.user.uid);
}

export async function logoutUser() {
  if (auth) await signOut(auth);
  state.currentUser = null;
  state.activeReceptionist = "Desk Staff";
}

export async function createReceptionistAccount({ name, email, password, role = "receptionist" }) {
  if (!secondaryAuth || !db) throw new Error("Firebase Auth not initialized.");
  if (state.currentUser?.role !== "admin") {
    throw new Error("Only Admins can create receptionist credentials.");
  }
  const newCred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
  await setDoc(doc(db, "users", newCred.user.uid), {
    name,
    email,
    role,
    active: true
  });
  await signOut(secondaryAuth);
}

// ==================== CRUD OPERATIONS ====================

export async function addRecord(colName, data) {
  if (state.cloudConnected && db) {
    await addDoc(collection(db, colName), data);
  } else {
    state[colName].unshift({ id: `local_${Date.now()}`, ...data });
    saveLocalSnapshot();
    onUpdateCallback();
  }
}

export async function updateRecord(colName, id, patch) {
  if (state.cloudConnected && db && !String(id).startsWith("local_")) {
    await updateDoc(doc(db, colName, id), patch);
  } else {
    const item = state[colName].find((x) => x.id === id);
    if (item) Object.assign(item, patch);
    saveLocalSnapshot();
    onUpdateCallback();
  }
}

export async function resetSampleData() {
  if (state.cloudConnected && db) {
    for (const colName of DATA_COLLECTIONS) {
      const snap = await getDocs(collection(db, colName));
      for (const d of snap.docs) {
        await deleteDoc(d.ref);
      }
    }
    await seedSampleData();
  } else {
    localStorage.removeItem("vinzai_skeleton_data");
    loadLocalFallback();
  }
  showToast("Sample data reset");
}