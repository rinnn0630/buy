/**
 * 燐的代購系統 — 後端（Google Apps Script）
 *
 * 安裝方式請看 README.md 的「設定後端」。
 * 這段程式放在你的 Google 試算表裡（擴充功能 → Apps Script），
 * 會自動建立 4 個「系統_」開頭的分頁來存資料：
 *   系統_團、系統_商品、系統_訂單、系統_明細
 * 這些分頁請不要改欄位名稱和順序；內容可以直接在試算表裡看、也可以手動修正。
 */

// ⚠️ 第一次執行 setup() 前，把這裡改成你自己的後台密碼（之後要改密碼，改這裡再執行一次 setup()）
const ADMIN_PASSWORD_INIT = '請改成你的密碼';

// 舊的手打訂單分頁：查詢時一併顯示，舊團結束後可以改成 ''
const LEGACY_SHEET = '訂單統計';

const ORDER_STATUSES = ['待確認', '待匯款', '已匯款', '已下單', '已到貨', '已寄件', '已取消'];
const GROUP_STATUSES = ['開團中', '待下單', '已下單', '運送中', '已抵台', '已結團'];
const SHIP_STATUSES = ['', '待付', '已付']; // 二補：空白＝還沒通知

const SHEETS = {
  groups:   { name: '系統_團',   cols: ['團ID', '團名', '狀態', '運回時間', '二補說明', '開放下單', '成員', '排序', '建立時間', '倉庫ID'] },
  // 集運倉庫的轉運地址（只給後台看，不會出現在前台）
  warehouses: { name: '系統_倉庫', cols: ['倉庫ID', '名稱', '集運公司', '地址', '電話', '備註', '郵遞區號', '官網'] },
  products: { name: '系統_商品', cols: ['商品ID', '團ID', '品名', '定價', '國際運費', '分成員', '排序', '自訂選項'] },
  orders:   { name: '系統_訂單', cols: ['訂單ID', '團ID', '團名', '買家名', '狀態', '運費調整', '備註', '建立時間', '更新時間', '二補狀態'] },
  items:    { name: '系統_明細', cols: ['訂單ID', '商品ID', '團名', '買家名', '品名', '款式', '數量', '單價', '小計'] },
  settings: { name: '系統_設定', cols: ['項目', '內容'] },
  // 已向通路（代購來源）下單的數量，用來對照客人需求還差多少
  // 向通路下的「一張單」：下單日期、總金額（含日本國內運費）、截圖
  purchaseOrders: { name: '系統_下單單', cols: ['單ID', '團ID', '通路', '下單日期', '總金額', '日本運費', '備註', '截圖ID', '建立時間'] },
  purchaseItems:  { name: '系統_下單明細', cols: ['單ID', '商品ID', '款式', '數量'] },
  // 每次從倉庫寄出的一筆紀錄（用哪個名義寄、包含哪些團），用來算半年內的進口次數
  imports: { name: '系統_進口', cols: ['紀錄ID', '日期', '倉庫ID', '名義', '團', '備註', '建立時間'] },
};
// 前台公告（存在「系統_設定」分頁，後台可以修改）
const NOTICE_KEYS = { open: '換檔開放中', pending: '換檔待開放' };

/* ===================== 安裝 ===================== */

