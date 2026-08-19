// orderhistory.js

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getDatabase, ref, onValue, set, remove } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js";

// Firebase config
const firebaseConfig = {
  apiKey: self.firebaseApiKey,
  authDomain: "vpmonline-99ca1.firebaseapp.com",
  databaseURL: "https://vpmonline-99ca1-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "vpmonline-99ca1",
  storageBucket: "vpmonline-99ca1.appspot.com",
  messagingSenderId: "546519923173",
  appId: "1:546519923173:web:be9b3041b2b19d70c",
  measurementId: "G-L4WQVJEP26"
};

// Initialize Firebase safely
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const db = getDatabase(app);
const orderHistoryRef = ref(db, "orderHistory");

let latestOrdersArray = [];

// 🔹 Fetch and display only Declined, Delivered, or Completed orders
export function fetchOrderHistory() {
  const orderHistoryTableBody = document.getElementById("order-history-table-body");
  if (!orderHistoryTableBody) return;

  onValue(orderHistoryRef, snapshot => {
    if (!snapshot.exists()) {
      orderHistoryTableBody.innerHTML = `<tr><td colspan="9">No orders in history</td></tr>`;
      latestOrdersArray = [];
      return;
    }

    const ordersArray = [];
    snapshot.forEach(orderSnap => {
      ordersArray.push({ id: orderSnap.key, ...orderSnap.val() });
    });

   // Sort by timestamp (newest first), fallback to ID if no timestamp
ordersArray.sort((a, b) => {
  const timeA = a.timestamp || 0;
  const timeB = b.timestamp || 0;

  if (timeA !== 0 && timeB !== 0) {
    return timeB - timeA; // newest first
  }

  // fallback for old orders without timestamp
  return Number(b.id) - Number(a.id);
});

    latestOrdersArray = ordersArray;
    displayOrders(ordersArray);
  });
}

