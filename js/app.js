import { auth, onAuthStateChanged } from "./firebase.js";
import {
  state,
  registerRenderCallback,
  connectDatabase,
  loadUserProfile,
  loginUser,
  logoutUser,
  createReceptionistAccount,
  addRecord,
  updateRecord,
  resetSampleData,
  showToast,
  TODAY,
  getTodayStr
} from "./state.js";
import { renderAll } from "./render.js";

function openModal(id) {
  if (id === "receptionistModal" && state.currentUser?.role !== "admin") {
    showToast("Access denied: Only Admins can add receptionists.");
    return;
  }
  document.getElementById(id)?.classList.add("open");
}

function closeModal(id) {
  document.getElementById(id)?.classList.remove("open");
}

function validateVisitorInput({
  name,
  phone,
  email = "",
  requirePhone = true,
  requireEmail = false,
  checkDuplicateCustomer = false
}) {
  const cleanName = (name || "").trim();
  if (cleanName.length < 2 || !/^[a-zA-Z\s.'-]+$/.test(cleanName)) {
    return { valid: false, error: "Enter a valid full name (letters only, min 2 characters)." };
  }

  const rawPhone = (phone || "").replace(/[\s\-()]/g, "");
  const phoneRegex = /^(?:\+91|91|0)?[6-9]\d{9}$/;
  if (requirePhone && !rawPhone) {
    return { valid: false, error: "Phone number is required." };
  }
  if (rawPhone && !phoneRegex.test(rawPhone)) {
    return { valid: false, error: "Enter a valid 10-digit mobile number (e.g. +91 98201 55410)." };
  }

  const cleanEmail = (email || "").trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (requireEmail && !cleanEmail) {
    return { valid: false, error: "Email address is required." };
  }
  if (cleanEmail && !emailRegex.test(cleanEmail)) {
    return { valid: false, error: "Enter a valid email address (e.g. name@gmail.com)." };
  }

  if (checkDuplicateCustomer && rawPhone) {
    const normalized10 = rawPhone.slice(-10);
    const exists = state.customers.some(
      (c) => (c.phone || "").replace(/[\s\-()]/g, "").slice(-10) === normalized10
    );
    if (exists) {
      return { valid: false, error: "A customer with this phone number is already registered." };
    }
  }

  const formattedPhone = rawPhone ? `+91 ${rawPhone.slice(-10, -5)} ${rawPhone.slice(-5)}` : "";

  return {
    valid: true,
    data: { name: cleanName, phone: formattedPhone, email: cleanEmail }
  };
}

function openBookingModal(prefillDate = getTodayStr(), prefillTime = "11:30") {
  document.getElementById("bookDate").value = prefillDate;
  document.getElementById("bookTime").value = prefillTime;
  openModal("bookingModal");
}

function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("hidden", panel.id !== `tab-${tabName}`);
  });
}

function toggleTheme() {
  const isNight = document.body.classList.toggle("night-mode");
  localStorage.setItem("vinzai_theme", isNight ? "night" : "day");
  const label = isNight ? "☀️ Day Mode" : "🌙 Night Mode";
  document.getElementById("loginThemeBtn").textContent = label;
  document.getElementById("headerThemeBtn").textContent = label;
}

function applyRolePermissions() {
  const isAdmin = state.currentUser?.role === "admin";
  
  const addRecBtn = document.getElementById("btnOpenRecModal");
  const resetBtn = document.getElementById("btnResetDemo");
  
  if (addRecBtn) {
    addRecBtn.style.display = isAdmin ? "inline-flex" : "none";
    addRecBtn.classList.toggle("hidden", !isAdmin);
  }
  if (resetBtn) {
    resetBtn.style.display = isAdmin ? "inline-flex" : "none";
    resetBtn.classList.toggle("hidden", !isAdmin);
  }

  const nameEl = document.getElementById("headerReceptionistName");
  const badgeEl = document.getElementById("headerUserRoleBadge");
  if (nameEl) nameEl.textContent = state.activeReceptionist;
  if (badgeEl) badgeEl.textContent = isAdmin ? "Admin" : "Receptionist";
}