function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(SHEETS).forEach(function (k) {
    const def = SHEETS[k];
    let sh = ss.getSheetByName(def.name);
    if (!sh) sh = ss.insertSheet(def.name);
    sh.getRange(1, 1, 1, def.cols.length).setValues([def.cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  // 建立截圖資料夾；第一次執行 setup() 時 Google 會要求授權雲端硬碟
  shotFolder_();
  if (ADMIN_PASSWORD_INIT && ADMIN_PASSWORD_INIT !== '請改成你的密碼') {
    PropertiesService.getScriptProperties().setProperty('ADMIN_PASSWORD', String(ADMIN_PASSWORD_INIT));
  } else {
    throw new Error('請先把最上面的 ADMIN_PASSWORD_INIT 改成你自己的密碼，再執行一次 setup()');
  }
}

/* ===================== 進入點 ===================== */

function doGet(e) {
  return handle_((e && e.parameter) || {});
}

function doPost(e) {
  let body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return json_({ ok: false, error: '資料格式錯誤' }); }
  return handle_(body);
}

function handle_(req) {
  try {
    const action = String(req.action || '');
    const pub = { publicData: publicData_, submitOrder: submitOrder_, lookup: lookup_ };
    const admin = {
      adminLogin: function () { return { ok: true }; },
      adminData: adminData_,
      saveGroup: saveGroup_,
      deleteGroup: deleteGroup_,
      saveOrder: saveOrder_,
      setStatus: setStatus_,
      setShipStatus: setShipStatus_,
      saveNotice: saveNotice_,
      saveCustomer: saveCustomer_,
      deleteCustomer: deleteCustomer_,
      deleteOrder: deleteOrder_,
      savePurchase: savePurchase_,
      deletePurchase: deletePurchase_,
      purchaseImage: purchaseImage_,
      saveWarehouse: saveWarehouse_,
      deleteWarehouse: deleteWarehouse_,
      saveImport: saveImport_,
      deleteImport: deleteImport_,
    };
    if (pub[action]) return json_(Object.assign({ ok: true }, pub[action](req)));
    if (admin[action]) {
      checkAdmin_(req.password);
      return json_(Object.assign({ ok: true }, admin[action](req)));
    }
    return json_({ ok: false, error: '未知的動作' });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function checkAdmin_(pwd) {
  const real = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  if (!real) throw new Error('後台密碼還沒設定，請在 Apps Script 執行 setup()');
  if (String(pwd || '') !== real) {
    Utilities.sleep(800); // 減慢猜密碼
    throw new Error('密碼錯誤');
  }
}

/* ===================== 試算表讀寫 ===================== */

function sheet_(key) {
  const def = SHEETS[key];
  let sh = SpreadsheetApp.getActive().getSheetByName(def.name);
  if (!sh && (key === 'settings' || key === 'purchaseOrders' || key === 'purchaseItems' || key === 'warehouses' || key === 'imports')) sh = SpreadsheetApp.getActive().insertSheet(def.name);
  if (!sh) throw new Error('找不到分頁「' + def.name + '」，請先在 Apps Script 執行 setup()');
  // 新版本加了欄位時，自動補上標題列
  const head = sh.getRange(1, 1, 1, def.cols.length).getValues()[0];
  if (head.join('|') !== def.cols.join('|')) sh.getRange(1, 1, 1, def.cols.length).setValues([def.cols]).setFontWeight('bold');
  return sh;
}

// 日本出貨時間：若試算表已自動轉成日期，依台北時間顯示成「2月17日」
function etaOut_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Asia/Taipei', 'M月d日');
  return String(v || '');
}

function read_(key) {
  const def = SHEETS[key], sh = sheet_(key);
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  const vals = sh.getRange(2, 1, n, def.cols.length).getValues();
  return vals.filter(function (r) { return r[0] !== '' && r[0] !== null; }).map(function (r) {
    const o = {};
    def.cols.forEach(function (c, i) { o[c] = r[i]; });
    return o;
  });
}

function writeAll_(key, rows) {
  const def = SHEETS[key], sh = sheet_(key);
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, def.cols.length).clearContent();
  if (rows.length) {
    sh.getRange(2, 1, rows.length, def.cols.length).setValues(rows.map(function (o) {
      return def.cols.map(function (c) { return o[c] === undefined || o[c] === null ? '' : o[c]; });
    }));
  }
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('系統忙碌中，請稍後再試');
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ===================== 小工具 ===================== */

const bool_ = function (v) { return v === true || String(v).toUpperCase() === 'TRUE'; };
const num_ = function (v) { const n = Number(v); return isFinite(n) ? n : 0; };
const str_ = function (v, max) { return String(v === undefined || v === null ? '' : v).trim().slice(0, max || 200); };
const nameKey_ = function (s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); };
const newId_ = function (p) { return p + Utilities.getUuid().replace(/-/g, '').slice(0, 10); };
const members_ = function (g) {
  return String(g['成員'] || '').split(/[,，、\n]/).map(function (s) { return s.trim(); }).filter(String);
};
// 商品的自訂選項（分團體用，例如 雪團體、浪花團體）；空的代表不用自訂
const optionList_ = function (v) {
  return String(v || '').split(/[,，、\n]/).map(function (s) { return s.trim(); }).filter(String);
};

function groupOut_(g) {
  return {
    id: String(g['團ID']), name: String(g['團名']), status: String(g['狀態'] || ''),
    eta: etaOut_(g['運回時間']), shipNote: String(g['二補說明'] || ''),
    open: bool_(g['開放下單']), members: members_(g), sort: num_(g['排序']), warehouseId: String(g['倉庫ID'] || ''),
    createdAt: g['建立時間'] ? new Date(g['建立時間']).getTime() : 0,
  };
}
function productOut_(p) {
  const options = optionList_(p['自訂選項']);
  return {
    id: String(p['商品ID']), gid: String(p['團ID']), name: String(p['品名']),
    price: num_(p['定價']), ship: num_(p['國際運費']), sort: num_(p['排序']),
    // 有自訂選項就是「分團體」，否則依「分成員」決定是否用團的成員名單
    variants: bool_(p['分成員']) || options.length > 0, options: options,
  };
}
function orderOut_(o) {
  return {
    id: String(o['訂單ID']), gid: String(o['團ID']), buyer: String(o['買家名']),
    status: String(o['狀態'] || '待確認'), shipAdj: num_(o['運費調整']), note: String(o['備註'] || ''),
    shipStatus: SHIP_STATUSES.indexOf(String(o['二補狀態'] || '')) >= 0 ? String(o['二補狀態'] || '') : '',
    createdAt: o['建立時間'] ? new Date(o['建立時間']).getTime() : 0,
  };
}
function itemOut_(i) {
  return {
    oid: String(i['訂單ID']), pid: String(i['商品ID']), name: String(i['品名']),
    variant: String(i['款式'] || ''), qty: num_(i['數量']), price: num_(i['單價']),
  };
}
const bySort_ = function (a, b) { return (a.sort - b.sort) || (a.createdAt || 0) - (b.createdAt || 0); };

/* ===================== 公開（客人） ===================== */

function publicData_() {
  const groups = read_('groups').map(groupOut_).filter(function (g) { return g.status !== '已結團'; });
  const openIds = {};
  groups.forEach(function (g) { if (g.open) openIds[g.id] = true; });
  const products = read_('products').map(productOut_).filter(function (p) { return openIds[p.gid]; });
  groups.sort(bySort_);
  products.sort(bySort_);
  return { groups: groups, products: products, notice: notice_(), shipping: shippingRates_() };
}

function submitOrder_(req) {
  const buyer = str_(req.buyer, 50);
  const note = str_(req.note, 300);
  if (!buyer) throw new Error('請填寫您的名稱');
  const reqItems = Array.isArray(req.items) ? req.items.slice(0, 100) : [];
  return withLock_(function () {
    const g = read_('groups').map(groupOut_).filter(function (x) { return x.id === String(req.gid); })[0];
    if (!g) throw new Error('找不到這個團');
    if (!g.open) throw new Error('這個團目前沒有開放下單');
    const prods = {};
    read_('products').map(productOut_).forEach(function (p) { if (p.gid === g.id) prods[p.id] = p; });
    const merged = {};
    reqItems.forEach(function (it) {
      const p = prods[String(it.pid)];
      const q = Math.floor(num_(it.qty));
      if (!p || q <= 0 || q > 99) return;
      let v = str_(it.variant, 40);
      const opts = p.options.length ? p.options : g.members;
      if (!p.variants) v = '';
      else if (v && opts.indexOf(v) === -1) throw new Error('「' + p.name + '」沒有「' + v + '」這個款式');
      const k = p.id + '|' + v;
      merged[k] = (merged[k] || 0) + q;
    });
    const keys = Object.keys(merged);
    if (!keys.length) throw new Error('請至少選一個商品');
    const oid = newId_('O');
    const now = new Date();
    const orders = read_('orders');
    orders.push({ '訂單ID': oid, '團ID': g.id, '團名': g.name, '買家名': buyer, '狀態': '待確認', '運費調整': 0, '備註': note, '建立時間': now, '更新時間': now, '二補狀態': '' });
    const items = read_('items');
    keys.forEach(function (k) {
      const parts = k.split('|'), p = prods[parts[0]], q = merged[k];
      items.push({ '訂單ID': oid, '商品ID': p.id, '團名': g.name, '買家名': buyer, '品名': p.name, '款式': parts[1], '數量': q, '單價': p.price, '小計': q * p.price });
    });
    writeAll_('orders', orders);
    writeAll_('items', items);
    return { orderId: oid };
  });
}

function lookup_(req) {
  const key = nameKey_(req.name);
  if (!key) throw new Error('請輸入名稱');
  const groups = {};
  read_('groups').map(groupOut_).forEach(function (g) { groups[g.id] = g; });
  const prods = {};
  read_('products').map(productOut_).forEach(function (p) { prods[p.id] = p; });
  const orders = read_('orders').map(orderOut_).filter(function (o) { return nameKey_(o.buyer) === key && o.status !== '已取消'; });
  const want = {};
  orders.forEach(function (o) { want[o.id] = []; });
  read_('items').map(itemOut_).forEach(function (i) { if (want[i.oid]) want[i.oid].push(i); });
  const out = orders.map(function (o) {
    const g = groups[o.gid] || { name: '', status: '', eta: '', shipNote: '' };
    let amt = 0, ship = 0;
    const lines = want[o.id].map(function (i) {
      amt += i.qty * i.price;
      ship += i.qty * (prods[i.pid] ? prods[i.pid].ship : 0);
      return { name: i.name, variant: i.variant, qty: i.qty, price: i.price };
    });
    ship += o.shipAdj;
    return {
      buyer: o.buyer, group: g.name, groupStatus: g.status, eta: g.eta, shipNote: g.shipNote,
      status: o.status, shipStatus: o.shipStatus, note: o.note, lines: lines, amount: amt, ship: ship, createdAt: o.createdAt,
    };
  }).sort(function (a, b) { return b.createdAt - a.createdAt; });
  return { orders: out.concat(legacyLookup_(key)) };
}

// 讀舊分頁（欄位：買家名、團名、狀態、購買商品、商品金額、二補）
function legacyLookup_(key) {
  if (!LEGACY_SHEET) return [];
  const sh = SpreadsheetApp.getActive().getSheetByName(LEGACY_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  const vals = sh.getDataRange().getDisplayValues();
  const head = vals[0].map(function (h) { return String(h).trim(); });
  const col = function (n) { return head.indexOf(n); };
  const iName = col('買家名'), iGroup = col('團名'), iStatus = col('狀態'), iItems = col('購買商品'), iAmt = col('商品金額'), iShip = col('二補');
  if (iName < 0) return [];
  const pick = function (r, i) { return i < 0 ? '' : String(r[i] || '').trim(); };
  return vals.slice(1).filter(function (r) { return pick(r, iStatus) && nameKey_(r[iName]) === key; }).map(function (r) {
    return {
      legacy: true, buyer: pick(r, iName), group: pick(r, iGroup), groupStatus: '', eta: '', shipNote: '',
      status: pick(r, iStatus), note: '', itemsText: pick(r, iItems), amount: num_(String(pick(r, iAmt)).replace(/[^\d.]/g, '')),
      shipText: pick(r, iShip), lines: [], ship: 0, createdAt: 0,
    };
  });
}

/* ===================== 後台 ===================== */

const dateStr_ = function (v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Asia/Taipei', 'yyyy-MM-dd');
  return String(v || '');
};
function purchasesOut_() {
  const items = read_('purchaseItems');
  return read_('purchaseOrders').map(function (r) {
    const oid = String(r['單ID']);
    return {
      id: oid, gid: String(r['團ID']), channel: String(r['通路'] || ''), date: dateStr_(r['下單日期']),
      total: num_(r['總金額']), shipJp: num_(r['日本運費']), note: String(r['備註'] || ''),
      hasShot: !!r['截圖ID'], createdAt: r['建立時間'] ? new Date(r['建立時間']).getTime() : 0,
      items: items.filter(function (i) { return String(i['單ID']) === oid; })
        .map(function (i) { return { pid: String(i['商品ID']), variant: String(i['款式'] || ''), qty: num_(i['數量']) }; }),
    };
  }).sort(function (a, b) { return a.createdAt - b.createdAt; });
}
// 新增或修改一張下單單（含明細與可選的截圖）
function savePurchase_(req) {
  const p = req.purchase || {};
  const gid = String(p.gid || '');
  const channel = str_(p.channel, 40);
  if (!gid) throw new Error('請先選團');
  if (!channel) throw new Error('請填通路');
  const total = Math.max(0, num_(p.total)), shipJp = Math.max(0, num_(p.shipJp));
  return withLock_(function () {
    const g = read_('groups').map(groupOut_).filter(function (x) { return x.id === gid; })[0];
    if (!g) throw new Error('找不到這個團');
    const prods = {};
    read_('products').map(productOut_).forEach(function (x) { if (x.gid === gid) prods[x.id] = x; });
    const reqItems = (Array.isArray(p.items) ? p.items : []).map(function (it) {
      const prod = prods[String(it.pid)];
      if (!prod) throw new Error('找不到這個團的商品');
      const q = Math.floor(num_(it.qty));
      if (q < 1 || q > 9999) throw new Error('數量要是 1 到 9999 之間的整數');
      const v = prod.variants ? str_(it.variant, 40) : '';
      const opts = prod.options.length ? prod.options : g.members;
      if (v && opts.indexOf(v) === -1) throw new Error('「' + prod.name + '」沒有「' + v + '」這個款式');
      return { pid: prod.id, variant: v, qty: q };
    });
    if (!reqItems.length) throw new Error('請至少加一個商品');
    const id = p.id ? String(p.id) : newId_('U');
    const orders = read_('purchaseOrders');
    let row = orders.filter(function (r) { return String(r['單ID']) === id; })[0];
    if (!row) { row = { '單ID': id, '建立時間': new Date() }; orders.push(row); }
    row['團ID'] = gid; row['通路'] = channel; row['下單日期'] = str_(p.date, 20);
    row['總金額'] = total; row['日本運費'] = shipJp; row['備註'] = str_(p.note, 300);
    if (p.shot) row['截圖ID'] = saveShot_(String(p.shot), id, String(row['截圖ID'] || ''));
    writeAll_('purchaseOrders', orders);
    writeAll_('purchaseItems', read_('purchaseItems').filter(function (i) { return String(i['單ID']) !== id; })
      .concat(reqItems.map(function (it) { return { '單ID': id, '商品ID': it.pid, '款式': it.variant, '數量': it.qty }; })));
    return { purchases: purchasesOut_() };
  });
}
function deletePurchase_(req) {
  const id = String(req.id || '');
  return withLock_(function () {
    read_('purchaseOrders').forEach(function (r) { if (String(r['單ID']) === id && r['截圖ID']) trashShot_(String(r['截圖ID'])); });
    writeAll_('purchaseOrders', read_('purchaseOrders').filter(function (r) { return String(r['單ID']) !== id; }));
    writeAll_('purchaseItems', read_('purchaseItems').filter(function (i) { return String(i['單ID']) !== id; }));
    return { purchases: purchasesOut_() };
  });
}
// 截圖存在雲端硬碟的「代購下單截圖」資料夾（只有你的帳號能看）
const SHOT_FOLDER = '代購下單截圖';
function shotFolder_() {
  const it = DriveApp.getFoldersByName(SHOT_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(SHOT_FOLDER);
}
function saveShot_(dataUrl, oid, oldId) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+\/=]+)$/.exec(dataUrl);
  if (!m) throw new Error('截圖格式不對，請換一張圖');
  if (m[2].length > 2000000) throw new Error('截圖太大，請用較小的圖');
  const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], 'purchase_' + oid);
  const fileId = shotFolder_().createFile(blob).getId();
  if (oldId) trashShot_(oldId);
  return fileId;
}
function trashShot_(fileId) { try { DriveApp.getFileById(fileId).setTrashed(true); } catch (e) { } }
function purchaseImage_(req) {
  const id = String(req.id || '');
  const r = read_('purchaseOrders').filter(function (x) { return String(x['單ID']) === id; })[0];
  if (!r || !r['截圖ID']) throw new Error('這筆沒有截圖');
  const b = DriveApp.getFileById(String(r['截圖ID'])).getBlob();
  return { data: 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes()) };
}

