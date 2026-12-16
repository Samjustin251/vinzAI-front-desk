import { state, TODAY, getTodayStr } from "./state.js";

function badgeClass(status) {
  const map = {
    "Upcoming": "badge-upcoming",
    "Checked In": "badge-checkedin",
    "Done": "badge-done",
    "Cancelled": "badge-cancelled",
    "Paid": "badge-paid",
    "Pending": "badge-pending",
    "Available": "badge-available",
    "Busy": "badge-busy",
    "Off Duty": "badge-off"
  };
  return map[status] || "badge-pending";
}

function syncSelectors() {
  const headerNameEl = document.getElementById("headerReceptionistName");
  if (headerNameEl) {
    headerNameEl.textContent = state.activeReceptionist;
  }

  const serviceOpts = state.services
    .map((s) => `<option value="${s.name}">${s.name} (${state.brand.currency}${s.price})</option>`)
    .join("");
  const staffOpts = state.staff.map((st) => `<option value="${st.name}">${st.name}</option>`).join("");

  ["bookService", "walkinService"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = serviceOpts;
  });
  ["bookStaff", "walkinStaff"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = staffOpts;
  });
}

function renderDashboard() {
  const c = state.brand.currency;
  const today = getTodayStr();

  const todaysAppts = state.appointments.filter((a) => a.date === today);
  const activeAppts = todaysAppts.filter((a) => a.status !== "Cancelled");
  const waiting = todaysAppts.filter((a) => a.status === "Checked In");
  const done = todaysAppts.filter((a) => a.status === "Done");
  const paidTotal = state.payments
    .filter((p) => p.status === "Paid" && (!p.date || p.date === today))
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  document.getElementById("kpiTotalBookings").textContent = activeAppts.length;
  document.getElementById("kpiCheckedIn").textContent = waiting.length;
  document.getElementById("kpiCompleted").textContent = done.length;
  document.getElementById("kpiRevenue").textContent = `${c}${paidTotal.toLocaleString()}`;

  const qBody = document.getElementById("dashboardQueueBody");
  qBody.innerHTML = todaysAppts.length
    ? todaysAppts
        .slice(0, 6)
        .map(
          (a) => `
          <tr>
            <td><strong>${a.time}</strong></td>
            <td>${a.customer}</td>
            <td>${a.service}</td>
            <td>${a.staff}</td>
            <td><span class="badge ${badgeClass(a.status)}">${a.status}</span></td>
            <td>
              ${
                a.status === "Upcoming"
                  ? `<button class="btn btn-soft btn-sm" data-status-id="${a.id}" data-next-status="Checked In">Check In</button>`
                  : a.status === "Checked In"
                  ? `<button class="btn btn-primary btn-sm" data-status-id="${a.id}" data-next-status="Done">Complete</button>`
                  : `<button class="btn btn-secondary btn-sm" data-view-appt="${a.id}">Details</button>`
              }
            </td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">No appointments scheduled for today yet.</td></tr>`;

  const todaysNotes = state.shiftNotes.filter((n) => !n.date || n.date === today);
  const notesList = document.getElementById("shiftNotesList");
  notesList.innerHTML = todaysNotes.length
    ? todaysNotes
        .map(
          (n) => `
          <div class="note-item">
            <div class="note-meta"><span>${n.author}</span><span>${n.time}</span></div>
            <div style="font-size:0.86rem;">${n.text}</div>
          </div>`
        )
        .join("")
    : `<p style="font-size:0.82rem; color:var(--text-muted);">No handover notes posted today.</p>`;
}

function renderAppointments() {
  const c = state.brand.currency;
  const query = (document.getElementById("apptSearchInput")?.value || "").toLowerCase();
  const list = state.appointments.filter((a) => {
    const matchStatus = state.apptFilter === "All" || a.status === state.apptFilter;
    const matchText =
      a.customer.toLowerCase().includes(query) ||
      a.service.toLowerCase().includes(query) ||
      a.staff.toLowerCase().includes(query);
    return matchStatus && matchText;
  });

  const staffOptions = state.staff.map((s) => s.name);

  document.getElementById("appointmentsTableBody").innerHTML = list
    .map(
      (a) => `
      <tr>
        <td><strong>${a.date}</strong><br><span style="color:var(--text-muted);font-size:0.8rem;">${a.time}</span></td>
        <td><strong>${a.customer}</strong><br><span style="color:var(--text-muted);font-size:0.8rem;">${a.phone || ""}</span></td>
        <td>${a.service}</td>
        <td>
          <select class="form-control compact-select" data-reassign-id="${a.id}">
            ${staffOptions
              .map((st) => `<option value="${st}" ${st === a.staff ? "selected" : ""}>${st}</option>`)
              .join("")}
          </select>
        </td>
        <td>${c}${a.fee || 0}</td>
        <td><span class="badge ${badgeClass(a.status)}">${a.status}</span></td>
        <td>
          <div class="filter-pills">
            ${
              a.status === "Upcoming"
                ? `<button class="btn btn-soft btn-sm" data-status-id="${a.id}" data-next-status="Checked In">Check In</button>`
                : ""
            }
            ${
              a.status === "Checked In"
                ? `<button class="btn btn-primary btn-sm" data-status-id="${a.id}" data-next-status="Done">Done</button>`
                : ""
            }
            <button class="btn btn-secondary btn-sm" data-reschedule-id="${a.id}">Reschedule</button>
            <button class="btn btn-secondary btn-sm" data-view-appt="${a.id}">Details</button>
            ${
              a.status !== "Cancelled" && a.status !== "Done"
                ? `<button class="btn btn-danger btn-sm" data-status-id="${a.id}" data-next-status="Cancelled">Cancel</button>`
                : ""
            }
          </div>
        </td>
      </tr>`
    )
    .join("");
}

function renderCalendar() {
  const container = document.getElementById("calendarContainer");
  if (state.calMode === "day") {
    const today = getTodayStr();
    const slots = ["09:00", "10:00", "11:00", "12:00", "14:00", "15:30", "17:00"];
    container.innerHTML = `
      <h3 style="margin-bottom:14px;">Today's Hourly Slots (${today})</h3>
      <div style="display:flex; flex-direction:column; gap:10px;">
        ${slots
          .map((slot) => {
            const booked = state.appointments.filter((a) => a.date === today && a.time.startsWith(slot.slice(0, 2)));
            return `
            <div class="note-item" style="display:flex; justify-content:space-between; align-items:center;">
              <div>
                <strong>${slot}</strong> — 
                ${
                  booked.length
                    ? booked.map((b) => `${b.customer} (${b.service})`).join(", ")
                    : `<span style="color:var(--text-muted);">Open slot</span>`
                }
              </div>
              <button class="btn btn-soft btn-sm" data-slot-date="${today}" data-slot-time="${slot}">+ Book Slot</button>
            </div>`;
          })
          .join("")}
      </div>`;
    return;
  }

  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    days.push(`${y}-${m}-${day}`);
  }

  container.innerHTML = `
    <div class="cal-grid">
      ${days
        .map((dateStr) => {
          const dayAppts = state.appointments.filter((a) => a.date === dateStr && a.status !== "Cancelled");
          return `
          <div class="cal-cell" data-slot-date="${dateStr}" data-slot-time="11:00">
            <div style="font-size:0.78rem; font-weight:700; color:var(--accent); margin-bottom:6px;">${dateStr}</div>
            ${
              dayAppts.length
                ? dayAppts
                    .map(
                      (a) =>
                        `<div style="font-size:0.76rem; padding:4px 6px; background:var(--bg-card); border-radius:6px; margin-bottom:4px;"><strong>${a.time}</strong> ${a.customer}</div>`
                    )
                    .join("")
                : `<div style="font-size:0.76rem; color:var(--text-muted);">+ Click to book</div>`
            }
          </div>`;
        })
        .join("")}
    </div>`;
}

