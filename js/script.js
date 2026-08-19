/* =====================================================
   DASHBOARD.JS — FIXED: revenue + orders chart + safe DOM checks
===================================================== */

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getDatabase, ref, get, onValue } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js";

/* ===================== FIREBASE ===================== */
const firebaseConfig = {
  apiKey: self.firebaseApiKey,
  authDomain: "vpmonline-99ca1.firebaseapp.com",
  databaseURL: "https://vpmonline-99ca1-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "vpmonline-99ca1",
  storageBucket: "vpmonline-99ca1.appspot.com",
  messagingSenderId: "546519923173",
  appId: "1:546519923173:web:be9b3041c7041b2b19d70c"
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const db = getDatabase(app);

const ORDERS_REF = ref(db, "orderHistory");

/* ===================== DOM ===================== */
const revenueDisplay = document.getElementById("totalRevenue");
const salesDisplay = document.getElementById("totalSales");
const activityList = document.getElementById("recentActivities");
const periodButtons = document.querySelectorAll(".period-btn");
const revenueFilter = document.getElementById("revenueFilter");

function format(num) {
  const n = Number(num);
  return isNaN(n)
    ? "0.00"
    : n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/* ===================== LOAD ORDERS ===================== */
async function loadOrders() {
  try {
    const snapshot = await get(ORDERS_REF);
    if (!snapshot.exists()) return [];

    const list = [];
    snapshot.forEach(snap => {
      list.push({ id: snap.key, ...snap.val() });
    });

    // Sort newest -> oldest
    list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    return list;
  } catch (err) {
    console.error("Error loading orders:", err);
    return [];
  }
}

/* =====================================================
   CHARTS: build revenue + orders overview
   - draws last N days (N=30 default)
   - safe: only draws if canvas exists
===================================================== */

let revenueChart = null;
let ordersChart = null;

function buildRevenueOverview(orderList = [], daysWindow = 30) {
  // safety: ensure Chart.js and DOM
  if (typeof Chart === "undefined") {
    console.warn("Chart.js not loaded.");
    return;
  }

  // build date slots (last `daysWindow` days)
  const days = [];
  const today = new Date();
  for (let i = daysWindow - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().split("T")[0];
    days.push({ date: key, revenue: 0, orders: 0 });
  }

  // fill slots with orderHistory totals
  orderList.forEach(order => {
    const t = new Date(order.timestamp || 0);
    if (isNaN(t)) return;
    const key = t.toISOString().split("T")[0];
    const slot = days.find(x => x.date === key);
    if (slot) {
      slot.revenue += Number(order.total || order.prices || 0) || 0;
      slot.orders += 1;
    }
  });

  const labels = days.map(d => d.date.slice(5)); // MM-DD
  const revenueData = days.map(d => d.revenue);
  const ordersData = days.map(d => d.orders);

  // REVENUE LINE CHART
  const revCanvas = document.getElementById("revenueChart");
  if (revCanvas) {
    if (revenueChart) revenueChart.destroy();
    revenueChart = new Chart(revCanvas.getContext("2d"), {
      type: "line",
      data: {
        labels,
        datasets: [{
          label: "Revenue",
          data: revenueData,
          borderWidth: 2,
          borderColor: "#2b6fef",
          backgroundColor: "rgba(43,111,239,0.18)",
          tension: 0.35,
          fill: true,
          pointRadius: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { beginAtZero: true } }
      }
    });
  } else {
    console.warn("#revenueChart canvas not found.");
  }

  // ORDERS BAR CHART
  const ordCanvas = document.getElementById("ordersChart");
  if (ordCanvas) {
    if (ordersChart) ordersChart.destroy();
    ordersChart = new Chart(ordCanvas.getContext("2d"), {
      type: "bar",
      data: {
        labels,
        datasets: [{
          label: "Orders",
          data: ordersData,
          backgroundColor: "#111"
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { beginAtZero: true } }
      }
    });
  } else {
    console.warn("#ordersChart canvas not found.");
  }
}

/* =====================================================
   FILTERS + UTILS
===================================================== */
function filterByPeriod(list, period) {
  const now = new Date();
  let start;
  switch (period) {
    case "today":
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      break;
    case "week":
      start = new Date(); start.setDate(now.getDate() - 7); break;
    case "month":
      start = new Date(now.getFullYear(), now.getMonth(), 1); break;
    case "year":
      start = new Date(now.getFullYear(), 0, 1); break;
    default:
      start = new Date(0);
  }
  return list.filter(order => new Date(order.timestamp || 0) >= start);
}

/* =====================================================
   UPDATE DASHBOARD
===================================================== */
async function updateDashboard(period = "all") {
  const orders = await loadOrders();

  const filtered = period === "all" ? orders : filterByPeriod(orders, period);

  let revenue = 0;
  filtered.forEach(o => revenue += Number(o.total || o.prices || 0) || 0);

  if (revenueDisplay) revenueDisplay.textContent = "₱" + format(revenue);
  if (salesDisplay) salesDisplay.textContent = String(filtered.length);

  // draw chart for last N days (use selected revenueFilter or fallback to 30)
  const daysWindow = revenueFilter ? Number(revenueFilter.value || 30) : 30;
  buildRevenueOverview(orders, daysWindow);

  renderRecentActiveOrders();
}

/* =====================================================
   RECENT ACTIVITIES (real-time)
===================================================== */
function renderRecentActiveOrders() {
  if (!activityList) return;
  const ordersRef = ref(db, "orders");
  onValue(ordersRef, snap => {
    if (!snap.exists()) { activityList.innerHTML = "<li>No active orders</li>"; return; }
    const list = [];
    snap.forEach(child => {
      const data = child.val();
      const status = (data.status || "").toLowerCase();
      if (["pending", "preparing", "to deliver"].includes(status)) {
        list.push({ id: child.key, ...data });
      }
    });
    list.sort((a,b)=> (b.timestamp||0)-(a.timestamp||0));
    const recent = list.slice(0,4);
    activityList.innerHTML = "";
    recent.forEach(order => {
      const products = order.products ? (Array.isArray(order.products) ? order.products : Object.values(order.products)) : [];
      const productNames = products.length ? products.map(p=>p.name).join(", ") : "No products";
      const customer = order.customerName || order.name || "Unknown Customer";
      const li = document.createElement("li");
      li.innerHTML = `<div class="recent-order"><div class="recent-customer"><strong>${customer}</strong></div><div class="recent-products">${productNames}</div></div>`;
      activityList.appendChild(li);
    });
  });
}

/* =====================================================
   Period buttons, revenueFilter change, initial load
===================================================== */
document.addEventListener("DOMContentLoaded", () => {
  // period buttons (if present) — guard duplicates
  document.querySelectorAll(".period-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".period-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      updateDashboard(btn.dataset.period || "all");
    });
  });

  if (revenueFilter) revenueFilter.addEventListener("change", () => updateDashboard("all"));

  // initial draw
  updateDashboard("all");
});

/* ===================== FIX: ACTIVE CUSTOMERS ===================== */
const totalCustomersEl = document.getElementById("totalCustomers");
function loadActiveCustomers() {
  const usersRef = ref(db, "users");
  onValue(usersRef, (snap) => {
    if (!snap.exists()) { if (totalCustomersEl) totalCustomersEl.textContent = "0"; return; }
    const total = Object.keys(snap.val()).length;
    if (totalCustomersEl) totalCustomersEl.textContent = total.toLocaleString();
  });
}
loadActiveCustomers();

/* ===================== FIX: LOW STOCK ===================== */
const lowStockEl = document.getElementById("lowStockCount");
function loadLowStock() {
  const invRef = ref(db, "inventory");
  onValue(invRef, (snap) => {
    if (!snap.exists()) { if (lowStockEl) lowStockEl.textContent = "0"; return; }
    let count = 0;
    Object.values(snap.val()).forEach(item => {
      const qty = Number(item.quantity || item.stock || 0);
      if (qty < 10) count++;
    });
    if (lowStockEl) lowStockEl.textContent = String(count);
  });
}
loadLowStock();

/* ===================== TOP SELLING PRODUCTS ===================== */
const topSellingContainer = document.getElementById("topSellingProducts");
async function loadTopSelling() {
  try {
    const snap = await get(ref(db, "orderHistory"));
    if (!snap.exists()) { if (topSellingContainer) topSellingContainer.innerHTML = `<div>No data.</div>`; return; }
    const salesMap = {};
    snap.forEach(orderSnap => {
      const order = orderSnap.val();
      const products = order.products ? (Array.isArray(order.products) ? order.products : Object.values(order.products)) : [];
      products.forEach(p => {
        const name = p.name || "Unnamed";
        const qty = Number(p.quantity) || 0;
        const price = Number(p.price) || 0;
        if (!salesMap[name]) salesMap[name] = { sold: 0, revenue: 0 };
        salesMap[name].sold += qty;
        salesMap[name].revenue += qty * price;
      });
    });
    const sorted = Object.entries(salesMap).map(([name,data]) => ({ name, ...data })).sort((a,b)=> b.sold - a.sold).slice(0,5);
    if (!topSellingContainer) return;
    if (!sorted.length) { topSellingContainer.innerHTML = `<div>No top-selling data.</div>`; return; }
    topSellingContainer.innerHTML = sorted.map(item => `
      <div class="product-item">
        <div class="product-info">
          <div class="product-name">${item.name}</div>
          <div class="product-sales">${item.sold} sold</div>
        </div>
        <div class="product-revenue">₱${item.revenue.toLocaleString()}</div>
      </div>
    `).join("");
  } catch (err) {
    console.error("Error loading top selling:", err);
  }
}
loadTopSelling();