function warehouseOut_(r) {
  return { id: String(r['倉庫ID']), name: String(r['名稱'] || ''), forwarder: String(r['集運公司'] || ''),
    address: String(r['地址'] || ''), phone: String(r['電話'] || ''), note: String(r['備註'] || ''), zip: String(r['郵遞區號'] || ''), website: String(r['官網'] || '') };
}
function saveWarehouse_(req) {
  const w = req.warehouse || {};
  const name = str_(w.name, 60);
  if (!name) throw new Error('請填倉庫名稱');
  return withLock_(function () {
    const rows = read_('warehouses');
    const id = w.id ? String(w.id) : newId_('W');
    let row = rows.filter(function (r) { return String(r['倉庫ID']) === id; })[0];
    if (!row) { row = { '倉庫ID': id }; rows.push(row); }
    row['名稱'] = name; row['集運公司'] = str_(w.forwarder, 60); row['地址'] = str_(w.address, 300);
    row['電話'] = str_(w.phone, 40); row['備註'] = str_(w.note, 300); row['郵遞區號'] = str_(w.zip, 12); row['官網'] = str_(w.website, 300);
    writeAll_('warehouses', rows);
    return { warehouses: read_('warehouses').map(warehouseOut_) };
  });
}
function deleteWarehouse_(req) {
  const id = String(req.id || '');
  return withLock_(function () {
    writeAll_('warehouses', read_('warehouses').filter(function (r) { return String(r['倉庫ID']) !== id; }));
    // 用這個倉庫的團，改成未設定
    const groups = read_('groups');
    groups.forEach(function (g) { if (String(g['倉庫ID'] || '') === id) g['倉庫ID'] = ''; });
    writeAll_('groups', groups);
    return { warehouses: read_('warehouses').map(warehouseOut_) };
  });
}

