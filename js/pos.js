/* ===========================================================
   POS SYSTEM — OPTIMIZED JS  
   PART 1 OF 2  
   (Firebase, Inventory Load, Cart Logic, Exceed Protection)
   =========================================================== */

// ================== FIREBASE CONFIG ==================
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

if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);

const db = firebase.database().ref("inventory");

// ================== DOM ELEMENTS ==================
const productList = document.getElementById("product-list");
const searchInput = document.getElementById("search");
const cartContainer = document.getElementById("cart-items");
const receiptPreviewDetails = document.getElementById("receipt-preview-details");
const receiptDetailsEl = document.getElementById("receipt-details");

let products = [];
let cartItems = [];
let currentTotal = 0;
let lastOrderId = null;

// ================== LOAD INVENTORY ==================
db.on("value", snapshot => {
  products = [];
  snapshot.forEach(child => {
    const item = child.val();
    products.push({
      id: child.key,
      name: item.productName || item.name || "Unnamed",
      size: item.size || "",
      quantity: Number(item.quantity) || 0,
      price: Number(item.productPrice) || Number(item.price) || 0
    });
  });

  renderProducts(products);
});

// ================== RENDER PRODUCT LIST ==================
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
      <h4>${escapeHtml(p.name)}</h4>
      <p>Size: ${escapeHtml(p.size)}</p>
      <p>₱${p.price}</p>
      <small>Stock: ${p.quantity}</small>
    `;

    div.onclick = () => addToCart(p);
    productList.appendChild(div);
  });
}

// HTML sanitization
function escapeHtml(s) {
  return String(s || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

// ================== SEARCH FILTER ==================
if (searchInput) {
  searchInput.addEventListener("input", e => {
    const k = e.target.value.toLowerCase().trim();
    const filtered = products.filter(
      p =>
        p.name.toLowerCase().includes(k) ||
        (p.size && p.size.toLowerCase().includes(k))
    );

    renderProducts(filtered);
  });
}

// ================== ADD TO CART ==================
function addToCart(product) {
  if (product.quantity <= 0) {
    showQtyWarning("❌ Out of stock!");
    return;
  }

  const existing = cartItems.find(i => i.id === product.id);

  if (existing) {
    if (existing.qty >= product.quantity) {
      showQtyWarning(`⚠️ Maximum stock is ${product.quantity}`);
      return;
    }
    existing.qty++;
  } else {
    cartItems.push({ ...product, qty: 1 });
  }

  renderCart();
  updateReceiptPreview();
}

// ================== RENDER CART ==================
function renderCart() {
  cartContainer.innerHTML = "";
  let subtotal = 0;

  cartItems.forEach((item, i) => {
    subtotal += item.price * item.qty;

    const row = document.createElement("div");
    row.classList.add("cart-item");

    // Auto disable + button if max reached
    const disablePlus = item.qty >= item.quantity ? "disabled" : "";

    row.innerHTML = `
      <span class="cart-name">${escapeHtml(item.name)} ${item.size ? "(" + escapeHtml(item.size) + ")" : ""}</span>

      <div class="qty">
        <button class="btn-decrease" data-index="${i}">-</button>

        <input type="number" 
               class="qty-input"
               data-index="${i}"
               value="${item.qty}"
               min="1"
               max="${item.quantity}" />

        <button class="btn-increase" data-index="${i}" ${disablePlus}>+</button>
      </div>

      <span class="cart-price">₱${(item.qty * item.price).toLocaleString()}</span>
    `;

    cartContainer.appendChild(row);
  });

  currentTotal = subtotal;
  updateTotals();

  // Attach events
  document.querySelectorAll(".btn-increase").forEach(btn => {
    btn.onclick = () => updateQty(Number(btn.dataset.index), 1);
  });

  document.querySelectorAll(".btn-decrease").forEach(btn => {
    btn.onclick = () => updateQty(Number(btn.dataset.index), -1);
  });
}

// ================== UPDATE QUANTITY (+ / -) ==================
function updateQty(i, change) {
  const item = cartItems[i];
  if (!item) return;

  const max = item.quantity;

  if (change === 1) {
    if (item.qty >= max) {
      showQtyWarning(`⚠️ Maximum stock is ${max}`);
      item.qty = max;
      renderCart();
      return;
    }
    item.qty++;
  }

  if (change === -1) {
    item.qty--;
    if (item.qty <= 0) cartItems.splice(i, 1);
  }

  renderCart();
  updateReceiptPreview();
}

// ================== GLOBAL INPUT HANDLER (typing) ==================
// ================== FIXED QTY INPUT HANDLER ==================
document.addEventListener("input", e => {
  if (!e.target.classList.contains("qty-input")) return;

  const idx = Number(e.target.dataset.index);
  const item = cartItems[idx];
  if (!item) return;

  // Clean numeric only
  let val = e.target.value.replace(/[^\d]/g, "");
  if (val === "") {
    item.qty = 1;
    e.target.value = "1";
    return;
  }

  val = Number(val);
  const max = item.quantity;

  // Enforce max stock without re-render blocking typing
  if (val > max) {
    e.target.value = max;
    item.qty = max;
    showQtyWarning(`⚠️ Maximum stock is ${max}`);
  } else {
    e.target.value = val;
    item.qty = val;
  }

  // Now update totals & preview ONLY (no renderCart)
  currentTotal = cartItems.reduce((sum, it) => sum + it.qty * it.price, 0);
  updateTotals();
  updateReceiptPreview();
});

// ================== TOP WARNING BOX (Option A) ==================
let _warnTimer = null;

function showQtyWarning(msg) {
  let box = document.getElementById("qty-warning-box");

  if (!box) {
    box = document.createElement("div");
    box.id = "qty-warning-box";
    box.style.position = "fixed";
    box.style.top = "10px";
    box.style.left = "50%";
    box.style.transform = "translateX(-50%)";
    box.style.color = "#fff";
    box.style.padding = "14px 22px";
    box.style.borderRadius = "8px";
    box.style.fontSize = "16px";
    box.style.fontWeight = "700";
    box.style.boxShadow = "0 4px 12px rgba(0,0,0,0.25)";
    box.style.opacity = "0";
    box.style.transition = "opacity .25s, transform .25s";
    box.style.zIndex = "99999";
    document.body.appendChild(box);
  }

  // 🔥 Auto choose color
  if (msg.includes("✅") || msg.toLowerCase().includes("successful")) {
    box.style.background = "#28a745"; // Green (Success)
  } else {
    box.style.background = "#ff3b3b"; // Red (Errors, warnings)
  }

  box.textContent = msg;
  box.style.display = "block";

  // animate
  box.style.opacity = "1";
  box.style.transform = "translateX(-50%) scale(1)";

  if (_warnTimer) clearTimeout(_warnTimer);

  _warnTimer = setTimeout(() => {
    box.style.opacity = "0";
    box.style.transform = "translateX(-50%) scale(.9)";
    setTimeout(() => (box.style.display = "none"), 250);
  }, 1500);
}


// ================== UPDATE TOTALS ==================
function updateTotals() {
  const vat = calculateVAT(currentTotal);

  const netEl = document.getElementById("net-vat");
  const vatEl = document.getElementById("vat12");
  const grandEl = document.getElementById("grand-total");

  if (netEl) netEl.innerText = "₱" + vat.netOfVAT.toFixed(2);
  if (vatEl) vatEl.innerText = "₱" + vat.vatAmount.toFixed(2);
  if (grandEl) grandEl.innerText = "₱" + vat.vatInclusive.toLocaleString();
}

// Export for inline calls
window.updateQty = updateQty;
window.showQtyWarning = showQtyWarning;

/* ===========================================================
   POS SYSTEM — OPTIMIZED JS
   PART 2 OF 2
   (Payment, VAT, Checkout, Receipt, Print, Order History)
   =========================================================== */

// ================== VAT UTIL ==================
function calculateVAT(total) {
  // total is VAT inclusive
  const netOfVAT = total / 1.12;
  const vatAmount = netOfVAT * 0.12;
  return {
    netOfVAT,
    vatAmount,
    vatInclusive: total
  };
}

// ================== RECEIPT PREVIEW ==================
function updateReceiptPreview() {
  const preview = document.getElementById("receipt-preview-details");
  if (!preview) return;

  if (!cartItems.length) {
    preview.innerHTML = `<p style="color:#999;">No items yet.</p>`;
    return;
  }

  const vat = calculateVAT(currentTotal);

  let html = `<p>Date: ${new Date().toLocaleString()}</p><hr class="receipt-line">`;

  cartItems.forEach(item => {
    const sizeText = item.size && item.size !== "N/A" ? ` (${escapeHtml(item.size)})` : "";
    const left = `${escapeHtml(item.name)}${sizeText} x${item.qty}`;
    const right = `₱${(item.price * item.qty).toLocaleString()}`;
    html += `<div class="receipt-item"><span class="r-name">${left}</span> <span class="r-price">${right}</span></div>`;
  });

  html += `
    <hr class="receipt-line">
    <div>Net of VAT: ₱${vat.netOfVAT.toFixed(2)}</div>
    <div>VAT (12%): ₱${vat.vatAmount.toFixed(2)}</div>
    <div><strong>Total:</strong> ₱${vat.vatInclusive.toLocaleString()}</div>
  `;

  preview.innerHTML = html;
}

// ================== CASH / KEYPAD & SYNC ==================
function addCash(value) {
  const cashInput = document.getElementById("cash-input");
  if (!cashInput) return;
  cashInput.value = (cashInput.value + value).replace(/^0+/, "");
  syncCashFieldsFromPayment();
  updateChange();
}

function clearCash() {
  const cashInput = document.getElementById("cash-input");
  if (!cashInput) return;
  cashInput.value = cashInput.value.slice(0, -1);
  syncCashFieldsFromPayment();
  updateChange();
}

function syncCashFieldsFromPayment() {
  const cashInput = document.getElementById("cash-input");
  const cashDisplay = document.getElementById("cash-display");
  if (cashInput && cashDisplay) cashDisplay.value = cashInput.value.replace(/[^\d]/g, "");
}

function syncCashFieldsFromDisplay() {
  const cashInput = document.getElementById("cash-input");
  const cashDisplay = document.getElementById("cash-display");
  if (cashInput && cashDisplay) {
    cashInput.value = cashDisplay.value.replace(/[^\d]/g, "");
    updateChange();
  }
}

  document.addEventListener("input", e => {
    if (e.target && e.target.id === "cash-display") {
      syncCashFieldsFromDisplay();
    }
  });

// ================== CHANGE CALCULATION ==================
function updateChange() {
  const paymentCash = parseInt(document.getElementById("cash-input")?.value || "", 10) || 0;
  const displayCash = parseInt(document.getElementById("cash-display")?.value || "", 10) || 0;
  const cash = paymentCash || displayCash || 0;
  const change = cash - currentTotal;

  const changeVisible = document.getElementById("change");
  const changeDisplay = document.getElementById("change-display");
  const cashAmountHidden = document.getElementById("cash-amount");
  const changeAmountHidden = document.getElementById("change-amount");

  if (changeVisible) changeVisible.textContent = `₱${change > 0 ? change.toLocaleString() : 0}`;
  if (changeDisplay) changeDisplay.textContent = `₱${change > 0 ? change.toLocaleString() : 0}`;
  if (cashAmountHidden) cashAmountHidden.value = `₱${cash.toLocaleString()}`;
  if (changeAmountHidden) changeAmountHidden.innerText = `₱${change > 0 ? change.toLocaleString() : 0}`;

  return { cash, change };
}

// ================== OPEN / SWITCH PAYMENT UI ==================
function openPayment() {
  if (!cartItems.length) return showQtyWarning("Cart is empty!");
  document.getElementById("pos-section").classList.add("hidden");
  document.getElementById("payment-section").classList.remove("hidden");

  document.getElementById("pay-total").innerText = "₱ " + currentTotal.toLocaleString();
  document.getElementById("pay-total-qris").innerText = "₱ " + currentTotal.toLocaleString();
  document.getElementById("pay-total-debit").innerText = "₱ " + currentTotal.toLocaleString();

  const cashInput = document.getElementById("cash-input");
  if (cashInput) cashInput.value = "";

  const quick = document.getElementById("cash-display");
  if (quick) quick.value = "";
  updateChange();
}

function switchPayTab(tab) {
  document.querySelectorAll(".pay-option").forEach(opt => opt.classList.add("hidden"));
  document.querySelectorAll(".pay-tabs button").forEach(b => b.classList.remove("active"));

  if (tab === "cash") {
    document.getElementById("cash-option").classList.remove("hidden");
    document.querySelector(".pay-tabs button[onclick*=\"'cash'\"]")?.classList.add("active");
  } else if (tab === "qris") {
    document.getElementById("qris-option").classList.remove("hidden");
    document.querySelector(".pay-tabs button[onclick*=\"'qris'\"]")?.classList.add("active");
  } else {
    document.getElementById("debit-option").classList.remove("hidden");
    document.querySelector(".pay-tabs button[onclick*=\"'debit'\"]")?.classList.add("active");
  }
}

// ================== FINISH PAYMENT / CHECKOUT ==================
function finishPayment() {
  if (!cartItems.length) return showQtyWarning("Cart is empty!");

  updateChange();

  // Validate that quantities haven't changed under us
  for (let i = 0; i < cartItems.length; i++) {
    const it = cartItems[i];
    const product = products.find(p => p.id === it.id);
    if (!product) return alert("Product missing from inventory.");
    if (it.qty > product.quantity) {
      showQtyWarning(`⚠️ Not enough stock for ${it.name}. Max: ${product.quantity}`);
      return;
    }
  }

  // Apply transactions to inventory
  const txs = cartItems.map(item => {
    return new Promise((resolve, reject) => {
      const qRef = db.child(item.id).child("quantity");
      qRef.transaction(curr => {
        if (curr === null) return 0;
        let newStock = Number(curr || 0) - Number(item.qty || 0);
        return newStock < 0 ? 0 : newStock;
      }, (err, committed, snapshot) => {
        if (err) return reject(err);
        resolve(snapshot.val());
      });
    });
  });

  Promise.all(txs)
    .then(async () => {
      // Save order to orderHistory
      const vat = calculateVAT(currentTotal);
      const orderPayload = {
        timestamp: Date.now(),
        products: cartItems.map(it => ({
          id: it.id,
          name: it.name,
          size: it.size || "N/A",
          quantity: it.qty,
          price: it.price
        })),
        total: currentTotal,
        netOfVAT: vat.netOfVAT,
        vatAmount: vat.vatAmount,
        vatInclusive: vat.vatInclusive,
        status: "Completed",
        type: "Walk-In",
        customerName: "Walk-In Customer",
        address: "In-store",
        paymentMethod: "Cash"
      };

      const orderHistoryRef = firebase.database().ref("orderHistory");
      const snap = await orderHistoryRef.once("value");
      let nextOrderId = 2000001;
      if (snap.exists()) {
        const keys = Object.keys(snap.val()).map(k => parseInt(k)).filter(n => !isNaN(n) && n >= 2000000);
        if (keys.length) nextOrderId = Math.max(...keys) + 1;
      }

      lastOrderId = nextOrderId;
      await orderHistoryRef.child(String(nextOrderId)).set(orderPayload);

      // Build receipt HTML and show/print
      const vatObj = calculateVAT(currentTotal);
      let receiptHTML = `<div class="receipt-meta"><div class="receipt-order"><strong>Order #${nextOrderId}</strong></div><div class="receipt-date">Date: ${new Date().toLocaleString()}</div><hr class="receipt-line"></div><div class="receipt-items">`;
      cartItems.forEach(it => {
        const left = `${escapeHtml(it.name)}${it.size ? " (" + escapeHtml(it.size) + ")" : ""} x${it.qty}`;
        const right = `₱${(it.price * it.qty).toLocaleString()}`;
        receiptHTML += `<div class="receipt-item"><span class="r-name">${left}</span><span class="r-price">${right}</span></div>`;
      });
      receiptHTML += `</div><hr class="receipt-line"><div class="receipt-summary"><div>Net of VAT: <strong>₱${vatObj.netOfVAT.toFixed(2)}</strong></div><div>VAT (12%): <strong>₱${vatObj.vatAmount.toFixed(2)}</strong></div><div><strong>Total: ₱${vatObj.vatInclusive.toLocaleString()}</strong></div></div>`;

      if (receiptDetailsEl) receiptDetailsEl.innerHTML = receiptHTML;
      if (receiptPreviewDetails) receiptPreviewDetails.innerHTML = receiptHTML;

      // switch UI to receipt view
      document.getElementById("payment-section").classList.add("hidden");
      document.getElementById("receipt-section").classList.remove("hidden");

      // print
      printReceipt();

      // clear cart & reset UI
      cartItems = [];
      renderCart();
      updateReceiptPreview();
      updateTotals();

      // reset cash fields
      const cashInput = document.getElementById("cash-input");
      const cashDisplay = document.getElementById("cash-display");
      if (cashInput) cashInput.value = "";
      if (cashDisplay) cashDisplay.value = "";
      updateChange();

      showQtyWarning("✅ Transaction Successful");
    })
    .catch(err => {
      console.error("Checkout error", err);
      alert("Something went wrong during checkout. See console.");
    });
}


