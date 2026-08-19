// ================== FIREBASE CONFIG ==================
const firebaseConfig = {
  apiKey: self.firebaseApiKey,
  authDomain: "vpmonline-99ca1.firebaseapp.com",
  databaseURL: "https://vpmonline-99ca1-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "vpmonline-99ca1",
  storageBucket: "vpmonline-99ca1.appspot.com",
  messagingSenderId: "546519923173",
  appId: "1:546519923173:web:be9b3045c7041b2b19d70c",
  measurementId: "G-L4WQVJEP26"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const db = firebase.database().ref("inventory");
const ordersRef = firebase.database().ref("orders");

// ================== DOM ==================
const productList = document.getElementById("product-list");
const searchInput = document.getElementById("search");
let products = [];
let cartItems = [];
let currentTotal = 0;

// ================== FEES ==================
let deliveryFee = 0;

// ================== LOAD INVENTORY ==================
db.on("value", snapshot => {
  products = [];
  snapshot.forEach(child => {
    const item = child.val();
    products.push({
      id: child.key,
      name: item.productName || item.name || "Unnamed",
      size: item.size || "",
      price: Number(item.productPrice) || Number(item.price) || 0
    });
  });
  renderProducts(products);
});

// ================== RENDER PRODUCTS ==================
function renderProducts(list) {
  productList.innerHTML = "";

  if (!list.length) {
    productList.innerHTML = "<p style='color:#888;'>No products found.</p>";
    return;
  }

  list.forEach(p => {
    const div = document.createElement("div");
    div.classList.add("product");
    div.innerHTML = `
      <h4>${p.name}</h4>
      <p>Size: ${p.size}</p>
      <p>₱${p.price}</p>
    `;
    div.onclick = () => addToCart(p);
    productList.appendChild(div);
  });
}

// ================== SEARCH ==================
searchInput.addEventListener("input", e => {
  const keyword = e.target.value.toLowerCase().trim();
  const filtered = products.filter(
    p => p.name.toLowerCase().includes(keyword) ||
         (p.size && p.size.toLowerCase().includes(keyword))
  );
  renderProducts(filtered);
});

// ================== CART ==================
function addToCart(product) {
  const existing = cartItems.find(item => item.id === product.id);
  if (existing) {
    existing.qty++;
  } else {
    cartItems.push({ ...product, qty: 1 });
  }
  renderCart();
  updateReceiptPreview();
}

function renderCart() {
  const cartContainer = document.getElementById("cart-items");
  cartContainer.innerHTML = "";

  let subtotal = 0;
  cartItems.forEach((item, i) => {
    subtotal += item.price * item.qty;
    const row = document.createElement("div");
    row.classList.add("cart-item");
    row.innerHTML = `
      <span>${item.name} ${item.size ? "(" + item.size + ")" : ""}</span>
      <div class="qty">
        <button onclick="updateQty(${i}, -1)">-</button>
        ${item.qty}
        <button onclick="updateQty(${i}, 1)">+</button>
      </div>
      <span>₱${(item.price * item.qty).toLocaleString()}</span>
    `;
    cartContainer.appendChild(row);
  });

  currentTotal = subtotal;
  document.getElementById("subtotal").innerText = "Php " + subtotal.toLocaleString();
  updateTotal();
}

function updateQty(i, change) {
  if (!cartItems[i]) return;
  cartItems[i].qty += change;
  if (cartItems[i].qty <= 0) cartItems.splice(i, 1);
  renderCart();
}

// ================== TOTALS ==================
function updateTotal() {
  const deliveryInput = document.getElementById("delivery-fee");
  const deliveryFeeValue = parseFloat(deliveryInput.value) || 0;

  const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  const total = subtotal + deliveryFeeValue;

  document.getElementById("total").innerText = "Php " + total.toLocaleString();

  deliveryFee = deliveryFeeValue;
  currentTotal = total;

  updateReceiptPreview();
}

// ================== FINISH PAYMENT ==================
function finishPayment() {
  if (!cartItems.length) {
    alert("Cart is empty!");
    return;
  }

  const order = {
    timestamp: Date.now(),
    products: cartItems.map(item => ({
      name: item.name,
      size: item.size || "N/A",
      quantity: item.qty,
      price: item.price
    })),
    subtotal: cartItems.reduce((sum, item) => sum + item.price * item.qty, 0),
    deliveryFee,
    total: currentTotal,
    status: "Completed",
    type: "Walk-In",
    customerName: "Walk-In Customer",
    address: "In-store",
    paymentMethod: "Cash"
  };

  const nextOrderId = Math.floor(Math.random() * 100000);

  let receiptHTML = `
    <p><strong>Order #${nextOrderId}</strong></p>
    <p>Date: ${new Date().toLocaleString()}</p>
    <hr class="receipt-line">
  `;

  cartItems.forEach(item => {
    const sizeText = item.size && item.size !== "N/A" ? ` (${item.size})` : "";
    receiptHTML += `<p>${item.name}${sizeText} x${item.qty} - ₱${(item.price * item.qty).toLocaleString()}</p>`;
  });

  receiptHTML += `
    <hr class="receipt-line">
    <p>Subtotal: ₱${order.subtotal.toLocaleString()}</p>
    <p>Delivery Fee: ₱${deliveryFee.toLocaleString()}</p>
    <hr class="receipt-line">
    <p><strong>Total:</strong> ₱${currentTotal.toLocaleString()}</p>
  `;

  document.getElementById("receipt-details").innerHTML = receiptHTML;
  document.getElementById("receipt-preview-details").innerHTML = receiptHTML;

  document.getElementById("payment-section").classList.add("hidden");
  document.getElementById("receipt-section").classList.remove("hidden");

  cartItems = [];
  renderCart();
  updateReceiptPreview();

  alert("✅ Receipt generated successfully!");
}

// ================== NEW TRANSACTION ==================
function newTransaction() {
  document.getElementById("receipt-section").classList.add("hidden");
  document.getElementById("pos-section").classList.remove("hidden");
}

// ================== PRINT RECEIPT ==================
function printReceipt() {
  const receiptPaper = document.getElementById("receipt-details");
  if (!receiptPaper) return alert("No receipt to print!");

  const printWindow = window.open("", "_blank", "width=400,height=600");
  printWindow.document.open();
  printWindow.document.write(`
<html>
  <head>
    <title>Receipt</title>
    <style>
      * { box-sizing: border-box; }
      body { font-family: 'Poppins', Arial, sans-serif; background: #fff; margin: 0; padding: 0; }
      .receipt-paper {
        width: 80mm;
        margin: 0 auto;
        padding: 16px;
        border: 1px solid #ddd;
        border-radius: 8px;
      }
      .shop-header { text-align: center; margin-bottom: 10px; }
      .shop-header h2 { margin: 0; font-size: 16px; }
      .shop-header p { margin: 2px 0; font-size: 12px; color: #555; }
      .divider { border-top: 1px dashed #bbb; margin: 10px 0; }
      .summary p { display: flex; justify-content: space-between; margin: 3px 0; }
      .thankyou { text-align: center; font-weight: bold; margin-top: 8px; }
      .footer { text-align: center; font-size: 11px; color: #777; margin-top: 10px; }
    </style>
  </head>
  <body onload="window.print(); setTimeout(()=>window.close(),500);">
    <div class="receipt-paper">
      <div class="shop-header">
        <h2>VPM Online</h2>
        <p>Thank you for your purchase!</p>
      </div>
      <div class="divider"></div>
      ${receiptPaper.innerHTML}
      <div class="divider"></div>
      <div class="thankyou">Thank you for shopping with us!</div>
      <div class="footer">Customer Copy</div>
    </div>
  </body>
</html>
`);
  printWindow.document.close();
}

// ================== RECEIPT PREVIEW ==================
function updateReceiptPreview() {
  const preview = document.getElementById("receipt-preview-details");
  if (!preview) return;

  if (!cartItems.length) {
    preview.innerHTML = `<p style="color:#999;">No items yet.</p>`;
    return;
  }

  let html = `<p>Date: ${new Date().toLocaleString()}</p><hr class="receipt-line">`;
  cartItems.forEach(item => {
    const sizeText = item.size && item.size !== "N/A" ? ` (${item.size})` : "";
    html += `<p>${item.name}${sizeText} x${item.qty} - ₱${(item.price * item.qty).toLocaleString()}</p>`;
  });
  html += `<hr class="receipt-line"><p><strong>Total:</strong> ₱${currentTotal.toLocaleString()}</p>`;
  preview.innerHTML = html;
}

// ================== INPUT BEHAVIOR ==================
document.addEventListener("DOMContentLoaded", () => {
  ["delivery-fee"].forEach(id => {
    const input = document.getElementById(id);
    input.addEventListener("focus", () => { if (input.value === "0") input.value = ""; });
    input.addEventListener("blur", () => { if (input.value === "") input.value = "0"; });
    input.addEventListener("input", updateTotal);
  });
});