function adminData_() {
  return {
    groups: read_('groups').map(groupOut_).sort(bySort_),
    products: read_('products').map(productOut_).sort(bySort_),
    orders: read_('orders').map(orderOut_),
    items: read_('items').map(itemOut_),
    orderStatuses: ORDER_STATUSES, groupStatuses: GROUP_STATUSES, shipStatuses: SHIP_STATUSES, notice: notice_(),
    customers: customers_(),
    purchases: purchasesOut_(),
    warehouses: read_('warehouses').map(warehouseOut_),
    imports: importsOut_(),
  };
}

function saveGroup_(req) {
  const g = req.group || {};
  const name = str_(g.name, 60);
  if (!name) throw new Error('請填團名');
  return withLock_(function () {
    const groups = read_('groups');
    const gid = g.id ? String(g.id) : newId_('G');
    let row = groups.filter(function (x) { return String(x['團ID']) === gid; })[0];
    if (!row) { row = { '團ID': gid, '建立時間': new Date() }; groups.push(row); }
    row['團名'] = name;
    row['狀態'] = GROUP_STATUSES.indexOf(g.status) >= 0 ? g.status : '開團中';
    // 前面加單引號，讓試算表把「2月17日」之類的字存成文字，不會自動轉成日期
    row['運回時間'] = str_(g.eta, 60) ? "'" + str_(g.eta, 60) : '';
    row['二補說明'] = str_(g.shipNote, 500);
    row['開放下單'] = !!g.open;
    row['成員'] = (Array.isArray(g.members) ? g.members : []).map(function (m) { return str_(m, 40); }).filter(String).join(',');
    row['排序'] = num_(g.sort);
    if (g.warehouseId !== undefined) row['倉庫ID'] = str_(g.warehouseId, 40);
    writeAll_('groups', groups);

    if (Array.isArray(req.products)) {
      const others = read_('products').filter(function (p) { return String(p['團ID']) !== gid; });
      req.products.forEach(function (p, i) {
        const pname = str_(p.name, 60);
        if (!pname) return;
        const opts = Array.isArray(p.options) ? p.options.map(function (o) { return str_(o, 40); }).filter(String) : [];
        others.push({ '商品ID': p.id ? String(p.id) : newId_('P'), '團ID': gid, '品名': pname, '定價': num_(p.price), '國際運費': num_(p.ship), '分成員': !!p.variants || opts.length > 0, '排序': i, '自訂選項': opts.join(',') });
      });
      writeAll_('products', others);
    }
    // 團名改了，順便更新訂單與明細上的團名（只是方便在試算表裡看）
    ['orders', 'items'].forEach(function (k) {
      const rows = read_(k);
      let changed = false;
      rows.forEach(function (r) { if (String(r['團ID'] || '') === gid && r['團名'] !== name) { r['團名'] = name; changed = true; } });
      if (k === 'items') {
        const oids = {};
        read_('orders').forEach(function (o) { if (String(o['團ID']) === gid) oids[o['訂單ID']] = true; });
        rows.forEach(function (r) { if (oids[r['訂單ID']] && r['團名'] !== name) { r['團名'] = name; changed = true; } });
      }
      if (changed) writeAll_(k, rows);
    });
    return { id: gid };
  });
}

