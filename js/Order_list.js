// ======== IMPORT FIREBASE SDK MODULES =========
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import { getDatabase, ref, onValue, get, update, remove, child, runTransaction } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js";

// ======== FIREBASE CONFIG =========
const firebaseConfig = {
  apiKey: self.firebaseApiKey,
  authDomain: "vpmonline-99ca1.firebaseapp.com",
  databaseURL: "https://vpmonline-99ca1-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "vpmonline-99ca1",
  storageBucket: "vpmonline-99ca1.appspot.com",
  messagingSenderId: "546519923173",
  appId: "1:546519923173:web:be9b3041c7041b2b19d70c",
  measurementId: "G-L4WQVJEP26"
};

let allCount = 0;
let pickupCount = 0;
let deliveryCount = 0;

// ======== INIT SERVICES =========
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const ordersRef = ref(db, "orders");
const inventoryRef = ref(db, "inventory");
const ordersTableBody = document.getElementById("orders-table-body");

// ======== SEND NOTIFICATION FUNCTION =========
// ======== SEND PUSH NOTIFICATION TO USER (PRODUCTION READY) =========
async function sendNotificationToUser(userId, title, body) {
    try {
        const dbLocal = getDatabase();
        const tokenSnap = await get(ref(dbLocal, `users/${userId}/fcmToken`));
        const token = tokenSnap.exists() ? tokenSnap.val() : null;

        if (!token) {
            console.warn(`⚠️ FCM token not found for user ${userId}. Notification not sent.`);
            return;
        }

        // Use your deployed backend URL here (replace with your Render URL)
        const backendURL = "https://fmc-server-1.onrender.com/send-notification";

        const response = await fetch(backendURL, {
            method: "POST",
            headers: { 
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ token, title, body })
        });

        const data = await response.json();

        if (!response.ok) {
            console.error("❌ Notification failed:", data);
        } else {
            console.log("✅ Notification sent successfully:", data);
        }

    } catch (error) {
        console.error("❌ Error sending notification:", error);
    }
}


// ======== PRICE CALCULATION FUNCTIONS =========
function parsePrice(price) {
  if (typeof price === 'number') return price;
  if (typeof price === 'string') {
    const cleaned = price.replace(/[₱,]/g, '').trim();
    return parseFloat(cleaned) || 0;
  }
  return 0;
}

function calculateProductTotal(product) {
  const price = parsePrice(product.price || product.productPrice || product.priceString || 0);
  const quantity = parseInt(product.quantity) || 1;
  return price * quantity;
}

// NEW: calculate total for the entire order including shipping fee
function calculateOrderTotal(order) {
  if (!order) return 0;

  const products = order.products ? (Array.isArray(order.products) ? order.products : Object.values(order.products)) : [];
  const shippingFee = parsePrice(order.shippingFee || 0);

  const productTotal = products.reduce((total, product) => total + calculateProductTotal(product), 0);

  return productTotal + shippingFee;
}

// ======== VAT COMPUTATION (ADD THIS) =========
function computeVAT(total) {
  const vatableSales = total / 1.12;
  const vatAmount = total - vatableSales;
  return {
    vatableSales: parseFloat(vatableSales.toFixed(2)),
    vatAmount: parseFloat(vatAmount.toFixed(2))
  };
}

