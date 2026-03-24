import { useState, useEffect, useCallback, useMemo } from "react";

// ════════════════════════════════════════════════════════════════
//  IN-MEMORY DATABASE  (simulates a real backend)
// ════════════════════════════════════════════════════════════════
const _db = {
  users: [
    { id: 1, username: "admin", password: "admin123", role: "admin", name: "Alex Morgan", branchId: null },
    { id: 2, username: "chennai_mgr", password: "pass123", role: "manager", name: "Ravi Kumar", branchId: 1 },
    { id: 3, username: "bangalore_mgr", password: "pass123", role: "manager", name: "Priya Sharma", branchId: 2 },
    { id: 4, username: "hyderabad_mgr", password: "pass123", role: "manager", name: "Anil Reddy", branchId: 3 },
  ],
  branches: [
    { id: 1, name: "Chennai Branch", city: "Chennai", address: "12 Anna Salai, Chennai", manager: "Ravi Kumar" },
    { id: 2, name: "Bangalore Branch", city: "Bangalore", address: "45 MG Road, Bangalore", manager: "Priya Sharma" },
    { id: 3, name: "Hyderabad Branch", city: "Hyderabad", address: "78 Banjara Hills, Hyderabad", manager: "Anil Reddy" },
  ],
  products: [
    { id: 1, name: "Laptop Pro X1", sku: "LAP-001", category: "Electronics", unitPrice: 75000, supplier: "TechCorp Ltd", reorderLevel: 5 },
    { id: 2, name: "Office Chair Ergo", sku: "FUR-002", category: "Furniture", unitPrice: 12000, supplier: "Comfort Furnishings", reorderLevel: 10 },
    { id: 3, name: "A4 Paper Ream", sku: "STA-003", category: "Stationery", unitPrice: 350, supplier: "PaperWorld", reorderLevel: 50 },
    { id: 4, name: "Wireless Mouse", sku: "ACC-004", category: "Electronics", unitPrice: 1500, supplier: "TechCorp Ltd", reorderLevel: 15 },
    { id: 5, name: "Standing Desk", sku: "FUR-005", category: "Furniture", unitPrice: 28000, supplier: "Comfort Furnishings", reorderLevel: 3 },
    { id: 6, name: "USB-C Hub 7-in-1", sku: "ACC-006", category: "Electronics", unitPrice: 2800, supplier: "TechCorp Ltd", reorderLevel: 10 },
    { id: 7, name: "Whiteboard 4x3ft", sku: "OFF-007", category: "Office", unitPrice: 4500, supplier: "OfficeWorld", reorderLevel: 5 },
  ],
  inventory: [
    { id: 1, branchId: 1, productId: 1, quantity: 8 },
    { id: 2, branchId: 1, productId: 2, quantity: 15 },
    { id: 3, branchId: 1, productId: 3, quantity: 40 },
    { id: 4, branchId: 1, productId: 4, quantity: 22 },
    { id: 5, branchId: 1, productId: 6, quantity: 5 },
    { id: 6, branchId: 2, productId: 1, quantity: 3 },
    { id: 7, branchId: 2, productId: 4, quantity: 20 },
    { id: 8, branchId: 2, productId: 5, quantity: 2 },
    { id: 9, branchId: 2, productId: 6, quantity: 18 },
    { id: 10, branchId: 2, productId: 7, quantity: 0 },
    { id: 11, branchId: 3, productId: 2, quantity: 0 },
    { id: 12, branchId: 3, productId: 3, quantity: 120 },
    { id: 13, branchId: 3, productId: 4, quantity: 12 },
    { id: 14, branchId: 3, productId: 5, quantity: 7 },
    { id: 15, branchId: 3, productId: 7, quantity: 9 },
  ],
  transfers: [],
  notifications: [],
  _seq: { product: 8, inventory: 16, transfer: 1, notification: 1 },
};

// ─── helpers ───────────────────────────────────────────────────
function nextId(key) { return _db._seq[key]++; }

function stockStatus(qty, reorder) {
  if (qty === 0) return "Out of Stock";
  if (qty < reorder) return "Low Stock";
  return "In Stock";
}

function addNotif(msg, type, scope, branchId) {
  _db.notifications.unshift({
    id: nextId("notification"),
    message: msg, type, scope,
    branchId: branchId ?? null,
    read: false,
    time: Date.now(),
  });
  // keep max 100
  if (_db.notifications.length > 100) _db.notifications.length = 100;
}

function notifVisible(n, user) {
  if (n.scope === "admin") return user.role === "admin";
  if (n.scope === "global") return true;
  if (n.scope === "branch") return user.role === "admin" || n.branchId === user.branchId;
  return false;
}

// seed initial notifications
(function seedNotifs() {
  addNotif("Welcome to InventoryHub — system ready.", "info", "admin", null);
  addNotif("Low stock: A4 Paper Ream at Chennai Branch (40 units, reorder ≥ 50)", "warning", "branch", 1);
  addNotif("Low stock: Laptop Pro X1 at Bangalore Branch (3 units, reorder ≥ 5)", "warning", "branch", 2);
  addNotif("Out of stock: Whiteboard 4x3ft at Bangalore Branch", "danger", "branch", 2);
  addNotif("Out of stock: Office Chair Ergo at Hyderabad Branch", "danger", "branch", 3);
})();