function deleteGroup_(req) {
  const gid = String(req.id || '');
  return withLock_(function () {
    const orders = read_('orders');
    const dropO = {};
    orders.forEach(function (o) { if (String(o['團ID']) === gid) dropO[o['訂單ID']] = true; });
    writeAll_('orders', orders.filter(function (o) { return !dropO[o['訂單ID']]; }));
    writeAll_('items', read_('items').filter(function (i) { return !dropO[i['訂單ID']]; }));
    writeAll_('products', read_('products').filter(function (p) { return String(p['團ID']) !== gid; }));
    writeAll_('groups', read_('groups').filter(function (g) { return String(g['團ID']) !== gid; }));
    const dropP = {};
    read_('purchaseOrders').forEach(function (r) { if (String(r['團ID']) === gid) { dropP[r['單ID']] = true; if (r['截圖ID']) trashShot_(String(r['截圖ID'])); } });
    writeAll_('purchaseOrders', read_('purchaseOrders').filter(function (r) { return !dropP[r['單ID']]; }));
    writeAll_('purchaseItems', read_('purchaseItems').filter(function (i) { return !dropP[i['單ID']]; }));
    return {};
  });
}

function saveOrder_(req) {
  const o = req.order || {};
  const buyer = str_(o.buyer, 50);
  if (!buyer) throw new Error('請填買家名稱');
  return withLock_(function () {
    const g = read_('groups').map(groupOut_).filter(function (x) { return x.id === String(o.gid); })[0];
    if (!g) throw new Error('找不到這個團');
    const prods = {};
    read_('products').map(productOut_).forEach(function (p) { if (p.gid === g.id) prods[p.id] = p; });
    const orders = read_('orders');
    const oid = o.id ? String(o.id) : newId_('O');
    let row = orders.filter(function (x) { return String(x['訂單ID']) === oid; })[0];
    if (!row) { row = { '訂單ID': oid, '建立時間': new Date() }; orders.push(row); }
    row['團ID'] = g.id; row['團名'] = g.name; row['買家名'] = buyer;
    row['狀態'] = ORDER_STATUSES.indexOf(o.status) >= 0 ? o.status : '待確認';
    row['運費調整'] = num_(o.shipAdj); row['備註'] = str_(o.note, 300); row['更新時間'] = new Date();
    if (o.shipStatus !== undefined) row['二補狀態'] = SHIP_STATUSES.indexOf(o.shipStatus) >= 0 ? o.shipStatus : '';
    // 舊明細的單價保留（客人下單當下的價格），新加的用目前定價
    const oldItems = read_('items');
    const oldPrice = {};
    oldItems.forEach(function (i) { if (String(i['訂單ID']) === oid) oldPrice[i['商品ID'] + '|' + i['款式']] = num_(i['單價']); });
    const items = oldItems.filter(function (i) { return String(i['訂單ID']) !== oid; });
    (Array.isArray(req.items) ? req.items : []).forEach(function (it) {
      const p = prods[String(it.pid)];
      const q = Math.floor(num_(it.qty));
      if (!p || q <= 0) return;
      const v = p.variants ? str_(it.variant, 40) : '';
      const k = p.id + '|' + v;
      const price = oldPrice.hasOwnProperty(k) ? oldPrice[k] : p.price;
      items.push({ '訂單ID': oid, '商品ID': p.id, '團名': g.name, '買家名': buyer, '品名': p.name, '款式': v, '數量': q, '單價': price, '小計': q * price });
    });
    writeAll_('orders', orders);
    writeAll_('items', items);
    return { id: oid };
  });
}

