  // js/sales-report.js

  import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
  import { getDatabase, ref, onValue } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js";
  import { set, remove } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js";

  /* ===================== GLOBAL FORMATTER ===================== */
  function format(num) {
    const n = Number(num);
    if (isNaN(n)) return "0.00";

    return n.toLocaleString("en", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  // IMPORTANT: XLSX global comes from the non-module script included in the HTML.
  // We create small helpers for utils & writeFile.
  const utils = window.XLSX?.utils;
  const writeFile = (wb, filename) => {
    // XLSX.writeFile is provided by the library
    if (window.XLSX && typeof window.XLSX.writeFile === "function") {
      window.XLSX.writeFile(wb, filename);
    } else {
      console.error("XLSX not loaded (global XLSX missing).");
      alert("Export failed: XLSX library not loaded.");
    }
  };

  if (!utils) {
    console.warn("XLSX utils not found. Make sure xlsx.full.min.js is loaded before this module script.");
  }

  // Firebase config (unchanged)
  const firebaseConfig = {
    apiKey: self.firebaseApiKey,
    authDomain: "vpmonline-99ca1.firebaseapp.com",
    databaseURL: "https://vpmonline-99ca1-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "vpmonline-99ca1",
    storageBucket: "vpmonline-99ca1.appspot.com",
    messagingSenderId: "546519923173",
    appId: "1:546519923173:web:be9b3041b2b19d70c"
  };

  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  const db = getDatabase(app);
  const historyRef = ref(db, "orderHistory");

  let allOrders = [];
  let filteredOrders = [];

  /* ===================== LOAD ORDERS ===================== */
  onValue(historyRef, (snapshot) => {
    allOrders = [];

    if (snapshot.exists()) {
      snapshot.forEach((snap) => {
        allOrders.push({
          id: snap.key,
          ...snap.val()
        });
      });
    }

    // Sort newest -> oldest using timestamp (fallback to ID if timestamp missing)
    allOrders.sort((a, b) => {
      const timeA = a.timestamp || 0;
      const timeB = b.timestamp || 0;

      if (timeA !== 0 && timeB !== 0) {
        return timeB - timeA; // newest first
      }

      // fallback for very old records
      // ensure numeric fallback works even when id isn't numeric
      const ai = Number(a.id) || 0;
      const bi = Number(b.id) || 0;
      return bi - ai;
    });

    filteredOrders = allOrders;
    renderTable(allOrders);
    updateSummary(allOrders);
  });

  /* ===================== RENDER TABLE ===================== */
  function renderTable(list) {
    const tableBody = document.getElementById("sales-table-body");
    if (!tableBody) {
      // Defensive: if element missing, don't crash
      console.warn("sales-table-body not found in DOM.");
      return;
    }
    tableBody.innerHTML = "";

    if (!list || !list.length) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="10" style="text-align:center;color:#555;">No results found</td>
        </tr>
      `;
      return;
    }

    list.forEach(order => {
      const date = order.timestamp ? new Date(order.timestamp).toLocaleString() : "N/A";

      let products = "";
      if (Array.isArray(order.products)) {
        products = order.products
          .map(p => `${p.name} (${p.size || "N/A"}) ×${p.quantity} – ₱${p.price}`)
          .join("<br>");
      } else if (order.products) {
        products = Object.values(order.products)
          .map(p => `${p.name} (${p.size || "N/A"}) ×${p.quantity} – ₱${p.price}`)
          .join("<br>");
      }

      const statusClass = order.status ? order.status.toLowerCase() : "unknown";

      const vatable = order.vatable || order.vatableSales || (order.total ? order.total / 1.12 : 0);
      const vat = order.vat || order.vatAmount || (order.total ? order.total - order.total / 1.12 : 0);
      const total = order.total || order.prices || 0;

     const row = `
  <tr>
    <td>${order.id}</td>
    <td>${date}</td>
    <td>${order.customerName || order.name || "Guest"}</td>
    <td>${products}</td>
    <td>${order.paymentMethod || "N/A"}</td>
    <td><span class="status ${statusClass}">${order.status || "N/A"}</span></td>
    <td>₱${format(vatable)}</td>
    <td>₱${format(vat)}</td>
    <td>₱${format(total)}</td>

    
  </tr>
`;


      tableBody.insertAdjacentHTML("beforeend", row);
    });
  }

  /* ===================== SUMMARY ===================== */
  function updateSummary(list) {
    let totalSales = 0;
    if (Array.isArray(list)) {
      list.forEach(o => {
        totalSales += parseFloat(o.total || o.prices || 0) || 0;
      });
    }
    const sumOrdersEl = document.getElementById("sum-orders");
    const sumTotalEl = document.getElementById("sum-total");

    if (sumOrdersEl) sumOrdersEl.textContent = Array.isArray(list) ? list.length : 0;
    if (sumTotalEl) sumTotalEl.textContent = "₱" + format(totalSales);
  }

  /* ===================== FILTERS (FIXED TIME + FROM/TO ORDER) ===================== */
  const applyBtn = document.getElementById("apply-btn");
  if (applyBtn) {
    applyBtn.addEventListener("click", () => {
      const searchEl = document.getElementById("search-input");
      const fromEl = document.getElementById("start-date");
      const toEl = document.getElementById("end-date");
      const statusEl = document.getElementById("status-filter");

      const search = (searchEl?.value || "").toLowerCase();
      const fromDate = fromEl?.value || "";
      const toDate = toEl?.value || "";
      const status = statusEl?.value || "";

      filteredOrders = allOrders.filter(order => {
        let match = true;

        /* ===== TEXT SEARCH ===== */
        if (search) {
          const target = ((order.customerName || order.name || "") + " " + String(order.id)).toLowerCase();
          if (!target.includes(search)) match = false;
        }

        /* ===== STATUS FILTER ===== */
        if (match && status) {
          if (order.status !== status) match = false;
        }

        /* ===== DATE RANGE FILTER ===== */
        if (match && (fromDate || toDate)) {
          const orderTime = new Date(order.timestamp).getTime();

          // If ONLY "from" is selected → SHOW THAT EXACT DAY
          if (fromDate && !toDate) {
            const dayStart = new Date(fromDate + " 00:00:00").getTime();
            const dayEnd = new Date(fromDate + " 23:59:59").getTime();
            if (orderTime < dayStart || orderTime > dayEnd) match = false;
          }
          // If ONLY "to" is selected → single-day
          else if (!fromDate && toDate) {
            const dayStart = new Date(toDate + " 00:00:00").getTime();
            const dayEnd = new Date(toDate + " 23:59:59").getTime();
            if (orderTime < dayStart || orderTime > dayEnd) match = false;
          }
          // BOTH selected → range
          else if (fromDate && toDate) {
            const from = new Date(fromDate + " 00:00:00").getTime();
            const to = new Date(toDate + " 23:59:59").getTime();
            if (orderTime < from || orderTime > to) match = false;
          }
        }

        return match;
      });

      renderTable(filteredOrders);
      updateSummary(filteredOrders);
    });
  }

  /* RESET FILTERS */
  const resetBtn = document.getElementById("reset-btn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      const searchEl = document.getElementById("search-input");
      const fromEl = document.getElementById("start-date");
      const toEl = document.getElementById("end-date");
      const statusEl = document.getElementById("status-filter");

      if (searchEl) searchEl.value = "";
      if (fromEl) fromEl.value = "";
      if (toEl) toEl.value = "";
      if (statusEl) statusEl.value = "";

      filteredOrders = allOrders;
      renderTable(allOrders);
      updateSummary(allOrders);
    });
  }

  /* ===================== EXPORT XLSX ===================== */
  const exportCsvBtn = document.getElementById("export-csv-btn");
  if (exportCsvBtn) {
    exportCsvBtn.addEventListener("click", () => {
      const dataToExport = filteredOrders.length ? filteredOrders : allOrders;

      if (!dataToExport.length) {
        alert("No sales to export");
        return;
      }

      const sheetData = [
        ["VPM SALES REPORT"],
        ["Generated on:", new Date().toLocaleDateString()],
        [],
        [
          "Order ID",
          "Customer",
          "Products",
          "Date",
          "Address",
          "Payment",
          "Status",
          "VATable Sales",
          "VAT",
          "Total"
        ]
      ];

      let grandTotal = 0;

      dataToExport.forEach(order => {
        let products = "";
        let computedTotal = 0;

        if (order.products) {
          const list = Array.isArray(order.products) ? order.products : Object.values(order.products);
          products = list
            .map(p => {
              const qty = parseInt(p.quantity) || 1;
              const price = parseFloat(p.price) || 0;
              computedTotal += qty * price;
              return `${p.name || "Unknown"} – ₱${format(price)} x${qty}`;
            })
            .join("\n");
        }

        const total = parseFloat(order.total || order.prices || computedTotal || 0) || 0;
        const vatable = order.vatable || (total / 1.12);
        const vat = order.vat || (total - vatable);

        grandTotal += total;

        sheetData.push([
          String(order.id).padStart(6, "0"),
          order.customerName || order.name || "Walk-In Customer",
          products,
          order.timestamp ? new Date(order.timestamp).toLocaleString() : "N/A",
          order.address || "In-store",
          order.paymentMethod || "Cash",
          order.status || "Completed",
          vatable.toFixed(2),
          vat.toFixed(2),
          total.toFixed(2)
        ]);
      });

      sheetData.push([]);
      sheetData.push([
        "Grand Total", "", "", "", "", "", "", "", "", grandTotal.toFixed(2)
      ]);

      const wb = utils.book_new();
      const ws = utils.aoa_to_sheet(sheetData);

      ws["!cols"] = [
        { wch: 12 },
        { wch: 20 },
        { wch: 50 },
        { wch: 25 },
        { wch: 20 },
        { wch: 12 },
        { wch: 12 },
        { wch: 15 },
        { wch: 15 },
        { wch: 15 }
      ];

      utils.book_append_sheet(wb, ws, "Order History");
      writeFile(wb, `VPM_Reports_${new Date().toISOString().split("T")[0]}.xlsx`);
    });
  }

  /* ===================== PRINT & PDF ===================== */
  const printBtn = document.getElementById("print-btn");
  if (printBtn) {
    printBtn.addEventListener("click", () => {
      formatProductsForPrint(); // Format products cleanly
      window.print();
      setTimeout(restoreProductsAfterPrint, 500); // Restore after printing
    });
  }

 /* ===================== EXPORT PDF (CENTERED + FIT TO A4 LANDSCAPE) ===================== */
/* ===================== EXPORT PDF (USE EXACT PRINT LAYOUT) ===================== */
const exportPdfBtn = document.getElementById("export-pdf-btn");
if (exportPdfBtn) {
  exportPdfBtn.addEventListener("click", () => {

    /* ==== FILL HEADER DATA ==== */
    document.getElementById("pdf-date").textContent =
      new Date().toLocaleString();

    document.getElementById("pdf-total-orders").textContent =
      document.getElementById("sum-orders").textContent;

    document.getElementById("pdf-total-sales").textContent =
      document.getElementById("sum-total").textContent;

    /* ==== CLONE TABLE INTO PDF CONTAINER ==== */
    const tableClone = document.querySelector(".table-wrap").cloneNode(true);
    tableClone.style.width = "100%";
    tableClone.querySelector("table").style.fontSize = "11px";
    tableClone.querySelector("table").style.tableLayout = "auto";

    const pdfTable = document.getElementById("pdf-table-container");
    pdfTable.innerHTML = "";
    pdfTable.appendChild(tableClone);

    /* ==== SELECT FULL PAGE TEMPLATE ==== */
    const pdfContent = document.querySelector("#pdf-print-area .pdf-page");

    /* ==== PDF OPTIONS (PRINT-PERFECT) ==== */
    const opt = {
      margin:       5,
      filename:     "Sales_Report.pdf",
      image:        { type: "jpeg", quality: 1 },
      html2canvas:  {
        scale: 2,
        useCORS: true,
        scrollX: 0,
        scrollY: 0
      },
      jsPDF:        {
        unit: "mm",
        format: "a4",
        orientation: "landscape"
      }
    };

    /* ==== GENERATE PDF ==== */
    html2pdf()
      .from(pdfContent)
      .set(opt)
      .outputPdf("blob")
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank"); // open instead of download
      });
  });
}


  

/* ===================== ACTION BUTTONS ===================== */
const salesTable = document.getElementById("sales-table-body");

if (salesTable) {
  salesTable.addEventListener("click", async (e) => {
    const target = e.target;

    

    /* ===== VIEW BUTTON ===== */
    if (target?.dataset?.view) {
      alert("View order " + target.dataset.view);
    }

    /* ===== PRINT BUTTON ===== */
    if (target?.dataset?.print) {
      window.open("order_receipt.html?id=" + target.dataset.print, "_blank");
    }
  });
}

    
  


      /* ===== VIEW BUTTON ===== */
      if (target && target.dataset && target.dataset.view) {
        alert("View order " + target.dataset.view);
      }

      /* ===== PRINT BUTTON ===== */
      if (target && target.dataset && target.dataset.print) {
        window.open("order_receipt.html?id=" + target.dataset.print, "_blank");
      }
  
  /* ===================== HELPERS ===================== */
  function formatProductsForPrint() {
    const cells = document.querySelectorAll("#sales-table-body td:nth-child(4)");

    cells.forEach(cell => {
      cell.dataset.original = cell.innerHTML; // save original

      const lines = cell.innerHTML
        .split("<br>")
        .map(l => l.trim())
        .filter(l => l.length > 0);

      const formatted = lines.map(line => {
        return `<div class="print-item">${line}</div>`;
      }).join("");

      cell.innerHTML = formatted;
    });
  }

  function restoreProductsAfterPrint() {
    const cells = document.querySelectorAll("#sales-table-body td:nth-child(4)");
    cells.forEach(cell => {
      if (cell.dataset.original) {
        cell.innerHTML = cell.dataset.original;
        delete cell.dataset.original;
      }
    });
  }


  /* ===================== CHARTS (SALES REPORT PAGE) ===================== */

/* ---- Prepare canvas references ---- */
const revenueCanvas = document.getElementById("revenueChart");
const ordersCanvas = document.getElementById("ordersChart");
const topProductsCanvas = document.getElementById("topProductsChart");

let revenueChart, ordersChart, topProductsChart;

/* ---- Build Charts after orders loaded ---- */
function buildCharts(orderList) {
  if (!revenueCanvas || !ordersCanvas || !topProductsCanvas) return;

  /* ===================== 1. REVENUE – Last 30 days ===================== */
  const today = new Date();
  const past30 = new Date();
  past30.setDate(today.getDate() - 29);

  const revenueMap = {};
  for (let i = 0; i < 30; i++) {
    const d = new Date(past30);
    d.setDate(past30.getDate() + i);
    revenueMap[d.toISOString().split("T")[0]] = 0;
  }

  orderList.forEach(o => {
    if (!o.timestamp) return;
    const d = new Date(o.timestamp);
    const key = d.toISOString().split("T")[0];

    if (revenueMap[key] !== undefined) {
      revenueMap[key] += Number(o.total || o.prices || 0);
    }
  });

  const revenueLabels = Object.keys(revenueMap);
  const revenueData = Object.values(revenueMap);

  if (revenueChart) revenueChart.destroy();
  revenueChart = new Chart(revenueCanvas, {
    type: "line",
    data: {
      labels: revenueLabels,
      datasets: [{
        label: "Revenue",
        data: revenueData,
        borderWidth: 2,
        tension: 0.2
      }]
    }
  });

  /* ===================== 2. ORDERS PER DAY – Last 30 days ===================== */
  const orderMap = {};
  Object.keys(revenueMap).forEach(k => orderMap[k] = 0);

  orderList.forEach(o => {
    if (!o.timestamp) return;
    const key = new Date(o.timestamp).toISOString().split("T")[0];
    if (orderMap[key] !== undefined) {
      orderMap[key]++;
    }
  });

  const orderLabels = Object.keys(orderMap);
  const orderData = Object.values(orderMap);

  if (ordersChart) ordersChart.destroy();
  ordersChart = new Chart(ordersCanvas, {
    type: "bar",
    data: {
      labels: orderLabels,
      datasets: [{
        label: "Orders",
        data: orderData,
        borderWidth: 1
      }]
    }
  });

  /* ===================== 3. TOP 5 BEST-SELLERS ===================== */
  const productCount = {};

  orderList.forEach(o => {
    const products = Array.isArray(o.products)
      ? o.products
      : Object.values(o.products || {});

    products.forEach(p => {
      const key = p.name + " (" + (p.size || "N/A") + ")";
      const qty = Number(p.quantity || 0);

      productCount[key] = (productCount[key] || 0) + qty;
    });
  });

  const sortedProducts = Object.entries(productCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const names = sortedProducts.map(e => e[0]);
  const qtys = sortedProducts.map(e => e[1]);

  if (topProductsChart) topProductsChart.destroy();
  topProductsChart = new Chart(topProductsCanvas, {
    type: "bar",
    data: {
      labels: names,
      datasets: [{
        label: "Quantity Sold",
        data: qtys,
        borderWidth: 1
      }]
    }
  });
}

/* ===== Rebuild charts when data loads ===== */
onValue(historyRef, (snapshot) => {
  // your original code already fills allOrders[]
  // we hook into it here:
  setTimeout(() => buildCharts(allOrders), 200);
});

/* ============================
     ENHANCED CHART SYSTEM
============================ */

const revCanvas = document.getElementById("dailyRevenueChart");
const ordCanvas = document.getElementById("dailyOrdersChart");
const prodCanvas = document.getElementById("top10ProductsChart");
const payCanvas  = document.getElementById("paymentMethodChart");

let revChart, ordChart, prodChart, payChart;

function buildSalesCharts(orderList) {
  if (!revCanvas || !ordCanvas || !prodCanvas || !payCanvas) return;

  const today = new Date();
  const past = new Date();
  past.setDate(today.getDate() - 29);

  /* BUILD EMPTY MAPS OF DATES */
  const dateKeys = {};
  for (let i = 0; i < 30; i++) {
    let d = new Date(past);
    d.setDate(past.getDate() + i);
    dateKeys[d.toISOString().split("T")[0]] = 0;
  }

  /* ===============================
        DAILY REVENUE
  =============================== */
  const revenueMap = {...dateKeys};

  orderList.forEach(o => {
    if (!o.timestamp) return;
    const key = new Date(o.timestamp).toISOString().split("T")[0];
    if (revenueMap[key] !== undefined) {
      revenueMap[key] += Number(o.total || o.prices || 0);
    }
  });

  const revLabels = Object.keys(revenueMap);
  const revData = Object.values(revenueMap);

  if (revChart) revChart.destroy();
  revChart = new Chart(revCanvas, {
    type: "line",
    data: {
      labels: revLabels,
      datasets: [{
        label: "Daily Revenue",
        data: revData,
        borderWidth: 3,
        borderColor: "#4e73df",
        backgroundColor: "rgba(78,115,223,0.12)",
        tension: 0.35,
        pointRadius: 4,
        pointHoverRadius: 7
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false },
      }
    }
  });

  /* ===============================
        DAILY ORDER COUNT
  =============================== */
  const orderMap = {...dateKeys};

  orderList.forEach(o => {
    if (!o.timestamp) return;
    const key = new Date(o.timestamp).toISOString().split("T")[0];
    if (orderMap[key] !== undefined) orderMap[key]++;
  });

  const ordLabels = Object.keys(orderMap);
  const ordData = Object.values(orderMap);

  if (ordChart) ordChart.destroy();
  ordChart = new Chart(ordCanvas, {
    type: "bar",
    data: {
      labels: ordLabels,
      datasets: [{
        label: "Orders",
        data: ordData,
        backgroundColor: "rgba(28,200,138,0.75)",
        borderColor: "rgba(28,200,138,1)",
        borderWidth: 1
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false }
      }
    }
  });

  /* ===============================
      TOP 10 BEST-SELLERS
  =============================== */
  const productCount = {};

  orderList.forEach(o => {
    const list = Array.isArray(o.products)
      ? o.products
      : Object.values(o.products || {});

    list.forEach(p => {
      const key = `${p.name} (${p.size || "N/A"})`;
      productCount[key] = (productCount[key] || 0) + (Number(p.quantity) || 0);
    });
  });

  const sorted = Object.entries(productCount)
    .sort((a,b) => b[1] - a[1])
    .slice(0, 10);

  const prodNames = sorted.map(e => e[0]);
  const prodQty = sorted.map(e => e[1]);

  if (prodChart) prodChart.destroy();
  prodChart = new Chart(prodCanvas, {
    type: "bar",
    data: {
      labels: prodNames,
      datasets: [{
        label: "Quantity Sold",
        data: prodQty,
        borderWidth: 1,
        backgroundColor: "rgba(255, 159, 64, 0.7)"
      }]
    },
    options: {
      indexAxis: "y",
      responsive: true,
      plugins: {
        legend: { display: false }
      }
    }
  });

  /* ===============================
      PAYMENT METHOD PIE CHART
  =============================== */
  const payMap = {};
  orderList.forEach(o => {
    const method = o.paymentMethod || "Unknown";
    payMap[method] = (payMap[method] || 0) + 1;
  });

  if (payChart) payChart.destroy();
  payChart = new Chart(payCanvas, {
    type: "pie",
    data: {
      labels: Object.keys(payMap),
      datasets: [{
        data: Object.values(payMap),
        backgroundColor: [
          "#4e73df",
          "#1cc88a",
          "#36b9cc",
          "#f6c23e",
          "#e74a3b"
        ]
      }]
    }
  });
}

/* Build charts 300ms after data loads */
onValue(historyRef, () => {
  setTimeout(() => buildSalesCharts(allOrders), 300);
});