function renderLounge() {
  const today = getTodayStr();
  const cols = [
    { title: "Expected Arrivals", status: "Upcoming", actionLabel: "Check In →", next: "Checked In" },
    { title: "Waiting in Lounge", status: "Checked In", actionLabel: "Complete Session ✓", next: "Done" },
    { title: "Completed Today", status: "Done", actionLabel: null, next: null }
  ];

  document.getElementById("loungeBoard").innerHTML = cols
    .map((col) => {
      const items = state.appointments.filter((a) => a.date === today && a.status === col.status);
      return `
      <div class="lounge-col">
        <div style="display:flex; justify-content:space-between; margin-bottom:14px;">
          <h4>${col.title}</h4>
          <span class="badge ${badgeClass(col.status)}">${items.length}</span>
        </div>
        ${
          items.length
            ? items
                .map(
                  (a) => `
                  <div class="lounge-card">
                    <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
                      <strong>${a.customer}</strong>
                      <span style="font-size:0.8rem; color:var(--accent); font-weight:700;">${a.time}</span>
                    </div>
                    <div style="font-size:0.82rem; color:var(--text-secondary); margin-bottom:10px;">
                      ${a.service} • ${a.staff}
                    </div>
                    ${
                      col.next
                        ? `<button class="btn btn-primary btn-sm" data-status-id="${a.id}" data-next-status="${col.next}">${col.actionLabel}</button>`
                        : `<span class="badge badge-done">Checked Out</span>`
                    }
                  </div>`
                )
                .join("")
            : `<p style="font-size:0.82rem; color:var(--text-muted);">No visitors in this stage.</p>`
        }
      </div>`;
    })
    .join("");
}