function setStatus_(req) {
  const ids = (Array.isArray(req.ids) ? req.ids : [req.id]).map(String);
  if (ORDER_STATUSES.indexOf(req.status) < 0) throw new Error('狀態不正確');
  return withLock_(function () {
    const orders = read_('orders');
    const now = new Date();
    orders.forEach(function (o) { if (ids.indexOf(String(o['訂單ID'])) >= 0) { o['狀態'] = req.status; o['更新時間'] = now; } });
    writeAll_('orders', orders);
    return {};
  });
}

function setShipStatus_(req) {
  const ids = (Array.isArray(req.ids) ? req.ids : [req.id]).map(String);
  if (SHIP_STATUSES.indexOf(req.shipStatus) < 0) throw new Error('二補狀態不正確');
  return withLock_(function () {
    const orders = read_('orders');
    const now = new Date();
    orders.forEach(function (o) { if (ids.indexOf(String(o['訂單ID'])) >= 0) { o['二補狀態'] = req.shipStatus; o['更新時間'] = now; } });
    writeAll_('orders', orders);
    return {};
  });
}

// 二補計算機用的運費，讀「運費計算」分頁：
//   A、B 欄：週邊品名、國際運費
//   D、E 欄：週邊數量上限、日本國內運費（階梯）
//   G、H、I 欄：專輯版本、日本國內運費、國際運費
const SHIPPING_SHEET = '運費計算';
function shippingRates_() {
  const out = { goods: [], albums: [], steps: [] };
  const sh = SpreadsheetApp.getActive().getSheetByName(SHIPPING_SHEET);
  if (!sh || sh.getLastRow() < 1) return out;
  const vals = sh.getRange(1, 1, sh.getLastRow(), Math.min(9, sh.getLastColumn())).getValues();
  const txt = function (r, i) { return String(r[i] === undefined || r[i] === null ? '' : r[i]).trim(); };
  vals.forEach(function (r) {
    const a = txt(r, 0);
    if (a && ['品名', '週邊品名'].indexOf(a) < 0) out.goods.push({ name: a, price: Math.round(num_(r[1])) });
    const d = txt(r, 3);
    if (d && ['週邊數量', '週邊數量上限'].indexOf(d) < 0 && isFinite(Number(d))) out.steps.push({ limit: Number(d) || 99999, fee: Math.round(num_(r[4])) });
    const g = txt(r, 6);
    if (g && g !== '專輯版本') out.albums.push({ name: g, price: Math.round(num_(r[7]) + num_(r[8])) });
  });
  out.steps.sort(function (x, y) { return x.limit - y.limit; });
  return out;
}