// ======== FETCH ORDERS =========
function fetchOrders(filter = "all") {
  onValue(ordersRef, snapshot => {
    ordersTableBody.innerHTML = "";

    let countAll = 0;
    let countPickup = 0;
    let countDelivery = 0;

    if (!snapshot.exists()) {
      updateTabCounters(0, 0, 0);
      ordersTableBody.innerHTML = `<tr><td colspan="12">No orders found</td></tr>`;
      return;
    }

    const orders = [];
    snapshot.forEach(orderSnap => {
      if (orderSnap.key === "lastOrderId") return;

      const order = { id: orderSnap.key, ...orderSnap.val() };
      orders.push(order);

      // count per type
      if (order.orderType === "Pickup") countPickup++;
      if (order.orderType === "Delivery") countDelivery++;
      countAll++;
    });

    updateTabCounters(countAll, countPickup, countDelivery);

    // Sorting and render logic continues...
    orders.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    orders.reverse();

    orders
      .filter(order => filter === 'all' || order.orderType === filter)
      .forEach(order => {

        const date = order.timestamp ? new Date(order.timestamp).toLocaleString() : 'N/A';
        const productsHTML = renderProducts(order.products);
        const proofHTML = order.proofOfPayment
          ? `<a href="${order.proofOfPayment}" target="_blank"><img src="${order.proofOfPayment}" class="proof-image" alt="Proof"></a>`
          : "Cash on Delivery";

        const totalPrice = calculateOrderTotal(order);
        const paymentInfo = getPaymentInfo(order);
        const statusClass = (order.status || "Pending").toLowerCase().replace(/\s+/g, '-');

        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td class="order-id">${order.id.substring(0, 8)}...</td>
          <td>${order.name || "Guest"}</td>
          <td>${order.phone || "N/A"}</td>
          <td class="product-list">${productsHTML}</td>
          <td>${date}</td>
          <td>${order.address || "N/A"}</td>
          <td><strong>${order.orderType || "N/A"}</strong></td>
          <td>${order.paymentMethod || "N/A"}</td>
          <td>${proofHTML}</td>
          <td><span class="status ${statusClass}">${order.status || "Pending"}</span></td>
          <td class="total-price">₱${totalPrice.toFixed(2)}</td>
          <td class="paid-amount">₱${paymentInfo.paid}<small>${paymentInfo.note}</small></td>
          <td class="remaining-balance ${paymentInfo.balanceDue ? 'due' : 'paid'}">
            ${paymentInfo.balanceDue ? `₱${paymentInfo.balance} due` : 'Paid'}
          </td>
          <td>
            <div class="actions">
            ${renderActionButtons(order.id, order.status)}
            
            </div>
          </td>
        `;
        ordersTableBody.appendChild(tr);
      });
  });
}

function updateTabCounters(all, pickup, delivery) {
  document.getElementById("count-all").textContent = all;
  document.getElementById("count-pickup").textContent = pickup;
  document.getElementById("count-delivery").textContent = delivery;
}


 document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    // remove active class from all buttons
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    
    // add active class to clicked button
    btn.classList.add('active');

    // get filter type
    const filter = btn.getAttribute('data-filter');

    // refetch orders with filter applied
    fetchOrders(filter);
  });
});

function renderProducts(products) {
  if (!products) return "No products";
  
  const productArray = Array.isArray(products) 
    ? products 
    : Object.values(products);
  
  if (productArray.length === 0) return "No products";
  
  return productArray.map(product => {
    const productTotal = calculateProductTotal(product);
    return `
      <div class="product-item">
        <div class="product-name">${product.name || "Unknown Product"}</div>
        <div class="product-details">
          ${product.size ? `Size: ${product.size} | ` : ''}
          Qty: ${product.quantity || 1}
        </div>
        <div class="product-details">
          Price: ₱${parsePrice(product.price || product.productPrice || product.priceString).toFixed(2)}
        </div>
        <div class="product-total">Total: ₱${productTotal.toFixed(2)}</div>
      </div>
    `;
  }).join('');
}

function renderActionButtons(orderId, status) {
  switch (status) {
    case 'Pending':
      return `
        <button class="approve-btn" onclick="approveOrder('${orderId}')">Approve</button>
        <button class="decline-btn" onclick="declineOrder('${orderId}')">Decline</button>
      `;
    case 'Approved':
    case 'Declined':
    default:
      return `
        <button class="printreceipt-btn" onclick="printReceipt('${orderId}')">Print Receipt</button>
        <button class="delete-btn" onclick="deleteOrder('${orderId}')">Delete</button>
      `;
  }
}

// ======== APPROVE ORDER =========
// ======== APPROVE ORDER WITH NOTIFICATION =========
window.approveOrder = async function(orderId) {
    if (!confirm("Are you sure you want to approve this order?")) return;

    const orderRef = child(ordersRef, orderId);

    try {
        const snapshot = await get(orderRef);

        if (!snapshot.exists()) {
            alert("⚠️ Order not found!");
            return;
        }

        const order = snapshot.val();
        const products = Array.isArray(order.products)
            ? order.products
            : Object.values(order.products || {});

        // ===== Update inventory stock =====
        const stockUpdates = products.map(async (product) => {
            if (!product.productId) return;
            const productQtyRef = ref(db, `inventory/${product.productId}/quantity`);
            await runTransaction(productQtyRef, (currentQty) => {
                const quantityToDeduct = parseInt(product.quantity) || 1;
                if (currentQty === null) return 0;
                return Math.max(currentQty - quantityToDeduct, 0);
            });
        });

        await Promise.all(stockUpdates);

        // ===== Update order status =====
        await update(orderRef, { status: "Approved" });

        // ======== ADD VAT TO THE ORDER (IMPORTANT) =========
const totalPrice = calculateOrderTotal(order);
const vat = computeVAT(totalPrice);

await update(orderRef, {
  vatableSales: vat.vatableSales,
  vatAmount: vat.vatAmount,
  total: totalPrice
});

        // ===== Send push notification =====
        const productNames = products.map(p => p.name || "Unknown Product").join(", ");
        await sendNotificationToUser(order.userId, "Order Approved ✅", `Your order (${productNames}) has been approved!`);

        // ===== Update UI =====
        updateOrderUI(orderId, "Approved");
        alert("✅ Order approved successfully and notification sent!");

    } catch (error) {
        console.error("⚠️ Error approving order:", error);
        alert("⚠️ Failed to approve order. Check console for details.");
    }
};


// ======== DECLINE ORDER WITH NOTIFICATION =========
window.declineOrder = async function(orderId) {
    if (!confirm("Are you sure you want to decline this order?")) return;

    const orderRef = child(ordersRef, orderId);

    try {
        const snapshot = await get(orderRef);

        if (!snapshot.exists()) {
            alert("⚠️ Order not found!");
            return;
        }

        const order = snapshot.val();

        // ===== Update order status =====
        await update(orderRef, { status: "Declined" });

        // ===== Send push notification =====
        const products = Array.isArray(order.products)
            ? order.products
            : Object.values(order.products || {});
        const productNames = products.map(p => p.name || "Unknown Product").join(", ");
        await sendNotificationToUser(order.userId, "Order Declined ❌", `Your order (${productNames}) has been declined.`);

        // ===== Optionally move to order history =====
        if (typeof moveToOrderHistory === 'function') {
            await moveToOrderHistory(orderId, { ...order, status: "Declined" });
        }

        // ===== Update UI =====
        updateOrderUI(orderId, "Declined");
        alert("❌ Order declined and user notified!");

    } catch (error) {
        console.error("⚠️ Error declining order:", error);
        alert("⚠️ Failed to decline order. Check console for details.");
    }
};

// ======== EDIT ORDER =========
window.editOrder = async function(orderId) {
  const orderRef = child(ordersRef, orderId);
  const snapshot = await get(orderRef);
  
  if (!snapshot.exists()) {
    alert("Order not found!");
    return;
  }

  const order = snapshot.val();
  
  const newName = prompt("Edit customer name:", order.name || "");
  if (newName === null) return;
  
  const newAddress = prompt("Edit delivery address:", order.address || "");
  if (newAddress === null) return;
  
  const newStatus = prompt("Edit status (Pending/Approved/Declined/Delivered):", order.status || "Pending");
  if (newStatus === null) return;

  const validStatuses = ['Pending', 'Approved', 'Declined', 'Delivered'];
  if (!validStatuses.includes(newStatus)) {
    alert("Invalid status! Please use: Pending, Approved, Declined, or Delivered");
    return;
  }

  try {
    await update(orderRef, { 
      name: newName, 
      address: newAddress, 
      status: newStatus 
    });
    
    updateOrderUI(orderId, newStatus);
    alert("✅ Order updated successfully!");
    
  } catch (error) {
    console.error("Edit error:", error);
    alert("⚠️ Failed to update order.");
  }
};

// ======== DELETE ORDER =========
window.deleteOrder = async function(orderId) {
  if (!confirm("Are you sure you want to delete this order? This action cannot be undone.")) return;
  
  try {
    await remove(child(ordersRef, orderId));
    alert("🗑️ Order deleted successfully!");
    
    const row = document.querySelector(`[id^="action-${orderId}"]`)?.closest("tr");
    if (row) row.remove();
    
  } catch (error) {
    console.error("Delete error:", error);
    alert("⚠️ Failed to delete order.");
  }
};

// ======== UPDATE ORDER UI =========
function updateOrderUI(orderId, status) {
  const statusElement = document.getElementById(`status-${orderId}`);
  const actionElement = document.getElementById(`action-${orderId}`);
  
  if (statusElement) {
    statusElement.innerHTML = `<span class="status ${status.toLowerCase()}">${status}</span>`;
  }
  
  if (actionElement) {
    actionElement.innerHTML = `
      <div class="actions">
        ${renderActionButtons(orderId, status)}
      </div>
    `;
  }
}

// ======== AUTH CHECK =========
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    ordersTableBody.innerHTML = `<tr><td colspan="12">Please sign in to view orders</td></tr>`;
    return;
  }

  try {
    const adminSnap = await get(ref(db, "admins/" + user.uid));
    
    if (adminSnap.exists() && adminSnap.val() === true) {
      fetchOrders();
    } else {
      ordersTableBody.innerHTML = `<tr><td colspan="12">Access denied: Admin privileges required</td></tr>`;
    }
  } catch (error) {
    console.error("Auth check error:", error);
    ordersTableBody.innerHTML = `<tr><td colspan="12">Error checking permissions</td></tr>`;
  }
});

// BEST VERSION FOR YOUR EXACT DATA
function getPaymentInfo(order) {
  const total = calculateOrderTotal(order);
  let paid = 0;
  let note = "";

  // 1. GCash with proof → full payment
  if (order.paymentMethod === "GCash" && order.proofOfPayment) {
    paid = total;
    note = "GCash Full";
  }
  // 2. Cash with downPayment field (your example has downPayment: 30)
  else if (order.downPayment !== undefined) {
    paid = parseFloat(order.downPayment) || 0;
    note = paid > 0 ? "" : "";
  }

  const balance = order.remainingBalance !== undefined 
  ? parseFloat(order.remainingBalance) || 0 
  : (total - paid);

  return {
    paid: paid.toFixed(2),
    balance: balance > 0 ? balance.toFixed(2) : "0.00",
    balanceDue: balance > 0,
    note
  };
}

function printReceipt(orderId) {
  if (!orderId) return alert("Order ID not provided!");

  // Fetch the specific order from Firebase
  get(child(ordersRef, orderId)).then(snapshot => {
    if (!snapshot.exists()) return alert("Order not found!");
    const order = snapshot.val();

    const logoElement = document.querySelector(".receipt-logo");
    const logoURL = logoElement ? logoElement.src : "vpm.png";

    // Products array
    const products = order.products ? Object.values(order.products) : [];

    // Calculate totals
    const totalPrice = parseFloat(order.prices || 0);
    const net = (totalPrice / 1.12).toFixed(2); // Net of 12% VAT
    const vat12 = (totalPrice - net).toFixed(2);

    // Format numbers with commas
    const formatCurrency = num => "₱" + parseFloat(num).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    // Build items HTML separately to avoid nested-template confusion
    const itemsHTML = products.length
      ? products.map(p => (
          `<div class="row">
            <div class="left">${p.name} x${p.quantity}</div>
            <div class="right">${formatCurrency(p.price * p.quantity)}</div>
          </div>`
        )).join('') +
        `<div class="row">
          <div class="left">Shipping Fee</div>
          <div class="right">${formatCurrency(parseFloat(order.shippingFee || 0))}</div>
        </div>`
      : `<div>No products found</div>`;

    const printWindow = window.open("", "_blank", "width=400,height=600");

    printWindow.document.open();
    printWindow.document.write(`
      <html>
      <head>
        <title>Sales Invoice</title>
        <style>
          @media print { 
            body { font-family: monospace; font-size:12px; }
            .receipt { width:80mm; padding:6px; margin:0 auto; color:#000; }
            .line { border-top:1px dashed #000; margin:10px 0; }
            .items .row, .summary .row { display:flex; justify-content:space-between; margin:3px 0; }
            .items .left, .summary .left { width:68%; }
            .items .right, .summary .right { width:30%; text-align:right; }
            .total-due div { font-weight:bold; }
            .footer { text-align:center; margin-top:14px; font-size:11px; }
          }
        </style>
      </head>
      <body onload="window.print(); setTimeout(()=>window.close(), 500);">
        <div class="receipt">
          <div class="header" style="text-align:center; margin-bottom:14px;">
            <img src="${logoURL}" style="width:60px; display:block; margin:0 auto 6px;">
            <div style="font-weight:bold;">VPM Trading Hardware</div>
            <div>Poblacion, 4230 Ibaan, Batangas Philippines</div>
            <div>VIOLO P. MARASIGAN - Prop.</div>
            <div>VAT Reg. TIN No. 903-005-337-00000</div>
            <div>Tel: (043) 311-1608</div>
            <div style="font-weight:bold; margin-top:8px;">SALES INVOICE</div>
          </div>

          <div>
            <div><strong>Invoice No:</strong> ${orderId}</div>
            <div><strong>Date:</strong> ${new Date(order.timestamp || Date.now()).toLocaleString()}</div>
          </div>

          <div class="line"></div>

          <div class="items">
            ${itemsHTML}
          </div>

          <div class="line"></div>

          <div class="summary">
            <div class="row total-due">
              <div>Total:</div>
              <div>${formatCurrency(totalPrice)}</div>
            </div>
            <div class="row">
              <div>Net:</div>
              <div>${formatCurrency(net)}</div>
            </div>
            <div class="row">
              <div>VAT (12%):</div>
              <div>${formatCurrency(vat12)}</div>
            </div>
          </div>

          <div class="line"></div>

          <div class="footer">
            Thank you for shopping!<br>
            Please come again!
          </div>
        </div>
      </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();

  }).catch(err => console.error("Error fetching order:", err));
}

window.printReceipt = printReceipt;


// ======== SIDEBAR TOGGLE =========
document.addEventListener('DOMContentLoaded', function() {
  const mobileSidebarToggle = document.getElementById('mobile-sidebar-toggle');
  const adminLayout = document.getElementById('admin-layout');
  
  if (mobileSidebarToggle && adminLayout) {
    mobileSidebarToggle.addEventListener('click', function() {
      adminLayout.classList.toggle('sidebar-open');
    });
  }
});