// ════════════════════════════════════════════════════════════════
//  BACKEND API  (pure functions, no network needed)
// ════════════════════════════════════════════════════════════════
const API = {
  // AUTH
  login(username, password) {
    const u = _db.users.find(x => x.username === username.trim() && x.password === password);
    if (!u) return { ok: false, error: "Invalid username or password." };
    const { password: _, ..._safe } = u;
    return { ok: true, user: _safe };
  },

  // BRANCHES
  getBranches() { return _db.branches.map(b => ({ ...b })); },

  getBranchStats(branchId) {
    const inv = _db.inventory.filter(i => i.branchId === branchId);
    const totalQty = inv.reduce((s, i) => s + i.quantity, 0);
    const lowItems = inv.filter(i => {
      const p = _db.products.find(p => p.id === i.productId);
      return p && i.quantity > 0 && i.quantity < p.reorderLevel;
    }).length;
    const outItems = inv.filter(i => i.quantity === 0).length;
    return { totalQty, skuCount: inv.length, lowItems, outItems };
  },

  // PRODUCTS
  getProducts(search = "") {
    const q = search.toLowerCase().trim();
    return _db.products
      .filter(p => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
      .map(p => ({ ...p }));
  },

  createProduct(data) {
    const name = String(data.name || "").trim();
    const sku = String(data.sku || "").trim();
    if (!name) return { ok: false, error: "Product name is required." };
    if (!sku) return { ok: false, error: "SKU is required." };
    if (_db.products.find(p => p.sku.toLowerCase() === sku.toLowerCase()))
      return { ok: false, error: "SKU already exists." };
    const product = {
      id: nextId("product"),
      name,
      sku,
      category: String(data.category || "General").trim(),
      unitPrice: Math.max(0, Number(data.unitPrice) || 0),
      supplier: String(data.supplier || "").trim(),
      reorderLevel: Math.max(0, Number(data.reorderLevel) || 0),
    };
    _db.products.push(product);
    addNotif(`New product added: ${product.name} (${product.sku})`, "info", "admin", null);
    return { ok: true, product };
  },

  // INVENTORY
  getInventory(branchId) {
    const bid = branchId ? Number(branchId) : null;
    const rows = bid ? _db.inventory.filter(i => i.branchId === bid) : [..._db.inventory];
    return rows.map(inv => {
      const product = _db.products.find(p => p.id === inv.productId) || {};
      const branch = _db.branches.find(b => b.id === inv.branchId) || {};
      return {
        ...inv,
        productName: product.name || "—",
        sku: product.sku || "—",
        category: product.category || "—",
        unitPrice: product.unitPrice || 0,
        reorderLevel: product.reorderLevel || 0,
        supplier: product.supplier || "—",
        branchName: branch.name || "—",
        branchCity: branch.city || "—",
        status: stockStatus(inv.quantity, product.reorderLevel || 0),
      };
    });
  },

  addStock(branchId, productId, quantity) {
    const bid = Number(branchId);
    const pid = Number(productId);
    const qty = Number(quantity);
    if (!bid || !pid || !(qty > 0)) return { ok: false, error: "Invalid input — check branch, product and quantity." };
    const product = _db.products.find(p => p.id === pid);
    const branch = _db.branches.find(b => b.id === bid);
    if (!product) return { ok: false, error: "Product not found." };
    if (!branch) return { ok: false, error: "Branch not found." };

    let inv = _db.inventory.find(i => i.branchId === bid && i.productId === pid);
    if (inv) {
      inv.quantity += qty;
    } else {
      inv = { id: nextId("inventory"), branchId: bid, productId: pid, quantity: qty };
      _db.inventory.push(inv);
    }
    addNotif(`Stock added: ${qty} × ${product.name} → ${branch.name}`, "success", "branch", bid);
    const s = stockStatus(inv.quantity, product.reorderLevel);
    if (s === "Low Stock") addNotif(`Low stock: ${product.name} at ${branch.name} (${inv.quantity} units)`, "warning", "branch", bid);
    if (s === "Out of Stock") addNotif(`Out of stock: ${product.name} at ${branch.name}`, "danger", "branch", bid);
    return { ok: true };
  },

  // TRANSFERS
  transferStock(srcBranchId, dstBranchId, productId, quantity) {
    const sbid = Number(srcBranchId);
    const dbid = Number(dstBranchId);
    const pid = Number(productId);
    const qty = Number(quantity);
    if (!sbid || !dbid || !pid || !(qty > 0)) return { ok: false, error: "All fields are required." };
    if (sbid === dbid) return { ok: false, error: "Source and destination branches must be different." };
    const product = _db.products.find(p => p.id === pid);
    const srcB = _db.branches.find(b => b.id === sbid);
    const dstB = _db.branches.find(b => b.id === dbid);
    if (!product || !srcB || !dstB) return { ok: false, error: "Invalid branch or product selection." };
    const srcInv = _db.inventory.find(i => i.branchId === sbid && i.productId === pid);
    if (!srcInv || srcInv.quantity < qty)
      return { ok: false, error: `Insufficient stock. Available: ${srcInv ? srcInv.quantity : 0} units.` };
    srcInv.quantity -= qty;
    let dstInv = _db.inventory.find(i => i.branchId === dbid && i.productId === pid);
    if (dstInv) { dstInv.quantity += qty; }
    else { _db.inventory.push({ id: nextId("inventory"), branchId: dbid, productId: pid, quantity: qty }); }
    const transfer = {
      id: nextId("transfer"), srcBranchId: sbid, dstBranchId: dbid,
      productId: pid, quantity: qty, status: "Completed", time: Date.now(),
    };
    _db.transfers.unshift(transfer);
    addNotif(`Transfer complete: ${qty} × ${product.name} | ${srcB.name} → ${dstB.name}`, "success", "global", null);
    const s = stockStatus(srcInv.quantity, product.reorderLevel);
    if (s === "Low Stock") addNotif(`Low stock after transfer: ${product.name} at ${srcB.name}`, "warning", "branch", sbid);
    if (s === "Out of Stock") addNotif(`Out of stock after transfer: ${product.name} at ${srcB.name}`, "danger", "branch", sbid);
    return { ok: true };
  },

  getTransfers() {
    return _db.transfers.map(t => ({
      ...t,
      productName: (_db.products.find(p => p.id === t.productId) || {}).name || "—",
      srcBranchName: (_db.branches.find(b => b.id === t.srcBranchId) || {}).name || "—",
      dstBranchName: (_db.branches.find(b => b.id === t.dstBranchId) || {}).name || "—",
    }));
  },

  // NOTIFICATIONS
  getNotifications(user) {
    return _db.notifications.filter(n => notifVisible(n, user));
  },
  markAllRead(user) {
    _db.notifications.forEach(n => { if (notifVisible(n, user)) n.read = true; });
  },
  unreadCount(user) {
    return _db.notifications.filter(n => !n.read && notifVisible(n, user)).length;
  },
};

// ════════════════════════════════════════════════════════════════
//  STYLES
// ════════════════════════════════════════════════════════════════
const STYLES = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=JetBrains+Mono:wght@400;500;700&display=swap');

*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

:root {
  --ink:     #0c0c14;
  --ink2:    #13131f;
  --ink3:    #1a1a2a;
  --ink4:    #222235;
  --line:    #2a2a42;
  --line2:   #383858;
  --dim:     #6666aa;
  --muted:   #9090b8;
  --body:    #d0d0e8;
  --bright:  #f0f0fa;
  --sky:     #5b8af5;
  --teal:    #2dd4bf;
  --amber:   #f59e0b;
  --rose:    #f43f5e;
  --emerald: #10b981;
  --violet:  #8b5cf6;
  --r4: 4px; --r8: 8px; --r12: 12px; --r16: 16px; --r20: 20px;
}

html, body, #root { height: 100%; overflow: hidden; }
body {
  font-family: 'DM Sans', sans-serif;
  background: var(--ink);
  color: var(--body);
  font-size: 14px;
  line-height: 1.5;
}
::-webkit-scrollbar { width: 4px; height: 4px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: var(--line2); border-radius: 2px; }

/* ── LAYOUT ─────────────────────────────────────────────────── */
.app-shell  { display: flex; height: 100vh; overflow: hidden; }
.sidebar    { width: 240px; flex-shrink: 0; background: var(--ink2); border-right: 1px solid var(--line); display: flex; flex-direction: column; overflow: hidden; }
.main-area  { flex: 1; display: flex; flex-direction: column; overflow: hidden; min-width: 0; }
.top-bar    { height: 58px; flex-shrink: 0; background: var(--ink2); border-bottom: 1px solid var(--line); display: flex; align-items: center; justify-content: space-between; padding: 0 24px; }
.page-body  { flex: 1; overflow-y: auto; overflow-x: hidden; padding: 24px; background: var(--ink); }

/* ── SIDEBAR ─────────────────────────────────────────────────── */
.sb-header { padding: 20px 18px 16px; border-bottom: 1px solid var(--line); }
.sb-logo-row { display: flex; align-items: center; gap: 10px; }
.sb-logo-icon {
  width: 34px; height: 34px; border-radius: var(--r8);
  background: linear-gradient(135deg, var(--sky), var(--violet));
  display: flex; align-items: center; justify-content: center;
  font-size: 16px; flex-shrink: 0;
}
.sb-logo-text { font-size: 16px; font-weight: 700; color: var(--bright); letter-spacing: -.3px; }
.sb-logo-sub  { font-size: 10px; font-family: 'JetBrains Mono', monospace; color: var(--dim); margin-top: 1px; }
.sb-nav  { flex: 1; padding: 10px 10px; overflow-y: auto; }
.sb-nav-label { font-size: 9px; font-family: 'JetBrains Mono', monospace; color: var(--dim); letter-spacing: 2px; text-transform: uppercase; padding: 0 10px; margin: 8px 0 5px; }
.nav-btn {
  display: flex; align-items: center; gap: 9px; width: 100%; padding: 9px 10px;
  border-radius: var(--r8); cursor: pointer; color: var(--muted);
  font-size: 13.5px; font-weight: 500; font-family: 'DM Sans', sans-serif;
  background: none; border: none; text-align: left;
  transition: background .15s, color .15s; margin-bottom: 1px;
}
.nav-btn:hover  { background: var(--ink3); color: var(--body); }
.nav-btn.active { background: rgba(91,138,245,.14); color: var(--sky); }
.nav-btn .nb-icon { width: 22px; text-align: center; font-size: 15px; flex-shrink: 0; opacity: .8; }
.nav-btn.active .nb-icon { opacity: 1; }
.sb-footer { padding: 12px 14px; border-top: 1px solid var(--line); }
.sb-user { display: flex; align-items: center; gap: 9px; }
.sb-avatar {
  width: 32px; height: 32px; border-radius: 50%;
  background: linear-gradient(135deg, var(--teal), var(--sky));
  display: flex; align-items: center; justify-content: center;
  font-weight: 700; font-size: 12px; color: var(--ink); flex-shrink: 0;
}
.sb-user-name { font-size: 13px; font-weight: 600; color: var(--bright); }
.sb-user-role { font-size: 10px; font-family: 'JetBrains Mono', monospace; color: var(--dim); margin-top: 1px; }

/* ── TOP BAR ─────────────────────────────────────────────────── */
.tb-title { font-size: 17px; font-weight: 700; color: var(--bright); }
.tb-right { display: flex; align-items: center; gap: 8px; }
.tb-icon-btn {
  position: relative; background: var(--ink3); border: 1px solid var(--line); border-radius: var(--r8);
  width: 36px; height: 36px; display: flex; align-items: center; justify-content: center;
  cursor: pointer; font-size: 16px; transition: border-color .15s; flex-shrink: 0; color: var(--body);
}
.tb-icon-btn:hover { border-color: var(--sky); }
.n-badge {
  position: absolute; top: -5px; right: -5px;
  background: var(--rose); color: #fff;
  border-radius: 50%; min-width: 16px; height: 16px;
  font-size: 9px; font-family: 'JetBrains Mono', monospace; font-weight: 700;
  display: flex; align-items: center; justify-content: center;
  border: 2px solid var(--ink); padding: 0 2px;
}
.tb-sign-out {
  background: transparent; border: 1px solid var(--line); color: var(--muted);
  padding: 7px 14px; border-radius: var(--r8); cursor: pointer;
  font-size: 12.5px; font-family: 'DM Sans', sans-serif; font-weight: 500;
  transition: all .15s;
}
.tb-sign-out:hover { border-color: var(--rose); color: var(--rose); }

/* ── CARDS ───────────────────────────────────────────────────── */
.card { background: var(--ink2); border: 1px solid var(--line); border-radius: var(--r12); padding: 20px; }
.card-sm { background: var(--ink2); border: 1px solid var(--line); border-radius: var(--r12); padding: 16px; }
.card-title { font-size: 10.5px; font-family: 'JetBrains Mono', monospace; color: var(--dim); letter-spacing: 1.5px; text-transform: uppercase; margin-bottom: 14px; }

/* ── STAT CARDS ──────────────────────────────────────────────── */
.stat-grid  { display: grid; grid-template-columns: repeat(4,1fr); gap: 12px; margin-bottom: 20px; }
.stat-card {
  background: var(--ink2); border: 1px solid var(--line); border-radius: var(--r12);
  padding: 18px 20px; position: relative; overflow: hidden;
  transition: border-color .2s, transform .2s;
}
.stat-card::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 2px; background: var(--sc); }
.stat-card:hover { border-color: var(--line2); transform: translateY(-1px); }
.sc-icon  { font-size: 22px; margin-bottom: 10px; }
.sc-value { font-size: 30px; font-weight: 700; color: var(--sc); letter-spacing: -1px; line-height: 1; }
.sc-label { font-size: 11px; font-family: 'JetBrains Mono', monospace; color: var(--dim); margin-top: 4px; letter-spacing: .3px; }