function notice_() {
  const m = {};
  read_('settings').forEach(function (r) { m[String(r['項目'])] = String(r['內容'] || ''); });
  return { open: m[NOTICE_KEYS.open] || '', pending: m[NOTICE_KEYS.pending] || '' };
}

function saveNotice_(req) {
  return withLock_(function () {
    const rows = read_('settings').filter(function (r) { return r['項目'] !== NOTICE_KEYS.open && r['項目'] !== NOTICE_KEYS.pending; });
    rows.push({ '項目': NOTICE_KEYS.open, '內容': str_(req.open, 300) });
    rows.push({ '項目': NOTICE_KEYS.pending, '內容': str_(req.pending, 300) });
    writeAll_('settings', rows);
    return { notice: notice_() };
  });
}

/* ---------- 客人資料（只有後台看得到） ----------
 * 存在 Apps Script 的「指令碼屬性」，不放在試算表裡，
 * 所以就算試算表開放共用，電話等資料也不會被看到。 */
const CUSTOMER_FIELDS = ['name', 'fcExpiry', 'disc', 'store', 'phone', 'note'];
function customers_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('CUSTOMERS') || '[]'); }
  catch (e) { return []; }
}
function saveCustomers_(list) {
  const json = JSON.stringify(list);
  if (json.length > 400000) throw new Error('客人資料太多，請刪除不需要的資料');
  PropertiesService.getScriptProperties().setProperty('CUSTOMERS', json);
}
function saveCustomer_(req) {
  const c = req.customer || {};
  const name = str_(c.name, 50);
  if (!name) throw new Error('請填客人名稱');
  return withLock_(function () {
    const list = customers_();
    const id = c.id ? String(c.id) : newId_('C');
    if (list.some(function (x) { return x.id !== id && nameKey_(x.name) === nameKey_(name); })) throw new Error('已經有「' + name + '」的資料了');
    const row = { id: id };
    CUSTOMER_FIELDS.forEach(function (f) { row[f] = str_(c[f], f === 'note' ? 500 : 60); });
    row.name = name;
    const i = list.findIndex(function (x) { return x.id === id; });
    if (i >= 0) list[i] = row; else list.push(row);
    saveCustomers_(list);
    return { customers: list };
  });
}
function deleteCustomer_(req) {
  return withLock_(function () {
    const list = customers_().filter(function (x) { return x.id !== String(req.id); });
    saveCustomers_(list);
    return { customers: list };
  });
}