function renderCustomers() {
  const q = (document.getElementById("customerSearchInput")?.value || "").toLowerCase();
  const filtered = state.customers.filter(
    (c) => c.name.toLowerCase().includes(q) || (c.phone || "").toLowerCase().includes(q)
  );
  document.getElementById("customersTableBody").innerHTML = filtered
    .map(
      (c) => `
      <tr>
        <td><strong>${c.name}</strong></td>
        <td>${c.phone || "—"}</td>
        <td>${c.email || "—"}</td>
        <td><span class="badge badge-pending">${c.visits || 1} visits</span></td>
        <td>${c.notes || "—"}</td>
      </tr>`
    )
    .join("");
}

function renderStaff() {
  document.getElementById("staffGrid").innerHTML = state.staff
    .map(
      (st) => `
      <div class="kpi-card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:10px;">
          <div>
            <h4>${st.name}</h4>
            <div style="font-size:0.8rem; color:var(--text-secondary);">${st.role}</div>
          </div>
          <span class="badge ${badgeClass(st.status)}">${st.status}</span>
        </div>
        <div style="font-size:0.8rem; color:var(--text-muted); margin-bottom:12px;">Specialty: ${st.specialty}</div>
        <select class="form-control compact-select" data-staff-status-id="${st.id}">
          <option value="Available" ${st.status === "Available" ? "selected" : ""}>Available</option>
          <option value="Busy" ${st.status === "Busy" ? "selected" : ""}>Busy / In Session</option>
          <option value="Off Duty" ${st.status === "Off Duty" ? "selected" : ""}>Off Duty</option>
        </select>
      </div>`
    )
    .join("");
}

function renderServices() {
  const c = state.brand.currency;
  document.getElementById("servicesTableBody").innerHTML = state.services
    .map(
      (s) => `
      <tr>
        <td><strong>${s.name}</strong></td>
        <td>${s.category}</td>
        <td>${s.duration} mins</td>
        <td><strong>${c}${s.price}</strong></td>
        <td><span class="badge badge-available">Active</span></td>
      </tr>`
    )
    .join("");
}

function renderPayments() {
  const c = state.brand.currency;
  document.getElementById("paymentsTableBody").innerHTML = state.payments
    .map(
      (p) => `
      <tr>
        <td><strong>${p.invoiceNo}</strong></td>
        <td>${p.customer}</td>
        <td>${p.service}</td>
        <td><strong>${c}${p.amount}</strong></td>
        <td>${p.method}</td>
        <td><span class="badge ${badgeClass(p.status)}">${p.status}</span></td>
        <td>
          <div class="filter-pills">
            ${
              p.status === "Pending"
                ? `<button class="btn btn-primary btn-sm" data-collect-pay="${p.id}">Collect Payment</button>`
                : ""
            }
            <button class="btn btn-secondary btn-sm" data-receipt-id="${p.id}">Receipt</button>
          </div>
        </td>
      </tr>`
    )
    .join("");
}

function renderReports() {
  const c = state.brand.currency;
  const totalRev = state.payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const collected = state.payments.filter((p) => p.status === "Paid").reduce((s, p) => s + Number(p.amount || 0), 0);
  const pending = totalRev - collected;

  document.getElementById("reportKpis").innerHTML = `
    <div class="kpi-card"><div class="kpi-label">Gross Billed</div><div class="kpi-value">${c}${totalRev.toLocaleString()}</div></div>
    <div class="kpi-card"><div class="kpi-label">Collected</div><div class="kpi-value">${c}${collected.toLocaleString()}</div></div>
    <div class="kpi-card"><div class="kpi-label">Pending Desk Dues</div><div class="kpi-value">${c}${pending.toLocaleString()}</div></div>
    <div class="kpi-card"><div class="kpi-label">Total Directory</div><div class="kpi-value">${state.customers.length}</div></div>
  `;

  const byService = {};
  state.payments.forEach((p) => {
    byService[p.service] = (byService[p.service] || 0) + Number(p.amount || 0);
  });

  document.getElementById("serviceBreakdownList").innerHTML = Object.entries(byService)
    .map(
      ([svc, amt]) => `
      <div class="note-item" style="display:flex; justify-content:space-between;">
        <strong>${svc}</strong>
        <span>${c}${amt.toLocaleString()}</span>
      </div>`
    )
    .join("") || `<p style="color:var(--text-muted);">No billing records yet.</p>`;
}

export function renderAll() {
  syncSelectors();
  renderDashboard();
  renderAppointments();
  renderCalendar();
  renderLounge();
  renderCustomers();
  renderStaff();
  renderServices();
  renderPayments();
  renderReports();
}