// ================== PESO FORMATTER (Cursor Safe) ==================
const cashDisplay = document.getElementById("cash-display");
const cashInputHidden = document.getElementById("cash-input");

if (cashDisplay) {
  cashDisplay.addEventListener("input", e => {
    const input = e.target;

    // Save cursor before formatting
    let cursorPos = input.selectionStart;

    // Raw value (allow digits + decimal)
    let raw = input.value.replace(/[^0-9.]/g, "");

    // Ensure only one decimal
    const parts = raw.split(".");
    if (parts.length > 2) {
      raw = parts[0] + "." + parts[1];
    }

    // Format whole part with commas
    let whole = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");

    let formatted = whole;

    // If user typed a decimal, keep it and add decimals
    if (parts.length === 2) {
      formatted += "." + parts[1];
    }

    // Count digits before formatting to fix cursor
    const digitsBefore = input.value.slice(0, cursorPos).replace(/[^0-9]/g, "").length;

    // Apply formatted version
    input.value = "₱" + formatted;

    // Save raw number without peso sign or commas
    cashInputHidden.value = raw;

    // Restore cursor position
    let newCursorPos = 0;
    let digitsCount = 0;

    while (newCursorPos < input.value.length && digitsCount < digitsBefore) {
      if (/[0-9]/.test(input.value[newCursorPos])) digitsCount++;
      newCursorPos++;
    }

    input.setSelectionRange(newCursorPos, newCursorPos);

    updateChange();
  });
}
  