function deleteOrder_(req) {
  const oid = String(req.id || '');
  return withLock_(function () {
    writeAll_('orders', read_('orders').filter(function (o) { return String(o['訂單ID']) !== oid; }));
    writeAll_('items', read_('items').filter(function (i) { return String(i['訂單ID']) !== oid; }));
    return {};
  });
}

/* ===================== 進口紀錄（每次從倉庫寄出） ===================== */
// 日期存成文字（yyyy-MM-dd），若試算表自動轉成日期，依台北時間還原
function dateOut_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Asia/Taipei', 'yyyy-MM-dd');
  return String(v || '');
}
function importsOut_() {
  return read_('imports').map(function (r) {
    return { id: String(r['紀錄ID']), date: dateOut_(r['日期']), warehouseId: String(r['倉庫ID'] || ''),
      name: String(r['名義'] || ''), groups: String(r['團'] || '').split('、').filter(Boolean), note: String(r['備註'] || '') };
  }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
}
function saveImport_(req) {
  const i = req.imp || {};
  const name = str_(i.name, 40);
  if (!name) throw new Error('請填寄件名義');
  const date = str_(i.date, 12);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('日期格式不對');
  const groups = (i.groups || []).map(function (x) { return String(x); }).filter(Boolean);
  return withLock_(function () {
    const rows = read_('imports');
    const row = { '紀錄ID': newId_('I'), '日期': "'" + date, '倉庫ID': str_(i.warehouseId, 20), '名義': name,
      '團': groups.join('、'), '備註': str_(i.note, 300), '建立時間': new Date() };
    rows.push(row);
    writeAll_('imports', rows);
    return { imports: importsOut_() };
  });
}
function deleteImport_(req) {
  const id = String(req.id || '');
  return withLock_(function () {
    writeAll_('imports', read_('imports').filter(function (r) { return String(r['紀錄ID']) !== id; }));
    return { imports: importsOut_() };
  });
}
