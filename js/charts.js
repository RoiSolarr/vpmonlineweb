// ================================
// 🔹 IMPORT FIREBASE (v9 Modular)
// ================================
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getDatabase, ref, onValue, get } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js";

// Firebase Config
const firebaseConfig = {
  apiKey: "YOUR-KEY",
  authDomain: "YOUR-APP.firebaseapp.com",
  databaseURL: "https://YOUR-APP-default-rtdb.firebaseio.com",
  projectId: "YOUR-PROJECT",
  storageBucket: "YOUR-PROJECT.appspot.com",
  messagingSenderId: "ID",
  appId: "APP-ID"
};

// Initialize Firebase
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const db = getDatabase(app);

// ================================
// 🔹 Fetch orderHistory
// ================================
async function fetchOrders() {
  const snapshot = await get(ref(db, "orderHistory"));
  return snapshot.exists() ? snapshot.val() : {};
}

// ================================
// 🔹 BUILD DATA FOR LAST 30 DAYS
// ================================
function getLast30Days() {
  const days = [];
  const today = new Date();

  for (let i = 29; i >= 0; i++) {
    const d = new Date();
    d.setDate(today.getDate() - i);
    days.push(d.toISOString().split("T")[0]);
  }
  return days;
}

// ================================
// 🔹 Prepare Revenue & Orders
// ================================
function computeDailyData(orders) {
  const dateList = getLast30Days();
  const revenueData = {};
  const ordersData = {};

  dateList.forEach(d => {
    revenueData[d] = 0;
    ordersData[d] = 0;
  });

  Object.values(orders).forEach(order => {
    const date = order.date || order.timestamp?.split("T")[0];
    if (!dateList.includes(date)) return;

    const total = order.total || 0;

    revenueData[date] += total;
    ordersData[date] += 1;
  });

  return { dateList, revenueData, ordersData };
}

// ================================
// 🔹 Best-Selling Products
// ================================
function getTopProducts(orders) {
  const productMap = {};

  Object.values(orders).forEach(order => {
    if (!order.items) return;

    order.items.forEach(item => {
      if (!productMap[item.name]) {
        productMap[item.name] = 0;
      }
      productMap[item.name] += item.quantity;
    });
  });

  const sorted = Object.entries(productMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return {
    labels: sorted.map(x => x[0]),
    data: sorted.map(x => x[1])
  };
}

// ================================
// 🔹 Render the Charts
// ================================
function createChart(ctx, label, labels, data) {
  return new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [{
        label,
        data,
        borderWidth: 2,
        tension: 0.3,
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true } }
    }
  });
}

function createBarChart(ctx, labels, data) {
  return new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [{
        data,
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true } }
    }
  });
}

// ================================
// 🔹 Main: Load Data + Draw Charts
// ================================
async function loadCharts() {
  const orders = await fetchOrders();

  // Revenue & Orders
  const { dateList, revenueData, ordersData } = computeDailyData(orders);

  // Best-selling products
  const top = getTopProducts(orders);

  // Render Revenue Chart
  createChart(
    document.getElementById("revenueChart"),
    "Revenue",
    dateList,
    Object.values(revenueData)
  );

  // Render Orders Chart
  createChart(
    document.getElementById("ordersChart"),
    "Orders",
    dateList,
    Object.values(ordersData)
  );

  // Render Best Products
  createBarChart(
    document.getElementById("topProductsChart"),
    top.labels,
    top.data
  );
}

loadCharts();