// 🔹 Display orders in table
function displayOrders(ordersArray) {
  const orderHistoryTableBody = document.getElementById("order-history-table-body");
  if (!orderHistoryTableBody) return;

  orderHistoryTableBody.innerHTML = "";
  if (!ordersArray || ordersArray.length === 0) {
    orderHistoryTableBody.innerHTML = `<tr><td colspan="11">No orders found</td></tr>`;
    return;
  }

  ordersArray.forEach(order => {
    const orderId = order.id;
    const status = order.status;

    // Show only history-type statuses
    if (
      (status !== "Delivered" &&
       status !== "Declined" &&
       status !== "Completed" &&
       status !== "Picked Up" &&
       status !== "Paid") &&
      order.type !== "Walk-In"
    ) return;

    // Extract product info
    let productsHTML = "";
    let calculatedTotal = 0;

    if (Array.isArray(order.products)) {
      productsHTML = order.products
        .map(p => {
          const price = parseFloat(p.price) || 0;
          const quantity = parseInt(p.quantity) || 1;
          calculatedTotal += price * quantity;
          return `${p.name} (${p.size || "N/A"}) x${quantity} - ₱${price.toFixed(2)}`;
        })
        .join("<br>");
    } else if (order.products && typeof order.products === "object") {
      productsHTML = Object.values(order.products)
        .map(p => {
          const price = parseFloat(p.price) || 0;
          const quantity = parseInt(p.quantity) || 1;
          calculatedTotal += price * quantity;
          return `${p.name} (${p.size || "N/A"}) x${quantity} - ₱${price.toFixed(2)}`;
        })
        .join("<br>");
    }

    const shippingFee = parseFloat(order.shippingFee) || 0;

    // Use stored total (order.prices) if exists, else compute
    const total = order.prices !== undefined
      ? parseFloat(order.prices)
      : calculatedTotal + shippingFee;

    // VAT BREAKDOWN (computed automatically)
    const vatableSales = total / 1.12;
    const vatAmount = total - vatableSales;

    const date = order.timestamp ? new Date(order.timestamp).toLocaleString() : "N/A";

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${orderId}</td>
      <td>${order.customerName || order.name || "Guest"}</td>
      <td>${productsHTML}</td>
      <td>${date}</td>
      <td>${order.address || "N/A"}</td>
      <td>${order.paymentMethod || "N/A"}</td>
      <td><span class="status ${status.toLowerCase()}">${status}</span></td>
      <td>₱${vatableSales.toFixed(2)}</td>
      <td>₱${vatAmount.toFixed(2)}</td>
      <td>₱${total.toFixed(2)}</td>
      <td><button class="decline-btn" onclick="deleteHistory('${orderId}')">Delete</button></td>
    `;
    orderHistoryTableBody.appendChild(tr);
  });
}

// 🔹 Move order to history (only Declined, Delivered, or Completed)
export async function moveToOrderHistory(orderId, orderData) {
  try {
    const status = orderData.status;

    if (status === "Declined" || status === "Delivered" || status === "Completed" || status === "Picked Up") {

      // Compute total
      let calculatedTotal = 0;
      
      if (orderData.products) {
        const list = Array.isArray(orderData.products)
          ? orderData.products
          : Object.values(orderData.products);

        list.forEach(p => {
          const price = parseFloat(p.price) || 0;
          const qty = parseInt(p.quantity) || 1;
          calculatedTotal += price * qty;
        });
      }

      const shipping = parseFloat(orderData.shippingFee) || 0;

      const total = orderData.prices !== undefined
        ? parseFloat(orderData.prices)
        : calculatedTotal + shipping;

      // VAT computation
      const vatableSales = total / 1.12;
      const vatAmount = total - vatableSales;

      // Save into history including VAT
      await set(ref(db, "orderHistory/" + orderId), {
        ...orderData,
        status,
        movedAt: Date.now(),
        total: total,
        vatableSales: vatableSales,
        vatAmount: vatAmount
      });

      // Remove from main orders
      await remove(ref(db, "orders/" + orderId));

      console.log(`Order ${orderId} moved to history with VAT applied`);
    }
  } catch (error) {
    console.error("❌ Error moving to history:", error);
  }
}


// 🔹 Delete order from history
window.deleteHistory = async function (orderId) {
  try {
    await remove(ref(db, "orderHistory/" + orderId));
    alert("Order deleted from history!");
  } catch (error) {
    console.error("❌ Error deleting history:", error);
  }
};

// 🔹 Export order history to CSV
function exportOrderHistoryToCSV(ordersArray) {
  if (!ordersArray || ordersArray.length === 0) {
    console.warn("⚠️ No order history available to export.");
    return; 
  }

  const headers = [
    "Order ID",
    "Customer Name",
    "Products",
    "Date",
    "Address",
    "Payment Method",
    "Status",
    "VATable Sales",
    "VAT",
    "Total"
  ];

  let grandTotal = 0;
  let grandVATable = 0;
  let grandVAT = 0;

  const rows = ordersArray.map(order => {
    let productsText = "N/A";
    let calculatedTotal = 0;

    if (order.products) {
      const productList = Array.isArray(order.products)
        ? order.products
        : Object.values(order.products);

      productsText = productList
        .map(p => {
          const price = parseFloat(p.price) || 0;
          const qty = parseInt(p.quantity) || 1;
          calculatedTotal += price * qty;
          return `${p.name || "Unknown"} (${p.size || "N/A"}) x${qty} - ₱${price}`;
        })
        .join("; ");
    }

    const date = order.timestamp ? new Date(order.timestamp).toLocaleString() : "N/A";

    const total = order.prices !== undefined
      ? parseFloat(order.prices)
      : calculatedTotal + (parseFloat(order.shippingFee) || 0);

    // VAT breakdown
    const vatableSales = total / 1.12;
    const vatAmount = total - vatableSales;

    grandTotal += total;
    grandVATable += vatableSales;
    grandVAT += vatAmount;

    return [
      String(order.id).padStart(6, "0"),
      order.customerName || order.name || "Guest",
      productsText.replace(/,/g, ";"),
      date,
      order.address || "N/A",
      order.paymentMethod || "N/A",
      order.status || "Pending",
      vatableSales.toFixed(2),
      vatAmount.toFixed(2),
      total.toFixed(2)
    ];
  });

  // Add grand total row
  rows.push([
    "Grand Total",
    "",
    "",
    "",
    "",
    "",
    "",
    grandVATable.toFixed(2),
    grandVAT.toFixed(2),
    grandTotal.toFixed(2)
  ]);

  const csvContent = [headers, ...rows]
    .map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `OrderHistory_${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}



// 🔹 Search and filter orders
function filterOrders() {
  const nameFilter = document.getElementById("search-name").value.trim().toLowerCase();
  const dateFrom = document.getElementById("date-from").value
    ? new Date(document.getElementById("date-from").value)
    : null;
  const dateTo = document.getElementById("date-to").value
    ? new Date(document.getElementById("date-to").value)
    : null;

  const filtered = latestOrdersArray.filter(order => {
    const customerName = (order.customerName || order.name || "Guest").toLowerCase();
    const matchesName = nameFilter === "" || customerName.includes(nameFilter);

    const orderDate = order.timestamp ? new Date(order.timestamp) : null;
    let matchesDate = true;

    if (orderDate) {
      const orderDay = new Date(orderDate.toDateString());

      if (dateFrom && !dateTo) {
        const selectedDay = new Date(dateFrom.toDateString());
        matchesDate = orderDay.getTime() === selectedDay.getTime();
      } else if (!dateFrom && dateTo) {
        const selectedDay = new Date(dateTo.toDateString());
        matchesDate = orderDay.getTime() === selectedDay.getTime();
      } else if (dateFrom && dateTo) {
        matchesDate =
          orderDay >= new Date(dateFrom.toDateString()) &&
          orderDay <= new Date(dateTo.toDateString());
      }
    }

    return matchesName && matchesDate;
  });

  // ✅ Save filtered results globally for export
  window.filteredOrdersArray = filtered;

  // ✅ Display only matching results
  displayOrders(filtered);
}

// 🔹 Attach event listeners once
document.addEventListener("DOMContentLoaded", () => {
  // Start listening to order history data
  fetchOrderHistory();

  // Search button event
  document.getElementById("search-btn")?.addEventListener("click", filterOrders);

  // Reset button event
  document.getElementById("reset-btn")?.addEventListener("click", () => {
    document.getElementById("search-name").value = "";
    document.getElementById("date-from").value = "";
    document.getElementById("date-to").value = "";
    displayOrders(latestOrdersArray);
    window.filteredOrdersArray = [];
  });

  // Export button event
  // *document.getElementById("export-csv-btn")?.addEventListener("click", () => {
    const dataToExport = window.filteredOrdersArray?.length
      ? window.filteredOrdersArray
      : latestOrdersArray;

    exportOrderHistoryToCSV(dataToExport);
  });