/* ── TABLE ───────────────────────────────────────────────────── */
.tbl-scroll { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
thead th { padding: 9px 13px; text-align: left; font-size: 10px; font-family: 'JetBrains Mono', monospace; color: var(--dim); letter-spacing: 1px; text-transform: uppercase; border-bottom: 1px solid var(--line); white-space: nowrap; }
tbody td { padding: 11px 13px; font-size: 13.5px; border-bottom: 1px solid var(--line); vertical-align: middle; color: var(--body); }
tbody tr:last-child td { border-bottom: none; }
tbody tr { transition: background .1s; }
tbody tr:hover td { background: var(--ink3); }

/* ── BADGES ──────────────────────────────────────────────────── */
.badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 20px; font-size: 10.5px; font-family: 'JetBrains Mono', monospace; font-weight: 500; white-space: nowrap; }
.badge::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: currentColor; flex-shrink: 0; }
.b-green  { background: rgba(16,185,129,.12); color: var(--emerald); }
.b-amber  { background: rgba(245,158,11,.12);  color: var(--amber); }
.b-rose   { background: rgba(244,63,94,.12);   color: var(--rose); }
.b-sky    { background: rgba(91,138,245,.12);  color: var(--sky); }
.b-violet { background: rgba(139,92,246,.12);  color: var(--violet); }
.b-teal   { background: rgba(45,212,191,.12);  color: var(--teal); }

/* ── TAG ─────────────────────────────────────────────────────── */
.tag { display: inline-block; padding: 2px 7px; background: var(--ink3); border: 1px solid var(--line); border-radius: var(--r4); font-size: 11px; font-family: 'JetBrains Mono', monospace; color: var(--muted); }

/* ── FORMS ───────────────────────────────────────────────────── */
.form-group { margin-bottom: 14px; }
.form-label { display: block; font-size: 10px; font-family: 'JetBrains Mono', monospace; color: var(--dim); letter-spacing: 1.2px; text-transform: uppercase; margin-bottom: 6px; }
.form-input, .form-select {
  width: 100%; background: var(--ink3); border: 1px solid var(--line); border-radius: var(--r8);
  padding: 9px 12px; color: var(--bright); font-family: 'DM Sans', sans-serif; font-size: 14px;
  outline: none; transition: border-color .15s; appearance: none;
}
.form-input:focus, .form-select:focus { border-color: var(--sky); }
.form-input::placeholder { color: var(--line2); }
.form-select option { background: var(--ink3); color: var(--bright); }
.grid2-form { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }

/* ── BUTTONS ─────────────────────────────────────────────────── */
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  padding: 9px 18px; border-radius: var(--r8); cursor: pointer;
  font-family: 'DM Sans', sans-serif; font-size: 13.5px; font-weight: 600;
  border: none; transition: all .15s; white-space: nowrap; line-height: 1;
}
.btn:disabled { opacity: .4; cursor: not-allowed; pointer-events: none; }
.btn-primary { background: var(--sky); color: var(--ink); }
.btn-primary:hover { background: #7ba8f8; transform: translateY(-1px); box-shadow: 0 4px 14px rgba(91,138,245,.35); }
.btn-ghost   { background: var(--ink3); border: 1px solid var(--line); color: var(--body); }
.btn-ghost:hover { border-color: var(--sky); color: var(--sky); }
.btn-danger  { background: rgba(244,63,94,.12); border: 1px solid rgba(244,63,94,.3); color: var(--rose); }
.btn-danger:hover { background: var(--rose); color: #fff; }
.btn-sm { padding: 5px 11px; font-size: 12px; }
.btn-xs { padding: 3px 8px; font-size: 11px; }
.w-full { width: 100%; }

/* ── ALERTS ──────────────────────────────────────────────────── */
.alert { padding: 10px 14px; border-radius: var(--r8); font-size: 13px; line-height: 1.5; margin-bottom: 14px; display: flex; align-items: flex-start; gap: 8px; }
.alert-icon { font-size: 14px; flex-shrink: 0; margin-top: 1px; }
.alert-error   { background: rgba(244,63,94,.1);   border: 1px solid rgba(244,63,94,.25);  color: #fb7185; }
.alert-success { background: rgba(16,185,129,.1);  border: 1px solid rgba(16,185,129,.25); color: #34d399; }
.alert-warning { background: rgba(245,158,11,.1);  border: 1px solid rgba(245,158,11,.25); color: #fbbf24; }
.alert-info    { background: rgba(91,138,245,.1);  border: 1px solid rgba(91,138,245,.25); color: #93b4f8; }

/* ── SEARCH BAR ──────────────────────────────────────────────── */
.filter-row { display: flex; gap: 8px; margin-bottom: 16px; flex-wrap: wrap; align-items: center; }
.search-box { position: relative; flex: 1; min-width: 180px; }
.search-box-icon { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--dim); font-size: 14px; pointer-events: none; }
.search-box .form-input { padding-left: 32px; }
.filter-sel { width: 148px; }

/* ── MODAL ───────────────────────────────────────────────────── */
.modal-overlay {
  position: fixed; inset: 0; background: rgba(0,0,0,.8); z-index: 500;
  display: flex; align-items: center; justify-content: center;
  animation: fadeIn .15s ease;
}
.modal-box {
  background: var(--ink2); border: 1px solid var(--line2); border-radius: var(--r20);
  width: 520px; max-width: 96vw; max-height: 92vh; overflow-y: auto;
  box-shadow: 0 24px 64px rgba(0,0,0,.6); animation: slideUp .2s ease;
}
.modal-head { padding: 20px 22px 16px; border-bottom: 1px solid var(--line); display: flex; align-items: center; justify-content: space-between; }
.modal-title { font-size: 16px; font-weight: 700; color: var(--bright); }
.modal-close { background: none; border: none; color: var(--dim); cursor: pointer; font-size: 20px; line-height: 1; padding: 0; transition: color .15s; }
.modal-close:hover { color: var(--rose); }
.modal-body { padding: 20px 22px; }
.modal-foot { padding: 14px 22px; border-top: 1px solid var(--line); display: flex; justify-content: flex-end; gap: 8px; }

/* ── NOTIFICATION PANEL ──────────────────────────────────────── */
.notif-panel {
  position: fixed; top: 58px; right: 0; width: 360px; height: calc(100vh - 58px);
  background: var(--ink2); border-left: 1px solid var(--line);
  z-index: 400; display: flex; flex-direction: column;
  transform: translateX(100%); transition: transform .25s cubic-bezier(.4,0,.2,1);
  box-shadow: -12px 0 40px rgba(0,0,0,.5);
}
.notif-panel.open { transform: translateX(0); }
.np-head { padding: 14px 16px; border-bottom: 1px solid var(--line); display: flex; align-items: center; justify-content: space-between; flex-shrink: 0; }
.np-head-title { font-size: 14px; font-weight: 700; color: var(--bright); }
.np-body { flex: 1; overflow-y: auto; padding: 8px; }
.np-empty { text-align: center; padding: 40px 20px; color: var(--dim); font-size: 13px; }
.np-item {
  padding: 11px 12px; border-radius: var(--r8); margin-bottom: 5px;
  border-left: 3px solid transparent; background: var(--ink3);
  animation: slideIn .2s ease;
}
.np-item.unread { background: var(--ink4); }
.np-item.t-success { border-color: var(--emerald); }
.np-item.t-warning { border-color: var(--amber); }
.np-item.t-danger  { border-color: var(--rose); }
.np-item.t-info    { border-color: var(--sky); }
.np-msg  { font-size: 12.5px; color: var(--body); line-height: 1.45; }
.np-time { font-size: 10px; font-family: 'JetBrains Mono', monospace; color: var(--dim); margin-top: 4px; }

/* ── LOGIN ───────────────────────────────────────────────────── */
.login-screen {
  min-height: 100vh; display: flex; align-items: center; justify-content: center;
  background:
    radial-gradient(ellipse 60% 50% at 15% 60%, rgba(91,138,245,.12) 0%, transparent 70%),
    radial-gradient(ellipse 50% 40% at 85% 30%, rgba(139,92,246,.1) 0%, transparent 70%),
    var(--ink);
}
.login-card {
  background: var(--ink2); border: 1px solid var(--line2); border-radius: var(--r20);
  padding: 40px 36px; width: 400px; max-width: 95vw;
  box-shadow: 0 24px 64px rgba(0,0,0,.5); animation: slideUp .3s ease;
}
.login-logo-row { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
.login-logo-icon {
  width: 40px; height: 40px; border-radius: 10px;
  background: linear-gradient(135deg, var(--sky), var(--violet));
  display: flex; align-items: center; justify-content: center; font-size: 20px;
}
.login-logo-name { font-size: 22px; font-weight: 700; color: var(--bright); }
.login-subtitle  { font-size: 11px; font-family: 'JetBrains Mono', monospace; color: var(--dim); margin-bottom: 28px; }
.creds-panel { background: var(--ink3); border: 1px solid var(--line); border-radius: var(--r8); padding: 12px 14px; margin-bottom: 20px; }
.creds-header { font-size: 9px; font-family: 'JetBrains Mono', monospace; color: var(--dim); letter-spacing: 2px; text-transform: uppercase; margin-bottom: 9px; }
.creds-item { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; font-size: 11.5px; font-family: 'JetBrains Mono', monospace; color: var(--muted); }
.creds-item:last-child { margin-bottom: 0; }
.creds-role { background: var(--ink4); padding: 1px 6px; border-radius: 3px; color: var(--sky); font-size: 10px; }
.creds-sep  { color: var(--line2); }
.creds-val  { color: var(--teal); }

/* ── MISC PAGE ELEMENTS ──────────────────────────────────────── */
.page-header { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 20px; gap: 12px; }
.page-title-lg { font-size: 20px; font-weight: 700; color: var(--bright); margin-bottom: 3px; }
.page-subtitle  { font-size: 12.5px; color: var(--dim); font-family: 'JetBrains Mono', monospace; }

/* ── GRID ────────────────────────────────────────────────────── */
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.grid-3 { display: grid; grid-template-columns: repeat(3,1fr); gap: 14px; }
.grid-2-1 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px; }

/* ── MISC UTILS ──────────────────────────────────────────────── */
.row         { display: flex; align-items: center; }
.row-between { display: flex; align-items: center; justify-content: space-between; }
.col         { display: flex; flex-direction: column; }
.gap-1 { gap: 4px; } .gap-2 { gap: 8px; } .gap-3 { gap: 12px; } .gap-4 { gap: 16px; }
.mt-1 { margin-top:  4px; } .mt-2 { margin-top:  8px; } .mt-3 { margin-top: 12px; } .mt-4 { margin-top: 16px; }
.mb-1 { margin-bottom:  4px; } .mb-2 { margin-bottom:  8px; } .mb-3 { margin-bottom: 12px; } .mb-4 { margin-bottom: 16px; } .mb-5 { margin-bottom: 20px; }
.fw6 { font-weight: 600; } .fw7 { font-weight: 700; }
.mono { font-family: 'JetBrains Mono', monospace; font-size: 12px; }
.text-bright  { color: var(--bright); }
.text-muted   { color: var(--muted); font-size: 12.5px; }
.text-dim     { color: var(--dim); }
.text-sky     { color: var(--sky); }
.text-emerald { color: var(--emerald); }
.text-amber   { color: var(--amber); }
.text-rose    { color: var(--rose); }

/* ── BAR CHART ───────────────────────────────────────────────── */
.bar-chart-wrap { display: flex; align-items: flex-end; gap: 10px; height: 80px; padding-top: 4px; }
.bar-col   { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; }
.bar-body  { width: 100%; border-radius: 4px 4px 0 0; min-height: 2px; transition: height .5s ease; }
.bar-val   { font-size: 10px; font-weight: 700; color: var(--bright); }
.bar-label { font-size: 9px; font-family: 'JetBrains Mono', monospace; color: var(--dim); text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; width: 100%; }

/* ── EMPTY STATE ─────────────────────────────────────────────── */
.empty-state { text-align: center; padding: 48px 20px; }
.empty-icon  { font-size: 36px; margin-bottom: 12px; opacity: .6; }
.empty-title { font-size: 15px; font-weight: 600; color: var(--body); margin-bottom: 5px; }
.empty-sub   { font-size: 12.5px; color: var(--dim); }

/* ── DIVIDER ─────────────────────────────────────────────────── */
.divider { height: 1px; background: var(--line); margin: 14px 0; }

/* ── QUANTITY CELL ───────────────────────────────────────────── */
.qty-cell { font-weight: 700; font-size: 14px; }
.qty-good   { color: var(--emerald); }
.qty-warn   { color: var(--amber); }
.qty-zero   { color: var(--rose); }

/* ── ANIMATIONS ──────────────────────────────────────────────── */
@keyframes slideUp  { from { opacity:0; transform:translateY(14px) } to { opacity:1; transform:translateY(0) } }
@keyframes slideIn  { from { opacity:0; transform:translateX(8px)  } to { opacity:1; transform:translateX(0) } }
@keyframes fadeIn   { from { opacity:0 }                            to { opacity:1 } }
@keyframes pulse    { 0%,100%{opacity:1} 50%{opacity:.4} }

.page-enter { animation: slideUp .22s ease; }
.fade-in    { animation: fadeIn .2s ease; }
`;

// ════════════════════════════════════════════════════════════════
//  UTILITY COMPONENTS
// ════════════════════════════════════════════════════════════════

const STATUS_CLASS = {
  "In Stock": "b-green",
  "Low Stock": "b-amber",
  "Out of Stock": "b-rose",
};

function StatusBadge({ status }) {
  return <span className={`badge ${STATUS_CLASS[status] || "b-sky"}`}>{status}</span>;
}

function Alert({ type, msg }) {
  const icons = { error: "⚠", success: "✓", warning: "⚡", info: "ℹ" };
  return (
    <div className={`alert alert-${type}`}>
      <span className="alert-icon">{icons[type] || "ℹ"}</span>
      <span>{msg}</span>
    </div>
  );
}

function Empty({ icon = "📦", title = "Nothing here", sub = "" }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <div className="empty-title">{title}</div>
      {sub && <div className="empty-sub">{sub}</div>}
    </div>
  );
}

function Modal({ title, onClose, children, footer }) {
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box">
        <div className="modal-head">
          <span className="modal-title">{title}</span>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

function BarChart({ data }) {
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <div className="bar-chart-wrap">
      {data.map((d, i) => (
        <div key={i} className="bar-col">
          <div className="bar-val">{d.value}</div>
          <div className="bar-body" style={{ height: `${Math.max((d.value / max) * 60, 2)}px`, background: d.color }} />
          <div className="bar-label" title={d.label}>{d.label}</div>
        </div>
      ))}
    </div>
  );
}

const BRANCH_COLORS = ["#5b8af5", "#2dd4bf", "#a78bfa"];

// ════════════════════════════════════════════════════════════════
//  LOGIN PAGE
// ════════════════════════════════════════════════════════════════
function LoginPage({ onLogin }) {
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function handleSubmit(e) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    setTimeout(() => {
      const res = API.login(form.username, form.password);
      if (!res.ok) { setError(res.error); setBusy(false); }
      else onLogin(res.user);
    }, 420);
  }

  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }));

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-logo-row">
          <div className="login-logo-icon">📦</div>
          <span className="login-logo-name">InventoryHub</span>
        </div>
        <div className="login-subtitle">// Multi-Branch Inventory Management System</div>

        {error && <Alert type="error" msg={error} />}

        <div className="creds-panel">
          <div className="creds-header">Demo Credentials</div>
          {[
            ["admin", "admin123", "ADMIN"],
            ["chennai_mgr", "pass123", "MGR"],
            ["bangalore_mgr", "pass123", "MGR"],
            ["hyderabad_mgr", "pass123", "MGR"],
          ].map(([u, p, r]) => (
            <div className="creds-item" key={u}>
              <span className="creds-role">{r}</span>
              <span className="creds-val">{u}</span>
              <span className="creds-sep">/</span>
              <span className="creds-val">{p}</span>
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Username</label>
            <input className="form-input" placeholder="Enter username"
              autoComplete="username" value={form.username} onChange={set("username")} required />
          </div>
          <div className="form-group" style={{ marginBottom: 20 }}>
            <label className="form-label">Password</label>
            <input className="form-input" type="password" placeholder="Enter password"
              autoComplete="current-password" value={form.password} onChange={set("password")} required />
          </div>
          <button className="btn btn-primary w-full" type="submit" disabled={busy}>
            {busy ? "Signing in…" : "Sign In →"}
          </button>
        </form>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════
//  SIDEBAR
// ════════════════════════════════════════════════════════════════
const NAV = [
  { id: "dashboard", label: "Dashboard", icon: "◈", roles: ["admin", "manager"] },
  { id: "inventory", label: "Inventory", icon: "⬡", roles: ["admin", "manager"] },
  { id: "products", label: "Products", icon: "◎", roles: ["admin"] },
  { id: "branches", label: "Branches", icon: "⬢", roles: ["admin"] },
  { id: "transfer", label: "Stock Transfer", icon: "⇄", roles: ["admin", "manager"] },
  { id: "transfer-log", label: "Transfer Log", icon: "≡", roles: ["admin", "manager"] },
];

function Sidebar({ user, page, setPage }) {
  const branch = user.branchId ? _db.branches.find(b => b.id === user.branchId) : null;
  const items = NAV.filter(n => n.roles.includes(user.role));
  return (
    <div className="sidebar">
      <div className="sb-header">
        <div className="sb-logo-row">
          <div className="sb-logo-icon">📦</div>
          <div>
            <div className="sb-logo-text">InventoryHub</div>
            <div className="sb-logo-sub">v2.0 — {user.role.toUpperCase()}</div>
          </div>
        </div>
      </div>
      <div className="sb-nav">
        <div className="sb-nav-label">Menu</div>
        {items.map(item => (
          <button key={item.id}
            className={`nav-btn${page === item.id ? " active" : ""}`}
            onClick={() => setPage(item.id)}>
            <span className="nb-icon">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </div>
      <div className="sb-footer">
        <div className="sb-user">
          <div className="sb-avatar">{user.name[0]}</div>
          <div>
            <div className="sb-user-name">{user.name}</div>
            <div className="sb-user-role">{branch ? branch.city : "All Branches"}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════
//  NOTIFICATION PANEL
// ════════════════════════════════════════════════════════════════
function NotifPanel({ user, open, onClose, onRead }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    if (open) setItems(API.getNotifications(user));
  }, [open, user]);

  function markAll() {
    API.markAllRead(user);
    setItems(i => i.map(n => ({ ...n, read: true })));
    onRead();
  }

  function fmtTime(ts) {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + " · " + d.toLocaleDateString([], { month: "short", day: "numeric" });
  }

  const typeIcon = { success: "✓", warning: "⚡", danger: "✕", info: "ℹ" };

  return (
    <div className={`notif-panel${open ? " open" : ""}`}>
      <div className="np-head">
        <span className="np-head-title">Notifications</span>
        <div className="row gap-2">
          <button className="btn btn-ghost btn-xs" onClick={markAll}>Mark all read</button>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--dim)", cursor: "pointer", fontSize: 18, lineHeight: 1 }}>✕</button>
        </div>
      </div>
      <div className="np-body">
        {items.length === 0
          ? <div className="np-empty">🔔<br />All caught up!</div>
          : items.map(n => (
            <div key={n.id} className={`np-item t-${n.type}${n.read ? "" : " unread"}`}>
              <div className="np-msg">{typeIcon[n.type] || "·"} {n.message}</div>
              <div className="np-time">{fmtTime(n.time)}</div>
            </div>
          ))
        }
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════
//  DASHBOARD PAGE
// ════════════════════════════════════════════════════════════════
function DashboardPage({ user }) {
  const inv = API.getInventory(user.branchId);
  const totalQty = inv.reduce((s, i) => s + i.quantity, 0);
  const skuCount = new Set(inv.map(i => i.productId)).size;
  const lowCnt = inv.filter(i => i.status === "Low Stock").length;
  const outCnt = inv.filter(i => i.status === "Out of Stock").length;

  const branches = API.getBranches();
  const branchRows = branches.map((b, idx) => {
    const bi = API.getInventory(b.id);
    const qty = bi.reduce((s, i) => s + i.quantity, 0);
    return { label: b.city, value: qty, color: BRANCH_COLORS[idx % 3] };
  });

  const stats = [
    { icon: "📦", value: skuCount, label: "UNIQUE SKUs", sc: "var(--sky)" },
    { icon: "📊", value: totalQty, label: "TOTAL STOCK UNITS", sc: "var(--emerald)" },
    { icon: "⚠️", value: lowCnt, label: "LOW STOCK ALERTS", sc: "var(--amber)" },
    { icon: "❌", value: outCnt, label: "OUT OF STOCK", sc: "var(--rose)" },
  ];

  const recent = [...inv].sort((a, b) => {
    const sa = a.status === "Out of Stock" ? 0 : a.status === "Low Stock" ? 1 : 2;
    const sb = b.status === "Out of Stock" ? 0 : b.status === "Low Stock" ? 1 : 2;
    return sa - sb;
  }).slice(0, 8);

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <div className="page-title-lg">Dashboard</div>
          <div className="page-subtitle">
            {user.branchId
              ? (_db.branches.find(b => b.id === user.branchId) || {}).name + " — Branch View"
              : "All Branches — Admin View"}
          </div>
        </div>
      </div>

      <div className="stat-grid">
        {stats.map((s, i) => (
          <div key={i} className="stat-card" style={{ "--sc": s.sc }}>
            <div className="sc-icon">{s.icon}</div>
            <div className="sc-value">{s.value}</div>
            <div className="sc-label">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="grid-2 mb-4">
        <div className="card">
          <div className="card-title">Stock Distribution by Branch</div>
          <BarChart data={branchRows} />
          <div className="divider" />
          {branches.map((b, i) => {
            const stats = API.getBranchStats(b.id);
            return (
              <div key={b.id} className="row-between mb-2">
                <div className="row gap-2">
                  <span style={{ color: BRANCH_COLORS[i % 3], fontSize: 16 }}>⬢</span>
                  <span className="fw6 text-bright" style={{ fontSize: 13.5 }}>{b.name}</span>
                </div>
                <div className="row gap-2">
                  {stats.lowItems > 0 && <span className="badge b-amber">{stats.lowItems} low</span>}
                  {stats.outItems > 0 && <span className="badge b-rose">{stats.outItems} out</span>}
                  {stats.lowItems === 0 && stats.outItems === 0 && <span className="badge b-green">Healthy</span>}
                  <span className="mono text-bright fw7">{stats.totalQty}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="card">
          <div className="card-title">Category Breakdown</div>
          {(() => {
            const cats = {};
            inv.forEach(i => { cats[i.category] = (cats[i.category] || 0) + i.quantity; });
            const entries = Object.entries(cats).sort((a, b) => b[1] - a[1]);
            const total = entries.reduce((s, [, v]) => s + v, 0);
            const catColors = ["var(--sky)", "var(--teal)", "var(--violet)", "var(--amber)", "var(--rose)", "var(--emerald)"];
            return entries.length === 0
              ? <Empty icon="📁" title="No data" />
              : entries.map(([cat, qty], i) => (
                <div key={cat} className="mb-3">
                  <div className="row-between mb-1">
                    <span style={{ fontSize: 13, fontWeight: 500, color: "var(--body)" }}>{cat}</span>
                    <span className="mono text-bright">{qty} units</span>
                  </div>
                  <div style={{ height: 5, background: "var(--ink3)", borderRadius: 3 }}>
                    <div style={{ width: `${(qty / total * 100).toFixed(1)}%`, height: "100%", background: catColors[i % catColors.length], borderRadius: 3, transition: "width .5s ease" }} />
                  </div>
                </div>
              ));
          })()}
        </div>
      </div>

      <div className="card">
        <div className="card-title">Inventory Snapshot (Priority View)</div>
        <div className="tbl-scroll">
          <table>
            <thead>
              <tr>
                <th>Product</th><th>Branch</th><th>SKU</th>
                <th>Qty</th><th>Reorder At</th><th>Unit Price</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recent.length === 0
                ? <tr><td colSpan={7}><Empty icon="📦" title="No inventory data" /></td></tr>
                : recent.map(i => (
                  <tr key={`${i.branchId}-${i.productId}`}>
                    <td className="fw6 text-bright">{i.productName}</td>
                    <td><span className="tag">{i.branchCity}</span></td>
                    <td><span className="mono">{i.sku}</span></td>
                    <td>
                      <span className={`qty-cell ${i.status === "Out of Stock" ? "qty-zero" : i.status === "Low Stock" ? "qty-warn" : "qty-good"}`}>
                        {i.quantity}
                      </span>
                    </td>
                    <td className="text-muted">{i.reorderLevel}</td>
                    <td><span className="mono">₹{i.unitPrice.toLocaleString("en-IN")}</span></td>
                    <td><StatusBadge status={i.status} /></td>
                  </tr>
                ))
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════
//  INVENTORY PAGE
// ════════════════════════════════════════════════════════════════
function InventoryPage({ user }) {
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [branchFil, setBranchFil] = useState(user.branchId ? String(user.branchId) : "");
  const [statusFil, setStatusFil] = useState("");
  const [modal, setModal] = useState(false);
  const [addForm, setAddForm] = useState({ branchId: user.branchId ? String(user.branchId) : "", productId: "", quantity: "" });
  const [flash, setFlash] = useState(null);
  const [tick, setTick] = useState(0);

  const branches = API.getBranches();
  const allCats = [...new Set(_db.products.map(p => p.category))].sort();

  const rows = useMemo(() => {
    const bid = branchFil ? Number(branchFil) : null;
    return API.getInventory(bid).filter(i => {
      const q = search.toLowerCase().trim();
      return (
        (!q || i.productName.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q)) &&
        (!catFilter || i.category === catFilter) &&
        (!statusFil || i.status === statusFil)
      );
    });
  }, [search, catFilter, branchFil, statusFil, tick]);

  function openModal() {
    setAddForm({ branchId: user.branchId ? String(user.branchId) : "", productId: "", quantity: "" });
    setFlash(null);
    setModal(true);
  }

  function doAddStock() {
    const res = API.addStock(addForm.branchId, addForm.productId, addForm.quantity);
    if (!res.ok) { setFlash({ type: "error", msg: res.error }); return; }
    setModal(false);
    setFlash({ type: "success", msg: "Stock added successfully." });
    setTick(t => t + 1);
    setTimeout(() => setFlash(null), 3500);
  }

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <div className="page-title-lg">Inventory</div>
          <div className="page-subtitle">Real-time stock levels across branches</div>
        </div>
        <button className="btn btn-primary" onClick={openModal}>+ Add Stock</button>
      </div>

      {flash && <Alert type={flash.type} msg={flash.msg} />}

      <div className="filter-row">
        <div className="search-box" style={{ flex: 2 }}>
          <span className="search-box-icon">⌕</span>
          <input className="form-input" placeholder="Search by product name or SKU…"
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className="form-select filter-sel" value={catFilter} onChange={e => setCatFilter(e.target.value)}>
          <option value="">All Categories</option>
          {allCats.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className="form-select filter-sel" value={statusFil} onChange={e => setStatusFil(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="In Stock">In Stock</option>
          <option value="Low Stock">Low Stock</option>
          <option value="Out of Stock">Out of Stock</option>
        </select>
        {user.role === "admin" && (
          <select className="form-select filter-sel" style={{ width: 160 }} value={branchFil} onChange={e => setBranchFil(e.target.value)}>
            <option value="">All Branches</option>
            {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
      </div>

      <div className="card">
        <div className="tbl-scroll">
          <table>
            <thead>
              <tr>
                <th>Product</th><th>SKU</th><th>Category</th><th>Branch</th>
                <th>Qty</th><th>Reorder At</th><th>Unit Price</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0
                ? <tr><td colSpan={8}><Empty icon="📦" title="No items match your filters" sub="Try adjusting your search or filters" /></td></tr>
                : rows.map(i => (
                  <tr key={`${i.branchId}-${i.productId}`}>
                    <td className="fw6 text-bright">{i.productName}</td>
                    <td><span className="mono">{i.sku}</span></td>
                    <td><span className="tag">{i.category}</span></td>
                    <td className="text-muted">{i.branchCity}</td>
                    <td>
                      <span className={`qty-cell ${i.status === "Out of Stock" ? "qty-zero" : i.status === "Low Stock" ? "qty-warn" : "qty-good"}`}>
                        {i.quantity}
                      </span>
                    </td>
                    <td className="text-dim">{i.reorderLevel}</td>
                    <td><span className="mono">₹{i.unitPrice.toLocaleString("en-IN")}</span></td>
                    <td><StatusBadge status={i.status} /></td>
                  </tr>
                ))
              }
            </tbody>
          </table>
        </div>
      </div>

      {modal && (
        <Modal title="Add Stock to Branch"
          onClose={() => setModal(false)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn btn-primary"
              disabled={!addForm.branchId || !addForm.productId || !addForm.quantity}
              onClick={doAddStock}>Add Stock</button>
          </>}>
          {flash && <Alert type={flash.type} msg={flash.msg} />}
          <div className="form-group">
            <label className="form-label">Branch</label>
            <select className="form-select" value={addForm.branchId}
              disabled={!!user.branchId}
              onChange={e => setAddForm(f => ({ ...f, branchId: e.target.value }))}>
              <option value="">— Select branch —</option>
              {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Product</label>
            <select className="form-select" value={addForm.productId}
              onChange={e => setAddForm(f => ({ ...f, productId: e.target.value }))}>
              <option value="">— Select product —</option>
              {_db.products.map(p => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
            </select>
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Quantity to Add</label>
            <input className="form-input" type="number" min="1" placeholder="0"
              value={addForm.quantity}
              onChange={e => setAddForm(f => ({ ...f, quantity: e.target.value }))} />
          </div>
        </Modal>
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════
//  PRODUCTS PAGE  (admin only)
// ════════════════════════════════════════════════════════════════
function ProductsPage() {
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ name: "", sku: "", category: "", unitPrice: "", supplier: "", reorderLevel: "" });
  const [flash, setFlash] = useState(null);
  const [tick, setTick] = useState(0);

  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }));

  const products = useMemo(() => API.getProducts(search), [search, tick]);

  function openModal() {
    setForm({ name: "", sku: "", category: "", unitPrice: "", supplier: "", reorderLevel: "" });
    setFlash(null);
    setModal(true);
  }

  function doCreate() {
    const res = API.createProduct(form);
    if (!res.ok) { setFlash({ type: "error", msg: res.error }); return; }
    setModal(false);
    setFlash({ type: "success", msg: `Product "${res.product.name}" created.` });
    setTick(t => t + 1);
    setTimeout(() => setFlash(null), 3500);
  }

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <div className="page-title-lg">Products</div>
          <div className="page-subtitle">Master product catalog</div>
        </div>
        <button className="btn btn-primary" onClick={openModal}>+ New Product</button>
      </div>

      {flash && <Alert type={flash.type} msg={flash.msg} />}

      <div className="filter-row">
        <div className="search-box">
          <span className="search-box-icon">⌕</span>
          <input className="form-input" placeholder="Search by name or SKU…"
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
      </div>

      <div className="card">
        <div className="tbl-scroll">
          <table>
            <thead>
              <tr><th>Product Name</th><th>SKU</th><th>Category</th><th>Unit Price</th><th>Supplier</th><th>Reorder Level</th></tr>
            </thead>
            <tbody>
              {products.length === 0
                ? <tr><td colSpan={6}><Empty icon="◎" title="No products found" /></td></tr>
                : products.map(p => (
                  <tr key={p.id}>
                    <td className="fw6 text-bright">{p.name}</td>
                    <td><span className="mono">{p.sku}</span></td>
                    <td><span className="tag">{p.category}</span></td>
                    <td><span className="mono">₹{p.unitPrice.toLocaleString("en-IN")}</span></td>
                    <td className="text-muted">{p.supplier || "—"}</td>
                    <td style={{ textAlign: "center" }}><span className="mono">{p.reorderLevel}</span></td>
                  </tr>
                ))
              }
            </tbody>
          </table>
        </div>
      </div>

      {modal && (
        <Modal title="Create New Product"
          onClose={() => setModal(false)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn btn-primary"
              disabled={!form.name.trim() || !form.sku.trim()}
              onClick={doCreate}>Create Product</button>
          </>}>
          {flash && <Alert type={flash.type} msg={flash.msg} />}
          <div className="grid2-form">
            <div className="form-group">
              <label className="form-label">Product Name *</label>
              <input className="form-input" placeholder="e.g. Laptop Pro X2" value={form.name} onChange={set("name")} />
            </div>
            <div className="form-group">
              <label className="form-label">SKU Code *</label>
              <input className="form-input" placeholder="e.g. LAP-008" value={form.sku} onChange={set("sku")} />
            </div>
            <div className="form-group">
              <label className="form-label">Category</label>
              <input className="form-input" placeholder="e.g. Electronics" value={form.category} onChange={set("category")} />
            </div>
            <div className="form-group">
              <label className="form-label">Unit Price (₹)</label>
              <input className="form-input" type="number" min="0" placeholder="0" value={form.unitPrice} onChange={set("unitPrice")} />
            </div>
            <div className="form-group">
              <label className="form-label">Supplier</label>
              <input className="form-input" placeholder="Supplier name" value={form.supplier} onChange={set("supplier")} />
            </div>
            <div className="form-group">
              <label className="form-label">Reorder Level</label>
              <input className="form-input" type="number" min="0" placeholder="0" value={form.reorderLevel} onChange={set("reorderLevel")} />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════
//  BRANCHES PAGE  (admin only)
// ════════════════════════════════════════════════════════════════
function BranchesPage() {
  const branches = API.getBranches();
  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <div className="page-title-lg">Branches</div>
          <div className="page-subtitle">All registered business locations</div>
        </div>
      </div>
      <div className="grid-3 mb-4">
        {branches.map((b, i) => {
          const stats = API.getBranchStats(b.id);
          const inv = API.getInventory(b.id);
          const color = BRANCH_COLORS[i % 3];
          return (
            <div key={b.id} className="card" style={{ borderTop: `3px solid ${color}` }}>
              <div className="row gap-2 mb-3">
                <span style={{ fontSize: 28 }}>⬢</span>
                <div>
                  <div className="fw7 text-bright" style={{ fontSize: 15 }}>{b.name}</div>
                  <div className="text-dim" style={{ fontSize: 11.5 }}>{b.address}</div>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14 }}>
                {[
                  { l: "Total Stock", v: stats.totalQty, c: color },
                  { l: "SKUs Listed", v: stats.skuCount, c: color },
                  { l: "In Stock", v: inv.filter(x => x.status === "In Stock").length, c: "var(--emerald)" },
                  { l: "Low Stock", v: stats.lowItems, c: "var(--amber)" },
                  { l: "Out of Stock", v: stats.outItems, c: "var(--rose)" },
                  { l: "Manager", v: b.manager, c: "var(--muted)", isStr: true },
                ].map(s => (
                  <div key={s.l} style={{ background: "var(--ink3)", borderRadius: 8, padding: "10px 12px" }}>
                    <div style={{ fontSize: s.isStr ? 11.5 : 18, fontWeight: 700, color: s.c, lineHeight: 1.2, wordBreak: "break-word" }}>{s.v}</div>
                    <div style={{ fontSize: 9.5, fontFamily: "'JetBrains Mono',monospace", color: "var(--dim)", marginTop: 3 }}>{s.l}</div>
                  </div>
                ))}
              </div>
              <div className="divider" style={{ margin: "10px 0" }} />
              <div className="card-title" style={{ marginBottom: 10 }}>Stock Alerts</div>
              {inv.filter(x => x.status !== "In Stock").length === 0
                ? <span className="badge b-green">All items healthy</span>
                : inv.filter(x => x.status !== "In Stock").slice(0, 4).map(x => (
                  <div key={`${x.branchId}-${x.productId}`} className="row-between mb-1" style={{ fontSize: 12.5 }}>
                    <span className="text-muted">{x.productName}</span>
                    <StatusBadge status={x.status} />
                  </div>
                ))
              }
            </div>
          );
        })}
      </div>

      <div className="card">
        <div className="card-title">All Inventory by Branch</div>
        <div className="tbl-scroll">
          <table>
            <thead>
              <tr><th>Branch</th><th>Product</th><th>SKU</th><th>Qty</th><th>Reorder At</th><th>Status</th></tr>
            </thead>
            <tbody>
              {API.getInventory(null).map(i => (
                <tr key={`${i.branchId}-${i.productId}`}>
                  <td><span className="tag">{i.branchCity}</span></td>
                  <td className="fw6 text-bright">{i.productName}</td>
                  <td><span className="mono">{i.sku}</span></td>
                  <td><span className={`qty-cell ${i.status === "Out of Stock" ? "qty-zero" : i.status === "Low Stock" ? "qty-warn" : "qty-good"}`}>{i.quantity}</span></td>
                  <td className="text-dim">{i.reorderLevel}</td>
                  <td><StatusBadge status={i.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════
//  TRANSFER PAGE
// ════════════════════════════════════════════════════════════════
function TransferPage({ user }) {
  const branches = API.getBranches();
  const defaultSrc = user.branchId ? String(user.branchId) : "";

  const [form, setForm] = useState({ src: defaultSrc, dst: "", productId: "", qty: "" });
  const [flash, setFlash] = useState(null);
  const [tick, setTick] = useState(0);

  const set = key => e => {
    const val = e.target.value;
    if (key === "src") { setForm({ src: val, dst: "", productId: "", qty: "" }); return; }
    if (key === "productId") { setForm(f => ({ ...f, productId: val, qty: "" })); return; }
    setForm(f => ({ ...f, [key]: val }));
  };

  const srcInv = useMemo(
    () => form.src ? API.getInventory(Number(form.src)).filter(i => i.quantity > 0) : [],
    [form.src, tick]
  );

  const selectedItem = srcInv.find(i => i.productId === Number(form.productId));
  const availableQty = selectedItem ? selectedItem.quantity : 0;
  const dstBranches = branches.filter(b => String(b.id) !== String(form.src));

  function doTransfer() {
    setFlash(null);
    const res = API.transferStock(form.src, form.dst, form.productId, form.qty);
    if (!res.ok) { setFlash({ type: "error", msg: res.error }); return; }
    setFlash({ type: "success", msg: "Transfer completed successfully!" });
    setForm({ src: defaultSrc, dst: "", productId: "", qty: "" });
    setTick(t => t + 1);
    setTimeout(() => setFlash(null), 4000);
  }

  const canTransfer = form.src && form.dst && form.productId && Number(form.qty) > 0;

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <div className="page-title-lg">Stock Transfer</div>
          <div className="page-subtitle">Move inventory between branches with full validation</div>
        </div>
      </div>

      {flash && <Alert type={flash.type} msg={flash.msg} />}

      <div className="grid-2">
        {/* ── Transfer Form ── */}
        <div className="card">
          <div className="card-title">Transfer Details</div>

          <div className="form-group">
            <label className="form-label">Source Branch</label>
            <select className="form-select" value={form.src} onChange={set("src")} disabled={!!user.branchId}>
              <option value="">— Select source branch —</option>
              {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Destination Branch</label>
            <select className="form-select" value={form.dst} onChange={set("dst")}>
              <option value="">— Select destination branch —</option>
              {dstBranches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Product</label>
            <select className="form-select" value={form.productId} onChange={set("productId")}>
              <option value="">— Select product —</option>
              {srcInv.map(i => (
                <option key={i.productId} value={i.productId}>
                  {i.productName} — {i.quantity} available
                </option>
              ))}
            </select>
            {form.src && srcInv.length === 0 && (
              <div className="mt-1" style={{ fontSize: 12, color: "var(--amber)" }}>⚠ No stock available at this branch.</div>
            )}
          </div>

          <div className="form-group">
            <label className="form-label">
              Quantity
              {form.productId && (
                <span style={{ color: "var(--teal)", marginLeft: 8, fontWeight: 400 }}>
                  — {availableQty} available
                </span>
              )}
            </label>
            <input className="form-input" type="number" min="1"
              max={availableQty || undefined}
              placeholder="0" value={form.qty} onChange={set("qty")} />
          </div>

          <button className="btn btn-primary w-full" disabled={!canTransfer} onClick={doTransfer}>
            ⇄ Execute Transfer
          </button>

          {/* Summary */}
          {canTransfer && (
            <div className="mt-3" style={{ background: "var(--ink3)", borderRadius: 8, padding: "12px 14px", border: "1px solid var(--line)" }}>
              <div className="card-title" style={{ marginBottom: 8 }}>Transfer Summary</div>
              <div className="row-between mb-1">
                <span className="text-muted">Product</span>
                <span className="fw6 text-bright" style={{ fontSize: 13 }}>{selectedItem?.productName}</span>
              </div>
              <div className="row-between mb-1">
                <span className="text-muted">Quantity</span>
                <span className="fw7 text-bright">{form.qty}</span>
              </div>
              <div className="row-between mb-1">
                <span className="text-muted">From</span>
                <span className="tag">{(branches.find(b => String(b.id) === String(form.src)) || {}).city || "—"}</span>
              </div>
              <div className="row-between">
                <span className="text-muted">To</span>
                <span className="tag">{(branches.find(b => String(b.id) === String(form.dst)) || {}).city || "—"}</span>
              </div>
            </div>
          )}
        </div>

        {/* ── Source Inventory Preview ── */}
        <div className="card">
          <div className="card-title">Source Branch Inventory</div>
          {!form.src
            ? <Empty icon="⬢" title="Select a source branch" sub="Available products will appear here" />
            : srcInv.length === 0
              ? <Empty icon="📦" title="No stock available" sub="This branch has no items to transfer" />
              : (
                <div className="tbl-scroll">
                  <table>
                    <thead>
                      <tr><th>Product</th><th>Available</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {srcInv.map(i => (
                        <tr key={i.productId}
                          style={{ cursor: "pointer", background: i.productId === Number(form.productId) ? "var(--ink4)" : "" }}
                          onClick={() => setForm(f => ({ ...f, productId: String(i.productId), qty: "" }))}>
                          <td className="fw6 text-bright">{i.productName}</td>
                          <td><span className="qty-cell qty-good">{i.quantity}</span></td>
                          <td><StatusBadge status={i.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="mt-2" style={{ fontSize: 11.5, color: "var(--dim)", textAlign: "center" }}>
                    Click a row to select it
                  </div>
                </div>
              )
          }
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════
//  TRANSFER LOG PAGE
// ════════════════════════════════════════════════════════════════
function TransferLogPage({ user }) {
  // Read directly from DB so it's always fresh
  const transfers = API.getTransfers();

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <div className="page-title-lg">Transfer Log</div>
          <div className="page-subtitle">Complete history of all stock movements</div>
        </div>
        <div className="row gap-2">
          <span className="badge b-sky">{transfers.length} total</span>
          <span className="badge b-green">{transfers.filter(t => t.status === "Completed").length} completed</span>
        </div>
      </div>
      <div className="card">
        <div className="tbl-scroll">
          {transfers.length === 0
            ? <Empty icon="⇄" title="No transfers yet" sub="Transfers will appear here after execution" />
            : (
              <table>
                <thead>
                  <tr><th>#</th><th>Product</th><th>From</th><th>To</th><th>Qty</th><th>Status</th><th>Date & Time</th></tr>
                </thead>
                <tbody>
                  {transfers.map(t => (
                    <tr key={t.id}>
                      <td><span className="mono text-dim">#{t.id}</span></td>
                      <td className="fw6 text-bright">{t.productName}</td>
                      <td><span className="tag">{t.srcBranchName.replace(" Branch", "")}</span></td>
                      <td><span className="tag">{t.dstBranchName.replace(" Branch", "")}</span></td>
                      <td><span className="qty-cell qty-good">{t.quantity}</span></td>
                      <td><span className="badge b-green">{t.status}</span></td>
                      <td className="mono text-dim">{new Date(t.time).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          }
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════
//  ROOT APP
// ════════════════════════════════════════════════════════════════
const PAGE_TITLE = {
  dashboard: "Dashboard",
  inventory: "Inventory",
  products: "Products",
  branches: "Branches",
  transfer: "Stock Transfer",
  "transfer-log": "Transfer Log",
};

export default function App() {
  const [user, setUser] = useState(null);
  const [page, setPage] = useState("dashboard");
  const [npOpen, setNpOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  const refreshUnread = useCallback(() => {
    if (user) setUnread(API.unreadCount(user));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    refreshUnread();
    const id = setInterval(refreshUnread, 5000);
    return () => clearInterval(id);
  }, [user, refreshUnread]);

  function onLogin(u) {
    setUser(u);
    setPage("dashboard");
    setUnread(API.unreadCount(u));
  }

  function onLogout() {
    setUser(null);
    setPage("dashboard");
    setNpOpen(false);
    setUnread(0);
  }

  function navigate(p) {
    setPage(p);
    setNpOpen(false);
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: STYLES }} />
      {!user
        ? <LoginPage onLogin={onLogin} />
        : (
          <div className="app-shell">
            <Sidebar user={user} page={page} setPage={navigate} />

            <div className="main-area">
              <div className="top-bar">
                <div className="tb-title">{PAGE_TITLE[page] || "InventoryHub"}</div>
                <div className="tb-right">
                  <button className="tb-icon-btn" onClick={() => { setNpOpen(o => !o); refreshUnread(); }} title="Notifications">
                    🔔
                    {unread > 0 && <span className="n-badge">{unread > 99 ? "99+" : unread}</span>}
                  </button>
                  <button className="tb-sign-out" onClick={onLogout}>Sign Out</button>
                </div>
              </div>

              <div className="page-body">
                {page === "dashboard" && <DashboardPage user={user} />}
                {page === "inventory" && <InventoryPage user={user} />}
                {page === "products" && user.role === "admin" && <ProductsPage />}
                {page === "branches" && user.role === "admin" && <BranchesPage />}
                {page === "transfer" && <TransferPage user={user} />}
                {page === "transfer-log" && <TransferLogPage user={user} />}
              </div>
            </div>

            <NotifPanel
              user={user}
              open={npOpen}
              onClose={() => setNpOpen(false)}
              onRead={refreshUnread}
            />
          </div>
        )
      }
    </>
  );
}