function enterWorkspace() {
  applyRolePermissions();
  document.getElementById("loginView").style.display = "none";
  document.getElementById("appView").style.display = "block";
  renderAll();
}

async function handleLogout() {
  await logoutUser();
  document.getElementById("loginPasswordInput").value = "";
  document.getElementById("appView").style.display = "none";
  document.getElementById("loginView").style.display = "flex";
  showToast("Signed out of shift");
}

function bindEvents() {
  // Theme & Official Authentication
  document.getElementById("loginThemeBtn").addEventListener("click", toggleTheme);
  document.getElementById("headerThemeBtn").addEventListener("click", toggleTheme);

  document.getElementById("btnStartShift").addEventListener("click", async () => {
    const email = document.getElementById("loginEmailInput").value.trim();
    const password = document.getElementById("loginPasswordInput").value;
    const btn = document.getElementById("btnStartShift");

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return showToast("Enter a valid official email address.");
    }
    if (!password) {
      return showToast("Enter your password.");
    }

    try {
      btn.disabled = true;
      btn.textContent = "Signing in...";
      await loginUser(email, password);
      await connectDatabase();
      enterWorkspace();
      showToast(`Welcome back, ${state.activeReceptionist}`);
    } catch (err) {
      console.error("Login failed:", err);
      showToast(err.message || "Invalid email or password.");
    } finally {
      btn.disabled = false;
      btn.textContent = "Sign In & Open Front Desk →";
    }
  });

  document.getElementById("btnLogout").addEventListener("click", handleLogout);
  document.getElementById("btnResetDemo").addEventListener("click", resetSampleData);

  // Admin: Create New Receptionist Login
  document.getElementById("btnSaveReceptionist").addEventListener("click", async () => {
    const name = document.getElementById("newRecName").value.trim();
    const email = document.getElementById("newRecEmail").value.trim().toLowerCase();
    const password = document.getElementById("newRecPassword").value;
    const role = document.getElementById("newRecRole").value;
    const btn = document.getElementById("btnSaveReceptionist");

    if (name.length < 2) return showToast("Enter the receptionist's full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return showToast("Enter a valid login email.");
    if (password.length < 6) return showToast("Password must be at least 6 characters.");

    try {
      btn.disabled = true;
      btn.textContent = "Creating...";
      await createReceptionistAccount({ name, email, password, role });

      document.getElementById("newRecName").value = "";
      document.getElementById("newRecEmail").value = "";
      document.getElementById("newRecPassword").value = "";
      closeModal("receptionistModal");
      showToast(`Login created for ${name} (${email})`);
    } catch (err) {
      console.error("Create receptionist error:", err);
      showToast(err.message || "Could not create receptionist login.");
    } finally {
      btn.disabled = false;
      btn.textContent = "Create Login Account";
    }
  });

  // Sidebar Navigation
  document.getElementById("sidebarNav").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tab]");
    if (btn) switchTab(btn.dataset.tab);
  });

  // Appointment Filter Pills
  document.getElementById("apptFilterPills").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-filter]");
    if (!btn) return;
    state.apptFilter = btn.dataset.filter;
    document.querySelectorAll("#apptFilterPills .btn").forEach((b) => {
      b.className = b === btn ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm";
    });
    renderAll();
  });

  // Search Inputs
  document.getElementById("apptSearchInput").addEventListener("input", renderAll);
  document.getElementById("customerSearchInput").addEventListener("input", renderAll);

  // Calendar Mode
  document.getElementById("calModeWeek").addEventListener("click", () => {
    state.calMode = "week";
    document.getElementById("calModeWeek").className = "btn btn-primary btn-sm";
    document.getElementById("calModeDay").className = "btn btn-secondary btn-sm";
    renderAll();
  });
  document.getElementById("calModeDay").addEventListener("click", () => {
    state.calMode = "day";
    document.getElementById("calModeDay").className = "btn btn-primary btn-sm";
    document.getElementById("calModeWeek").className = "btn btn-secondary btn-sm";
    renderAll();
  });

  // Shift Notes
  document.getElementById("btnAddNote").addEventListener("click", async () => {
    const input = document.getElementById("shiftNoteInput");
    const text = input.value.trim();
    if (!text) return;
    const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    await addRecord("shiftNotes", { author: state.activeReceptionist, date: getTodayStr(), time, text });
    input.value = "";
    showToast("Shift note posted");
  });

  // Confirm Booking
  document.getElementById("btnConfirmBooking").addEventListener("click", async () => {
    const check = validateVisitorInput({
      name: document.getElementById("bookCustomer").value,
      phone: document.getElementById("bookPhone").value,
      requirePhone: true
    });
    if (!check.valid) return showToast(check.error);

    const { name: customer, phone } = check.data;
    const serviceName = document.getElementById("bookService").value;
    const staff = document.getElementById("bookStaff").value;
    const date = document.getElementById("bookDate").value || getTodayStr();
    const time = document.getElementById("bookTime").value || "11:30";
    const payStatus = document.getElementById("bookPayStatus").value;
    const notes = document.getElementById("bookNotes").value.trim();
    const svcObj = state.services.find((s) => s.name === serviceName);
    const fee = svcObj ? svcObj.price : 1000;

    await addRecord("appointments", { customer, phone, service: serviceName, staff, date, time, status: "Upcoming", fee, notes });
    await addRecord("payments", {
      invoiceNo: `INV-${Math.floor(1000 + Math.random() * 9000)}`,
      customer,
      service: serviceName,
      amount: fee,
      method: payStatus === "Paid" ? "UPI" : "Desk",
      status: payStatus,
      date: getTodayStr()
    });

    const normalized10 = phone.replace(/[\s\-()]/g, "").slice(-10);
    const alreadyExists = state.customers.some(
      (c) => (c.phone || "").replace(/[\s\-()]/g, "").slice(-10) === normalized10
    );
    if (!alreadyExists) {
      await addRecord("customers", { name: customer, phone, email: "—", visits: 1, notes });
    }

    document.getElementById("bookCustomer").value = "";
    document.getElementById("bookPhone").value = "";
    document.getElementById("bookNotes").value = "";
    closeModal("bookingModal");
    showToast(`Booked ${customer} for ${time}`);
  });

  // Express Walk-In
  document.getElementById("btnConfirmWalkin").addEventListener("click", async () => {
    const check = validateVisitorInput({
      name: document.getElementById("walkinName").value,
      phone: document.getElementById("walkinPhone").value,
      requirePhone: true
    });
    if (!check.valid) return showToast(check.error);

    const { name: customer, phone } = check.data;
    const serviceName = document.getElementById("walkinService").value;
    const staff = document.getElementById("walkinStaff").value;
    const svcObj = state.services.find((s) => s.name === serviceName);
    const fee = svcObj ? svcObj.price : 1000;
    const time = new Date().toTimeString().slice(0, 5);
    const today = getTodayStr();

    await addRecord("appointments", {
      customer,
      phone,
      service: serviceName,
      staff,
      date: today,
      time,
      status: "Checked In",
      fee,
      notes: "Walk-in guest"
    });
    await addRecord("payments", {
      invoiceNo: `WLK-${Math.floor(100 + Math.random() * 900)}`,
      customer,
      service: serviceName,
      amount: fee,
      method: "Desk",
      status: "Pending",
      date: today
    });

    const normalized10 = phone.replace(/[\s\-()]/g, "").slice(-10);
    const alreadyExists = state.customers.some(
      (c) => (c.phone || "").replace(/[\s\-()]/g, "").slice(-10) === normalized10
    );
    if (!alreadyExists) {
      await addRecord("customers", { name: customer, phone, email: "—", visits: 1, notes: "Walk-in guest" });
    }

    document.getElementById("walkinName").value = "";
    document.getElementById("walkinPhone").value = "";
    closeModal("walkinModal");
    showToast(`${customer} checked into waiting lounge`);
  });

  // Reschedule
  document.getElementById("btnConfirmReschedule").addEventListener("click", async () => {
    const id = document.getElementById("rescheduleId").value;
    const date = document.getElementById("rescheduleDate").value;
    const time = document.getElementById("rescheduleTime").value;
    await updateRecord("appointments", id, { date, time });
    closeModal("rescheduleModal");
    showToast("Appointment rescheduled");
  });

  // Add Customer
  document.getElementById("btnSaveCustomer").addEventListener("click", async () => {
    const check = validateVisitorInput({
      name: document.getElementById("custName").value,
      phone: document.getElementById("custPhone").value,
      email: document.getElementById("custEmail").value,
      requirePhone: true,
      requireEmail: true,
      checkDuplicateCustomer: true
    });
    if (!check.valid) return showToast(check.error);

    const { name, phone, email } = check.data;
    await addRecord("customers", {
      name,
      phone,
      email,
      visits: 1,
      notes: document.getElementById("custNotes").value.trim()
    });

    document.getElementById("custName").value = "";
    document.getElementById("custPhone").value = "";
    document.getElementById("custEmail").value = "";
    document.getElementById("custNotes").value = "";
    closeModal("customerModal");
    showToast("Customer added to directory");
  });

  // Add Staff
  document.getElementById("btnSaveStaff").addEventListener("click", async () => {
    const name = document.getElementById("newStaffName").value.trim();
    if (!name) return showToast("Enter staff member name");
    await addRecord("staff", {
      name,
      role: document.getElementById("newStaffRole").value.trim() || "Specialist",
      specialty: document.getElementById("newStaffSpecialty").value.trim() || "General",
      status: "Available"
    });
    document.getElementById("newStaffName").value = "";
    closeModal("staffModal");
    showToast("Staff member added");
  });

  // Add Service
  document.getElementById("btnSaveService").addEventListener("click", async () => {
    const name = document.getElementById("newServiceName").value.trim();
    if (!name) return showToast("Enter service name");
    await addRecord("services", {
      name,
      category: document.getElementById("newServiceCat").value.trim() || "General",
      duration: Number(document.getElementById("newServiceDur").value) || 30,
      price: Number(document.getElementById("newServicePrice").value) || 500,
      active: true
    });
    document.getElementById("newServiceName").value = "";
    closeModal("serviceModal");
    showToast("Service added to catalog");
  });

  // Global Delegated Actions
  document.addEventListener("click", async (e) => {
    const openBooking = e.target.closest("[data-open-booking]");
    if (openBooking) {
      openBookingModal();
      return;
    }

    const slotBtn = e.target.closest("[data-slot-date]");
    if (slotBtn) {
      openBookingModal(slotBtn.dataset.slotDate, slotBtn.dataset.slotTime);
      return;
    }

    const openM = e.target.closest("[data-open-modal]");
    if (openM) {
      openModal(openM.dataset.openModal);
      return;
    }

    const closeM = e.target.closest("[data-close-modal]");
    if (closeM) {
      closeModal(closeM.dataset.closeModal);
      return;
    }

    const gotoTab = e.target.closest("[data-goto-tab]");
    if (gotoTab) {
      switchTab(gotoTab.dataset.gotoTab);
      return;
    }

    const statusBtn = e.target.closest("[data-status-id]");
    if (statusBtn) {
      await updateRecord("appointments", statusBtn.dataset.statusId, { status: statusBtn.dataset.nextStatus });
      showToast(`Status updated to ${statusBtn.dataset.nextStatus}`);
      return;
    }

    const reschedBtn = e.target.closest("[data-reschedule-id]");
    if (reschedBtn) {
      const appt = state.appointments.find((a) => a.id === reschedBtn.dataset.rescheduleId);
      if (appt) {
        document.getElementById("rescheduleId").value = appt.id;
        document.getElementById("rescheduleDate").value = appt.date;
        document.getElementById("rescheduleTime").value = appt.time;
        openModal("rescheduleModal");
      }
      return;
    }

    const viewBtn = e.target.closest("[data-view-appt]");
    if (viewBtn) {
      const a = state.appointments.find((x) => x.id === viewBtn.dataset.viewAppt);
      if (a) {
        document.getElementById("detailsBody").innerHTML = `
          <p><strong>Customer:</strong> ${a.customer} (${a.phone || "No phone"})</p>
          <p><strong>Service:</strong> ${a.service}</p>
          <p><strong>Assigned Specialist:</strong> ${a.staff}</p>
          <p><strong>Date & Time:</strong> ${a.date} at ${a.time}</p>
          <p><strong>Status:</strong> ${a.status}</p>
          <p><strong>Fee:</strong> ${state.brand.currency}${a.fee || 0}</p>
          <p><strong>Notes:</strong> ${a.notes || "None"}</p>
        `;
        openModal("detailsModal");
      }
      return;
    }

    const payBtn = e.target.closest("[data-collect-pay]");
    if (payBtn) {
      await updateRecord("payments", payBtn.dataset.collectPay, { status: "Paid", method: "UPI / Desk" });
      showToast("Payment marked as Paid");
      return;
    }

    const recBtn = e.target.closest("[data-receipt-id]");
    if (recBtn) {
      const p = state.payments.find((x) => x.id === recBtn.dataset.receiptId);
      if (p) {
        document.getElementById("receiptContent").innerHTML = `
          <h4>VinzAI</h4>
          <p style="font-size:0.8rem; color:var(--text-muted); margin-bottom:10px;">Official Front Desk Receipt</p>
          <p><strong>Invoice:</strong> ${p.invoiceNo}</p>
          <p><strong>Customer:</strong> ${p.customer}</p>
          <p><strong>Service:</strong> ${p.service}</p>
          <p><strong>Amount:</strong> ${state.brand.currency}${p.amount}</p>
          <p><strong>Status:</strong> ${p.status} (${p.method})</p>
          <p><strong>Handled By:</strong> ${state.activeReceptionist}</p>
        `;
        openModal("receiptModal");
      }
    }
  });

  document.addEventListener("change", async (e) => {
    const reassign = e.target.closest("[data-reassign-id]");
    if (reassign) {
      await updateRecord("appointments", reassign.dataset.reassignId, { staff: reassign.value });
      showToast(`Reassigned to ${reassign.value}`);
    }

    const staffStat = e.target.closest("[data-staff-status-id]");
    if (staffStat) {
      await updateRecord("staff", staffStat.dataset.staffStatusId, { status: staffStat.value });
      showToast(`Specialist status: ${staffStat.value}`);
    }
  });
}

// Boot Sequence
(function init() {
  if (localStorage.getItem("vinzai_theme") === "night") {
    document.body.classList.add("night-mode");
    document.getElementById("loginThemeBtn").textContent = "☀️ Day Mode";
    document.getElementById("headerThemeBtn").textContent = "☀️ Day Mode";
  }

  registerRenderCallback(renderAll);
  bindEvents();

  if (auth) {
    onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          await loadUserProfile(user.uid);
          await connectDatabase();
          enterWorkspace();
        } catch (err) {
          console.warn("Session validation failed:", err.message);
        }
      }
    });
  }

  // Automatically refresh daily dashboard views when midnight passes
  let activeDateStr = getTodayStr();
  setInterval(() => {
    const currentDateStr = getTodayStr();
    if (currentDateStr !== activeDateStr) {
      activeDateStr = currentDateStr;
      renderAll();
      showToast(`New day started (${currentDateStr}) — showing today's records`);
    }
  }, 30000);
})();