// ================== PRINT RECEIPT ==================
function printReceipt() {
  const receiptDetails = document.getElementById("receipt-details");
  if (!receiptDetails) return alert("No receipt to print!");

  // order id fallback: read lastOrderId or parse receiptDetails
  const orderId = lastOrderId || (receiptDetails.textContent.match(/Order #(\d+)/) || [null, "N/A"])[1];

  const logoElement = document.querySelector(".receipt-logo");
  const logoURL = logoElement ? logoElement.src : "vpm.png";

  // Ensure latest change values are stored in hidden fields
  updateChange();

  const printWindow = window.open("", "_blank", "width=400,height=600");

  // Create printable HTML with invoice layout and right-aligned prices
  printWindow.document.open();
  printWindow.document.write(`
    <html>
      <head>
        <title>Sales Invoice</title>
        <style>
          @media print { @page { margin: 4mm; } body{ margin:0; font-family: monospace; font-size:12px; } }
          .receipt { width:80mm; padding:6px; margin:0 auto; color:#000; }
          .header { text-align:center; margin-bottom:8px;}
          .header img{ width:60px; display:block; margin:0 auto 4px;}
          .line { border-top:1px dashed #000; margin:8px 0; }
          .items { width:100%; }
          .items .row { display:flex; justify-content:space-between; margin:2px 0; font-size:12px; }
          .items .left { text-align:left; width:68%; word-wrap:break-word; }
          .items .right { text-align:right; width:30%; white-space:nowrap; }
          .summary { margin-top:8px; }
          .summary .row { display:flex; justify-content:space-between; }
          .footer { text-align:center; margin-top:10px; font-size:11px; }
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
            <div><strong>Date:</strong> ${new Date().toLocaleString()}</div>
          </div>

          <div class="line"></div>

          <div class="items">
            ${[...receiptDetails.querySelectorAll(".receipt-item")].map(item=>{
              const name = item.querySelector(".r-name")?.textContent || item.textContent;
              const price = item.querySelector(".r-price")?.textContent || "";
              return `<div class="row"><div class="left">${name}</div><div class="right">${price}</div></div>`;
            }).join("")}
          </div>

          <div class="line"></div>

          ${(() => {
            // build summary strings
            const net = document.getElementById("net-vat")?.innerText || "₱0";
            const vat12 = document.getElementById("vat12")?.innerText || "₱0";
            const total = document.getElementById("grand-total")?.innerText || "₱0";
            const cash = document.getElementById("cash-amount")?.value || "₱0";
            const change = document.getElementById("change-amount")?.innerText || "₱0";
            return `
              <div class="summary">
                <div class="row"><div class="left">VATable Sales:</div><div class="right">${net}</div></div>
                <div class="row"><div class="left">VAT (12%):</div><div class="right">${vat12}</div></div>
                <div class="row"><div class="left"><strong>Total Due:</strong></div><div class="right"><strong>${total}</strong></div></div>
                 <div class="line"></div>
                <div class="row"><div class="left">Cash:</div><div class="right">${cash}</div></div>
                <div class="row"><div class="left">Change:</div><div class="right">${change}</div></div>
              </div>
            `;
          })()}

         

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
}


// ================== SMALL HELPERS / EXPORT (optional) ==================
function exportCartCsv() {
  if (!cartItems.length) return showQtyWarning("No items to export");
  const rows = cartItems.map(i => ({
    Product: i.name,
    Size: i.size || "",
    Qty: i.qty,
    UnitPrice: i.price,
    LineTotal: i.qty * i.price
  }));
  const csv = arrayToCsv(rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `order-${Date.now()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function arrayToCsv(rows) {
  if (!rows.length) return "";
  const keys = Object.keys(rows[0]);
  const esc = v => {
    if (v === undefined || v === null) return "";
    const s = String(v);
    if (s.includes('"') || s.includes(',') || s.includes('\n')) return `"${s.replace(/"/g,'""')}"`;
    return s;
  };
  return [keys.join(","), ...rows.map(r => keys.map(k => esc(r[k])).join(","))].join("\n");
}

// expose some utilities globally if needed
window.addCash = addCash;
window.clearCash = clearCash;
window.openPayment = openPayment;
window.switchPayTab = switchPayTab;
window.finishPayment = finishPayment;
window.printReceipt = printReceipt;
window.updateReceiptPreview = updateReceiptPreview;
window.updateTotals = updateTotals;
window.exportCartCsv = exportCartCsv;

// initial preview
updateReceiptPreview();
updateTotals();


