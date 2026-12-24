// 團主後台：開團、商品、訂單、叫貨統計（資料都存在 Google 試算表的「系統_」分頁）
(() => {
const PRESETS = {
    'Snow Man': '岩本💛,深澤💜,ラウ🤍,渡辺💙,向井🧡,阿部💚,目黒🖤,宮舘❤️,佐久間🩷',
    '浪花（顏色）': '❤️,🧡,🩷,💜,💛,💙,💚'
};
const S = {
    pwd: '', data: null, gid: null, view: 'orders', filter: '全部', skipPending: false,
    sel: new Set(), cust: '', edit: null, pdraft: null, whdraft: null, bgids: null, bsel: new Set()
};
let draft = null;

const $ = s => document.querySelector(s);
const nid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const norm = s => String(s || '').replace(/\s+/g, '').toLowerCase();
const emo = s => (String(s || '').match(/\p{Extended_Pictographic}/gu) || []).join('');
const BTN = 'px-3 py-2 rounded-lg text-sm font-bold transition cursor-pointer';
const B_MAIN = BTN + ' bg-indigo-600 hover:bg-indigo-700 text-white';
const B_GHOST = BTN + ' bg-white hover:bg-slate-50 border border-slate-200 text-slate-700';
const B_DANGER = BTN + ' bg-white hover:bg-rose-50 border border-rose-300 text-rose-600';
const INPUT = 'px-3 py-2 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-400';
const STATUS_CLS = {
    '待確認': 'bg-amber-100 text-amber-800', '待匯款': 'bg-rose-100 text-rose-800', '已匯款': 'bg-emerald-100 text-emerald-800',
    '已下單': 'bg-blue-100 text-blue-800', '已到貨': 'bg-teal-100 text-teal-800', '已寄件': 'bg-slate-200 text-slate-600', '已取消': 'bg-slate-100 text-slate-400 line-through'
};

function toast(t) {
    const e = $('#toast'); e.textContent = t; e.style.opacity = 1;
    clearTimeout(toast.t); toast.t = setTimeout(() => e.style.opacity = 0, 2000);
}
const OST = () => S.data.orderStatuses;
const SST = () => S.data.shipStatuses || ['', '待付', '已付'];
const sstLabel = s => s ? '二補' + s : '二補未通知';
const SHIP_CLS = { '待付': 'bg-rose-100 text-rose-800', '已付': 'bg-emerald-100 text-emerald-800' };
const shipPill = s => s ? `<span class="px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${SHIP_CLS[s]}">${esc(sstLabel(s))}</span>` : '';
const matchFilter = o => S.filter === '全部' ? o.status !== '已取消' : S.filter === '二補待付' ? o.shipStatus === '待付' && o.status !== '已取消' : o.status === S.filter;
const GST = () => S.data.groupStatuses;

/* ---------- 連線 ---------- */
async function call(action, data) {
    $('#syncText').textContent = '儲存中…';
    try {
        const r = await api(action, { ...data, password: S.pwd });
        $('#syncText').textContent = '已同步 ' + new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
        return r;
    } catch (e) {
        toast(e.message); $('#syncText').textContent = '⚠️ ' + e.message;
        throw e;
    }
}
async function load() {
    $('#syncText').textContent = '讀取中…';
    try {
        S.data = await api('adminData', { password: S.pwd });
        $('#syncText').textContent = '已同步 ' + new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
        render();
    } catch (e) {
        $('#syncText').textContent = '⚠️ ' + e.message;
        if (/密碼/.test(e.message)) logout(e.message);
    }
}
function logout(msg) {
    try { sessionStorage.removeItem('adminPwd'); } catch (e) { }
    location.reload();
}

/* ---------- 計算 ---------- */
const G = () => S.data.groups.find(g => g.id === S.gid);
const prodsOf = gid => S.data.products.filter(p => p.gid === gid);
const itemsOf = oid => S.data.items.filter(i => i.oid === oid);
const ordersOf = gid => S.data.orders.filter(o => o.gid === gid).sort((a, b) => a.createdAt - b.createdAt);
function calc(o) {
    const pm = Object.fromEntries(S.data.products.map(p => [p.id, p]));
    let amt = 0, ship = 0, qty = 0;
    const lines = itemsOf(o.id).map(i => {
        amt += i.qty * i.price; ship += i.qty * (pm[i.pid]?.ship || 0); qty += i.qty;
        return i;
    });
    const order = prodsOf(o.gid).map(p => p.id);
    lines.sort((a, b) => order.indexOf(a.pid) - order.indexOf(b.pid));
    return { amt, ship: ship + (o.shipAdj || 0), qty, lines };
}
const pill = s => `<span class="px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${STATUS_CLS[s] || 'bg-slate-100'}">${esc(s)}</span>`;

/* ---------- 畫面 ---------- */
function render() {
    const gs = S.data.groups;
    if (!['__cust', '__notice', '__people', '__wh', '__batch', '__imp'].includes(S.gid) && !G()) S.gid = gs.length ? (gs.find(g => g.status !== '已結團') || gs[0]).id : null;
    const tab = (id, label, sub) => `<button data-g="${esc(id)}" style="-webkit-touch-callout:none" class="select-none shrink-0 px-4 py-2.5 rounded-t-xl text-sm font-bold ${id === S.gid ? 'bg-slate-50 text-slate-800' : 'bg-slate-700 text-slate-200 hover:bg-slate-600'}">${label}${sub ? `<span class="ml-1.5 text-xs font-normal opacity-70">${sub}</span>` : ''}</button>`;
    $('#tabs').innerHTML = gs.filter(g => g.status !== '已結團' || g.id === S.gid).map(g => tab(g.id, esc(groupLabel(g)), esc(g.status) + (g.open ? '・收單中' : ''))).join('')
        + `<button data-act="newgroup" class="shrink-0 px-4 py-2.5 rounded-t-xl text-sm font-bold border-2 border-dashed border-slate-500 border-b-0 text-slate-200">＋ 開新團</button>`
        + (gs.some(g => g.status === '已結團') ? `<select data-act="closedpick" class="shrink-0 ml-1 my-1 text-sm bg-slate-700 text-slate-200 rounded-lg px-2" aria-label="已結團"><option value="">已結團…</option>${gs.filter(g => g.status === '已結團').map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')}</select>` : '');
    $('#sysTabs').innerHTML = tab('__cust', '🧾 進行中') + tab('__people', '📇 客人資料') + tab('__notice', '📢 公告') + tab('__wh', '🏠 倉庫') + tab('__batch', '📦 批次上架') + tab('__imp', '📮 進口紀錄');
    $('#reloadBtn').classList.remove('hidden');
    const app = $('#app');
    if (S.gid === '__cust') { app.innerHTML = custView(); return; }
    if (S.gid === '__notice') { app.innerHTML = noticeView(); return; }
    if (S.gid === '__wh') { app.innerHTML = warehouseView(); return; }
    if (S.gid === '__imp') { app.innerHTML = impView(); return; }
    if (S.gid === '__batch') { app.innerHTML = batchView(); return; }
    if (S.gid === '__people') { app.innerHTML = peopleView(); return; }
    const g = G();
    if (!g) {
        app.innerHTML = `<div class="text-center bg-white border-2 border-dashed border-slate-200 rounded-2xl p-10 space-y-3"><p class="text-lg font-bold">還沒有任何團</p><p class="text-slate-500 text-sm">先開一個團、加入商品，客人就能在前台下單。</p><button data-act="newgroup" class="${B_MAIN}">＋ 開新團</button></div>`;
        return;
    }
    const os = ordersOf(g.id).filter(o => o.status !== '已取消');
    let A = 0, SH = 0;
    os.forEach(o => { const c = calc(o); A += c.amt; SH += c.ship; });
    const cnt = s => os.filter(o => o.status === s).length;
    app.innerHTML = `
    <div class="flex flex-wrap items-center gap-3 mb-4">
        <h2 class="text-2xl sm:text-3xl font-bold text-slate-800">${esc(groupLabel(g))}</h2>
        <select data-qs="status" class="${INPUT} text-sm py-1.5" aria-label="團的狀態">${GST().map(s => `<option ${s === g.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <label class="flex items-center gap-2 text-sm font-bold ${g.open ? 'text-teal-700' : 'text-slate-500'}"><input type="checkbox" data-qs="open" ${g.open ? 'checked' : ''} class="w-5 h-5 accent-teal-600"> 前台開放下單</label>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        ${[[os.length, '筆訂單'], [money(A), '商品金額'], [money(SH), '二補運費'], [cnt('待確認') + ' / ' + cnt('待匯款') + ' / ' + os.filter(o => o.shipStatus === '待付').length, '待確認 / 待匯款 / 二補待付']].map(([v, l]) => `<div class="bg-white rounded-xl border border-slate-100 p-3"><div class="text-xl font-bold text-slate-800 whitespace-nowrap">${v}</div><div class="text-xs text-slate-500">${l}</div></div>`).join('')}
    </div>
    <div class="flex gap-1 border-b-2 border-slate-200 mb-4 overflow-x-auto">
        ${[['orders', '訂單'], ['tally', '叫貨統計'], ['purchase', '下單紀錄'], ['setup', '團與商品設定']].map(([k, t]) => `<button data-view="${k}" class="shrink-0 px-4 py-2.5 font-bold text-sm -mb-0.5 border-b-[3px] ${S.view === k ? 'text-indigo-600 border-indigo-600' : 'text-slate-500 border-transparent'}">${t}</button>`).join('')}
    </div>
    ${S.view === 'orders' ? ordersView(g) : S.view === 'tally' ? tallyView(g) : S.view === 'purchase' ? purchaseView(g) : setupView(g)}`;
}

function ordersView(g) {
    const all = ordersOf(g.id);
    const list = all.filter(matchFilter);
    const selN = list.filter(o => S.sel.has(o.id)).length;
    return `
    <div class="flex flex-wrap gap-2 items-center mb-3">
        <button data-act="neworder" class="${B_MAIN}">＋ 手動新增訂單</button>
        <select data-act="filter" class="${INPUT} text-sm" aria-label="篩選狀態">${['全部', ...OST(), '二補待付'].map(s => `<option ${s === S.filter ? 'selected' : ''}>${s}${s === '全部' ? '（不含已取消）' : ''}</option>`).join('')}</select>
        <button data-act="copyall" class="${B_GHOST}">複製訂單表</button>
    </div>
    ${list.length ? `
    <div class="flex flex-wrap gap-2 items-center mb-3 text-sm bg-slate-100 rounded-xl px-3 py-2">
        <label class="flex items-center gap-2"><input type="checkbox" data-act="selall" class="w-5 h-5" ${selN && selN === list.length ? 'checked' : ''}> 全選</label>
        <span class="text-slate-500">已選 ${selN} 筆，改成</span>
        <select id="bulkStatus" class="${INPUT} text-sm py-1" aria-label="批次狀態">${OST().map(s => `<option>${s}</option>`).join('')}</select>
        <button data-act="bulk" class="${B_GHOST} py-1" ${selN ? '' : 'disabled'}>套用</button>
        <span class="text-slate-500 ml-2">二補改成</span>
        <select id="bulkShip" class="${INPUT} text-sm py-1" aria-label="批次二補狀態">${SST().map(s => `<option value="${s}">${sstLabel(s)}</option>`).join('')}</select>
        <button data-act="bulkship" class="${B_GHOST} py-1" ${selN ? '' : 'disabled'}>套用</button>
    </div>
    <div class="space-y-2.5">${list.map(o => {
        const c = calc(o);
        return `<article class="bg-white rounded-xl border ${S.sel.has(o.id) ? 'border-indigo-300' : 'border-slate-100'} p-3.5 flex gap-3">
            <input type="checkbox" data-sel="${esc(o.id)}" ${S.sel.has(o.id) ? 'checked' : ''} class="w-5 h-5 mt-1 shrink-0" aria-label="選取">
            <div class="flex-1 min-w-0">
                <div class="flex flex-wrap items-center gap-2 justify-between">
                    <h3 class="font-bold text-slate-800 text-base flex items-center gap-2 flex-wrap">${esc(o.buyer)} ${pill(o.status)} ${shipPill(o.shipStatus)}</h3>
                    <div class="text-right"><span class="font-bold font-mono">${money(c.amt)}</span> <span class="text-xs text-slate-500 whitespace-nowrap">二補 ${money(c.ship)}</span></div>
                </div>
                <div class="text-sm text-slate-600 mt-1 space-y-0.5">${groupLines(c.lines).map(gl => `<p>${esc(groupText(gl))}</p>`).join('') || '（沒有商品）'}</div>
                ${o.note ? `<p class="text-xs text-slate-500 mt-1">備註：${esc(o.note)}</p>` : ''}
                <div class="flex flex-wrap gap-2 mt-2">
                    <select data-ost="${esc(o.id)}" class="${INPUT} text-sm py-1" aria-label="訂單狀態">${OST().map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
                    <select data-sst="${esc(o.id)}" class="${INPUT} text-sm py-1" aria-label="二補狀態">${SST().map(s => `<option value="${s}" ${s === (o.shipStatus || '') ? 'selected' : ''}>${sstLabel(s)}</option>`).join('')}</select>
                    <button data-edit="${esc(o.id)}" class="${B_GHOST} py-1">編輯</button>
                    <button data-copy="${esc(o.id)}" class="${B_GHOST} py-1">複製給客人</button>
                </div>
            </div>
        </article>`;
    }).join('')}</div>` : `<div class="text-center text-slate-400 bg-white border-2 border-dashed border-slate-200 rounded-2xl p-8">${all.length ? '沒有符合篩選的訂單' : '還沒有訂單。客人在前台送出後會自動出現在這裡。'}</div>`}`;
}

function tally(g) {
    const t = {};
    ordersOf(g.id).forEach(o => {
        if (o.status === '已取消' || (S.skipPending && o.status === '待確認')) return;
        itemsOf(o.id).forEach(i => {
            t[i.pid] = t[i.pid] || { n: 0, v: {}, name: i.name };
            t[i.pid].n += i.qty;
            if (i.variant) t[i.pid].v[i.variant] = (t[i.pid].v[i.variant] || 0) + i.qty;
        });
    });
    const order = prodsOf(g.id).map(p => p.id);
    return Object.entries(t).sort((a, b) => (order.indexOf(a[0]) + 1 || 999) - (order.indexOf(b[0]) + 1 || 999));
}
/* ---------- 下單紀錄：一張下單單（日期、總金額含日本運費、多個商品、截圖） ---------- */
function purchasesOf(gid) { return (S.data.purchases || []).filter(x => x.gid === gid); }
// 需求（客人訂單）對照已下單數量，依商品＋款式列出
function purchaseCompare(g) {
    const dem = Object.fromEntries(tally(g));
    const lines = purchasesOf(g.id).flatMap(o => o.items);
    const rows = [];
    prodsOf(g.id).forEach(p => {
        const d = dem[p.id];
        const sold = lines.filter(x => x.pid === p.id);
        if (!p.variants) {
            const need = d ? d.n : 0, bought = sold.reduce((s, x) => s + x.qty, 0);
            if (need || bought) rows.push({ name: p.name, variant: '', need, bought });
            return;
        }
        const keys = [...new Set([...optionsOf(p, g), ...(d ? Object.keys(d.v) : []), ...sold.map(x => x.variant)])].filter(Boolean);
        keys.forEach(v => {
            const need = d ? (d.v[v] || 0) : 0;
            const bought = sold.filter(x => x.variant === v).reduce((s, x) => s + x.qty, 0);
            if (need || bought) rows.push({ name: p.name, variant: v, need, bought });
        });
    });
    return rows;
}
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
// 把表單目前填的內容存回草稿（重畫前要先存，避免打的字不見）
function pReadForm() {
    const d = S.pdraft || { items: [], date: today() };
    if ($('#pch')) {
        d.channel = $('#pch').value; d.date = $('#pdate').value; d.total = $('#ptotal').value;
        d.shipJp = $('#pship').value; d.note = $('#pnote').value;
        d.items = [...document.querySelectorAll('[data-prow]')].map(r => ({
            pid: r.querySelector('[data-f=pid]').value,
            variant: r.querySelector('[data-f=variant]') ? r.querySelector('[data-f=variant]').value : '',
            qty: r.querySelector('[data-f=qty]').value
        }));
    }
    S.pdraft = d; return d;
}
function shrinkImage(file) {
    return new Promise((res, rej) => {
        const url = URL.createObjectURL(file), img = new Image();
        img.onload = () => {
            const k = Math.min(1, 1280 / Math.max(img.width, img.height));
            const c = document.createElement('canvas');
            c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('讀不了這張圖')); };
        img.src = url;
    });
}
function purchaseView(g) {
    const rows = purchaseCompare(g), ps = purchasesOf(g.id), prods = prodsOf(g.id);
    const dr = S.pdraft || { items: [], date: today() };
    if (!dr.items || !dr.items.length) dr.items = [{ pid: prods[0] ? prods[0].id : '', variant: '', qty: 1 }];
    const editing = !!dr.id;
    const sumTotal = ps.reduce((s, x) => s + x.total, 0), sumShip = ps.reduce((s, x) => s + x.shipJp, 0);
    const diff = r => {
        const left = r.need - r.bought;
        if (left > 0) return `<span class="text-amber-600 font-bold">還差 ${left}</span>`;
        if (left === 0) return `<span class="text-emerald-600 font-bold">✓ 已下齊</span>`;
        return `<span class="text-rose-600 font-bold">多下 ${-left}</span>`;
    };
    const itemRow = (it, i) => {
        const p = prods.find(x => x.id === it.pid) || prods[0];
        const vs = p && p.variants ? optionsOf(p, g) : [];
        // 手機上商品名稱整行顯示，款式／數量／刪除放第二行
        return `<div data-prow class="bg-slate-50 rounded-xl p-2.5 space-y-2">
            <select data-f="pid" data-pd="pid" data-i="${i}" class="${INPUT} w-full" aria-label="商品">${prods.map(x => `<option value="${esc(x.id)}" ${p && x.id === p.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
            <div class="flex gap-2 items-center">
                ${vs.length ? `<select data-f="variant" class="${INPUT} flex-1 min-w-0" aria-label="款式">${vs.map(v => `<option ${v === it.variant ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>` : `<span class="flex-1 text-xs text-slate-400">無款式</span>`}
                <span class="text-xs text-slate-500">數量</span>
                <input data-f="qty" type="number" min="1" inputmode="numeric" value="${esc(it.qty)}" class="${INPUT} w-20" aria-label="數量">
                <button data-act="pdelitem" data-i="${i}" class="${B_DANGER} py-1 px-2" aria-label="移除">✕</button>
            </div>
        </div>`;
    };
    const wh = (S.data.warehouses || []).find(w => w.id === g.warehouseId);
    return `
    <div class="text-sm bg-indigo-50 rounded-xl px-3 py-2 mb-3">寄送倉庫：${wh ? `<b>${esc(wh.name)}</b>` : '<span class="text-amber-700">未設定，到「團的設定」選一個</span>'}</div>
    <div class="bg-white rounded-2xl border border-slate-200 p-4 mb-4 space-y-3">
        <div class="text-sm font-bold">${editing ? '修改下單單' : '新增下單單'}</div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label class="text-xs text-slate-500">通路<div class="relative"><input id="pch" autocomplete="off" value="${esc(dr.channel || '')}" placeholder="搜尋或輸入新通路，例：amazon" class="${INPUT} w-full"><div id="pchlist" class="hidden absolute z-30 left-0 right-0 mt-1 max-h-60 overflow-auto bg-white border border-slate-200 rounded-xl shadow-lg py-1"></div></div></label>
            <label class="text-xs text-slate-500">下單日期<input id="pdate" type="date" value="${esc(dr.date || today())}" class="${INPUT} w-full"></label>
            <label class="text-xs text-slate-500">總金額（含日本運費）<input id="ptotal" type="number" min="0" inputmode="numeric" value="${esc(dr.total ?? '')}" class="${INPUT} w-full"></label>
            <label class="text-xs text-slate-500">其中日本國內運費<input id="pship" type="number" min="0" inputmode="numeric" value="${esc(dr.shipJp ?? '')}" class="${INPUT} w-full"></label>
            <label class="text-xs text-slate-500 col-span-2 sm:col-span-4">備註（選填）<input id="pnote" value="${esc(dr.note || '')}" placeholder="例：第一批、已付款" class="${INPUT} w-full"></label>
        </div>
        <div class="space-y-2">
            <div class="text-xs text-slate-500">這張單訂了哪些</div>
            ${dr.items.map(itemRow).join('')}
            <button data-act="paddline" class="${B_GHOST}">＋ 再加一個商品</button>
        </div>
        <div class="space-y-2">
            <div class="text-xs text-slate-500">訂單截圖（選填）</div>
            <div class="flex flex-wrap items-center gap-3">
                <label class="${B_GHOST} cursor-pointer">📷 選擇截圖<input id="pshot" type="file" accept="image/*" class="sr-only"></label>
                ${dr.shot ? `<img src="${dr.shot}" alt="新截圖預覽" class="h-16 rounded-md border border-slate-200">` : dr.hasShot ? `<span class="text-xs text-slate-500">這張單已有截圖，選新的就會換掉</span>` : `<span class="text-xs text-slate-400">還沒有截圖</span>`}
            </div>
        </div>
        <div class="flex gap-2">
            <button data-act="savepurchase" class="${B_MAIN}">${editing ? '儲存修改' : '新增這張單'}</button>
            ${editing ? `<button data-act="cancelpurchase" class="${B_GHOST}">取消修改</button>` : ''}
        </div>
    </div>
    <div class="text-sm text-slate-600 mb-3">已下 ${ps.length} 張單，總金額 <b>NT$ ${sumTotal}</b>（其中日本運費 NT$ ${sumShip}）</div>
    <h3 class="font-bold text-sm mb-2">對照：客人需求 vs 已下單</h3>
    ${rows.length ? `<div class="overflow-x-auto mb-6"><table class="w-full bg-white rounded-xl overflow-hidden text-sm">
        <thead><tr class="bg-slate-100 text-slate-500 text-left"><th class="p-3">商品</th><th class="p-3">款式</th><th class="p-3 text-right">需求</th><th class="p-3 text-right">已下單</th><th class="p-3">狀態</th></tr></thead>
        <tbody class="divide-y divide-slate-100">${rows.map(r => `<tr><td class="p-3 font-bold">${esc(r.name)}</td><td class="p-3">${esc(r.variant)}</td><td class="p-3 text-right tabular-nums">${r.need}</td><td class="p-3 text-right tabular-nums">${r.bought}</td><td class="p-3 whitespace-nowrap">${diff(r)}</td></tr>`).join('')}</tbody>
    </table></div>` : `<div class="text-center text-slate-400 bg-white border-2 border-dashed border-slate-200 rounded-2xl p-6 mb-6">還沒有需求或下單紀錄</div>`}
    <h3 class="font-bold text-sm mb-2">下單單（${ps.length} 張）</h3>
    ${ps.length ? `<div class="space-y-2">${ps.map(x => `
        <article class="bg-white rounded-xl border border-slate-200 p-3">
            <div class="flex flex-wrap justify-between gap-2 items-baseline">
                <b>${esc(x.channel)}</b><span class="text-sm text-slate-500">${esc(x.date)}</span>
            </div>
            <ul class="text-sm mt-1.5 space-y-0.5">${x.items.map(i => {
                const pn = (prods.find(p => p.id === i.pid) || { name: '（已刪除商品）' }).name;
                return `<li>${esc(pn)}${i.variant ? ` <span class="text-indigo-600">${esc(i.variant)}</span>` : ''} ×${i.qty}</li>`;
            }).join('')}</ul>
            <div class="text-sm mt-2">總金額 <b>NT$ ${x.total}</b>　<span class="text-slate-500">日本運費 NT$ ${x.shipJp}</span></div>
            ${x.note ? `<div class="text-xs text-slate-500 mt-1">${esc(x.note)}</div>` : ''}
            <div class="flex flex-wrap gap-2 mt-2.5">
                ${x.hasShot ? `<button data-act="viewshot" data-id="${esc(x.id)}" class="${B_GHOST} py-1">🖼 看截圖</button>` : ''}
                <button data-act="editpurchase" data-id="${esc(x.id)}" class="${B_GHOST} py-1">編輯</button>
                <button data-act="delpurchase" data-id="${esc(x.id)}" class="${B_DANGER} py-1">刪除</button>
            </div>
        </article>`).join('')}</div>` : `<div class="text-center text-slate-400 bg-white border-2 border-dashed border-slate-200 rounded-2xl p-6">還沒有下單單</div>`}`;
}

/* ---------- 進口紀錄（每次從倉庫寄出一筆，算半年內每個寄件名義的次數） ---------- */
const IMP_LIMIT = 6; // 半年內上限
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function impView() {
    const imps = S.data.imports || [];
    const now = new Date();
    const cut = new Date(now); cut.setMonth(cut.getMonth() - 6);
    const cutS = ymd(cut);
    const byName = {};
    imps.filter(i => i.date >= cutS).forEach(i => { (byName[i.name] = byName[i.name] || []).push(i.date); });
    const summary = Object.entries(byName).sort((a, b) => b[1].length - a[1].length).map(([name, ds]) => {
        const n = ds.length, earliest = ds.slice().sort()[0];
        const free = new Date(earliest + 'T00:00'); free.setMonth(free.getMonth() + 6);
        const state = n >= IMP_LIMIT ? `<span class="text-rose-600 font-bold">已滿 ${IMP_LIMIT} 次，不能再用</span>`
            : n === IMP_LIMIT - 1 ? '<span class="text-amber-700 font-bold">再一次就滿</span>' : '<span class="text-emerald-700">還可以用</span>';
        return `<div class="bg-white rounded-2xl border ${n >= IMP_LIMIT ? 'border-rose-300' : 'border-slate-200'} p-4 space-y-1">
            <div class="flex justify-between gap-2 flex-wrap"><b class="text-lg">${esc(name)}</b><span class="font-bold tabular-nums">${n} / ${IMP_LIMIT} 次</span></div>
            <div class="text-sm">${state}</div>
            <div class="text-xs text-slate-500">半年內寄出：${ds.slice().sort().map(esc).join('、')}</div>
            ${n >= IMP_LIMIT ? `<div class="text-xs text-slate-500">最早那次（${esc(earliest)}）滿半年後（約 ${ymd(free)}）會少一次</div>` : ''}
        </div>`;
    }).join('');
    const whName = id => { const w = (S.data.warehouses || []).find(x => x.id === id); return w ? w.name : '（倉庫已刪）'; };
    return `<div class="max-w-2xl mx-auto space-y-4">
        <div class="flex items-center justify-between gap-3">
            <p class="text-xs text-slate-500">每次從倉庫寄出記一筆。半年內同一個寄件名義最多 ${IMP_LIMIT} 次。</p>
            <button data-act="impnew" class="${B_MAIN} shrink-0">＋ 記錄一次寄出</button>
        </div>
        ${summary ? `<h3 class="font-bold">半年內各名義次數</h3>${summary}` : ''}
        <h3 class="font-bold pt-2">所有紀錄</h3>
        ${imps.length ? `<div class="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">${imps.map(i => `
            <div class="p-3 flex flex-wrap justify-between gap-2 text-sm">
                <div class="space-y-0.5"><div><b>${esc(i.date)}</b>　${esc(i.name)}　<span class="text-slate-500">${esc(whName(i.warehouseId))}</span></div>
                <div class="text-xs text-slate-500">${i.groups.length ? '團：' + i.groups.map(esc).join('、') : ''}${i.note ? '　' + esc(i.note) : ''}</div></div>
                <button data-act="impdel" data-id="${esc(i.id)}" class="${B_DANGER} py-1 self-start">刪除</button>
            </div>`).join('')}</div>`
            : `<div class="text-center text-slate-400 bg-white border-2 border-dashed border-slate-200 rounded-2xl p-6">還沒有紀錄，按上面的「＋ 記錄一次寄出」</div>`}
    </div>`;
}
function openImpModal() {
    const imps = S.data.imports || [];
    const names = [...new Set(imps.map(i => i.name))].sort((a, b) => a.localeCompare(b, 'zh-Hant'));
    const gs = S.data.groups.filter(g => g.status !== '已結團');
    $('#dlg').innerHTML = `<div class="flex items-center justify-between mb-3"><h3 class="text-lg font-bold">記錄一次寄出</h3><button data-act="impcancel" class="${B_GHOST} py-1" aria-label="關閉">✕</button></div>
        <div class="space-y-3">
            <label class="block"><span class="text-sm font-bold">寄出日期</span><input id="imp_date" type="date" value="${ymd(new Date())}" class="${INPUT} w-full mt-1"></label>
            <label class="block"><span class="text-sm font-bold">從哪個倉庫寄出</span><select id="imp_wh" class="${INPUT} w-full mt-1"><option value="">未選</option>${(S.data.warehouses || []).map(w => `<option value="${esc(w.id)}">${esc(w.name)}</option>`).join('')}</select></label>
            <label class="block"><span class="text-sm font-bold">寄件名義</span><input id="imp_name" list="impNames" placeholder="用誰的名義寄" class="${INPUT} w-full mt-1"><datalist id="impNames">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>
            <div><span class="text-sm font-bold">包含哪些團（可不選）</span>
                <div class="flex flex-wrap gap-x-4 gap-y-2 mt-1">${gs.length ? gs.map(g => `<label class="flex items-center gap-2 text-sm"><input type="checkbox" data-impg="${esc(g.name)}" class="w-4 h-4 accent-indigo-600">${esc(g.name)}</label>`).join('') : '<span class="text-sm text-slate-400">沒有進行中的團</span>'}</div></div>
            <label class="block"><span class="text-sm font-bold">備註</span><input id="imp_note" placeholder="例：第二批、含大包裹" class="${INPUT} w-full mt-1"></label>
        </div>
        <div class="flex gap-2 mt-4"><button data-act="impsave" class="${B_MAIN}">儲存</button><button data-act="impcancel" class="${B_GHOST}">取消</button></div>`;
    $('#ov').classList.remove('hidden'); $('#ov').classList.add('flex');
}
/* ---------- 倉庫地址（集運倉庫的轉運資料） ---------- */
function warehouseView() {
    const list = S.data.warehouses || [];
    return `<div class="max-w-2xl mx-auto space-y-4">
        <div class="flex items-center justify-between gap-3">
            <p class="text-xs text-slate-500">存各個集運倉庫的轉運地址，只給你自己看，不會出現在前台。</p>
            <button data-act="whnew" class="${B_MAIN} shrink-0">＋ 新增倉庫</button>
        </div>
        ${list.length ? list.map(w => {
            const gs = S.data.groups.filter(g => g.warehouseId === w.id).map(g => groupLabel(g));
            return `<article class="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                <div><b>${esc(w.name)}</b></div>
                ${w.address || w.zip ? `<div class="text-sm whitespace-pre-wrap">${w.zip ? `〒${esc(w.zip)} ` : ''}${esc(w.address)}</div>` : ''}
                ${w.phone ? `<div class="text-sm">電話：${esc(w.phone)}</div>` : ''}
                ${w.note ? `<div class="text-xs text-slate-500">${esc(w.note)}</div>` : ''}
                ${w.website ? `<div class="text-sm"><a href="${esc(webUrl(w.website))}" target="_blank" rel="noopener" class="text-indigo-600 font-bold underline break-all">倉庫官網 ↗</a></div>` : ''}
                <div class="text-sm pt-1 border-t border-slate-100"><span class="font-bold">寄到這裡的團：</span>${gs.length ? esc(gs.join('、')) : '<span class="text-slate-400">（還沒有）</span>'}</div>
                <div class="flex flex-wrap gap-2 pt-1">
                    <button data-act="whcopy" data-copytext="${esc([w.name, (w.zip ? '〒' + w.zip + ' ' : '') + w.address, w.phone].filter(Boolean).join('\n'))}" class="${B_GHOST} py-1">複製地址</button>
                    <button data-act="whedit" data-id="${esc(w.id)}" class="${B_GHOST} py-1">編輯</button>
                    <button data-act="whdel" data-id="${esc(w.id)}" class="${B_DANGER} py-1">刪除</button>
                </div>
            </article>`;
        }).join('') : `<div class="text-center text-slate-400 bg-white border-2 border-dashed border-slate-200 rounded-2xl p-6">還沒有倉庫，按上面的「＋ 新增倉庫」</div>`}
    </div>`;
}
// 沒寫 https:// 的網址自動補上
const webUrl = u => /^https?:\/\//i.test(u) ? u : 'https://' + u;
// 新增／編輯倉庫的彈出視窗（填完按儲存才關閉）
function openWhModal() {
    const dr = S.whdraft || {};
    const inp = (k, label, ph, tag) => `<label class="block"><span class="text-sm font-bold">${label}</span>${tag === 'textarea'
        ? `<textarea id="wh_${k}" rows="3" placeholder="${ph}" class="${INPUT} w-full mt-1">${esc(dr[k] || '')}</textarea>`
        : `<input id="wh_${k}" value="${esc(dr[k] || '')}" placeholder="${ph}" class="${INPUT} w-full mt-1">`}</label>`;
    $('#dlg').innerHTML = `<div class="flex items-center justify-between mb-3"><h3 class="text-lg font-bold">${dr.id ? '編輯倉庫' : '新增倉庫'}</h3><button data-act="whcancel" class="${B_GHOST} py-1" aria-label="關閉">✕</button></div>
        <div class="space-y-3">
            ${inp('name', '倉庫名稱（必填）', '例：Tenso 倉庫 A')}
            ${inp('zip', '郵遞區號', '例：100-0001')}
            ${inp('address', '轉運地址', '完整地址（含收件人）', 'textarea')}
            ${inp('phone', '電話', '例：0900-000-000')}
            ${inp('note', '備註', '例：寄件人要寫客人名字')}
            ${inp('website', '官網連結（選填）', '例：https://example.com')}
        </div>
        <div class="flex gap-2 mt-4">
            <button data-act="whsave" class="${B_MAIN}">${dr.id ? '儲存修改' : '新增倉庫'}</button>
            <button data-act="whcancel" class="${B_GHOST}">取消</button>
        </div>`;
    $('#ov').classList.remove('hidden'); $('#ov').classList.add('flex');
    setTimeout(() => $('#wh_name') && $('#wh_name').focus(), 50);
}

function tallyView(g) {
    const rows = tally(g);
    const sortV = v => [...g.members.filter(m => v[m]), ...Object.keys(v).filter(m => !g.members.includes(m))];
    return `
    <div class="flex flex-wrap gap-3 items-center mb-3">
        <label class="flex items-center gap-2 text-sm"><input type="checkbox" data-act="skippending" ${S.skipPending ? 'checked' : ''} class="w-5 h-5"> 不算「待確認」的訂單</label>
        <button data-act="copytally" class="${B_GHOST}">複製叫貨清單</button>
    </div>
    ${rows.length ? `<div class="overflow-x-auto"><table class="w-full bg-white rounded-xl overflow-hidden text-sm">
        <thead><tr class="bg-slate-100 text-slate-500 text-left"><th class="p-3">商品</th><th class="p-3 text-right">總數</th><th class="p-3">各成員 / 款式</th></tr></thead>
        <tbody class="divide-y divide-slate-100">${rows.map(([pid, r]) => `<tr><td class="p-3 font-bold">${esc(r.name)}</td><td class="p-3 text-right text-lg font-bold text-indigo-600">${r.n}</td>
        <td class="p-3"><div class="flex flex-wrap gap-1.5">${sortV(r.v).map(m => `<span class="bg-indigo-50 rounded-md px-2 py-0.5 whitespace-nowrap">${esc(m)} <b class="text-indigo-600">${r.v[m]}</b></span>`).join('')}</div></td></tr>`).join('')}</tbody>
    </table></div>` : `<div class="text-center text-slate-400 bg-white border-2 border-dashed border-slate-200 rounded-2xl p-8">還沒有可統計的訂單</div>`}`;
}

function setupView(g) {
    if (!S.edit || S.edit.id !== g.id) S.edit = { ...g, members: [...g.members], products: prodsOf(g.id).map(p => ({ ...p })), confirmDel: false };
    const e = S.edit;
    const f = (label, html) => `<label class="block space-y-1"><span class="text-sm font-bold text-slate-700">${label}</span>${html}</label>`;
    return `
    <div class="bg-white rounded-2xl border border-slate-100 p-4 sm:p-5 space-y-4">
        <div class="grid sm:grid-cols-2 gap-3">
            ${f('團名', `<input data-ef="name" value="${esc(e.name)}" class="${INPUT} w-full">`)}
            ${f('日本出貨時間', `<input data-ef="eta" value="${esc(e.eta)}" placeholder="例：2月上" class="${INPUT} w-full">`)}
            ${f('狀態', `<select data-ef="status" class="${INPUT} w-full">${GST().map(s => `<option ${s === e.status ? 'selected' : ''}>${s}</option>`).join('')}</select>`)}
            <label class="flex items-center gap-2 text-sm font-bold sm:mt-7"><input type="checkbox" data-ef="open" ${e.open ? 'checked' : ''} class="w-5 h-5 accent-teal-600"> 前台開放下單</label>
        </div>
        ${f('二補說明（前台顯示）', `<input data-ef="shipNote" value="${esc(e.shipNote)}" placeholder="例：日本國內 第1~3樣 $15/1" class="${INPUT} w-full">`)}
        ${f('寄送倉庫（地址在「🏠 倉庫」）', `<select data-ef="warehouseId" class="${INPUT} w-full"><option value="">未設定</option>${(S.data.warehouses || []).map(w => `<option value="${esc(w.id)}" ${w.id === e.warehouseId ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select>`)}
        <div class="space-y-1">
            <span class="text-sm font-bold text-slate-700">成員 / 款式</span>
            <p class="text-xs text-slate-500">勾了「分成員」的商品，客人下單時要選這些款式。用逗號分隔。</p>
            <div class="flex flex-wrap gap-2">${Object.keys(PRESETS).map(k => `<button data-preset="${esc(k)}" class="${B_GHOST} py-1">套用 ${esc(k)}</button>`).join('')}</div>
            <textarea data-ef="members" rows="2" class="${INPUT} w-full">${esc(e.members.join(','))}</textarea>
        </div>
        <div class="space-y-2">
            <span class="text-sm font-bold text-slate-700">商品</span>
            ${e.products.length ? `<div class="space-y-2">${e.products.map((p, i) => `
            <div class="grid grid-cols-2 sm:grid-cols-[minmax(0,2fr)_100px_100px_auto_auto] gap-2 items-center bg-slate-50 rounded-xl p-2">
                <input data-pf="name" data-i="${i}" value="${esc(p.name)}" placeholder="品名" class="${INPUT} col-span-2 sm:col-span-1" aria-label="品名">
                <label class="text-xs text-slate-500">定價<input data-pf="price" data-i="${i}" type="number" inputmode="numeric" value="${esc(p.price)}" class="${INPUT} w-full"></label>
                <label class="text-xs text-slate-500">國際運費/件<input data-pf="ship" data-i="${i}" type="number" inputmode="numeric" value="${esc(p.ship)}" class="${INPUT} w-full"></label>
                <label class="flex items-center gap-1.5 text-sm"><input data-pf="variants" data-i="${i}" type="checkbox" ${p.variants ? 'checked' : ''} class="w-5 h-5"> 分成員</label>
                <label class="col-span-2 sm:col-span-5 text-xs text-slate-500">分團體的選項（填了就用這些，取代團的成員；用逗號分隔，例如 雪團體,浪花團體）<input data-pf="options" data-i="${i}" value="${esc((p.options || []).join(','))}" placeholder="留空＝依團的成員" class="${INPUT} w-full mt-1"></label>
                <div class="flex gap-1 justify-end"><button data-pmove="${i}" data-d="-1" class="${B_GHOST} py-1 px-2" aria-label="上移">↑</button><button data-pdel="${i}" class="${B_DANGER} py-1 px-2" aria-label="刪除">✕</button></div>
            </div>`).join('')}</div>` : `<p class="text-sm text-slate-400">還沒有商品</p>`}
            <button data-act="addprod" class="${B_GHOST}">＋ 加一個商品</button>
        </div>
        <details class="bg-slate-50 rounded-xl p-3">
            <summary class="text-sm font-bold cursor-pointer">一次貼上多個商品</summary>
            <p class="text-xs text-slate-500 my-2">一行一個：品名 定價 國際運費。品名後加 * 代表分成員，例如「立牌* 300 15」。</p>
            <textarea id="bulkp" rows="4" class="${INPUT} w-full" placeholder="場刊 620 90&#10;手燈 1100 60&#10;立牌* 300 15"></textarea>
            <button data-act="bulkp" class="${B_GHOST} mt-2">加入</button>
        </details>
        <div class="flex flex-wrap gap-2 justify-between pt-2 border-t border-slate-100">
            <button data-act="delgroup" class="${B_DANGER}">${e.confirmDel ? '再按一次：刪除整團與所有訂單' : '刪除這個團'}</button>
            <div class="flex gap-2"><button data-act="resetgroup" class="${B_GHOST}">還原</button><button data-act="savegroup" class="${B_MAIN}">儲存設定</button></div>
        </div>
        <p class="text-xs text-slate-400">刪除商品後，已經下單的明細仍會保留在訂單裡。</p>
    </div>`;
}

// FC 到期日：接受 270131、2027/01/31、2027-1-31
function fcDate(s) {
    s = String(s || '').trim();
    let m = s.match(/^(\d{2})(\d{2})(\d{2})$/);
    if (m) return new Date(2000 + +m[1], +m[2] - 1, +m[3]);
    m = s.match(/^(\d{4})\D(\d{1,2})\D(\d{1,2})$/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    return null;
}
function fcBadge(s) {
    const d = fcDate(s);
    if (!s) return '<span class="text-slate-400">—</span>';
    if (!d) return esc(s);
    const days = Math.floor((d - new Date(new Date().toDateString())) / 864e5);
    const txt = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
    if (days < 0) return `${txt} <span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-xs font-bold">已過期</span>`;
    if (days <= 30) return `${txt} <span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-bold">${days} 天後到期</span>`;
    return txt;
}
function peopleView() {
    const list = (S.data.customers || []).filter(c => !S.pq || [c.name, c.store, c.phone, c.note, c.disc].some(v => norm(v).includes(norm(S.pq))))
        .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
    const activeOrders = name => S.data.orders.filter(o => norm(o.buyer) === norm(name) && o.status !== '已取消' && o.status !== '已寄件').length;
    const row = (label, html) => `<div class="flex gap-2"><dt class="w-16 shrink-0 text-slate-500">${label}</dt><dd class="min-w-0">${html}</dd></div>`;
    return `<div class="flex flex-wrap items-end justify-between gap-3 mb-1"><h2 class="text-2xl font-bold">客人資料</h2><button data-act="newperson" class="${B_MAIN}">＋ 新增客人</button></div>
    <p class="text-sm text-slate-500 mb-4">只有登入後台才看得到，不會顯示在前台，也不會存在試算表裡。</p>
    <input id="psearch" value="${esc(S.pq || '')}" placeholder="搜尋名稱、門市、電話、備註" class="${INPUT} w-full sm:w-80 mb-4" aria-label="搜尋客人資料">
    ${list.length ? `<div class="grid sm:grid-cols-2 gap-3">${list.map(c => {
        const n = activeOrders(c.name);
        return `<article class="bg-white rounded-xl border border-slate-100 p-4">
            <div class="flex items-start justify-between gap-2 mb-2">
                <h3 class="font-bold text-lg">${esc(c.name)}</h3>
                ${n ? `<span class="text-xs text-indigo-700 bg-indigo-50 rounded-full px-2 py-0.5 whitespace-nowrap">進行中訂單 ${n}</span>` : ''}
            </div>
            <dl class="text-sm space-y-1">
                ${row('FC 到期', fcBadge(c.fcExpiry))}
                ${row('碟', esc(c.disc) || '<span class="text-slate-400">—</span>')}
                ${row('取件門市', esc(c.store) || '<span class="text-slate-400">—</span>')}
                ${row('電話', c.phone ? `<button data-copytext="${esc(c.phone)}" class="font-mono underline decoration-dotted underline-offset-2" title="點一下複製">${esc(c.phone)}</button>` : '<span class="text-slate-400">—</span>')}
                ${c.note ? row('備註', `<span class="whitespace-pre-line">${esc(c.note)}</span>`) : ''}
            </dl>
            <div class="flex gap-2 mt-3"><button data-pedit="${esc(c.id)}" class="${B_GHOST} py-1">編輯</button></div>
        </article>`;
    }).join('')}</div>` : `<div class="text-center text-slate-400 bg-white border-2 border-dashed border-slate-200 rounded-2xl p-8">${S.data.customers?.length ? '沒有符合的客人' : '還沒有客人資料，按「新增客人」開始建立。'}</div>`}`;
}
function openPerson(id) {
    const c = id ? S.data.customers.find(x => x.id === id) : { name: '', fcExpiry: '', disc: '', store: '', phone: '', note: '' };
    S.pdel = false;
    const f = (k, label, ph, type = 'text') => `<label class="block"><span class="text-sm font-bold">${label}</span><input id="pf_${k}" type="${type}" value="${esc(c[k])}" placeholder="${ph}" class="${INPUT} w-full mt-1"></label>`;
    const names = [...new Set(S.data.orders.map(o => o.buyer))];
    $('#dlg').innerHTML = `<h2 class="text-xl font-bold mb-3">${id ? '編輯客人資料' : '新增客人'}</h2>
    <div class="space-y-3">
        <label class="block"><span class="text-sm font-bold">客人名稱（和下單名稱一樣）</span><input id="pf_name" list="pbuyers" value="${esc(c.name)}" class="${INPUT} w-full mt-1"><datalist id="pbuyers">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>
        <div class="grid grid-cols-2 gap-3">${f('fcExpiry', 'FC 到期日', '例：270131')}${f('disc', '碟', '例：三盤')}</div>
        <div class="grid grid-cols-2 gap-3">${f('store', '取件門市', '例：大信')}${f('phone', '電話', '09xxxxxxxx', 'tel')}</div>
        <label class="block"><span class="text-sm font-bold">備註</span><textarea id="pf_note" rows="2" class="${INPUT} w-full mt-1">${esc(c.note)}</textarea></label>
    </div>
    <div class="flex flex-wrap gap-2 justify-between mt-4">
        <div>${id ? `<button data-act="pdel" data-id="${esc(id)}" class="${B_DANGER}">刪除</button>` : ''}</div>
        <div class="flex gap-2"><button data-act="oclose" class="${B_GHOST}">取消</button><button data-act="psave" data-id="${esc(id || '')}" class="${B_MAIN}">儲存</button></div>
    </div>`;
    $('#ov').classList.remove('hidden'); $('#ov').classList.add('flex');
    setTimeout(() => $('#pf_name').focus(), 50);
}

function noticeView() {
    const n = S.data.notice || { open: '', pending: '' };
    return `<h2 class="text-2xl font-bold mb-1">公告</h2>
    <p class="text-sm text-slate-500 mb-4">顯示在前台「跟團須知 → 換檔須知」最上面。留白會顯示「目前沒有」。</p>
    <div class="bg-white rounded-2xl border border-slate-100 p-4 sm:p-5 space-y-4 max-w-xl">
        <label class="block"><span class="text-sm font-bold">換檔開放中</span><input id="nOpen" value="${esc(n.open)}" placeholder="例：FC聖誕" class="${INPUT} w-full mt-1"></label>
        <label class="block"><span class="text-sm font-bold">換檔待開放</span><input id="nPending" value="${esc(n.pending)}" placeholder="例：跨年控" class="${INPUT} w-full mt-1"></label>
        <div class="text-right"><button data-act="savenotice" class="${B_MAIN}">儲存公告</button></div>
    </div>`;
}

function custView() {
    const m = {};
    S.data.orders.filter(o => o.status !== '已取消').forEach(o => {
        const g = S.data.groups.find(x => x.id === o.gid); if (!g) return;
        const k = norm(o.buyer);
        (m[k] = m[k] || { name: o.buyer, list: [] }).list.push({ o, g, c: calc(o) });
    });
    const rows = Object.values(m).filter(r => !S.cust || norm(r.name).includes(norm(S.cust))).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
    return `<h2 class="text-2xl font-bold mb-3">進行中</h2>
    <input id="csearch" value="${esc(S.cust)}" placeholder="搜尋客人名稱" class="${INPUT} w-full sm:w-72 mb-4" aria-label="搜尋客人">
    ${rows.length ? `<div class="space-y-2.5">${rows.map(r => {
        const due = r.list.reduce((s, x) => s + (x.o.status === '待匯款' ? x.c.amt : 0) + (x.o.shipStatus === '待付' ? x.c.ship : 0), 0);
        return `<article class="bg-white rounded-xl border border-slate-100 p-3.5">
            <div class="flex justify-between gap-2 flex-wrap"><h3 class="font-bold">${esc(r.name)}</h3>${due ? `<span class="text-rose-600 font-bold text-sm">待匯款 ${money(due)}</span>` : '<span class="text-xs text-slate-400">無待匯款</span>'}</div>
            <ul class="text-sm text-slate-600 mt-1 space-y-1">${r.list.map(x => `<li><b>${esc(x.g.name)}</b> ${pill(x.o.status)} ${esc(groupLines(x.c.lines).map(groupText).join('／'))} <span class="font-mono whitespace-nowrap">${money(x.c.amt)}</span></li>`).join('')}</ul>
        </article>`;
    }).join('')}</div>` : `<p class="text-slate-400">沒有找到客人</p>`}`;
}

/* ---------- 訂單編輯 ---------- */
function openOrder(id) {
    const o = id ? S.data.orders.find(x => x.id === id) : { gid: S.gid, buyer: '', status: '待匯款', shipAdj: 0, note: '' };
    const items = {};
    if (id) itemsOf(id).forEach(i => { const k = i.pid + '|' + i.variant; items[k] = (items[k] || 0) + i.qty; });
    draft = { id, gid: o.gid, buyer: o.buyer, status: o.status, shipStatus: o.shipStatus || '', shipAdj: o.shipAdj || 0, note: o.note || '', items, newProducts: [], newMembers: [], msg: '', confirm: false };
    drawOrder();
    $('#ov').classList.remove('hidden'); $('#ov').classList.add('flex');
}
function closeOv() { $('#ov').classList.add('hidden'); $('#ov').classList.remove('flex'); draft = null; }
function draftCtx() {
    const g = S.data.groups.find(x => x.id === draft.gid);
    return { g, products: [...prodsOf(draft.gid), ...draft.newProducts] };
}
function drawOrder() {
    const { g, products } = draftCtx();
    let amt = 0, qty = 0, ship = +draft.shipAdj || 0;
    const oldPrice = {};
    if (draft.id) itemsOf(draft.id).forEach(i => oldPrice[i.pid + '|' + i.variant] = i.price);
    for (const [k, q] of Object.entries(draft.items)) {
        const p = products.find(x => x.id === k.split('|')[0]); if (!p || !q) continue;
        amt += q * (oldPrice[k] ?? p.price); ship += q * p.ship; qty += q;
    }
    const names = [...new Set(S.data.orders.map(o => o.buyer))];
    $('#dlg').innerHTML = `
    <h2 class="text-xl font-bold mb-3">${draft.id ? '編輯訂單' : '新增訂單'}・${esc(g.name)}</h2>
    <label class="block mb-3"><span class="text-sm font-bold">買家名稱</span><input id="dbuyer" list="buyers" value="${esc(draft.buyer)}" class="${INPUT} w-full"><datalist id="buyers">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>
    <div class="mb-3 space-y-2 bg-indigo-50 rounded-xl p-3"><span class="text-sm font-bold">直接貼上客人的訂單文字</span>
        <p class="text-xs text-slate-500">私訊原文或購物車明細都可以，一行一個商品。成員後面加數字代表數量，例如「目黑3」。</p>
        <textarea id="dpaste" rows="5" class="${INPUT} w-full" placeholder="迷你照$30：雪團體、浪花團體、目黑3、道枝3&#10;方形照$45：目黑2、道枝2&#10;扇子$200：雪"></textarea>
        <button data-act="parse" class="${B_GHOST} py-1">解析並填入數量</button>${draft.msg}</div>
    <div class="space-y-2">${products.map(p => {
        const vs = p.options && p.options.length ? p.options : p.variants ? [...g.members, ...draft.newMembers] : [''];
        const extra = Object.keys(draft.items).filter(k => k.startsWith(p.id + '|')).map(k => k.slice(p.id.length + 1)).filter(v => !vs.includes(v));
        return `<div class="bg-slate-50 rounded-xl p-2.5"><div class="flex justify-between text-sm font-bold mb-1.5"><span>${esc(p.name)}</span><span class="text-slate-500 font-mono">$${p.price}</span></div>
        <div class="flex flex-wrap gap-1.5">${[...vs, ...extra].map(v => {
            const k = p.id + '|' + v, q = draft.items[k] || 0;
            return `<div class="stp flex items-center rounded-lg border ${q ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 bg-white'}">${v ? `<span class="pl-2 text-sm whitespace-nowrap">${esc(v)}</span>` : ''}<button data-dec="${esc(k)}" aria-label="減少">−</button><b class="min-w-5 text-center">${q}</b><button data-inc="${esc(k)}" aria-label="增加">＋</button></div>`;
        }).join('')}</div></div>`;
    }).join('') || '<p class="text-sm text-slate-400">這個團還沒有商品，貼上明細會自動建立。</p>'}</div>
    <div class="grid grid-cols-2 gap-3 mt-3">
        <label><span class="text-sm font-bold">狀態</span><select id="dstat" class="${INPUT} w-full">${OST().map(s => `<option ${s === draft.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label><span class="text-sm font-bold">二補</span><select id="dship" class="${INPUT} w-full">${SST().map(s => `<option value="${s}" ${s === draft.shipStatus ? 'selected' : ''}>${sstLabel(s)}</option>`).join('')}</select></label>
        <label><span class="text-sm font-bold">運費調整（可負數）</span><input id="dadj" type="number" inputmode="numeric" value="${esc(draft.shipAdj)}" class="${INPUT} w-full"></label>
    </div>
    <label class="block mt-3"><span class="text-sm font-bold">備註（客人查詢看得到）</span><input id="dnote" value="${esc(draft.note)}" class="${INPUT} w-full"></label>
    <div class="sticky bottom-0 bg-white border-t border-slate-200 mt-4 pt-3 flex flex-wrap gap-2 items-center justify-between">
        <div><b class="text-lg font-mono">${money(amt)}</b> <span class="text-xs text-slate-500">${qty} 件・二補 ${money(ship)}</span></div>
        <div class="flex gap-2">${draft.id ? `<button data-act="odel" class="${B_DANGER}">${draft.confirm ? '確定刪除？' : '刪除'}</button>` : ''}<button data-act="oclose" class="${B_GHOST}">取消</button><button data-act="osave" class="${B_MAIN}">儲存</button></div>
    </div>`;
}
function keepFields() {
    if (!$('#dbuyer')) return;
    draft.buyer = $('#dbuyer').value; draft.status = $('#dstat').value; draft.shipStatus = $('#dship').value;
    draft.shipAdj = +$('#dadj').value || 0; draft.note = $('#dnote').value;
}
// ---- 解析文字訂單 ----
// 支援兩種寫法（可以混在一起貼）：
//   1. 私訊格式：迷你照$30：雪團體、浪花團體、目黑3、道枝3
//   2. 購物車格式：🔹 立牌 目黒🖤 x 1 ($300/件)
const SAME_CHARS = { '黑': '黒', '邊': '辺', '邉': '辺', '澤': '沢', '舘': '館', '濱': '浜', '髙': '高', '﨑': '崎', '團': '団', '體': '体' };
const fz = s => norm(s).replace(/[️]/g, '').replace(/./g, c => SAME_CHARS[c] || c);
const stripEmo = s => String(s || '').replace(/[\p{Extended_Pictographic}️]/gu, '').trim();
function splitQty(tok) {
    const m = tok.match(/^(.*?)\s*(?:[x×X＊*]\s*)?(\d{1,2})\s*$/u);
    if (m && m[1].trim()) return { name: m[1].trim(), qty: +m[2] };
    return { name: tok.trim(), qty: 1 };
}
function parseOrderText(text, members, products) {
    const findP = name => {
        const n = fz(stripEmo(name).replace(/\s*(NT)?\$\s*\d+.*$/i, ''));
        return products.find(p => fz(p.name) === n) || products.find(p => n && (n.startsWith(fz(p.name)) || fz(p.name).startsWith(n)));
    };
    const findV = v => {
        const r = fz(v), rs = fz(stripEmo(v)), e = emo(v);
        return members.find(m => fz(m) === r) || members.find(m => rs && fz(stripEmo(m)) === rs)
            || (e && members.find(m => emo(m) === e)) || members.find(m => rs && rs.length >= 2 && (fz(m).includes(rs) || rs.includes(fz(stripEmo(m)))));
    };
    const out = [], miss = [];
    for (let line of text.split(/\r?\n/)) {
        line = line.replace(/^[\s\p{Extended_Pictographic}️・•\-–—*>]+/u, '').trim();
        if (!line || /^[-=_]{3,}|總金額|團名|買家名稱|注意|^【/.test(line)) continue;
        const colon = line.search(/[：:]/);
        if (colon > 0) {
            // 私訊格式
            const head = line.slice(0, colon).trim(), body = line.slice(colon + 1).trim();
            const pm = head.match(/^(.*?)\s*(?:NT)?\$\s*(\d+)/i) || head.match(/^(.*?)\s*(\d+)\s*元/);
            const pname = (pm ? pm[1] : head).trim(), price = pm ? +pm[2] : 0;
            const toks = (/[、,，/／;；]/.test(body) ? body.split(/[、,，/／;；]+/)
                : (findV(splitQty(body).name) || !/\s/.test(body)) ? [body] : body.split(/\s+/)).map(t => t.trim()).filter(Boolean);
            if (!pname) { miss.push(line); continue; }
            if (!toks.length) { out.push({ pname, price, variant: '', qty: 1 }); continue; }
            toks.forEach(t => {
                const { name, qty } = splitQty(t);
                if (/^\d+$/.test(t)) out.push({ pname, price, variant: '', qty: +t });
                else out.push({ pname, price, variant: findV(name) || name, qty });
            });
            continue;
        }
        // 購物車格式：品名 [款式] x 數量 ($價格/件)
        const m = line.match(/^(.*?)\s*[x×X＊*]\s*(\d+)\s*(?:[（(]\s*(?:NT)?\$?\s*(\d+)[^)）]*[)）])?\s*$/u);
        const full = (m ? m[1] : line.replace(/[（(].*$/, '')).trim();
        const qty = m ? +m[2] : 1, price = m && m[3] ? +m[3] : 0;
        if (!full) { miss.push(line); continue; }
        const p = [...products].sort((a, b) => fz(b.name).length - fz(a.name).length).find(x => fz(full).startsWith(fz(x.name)));
        if (p) {
            let i = 0, k = norm(p.name).length;
            while (i < full.length && k > 0) { if (!/\s/.test(full[i])) k--; i++; }
            const rest = full.slice(i).trim();
            out.push({ pname: p.name, price, variant: rest ? (findV(rest) || rest) : '', qty });
            continue;
        }
        const mem = members.find(mm => fz(full).endsWith(fz(mm)));
        if (mem) {
            let i = full.length, k = norm(mem).length;
            while (i > 0 && k > 0) { if (!/\s/.test(full[i - 1])) k--; i--; }
            out.push({ pname: full.slice(0, i).trim() || full, price, variant: mem, qty });
        } else if (full.includes(' ')) {
            const sp = full.lastIndexOf(' ');
            out.push({ pname: full.slice(0, sp).trim(), price, variant: full.slice(sp + 1).trim(), qty });
        } else out.push({ pname: full, price, variant: '', qty });
    }
    return { entries: out.map(e => ({ ...e, product: findP(e.pname) })), miss };
}
function parseCart(text) {
    const { g, products } = draftCtx();
    const optNames = products.flatMap(p => p.options || []);
    const { entries, miss } = parseOrderText(text, [...g.members, ...draft.newMembers, ...optNames], products);
    let n = 0;
    entries.forEach(e => {
        let p = e.product || products.find(x => fz(x.name) === fz(e.pname));
        if (!p) {
            p = { id: nid('P'), gid: draft.gid, name: e.pname, price: e.price, ship: 0, variants: !!e.variant };
            draft.newProducts.push(p); products.push(p);
        }
        let v = e.variant;
        // 分團體的商品：款式只能是它自己的選項，對不上就請手動選
        if (v && p.options && p.options.length && !p.options.includes(v)) { miss.push(e.pname + ' ' + v); return; }
        if (v && !p.variants) {
            if (draft.newProducts.includes(p)) p.variants = true; else v = '';
        }
        if (v && !(p.options && p.options.length) && !g.members.includes(v) && !draft.newMembers.includes(v)) draft.newMembers.push(v);
        const k = p.id + '|' + (p.variants ? v : '');
        draft.items[k] = (draft.items[k] || 0) + e.qty; n += e.qty;
    });
    const np = draft.newProducts.length, nm = draft.newMembers.length;
    draft.msg = (n ? `<p class="text-sm bg-emerald-50 text-emerald-800 rounded-lg px-3 py-2">已填入 ${n} 件，請對一下下面的數量${np ? `<br>會新增 ${np} 個商品：${esc(draft.newProducts.map(p => p.name).join('、'))}（國際運費預設 0）` : ''}${nm ? `<br>會新增款式：${esc(draft.newMembers.join('、'))}` : ''}</p>` : '')
        + (miss.length ? `<p class="text-sm bg-amber-50 text-amber-800 rounded-lg px-3 py-2">這幾行看不懂，請手動選：${esc(miss.join('／'))}</p>` : '')
        || '<p class="text-sm bg-amber-50 text-amber-800 rounded-lg px-3 py-2">沒有讀到商品</p>';
}
async function saveOrder() {
    keepFields();
    if (!draft.buyer.trim()) { toast('請填買家名稱'); return; }
    const d = draft;
    try {
        if (d.newProducts.length || d.newMembers.length) {
            const g = S.data.groups.find(x => x.id === d.gid);
            await call('saveGroup', { group: { ...g, members: [...g.members, ...d.newMembers] }, products: [...prodsOf(d.gid), ...d.newProducts] });
        }
        const items = Object.entries(d.items).filter(([, q]) => q > 0).map(([k, qty]) => { const i = k.indexOf('|'); return { pid: k.slice(0, i), variant: k.slice(i + 1), qty }; });
        await call('saveOrder', { order: { id: d.id, gid: d.gid, buyer: d.buyer.trim(), status: d.status, shipStatus: d.shipStatus, shipAdj: d.shipAdj, note: d.note }, items });
        closeOv(); toast('已儲存'); S.edit = null; await load();
    } catch (e) { }
}

/* ---------- 通路選單（可搜尋、可新增） ---------- */
// 選項來自已存過的下單單的通路；新增的通路存下單單後就會出現在選單裡
const chOptions = () => [...new Set(S.data.purchases.map(x => x.channel).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-Hant'));
function chRender() {
    const box = $('#pchlist'), q = $('#pch').value.trim(), all = chOptions();
    const rows = all.filter(c => !q || c.toLowerCase().includes(q.toLowerCase()))
        .map(c => `<button type="button" data-chpick="${esc(c)}" class="w-full text-left px-3 py-2 hover:bg-indigo-50 text-sm">${esc(c)}</button>`);
    if (q && !all.includes(q)) rows.unshift(`<button type="button" data-chpick="${esc(q)}" class="w-full text-left px-3 py-2 hover:bg-indigo-50 text-sm font-bold text-indigo-700">＋ 新增「${esc(q)}」</button>`);
    box.innerHTML = rows.join('') || '<div class="px-3 py-2 text-sm text-slate-500">輸入通路名稱</div>';
    box.classList.remove('hidden');
}
function chHide() { const box = $('#pchlist'); if (box) box.classList.add('hidden'); }
document.addEventListener('focusin', e => { if (e.target.id === 'pch') chRender(); });
document.addEventListener('focusout', e => { if (e.target.id === 'pch') setTimeout(chHide, 150); });
document.addEventListener('mousedown', e => {
    const b = e.target.closest('[data-chpick]');
    if (!b) return;
    e.preventDefault(); $('#pch').value = b.dataset.chpick; chHide();
});

/* ---------- 文字 ---------- */
function orderText(o) {
    const g = S.data.groups.find(x => x.id === o.gid), c = calc(o);
    return `${o.buyer}\n「${g.name}」的訂單明細：\n\n${groupLines(c.lines).map(gl => `${groupText(gl)}\n　（${gl.qty} 件 ${money(gl.amt)}）`).join('\n')}\n\n商品金額：${money(c.amt)}${o.status === '待匯款' ? '（待匯款）' : ''}\n二補運費：${money(c.ship)}${o.shipStatus ? '（' + o.shipStatus + '）' : '（預估）'}`;
}
async function copy(t) {
    try { await navigator.clipboard.writeText(t); toast('已複製'); }
    catch (e) {
        $('#dlg').innerHTML = `<h2 class="text-xl font-bold mb-2">請手動複製</h2><textarea rows="10" class="${INPUT} w-full" readonly>${esc(t)}</textarea><div class="text-right mt-2"><button data-act="oclose" class="${B_MAIN}">關閉</button></div>`;
        $('#ov').classList.remove('hidden'); $('#ov').classList.add('flex');
    }
}

/* ---------- 批次上架（賣貨品匯入檔） ---------- */
// 一位客人一個賣場：賣場名稱＝買家名（FB 名），跨團的訂單合併；價格＝所有二補金額加總
const SHOP_COLS = ['＊溫層', '＊賣場名稱', '賣場圖片(連結)', '賣場描述(文字)', '買家成交限制', '要求買家回饋資訊(一)', '要求買家回饋資訊(二)', '要求買家回饋資訊(三)', '要求買家回饋資訊(四)', '要求買家回饋資訊(五)', '＊固定運費', '滿額金額(一)', '滿額運費(一)', '滿額金額(二)', '滿額運費(二)', '滿額金額(三)', '滿額運費(三)', '其他描述'];
const PROD_COLS = ['＊賣場名稱', '＊商品名稱', '商品圖片(連結)', '＊商品描述(文字)', '＊規格', '＊數量', '＊價格', '優惠價', '＊商品狀態', '單次下單上限', '最低下單數量'];

function batchRows(gids) {
    const byName = new Map();
    S.data.groups.filter(g => gids.has(g.id)).forEach(g => {
        ordersOf(g.id).filter(o => o.status !== '已取消').forEach(o => {
            const name = (o.buyer || '').trim();
            const c = calc(o);
            const row = byName.get(name) || { shop: name, entries: [], fee: 0, groups: [] };
            const text = groupLines(c.lines).map(groupText).join('／');
            if (text) row.entries.push({ gname: g.name, text });
            row.fee += Math.round(c.ship);
            if (!row.groups.includes(g.name)) row.groups.push(g.name);
            byName.set(name, row);
        });
    });
    return [...byName.values()].map(r => {
        const item = r.entries.length > 1
            ? r.entries.map(e => `${e.gname}：${e.text}`).join('／')
            : (r.entries[0] ? r.entries[0].text : '');
        const problems = [];
        if (!r.shop) problems.push('沒有賣場名稱');
        if (r.shop.length > 20) problems.push('賣場名稱超過 20 字');
        if (!item) problems.push('沒有訂購商品');
        if (item.length > 60) problems.push('商品名稱超過 60 字');
        if (!(r.fee >= 1 && r.fee <= 20000)) problems.push('二補金額要在 1～20,000 之間');
        return { shop: r.shop, item, fee: r.fee, groups: r.groups, entries: r.entries, problems };
    });
}

function batchCurrent() {
    const gs = S.data.groups;
    if (!S.bgids) S.bgids = new Set(gs.filter(g => g.status === '已抵台').map(g => g.id));
    const rows = batchRows(S.bgids);
    return { gs, rows, ok: rows.filter(r => !r.problems.length) };
}

// 賣場連結存在這台裝置的瀏覽器裡（每個賣場一條）
function shopUrls() { try { return JSON.parse(localStorage.getItem('batchShopUrls') || '{}'); } catch (e) { return {}; } }
function setShopUrl(shop, url) {
    const m = shopUrls();
    if (url) m[shop] = url; else delete m[shop];
    try { localStorage.setItem('batchShopUrls', JSON.stringify(m)); } catch (e) { }
}
// 私訊內容：固定的提醒文字 + 本次寄送商品明細 + 賣場連結
function batchMsg(r) {
    const url = shopUrls()[r.shop] || '';
    const detail = r.entries.map(e => `【${e.gname}】\n${e.text.split('／').map(x => '・' + x).join('\n')}`).join('\n\n');
    return `您好，商品已抵台，麻煩您賣貨便下單~
下單前請確認賣場名稱(買家姓名)、商品名稱(訂購內容)是否無誤。

本次寄送商品：
${detail}

${url}
賣貨便運送風險須自行承擔，如有疑慮可用交貨便寄出，出貨會做完善的包裝固定避免商品損壞。
逾時未取貨重寄包裹會酌收手續費。`;
}

function batchView() {
    if (!S.data.groups.length) return `<div class="text-center bg-white border-2 border-dashed border-slate-200 rounded-2xl p-10 text-slate-500">還沒有任何團</div>`;
    const { gs, rows, ok } = batchCurrent();
    const chosen = ok.filter(r => S.bsel.has(r.shop));
    const total = chosen.reduce((s, r) => s + r.fee, 0);
    const allOn = ok.length > 0 && chosen.length === ok.length;
    const notArrived = gs.filter(g => S.bgids.has(g.id) && g.status !== '已抵台');
    return `<div class="space-y-4">
        <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div class="font-bold text-sm">批次上架</div>
            <p class="text-xs text-slate-500">勾選要上架的團（預設是已抵台的團），同一位客人跨團的訂單會合併成一個賣場：賣場名稱是 FB 名，商品名稱是訂購清單，價格是各團二補加總（數量 1、固定運費 0）。欄位順序和賣貨便範本相同，可以把資料貼到範本的「賣場匯入」與「單規格商品匯入」分頁。</p>
            <div class="flex flex-wrap gap-x-4 gap-y-2">${gs.map(g => `<label class="flex items-center gap-2 text-sm"><input type="checkbox" data-bgid="${esc(g.id)}" ${S.bgids.has(g.id) ? 'checked' : ''} class="w-5 h-5"> ${esc(g.name)}（${esc(g.status)}）</label>`).join('')}</div>
            ${notArrived.length ? `<div class="text-sm text-amber-700 bg-amber-50 rounded-lg px-3 py-2">有選到還沒到貨的團：${esc(notArrived.map(g => g.name).join('、'))}</div>` : ''}
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div class="flex flex-wrap justify-between items-center gap-2">
                <label class="flex items-center gap-2"><input type="checkbox" data-act="ballsel" class="w-5 h-5" ${allOn ? 'checked' : ''} ${ok.length ? '' : 'disabled'}> 全選（${ok.length} 個賣場可上架）</label>
                <div class="text-sm">已選 <b>${chosen.length}</b> 個賣場・二補合計 <b class="font-mono">${money(total)}</b></div>
            </div>
            ${rows.length ? rows.map(r => `<div class="p-3 rounded-xl border ${r.problems.length ? 'border-amber-300 bg-amber-50' : 'border-slate-200'} space-y-2">
                <label class="flex gap-3 items-start">
                    <input type="checkbox" data-bsel="${esc(r.shop)}" ${r.problems.length ? 'disabled' : ''} ${S.bsel.has(r.shop) ? 'checked' : ''} class="w-5 h-5 mt-1 shrink-0">
                    <div class="min-w-0 flex-1">
                        <div class="font-bold break-words">${esc(r.shop || '（沒有名字）')}　<span class="text-xs font-normal text-slate-500">${esc(r.groups.join('、'))}</span></div>
                        <div class="text-sm text-slate-600 break-words">${esc(r.item || '（沒有商品）')}</div>
                        ${r.problems.length ? `<div class="text-xs text-amber-700">${esc(r.problems.join('、'))}</div>` : ''}
                    </div>
                    <div class="font-mono font-bold whitespace-nowrap">${money(r.fee)}</div>
                </label>
                ${r.problems.length ? '' : `<div class="flex flex-wrap gap-2 pl-8">
                    <input data-shopurl="${esc(r.shop)}" value="${esc(shopUrls()[r.shop] || '')}" placeholder="貼上賣貨便賣場連結" class="${INPUT} flex-1 min-w-0 text-sm py-1.5">
                    <button data-act="bmsg" data-shop="${esc(r.shop)}" class="${B_GHOST} py-1.5 whitespace-nowrap">複製私訊</button>
                </div>`}
            </div>`).join('') : '<p class="text-sm text-slate-500">勾選的團還沒有訂單。</p>'}
            <div class="flex justify-end pt-2"><button data-act="bexport" class="${B_MAIN}" ${chosen.length ? '' : 'disabled'}>匯出批次上架檔（.xlsx）</button></div>
        </div>
    </div>`;
}

// 以賣貨便範本（templates/batch_template.xlsm）為底，清掉範例列後填入資料，版面與分頁都和範本相同
async function batchExport() {
    const { ok } = batchCurrent();
    const chosen = ok.filter(r => S.bsel.has(r.shop));
    if (!chosen.length) return;
    if (!window.XLSX) {
        await new Promise((res, rej) => {
            const s = document.createElement('script');
            s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
            s.onload = res; s.onerror = () => rej(new Error('Excel 套件載入失敗，請檢查網路後再試'));
            document.head.appendChild(s);
        });
    }
    const resp = await fetch('templates/batch_template.xlsm', { cache: 'no-store' });
    if (!resp.ok) throw new Error('找不到範本檔（templates/batch_template.xlsm）');
    const buf = await resp.arrayBuffer();
    // 賣貨便每個匯入檔最多 10 個賣場，超過就分成多個檔案
    const PER_FILE = 10;
    const parts = [];
    for (let i = 0; i < chosen.length; i += PER_FILE) parts.push(chosen.slice(i, i + PER_FILE));
    if (parts.length > 1 && !confirm(`共 ${chosen.length} 個賣場，會分成 ${parts.length} 個檔案（每檔最多 10 個賣場），要全部下載嗎？`)) return;
    const date = new Date().toISOString().slice(0, 10);
    parts.forEach((part, idx) => {
        const wb = XLSX.read(buf, { type: 'array' });
        fillSheet(wb.Sheets['賣場匯入'], 7, part.map(r => ['常溫', r.shop, '', '', '不限', '', '', '', '', '', 0, '', '', '', '', '', '', '']), 19);
        fillSheet(wb.Sheets['單規格商品匯入'], 7, part.map(r => [r.shop, r.item, '', r.groups.join('、'), '一組', 1, r.fee, '', '新品', '', '']), 13);
        fillSheet(wb.Sheets['雙規格商品匯入'], 7, [], 16);
        XLSX.writeFile(wb, `賣貨便_批次上架_${date}${parts.length > 1 ? '_' + (idx + 1) : ''}.xlsm`, { bookType: 'xlsm' });
    });
    toast(`已匯出 ${chosen.length} 個賣場（${parts.length} 個檔案）`);
}

// 清掉 startRow 以下的範例列，再從 startRow 寫入資料
function fillSheet(ws, startRow, rows, ncols) {
    Object.keys(ws).forEach(k => {
        if (k[0] === '!') return;
        const m = k.match(/^[A-Z]+(\d+)$/);
        if (m && +m[1] >= startRow) delete ws[k];
    });
    rows.forEach((row, i) => row.forEach((v, c) => {
        if (v === '' || v === undefined || v === null) return;
        const addr = XLSX.utils.encode_cell({ r: startRow - 1 + i, c });
        ws[addr] = typeof v === 'number' ? { t: 'n', v } : { t: 's', v: String(v) };
    }));
    const lastRow = Math.max(startRow - 1 + rows.length, 6);
    ws['!ref'] = `A1:${XLSX.utils.encode_col(ncols - 1)}${lastRow}`;
}

/* ---------- 團分頁拖曳排序 ---------- */
// 拖曳時只改順序資料再重畫分頁（不直接搬 DOM），避免畫面出現重複的分頁
// 滑鼠：按住拖動；手機：長按約 0.35 秒再拖動（短滑動仍是橫向捲動分頁列）
let tabDrag = null, suppressTabClick = false;
const tabBtn = e => e.target.closest('#tabs button[data-g]');
document.addEventListener('contextmenu', e => { if (tabDrag && tabDrag.started) e.preventDefault(); });
document.addEventListener('selectstart', e => { if (tabDrag && tabDrag.started) e.preventDefault(); });
document.addEventListener('pointerdown', e => {
    const b = tabBtn(e);
    if (!b || b.dataset.g.startsWith('__') || e.button > 0) return;
    tabDrag = { id: b.dataset.g, x: e.clientX, type: e.pointerType, started: false, timer: null };
    if (e.pointerType === 'touch') tabDrag.timer = setTimeout(startTabDrag, 350);
});
function markDragging() {
    if (!tabDrag) return;
    const el = $('#tabs').querySelector(`button[data-g="${CSS.escape(tabDrag.id)}"]`);
    if (el) el.classList.add('opacity-60', 'ring-2', 'ring-amber-300');
}
function startTabDrag() {
    if (!tabDrag || tabDrag.started) return;
    tabDrag.started = true;
    try { window.getSelection().removeAllRanges(); } catch (err) { }
    markDragging();
}
document.addEventListener('pointermove', e => {
    if (!tabDrag) return;
    if (!tabDrag.started) {
        if (tabDrag.type === 'touch') { if (Math.abs(e.clientX - tabDrag.x) > 8) { clearTimeout(tabDrag.timer); tabDrag = null; } return; }
        if (Math.abs(e.clientX - tabDrag.x) < 6) return;
        startTabDrag();
    }
    // 依滑鼠位置算出新順序（只在 S.data.groups 內調整，不動 DOM）
    const tabEls = [...$('#tabs').querySelectorAll('button[data-g]:not([data-g^="__"])')].filter(x => x.dataset.g !== tabDrag.id);
    let idx = tabEls.findIndex(x => { const r = x.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; });
    if (idx < 0) idx = tabEls.length;
    const ids = tabEls.map(x => x.dataset.g);
    ids.splice(idx, 0, tabDrag.id);
    const gs = S.data.groups;
    const cur = gs.map(g => g.id);
    // 已結團（不顯示在分頁）的團保留在原位置之後
    const visibleCur = cur.filter(id => ids.includes(id));
    if (ids.join() === visibleCur.join()) return;
    const hidden = gs.filter(g => !ids.includes(g.id));
    const byId = Object.fromEntries(gs.map(g => [g.id, g]));
    S.data.groups = [...ids.map(id => byId[id]), ...hidden];
    render();
    markDragging();
});
async function endTabDrag() {
    if (!tabDrag) return;
    clearTimeout(tabDrag.timer);
    const was = tabDrag; tabDrag = null;
    if (!was.started) return;
    suppressTabClick = true; setTimeout(() => { suppressTabClick = false; }, 400);
    await saveGroupOrder();
}
document.addEventListener('pointerup', endTabDrag);
document.addEventListener('pointercancel', endTabDrag);
document.addEventListener('click', e => {
    if (suppressTabClick && e.target.closest('#tabs')) { e.stopPropagation(); e.stopImmediatePropagation(); e.preventDefault(); }
}, true);
// S.data.groups 已是新順序：重新編號，只存有變動的團
async function saveGroupOrder() {
    const changed = S.data.groups.map((g, i) => ({ g, sort: i + 1 })).filter(x => Number(x.g.sort) !== x.sort);
    if (!changed.length) return;
    try {
        for (const x of changed) await call('saveGroup', { group: { ...x.g, sort: x.sort }, products: prodsOf(x.g.id) });
        toast('已更新團的順序');
    } catch (e) { }
    await load();
}

/* ---------- 事件 ---------- */
async function quickSaveGroup(patch) {
    const g = G();
    Object.assign(g, patch);
    render();
    try { await call('saveGroup', { group: g }); S.edit = null; await load(); } catch (e) { await load(); }
}

document.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) { if (e.target.id === 'ov') closeOv(); return; }
    const d = b.dataset;
    if (d.g) { S.gid = d.g; S.view = 'orders'; S.sel.clear(); S.edit = null; S.pdraft = null; render(); return; }
    if (d.view) { S.view = d.view; render(); return; }
    if (d.edit) { openOrder(d.edit); return; }
    if (d.pedit) { openPerson(d.pedit); return; }
    if (d.copytext) { copy(d.copytext); return; }
    if (d.copy) { copy(orderText(S.data.orders.find(o => o.id === d.copy))); return; }
    if (d.inc || d.dec) { keepFields(); const k = d.inc || d.dec; draft.items[k] = Math.max(0, (draft.items[k] || 0) + (d.inc ? 1 : -1)); drawOrder(); return; }
    if (d.preset) { S.edit.members = PRESETS[d.preset].split(','); render(); return; }
    if (d.pdel !== undefined) { S.edit.products.splice(+d.pdel, 1); render(); return; }
    if (d.pmove !== undefined) { const i = +d.pmove; if (i > 0) { const a = S.edit.products; [a[i - 1], a[i]] = [a[i], a[i - 1]]; render(); } return; }
    const a = d.act;
    if (a === 'newgroup') {
        $('#dlg').innerHTML = `<h2 class="text-xl font-bold mb-3">開新團</h2>
        <label class="block mb-3"><span class="text-sm font-bold">團名</span><input id="ngname" class="${INPUT} w-full" placeholder="例：雪蛋巡二販"></label>
        <label class="block mb-3"><span class="text-sm font-bold">成員 / 款式</span><select id="ngmem" class="${INPUT} w-full"><option value="">之後再設定</option>${Object.keys(PRESETS).map(k => `<option>${esc(k)}</option>`).join('')}</select></label>
        <div class="flex justify-end gap-2"><button data-act="oclose" class="${B_GHOST}">取消</button><button data-act="ngsave" class="${B_MAIN}">建立</button></div>`;
        $('#ov').classList.remove('hidden'); $('#ov').classList.add('flex'); setTimeout(() => $('#ngname').focus(), 50);
    }
    if (a === 'ngsave') {
        const name = $('#ngname').value.trim(); if (!name) { toast('請填團名'); return; }
        const pm = $('#ngmem').value;
        try {
            const r = await call('saveGroup', { group: { name, status: '開團中', open: false, members: pm ? PRESETS[pm].split(',') : [], eta: '', shipNote: '' }, products: [] });
            closeOv(); S.gid = r.id; S.view = 'setup'; S.edit = null; await load(); toast('已建立，接著加入商品');
        } catch (e) { }
    }
    if (a === 'neworder') openOrder(null);
    if (a === 'parse') { keepFields(); parseCart($('#dpaste').value); drawOrder(); }
    if (a === 'osave') saveOrder();
    if (a === 'oclose') closeOv();
    if (a === 'odel') {
        keepFields();
        if (!draft.confirm) { draft.confirm = true; drawOrder(); return; }
        try { await call('deleteOrder', { id: draft.id }); closeOv(); toast('已刪除'); await load(); } catch (e) { }
    }
    if (a === 'bulk') {
        const ids = ordersOf(S.gid).filter(o => S.sel.has(o.id)).map(o => o.id);
        if (!ids.length) return;
        try { await call('setStatus', { ids, status: $('#bulkStatus').value }); S.sel.clear(); toast(`已更新 ${ids.length} 筆`); await load(); } catch (e) { }
    }
    if (a === 'bulkship') {
        const ids = ordersOf(S.gid).filter(o => S.sel.has(o.id)).map(o => o.id);
        if (!ids.length) return;
        try { await call('setShipStatus', { ids, shipStatus: $('#bulkShip').value }); S.sel.clear(); toast(`已更新 ${ids.length} 筆`); await load(); } catch (e) { }
    }
    if (a === 'addprod') { S.edit.products.push({ id: nid('P'), name: '', price: 0, ship: 0, variants: false }); render(); }
    if (a === 'bulkp') {
        let n = 0;
        for (const l of $('#bulkp').value.split(/\r?\n/)) {
            const m = l.trim().match(/^(.+?)(\*?)\s+\$?(\d+)(?:\s+\$?(\d+))?$/);
            if (m) { S.edit.products.push({ id: nid('P'), name: m[1].trim(), price: +m[3], ship: +(m[4] || 0), variants: !!m[2] }); n++; }
        }
        if (!n) { toast('沒有讀到商品，格式：品名 定價 運費'); return; }
        render(); toast(`已加入 ${n} 個，記得按「儲存設定」`);
    }
    if (a === 'resetgroup') { S.edit = null; render(); }
    if (a === 'newperson') openPerson(null);
    if (a === 'psave') {
        const c = { id: d.id || undefined };
        ['name', 'fcExpiry', 'disc', 'store', 'phone', 'note'].forEach(k => c[k] = $('#pf_' + k).value.trim());
        if (!c.name) { toast('請填客人名稱'); return; }
        try { const r = await call('saveCustomer', { customer: c }); S.data.customers = r.customers; closeOv(); render(); toast('已儲存'); $('#syncText').textContent = '已同步'; } catch (e) { }
    }
    if (a === 'pdel') {
        if (!S.pdel) { S.pdel = true; b.textContent = '確定刪除？'; return; }
        try { const r = await call('deleteCustomer', { id: d.id }); S.data.customers = r.customers; closeOv(); render(); toast('已刪除'); $('#syncText').textContent = '已同步'; } catch (e) { }
    }
    if (a === 'savenotice') {
        try { const r = await call('saveNotice', { open: $('#nOpen').value, pending: $('#nPending').value }); S.data.notice = r.notice; toast('已儲存，前台會顯示新公告'); load(); } catch (e) { }
    }
    if (a === 'savegroup') {
        const e2 = S.edit;
        if (!e2.name.trim()) { toast('請填團名'); return; }
        try { await call('saveGroup', { group: e2, products: e2.products.filter(p => p.name.trim()) }); S.edit = null; toast('已儲存'); await load(); } catch (e) { }
    }
    if (a === 'delgroup') {
        if (!S.edit.confirmDel) { S.edit.confirmDel = true; render(); return; }
        try { await call('deleteGroup', { id: S.gid }); S.gid = null; S.edit = null; toast('已刪除'); await load(); } catch (e) { }
    }
    if (a === 'savepurchase') {
        const d = pReadForm();
        const purchase = {
            id: d.id, gid: S.gid, channel: (d.channel || '').trim(), date: d.date || '',
            total: +d.total || 0, shipJp: +d.shipJp || 0, note: (d.note || '').trim(),
            items: d.items.map(it => ({ pid: it.pid, variant: it.variant || '', qty: +it.qty })),
        };
        if (d.shot) purchase.shot = d.shot;
        try {
            const r = await call('savePurchase', { purchase });
            S.data.purchases = r.purchases;
            S.pdraft = { channel: purchase.channel, date: purchase.date, items: [] };
            toast(d.id ? '已修改' : '已新增下單單'); render();
        } catch (e) { }
        return;
    }
    if (a === 'whsave') {
        const v = k => $('#wh_' + k).value.trim();
        const warehouse = { id: S.whdraft && S.whdraft.id, name: v('name'), zip: v('zip'), address: v('address'), phone: v('phone'), note: v('note'), website: v('website') };
        if (!warehouse.name) { toast('請填倉庫名稱'); return; }
        try { const r = await call('saveWarehouse', { warehouse }); S.data.warehouses = r.warehouses; S.whdraft = null; closeOv(); toast('已儲存'); render(); } catch (e) { }
        return;
    }
    if (a === 'impnew') { openImpModal(); return; }
    if (a === 'impcancel') { closeOv(); return; }
    if (a === 'impsave') {
        const date = $('#imp_date').value, name = $('#imp_name').value.trim();
        if (!date) { toast('請選寄出日期'); return; }
        if (!name) { toast('請填寄件名義'); return; }
        const groups = [...document.querySelectorAll('[data-impg]:checked')].map(x => x.dataset.impg);
        try {
            const r = await call('saveImport', { imp: { date, warehouseId: $('#imp_wh').value, name, groups, note: $('#imp_note').value.trim() } });
            S.data.imports = r.imports; closeOv(); toast('已記錄'); render();
        } catch (e) { }
        return;
    }
    if (a === 'impdel') {
        if (!confirm('刪除這筆紀錄？')) return;
        try { const r = await call('deleteImport', { id: d.id }); S.data.imports = r.imports; toast('已刪除'); render(); } catch (e) { }
        return;
    }
    if (a === 'whnew') { S.whdraft = null; openWhModal(); return; }
    if (a === 'whedit') { const w = S.data.warehouses.find(x => x.id === d.id); if (w) { S.whdraft = { ...w }; openWhModal(); } return; }
    if (a === 'whcancel') { S.whdraft = null; closeOv(); return; }
    if (a === 'whdel') {
        const gs = S.data.groups.filter(g => g.warehouseId === d.id).length;
        if (!confirm(`刪除這個倉庫？${gs ? `（有 ${gs} 個團正在用，會改成未設定）` : ''}`)) return;
        try {
            const r = await call('deleteWarehouse', { id: d.id });
            S.data.warehouses = r.warehouses; S.data.groups.forEach(g => { if (g.warehouseId === d.id) g.warehouseId = ''; });
            toast('已刪除'); render();
        } catch (e) { }
        return;
    }
    if (a === 'paddline') { const d = pReadForm(); d.items.push({ pid: '', variant: '', qty: 1 }); render(); return; }
    if (a === 'pdelitem') { const d = pReadForm(); d.items.splice(+b.dataset.i, 1); render(); return; }
    if (a === 'viewshot') {
        try {
            const r = await call('purchaseImage', { id: d.id });
            const wrap = document.createElement('div');
            wrap.className = 'fixed inset-0 bg-slate-900/80 flex items-center justify-center p-3 z-30';
            wrap.innerHTML = `<img src="${r.data}" alt="訂單截圖" class="max-h-full max-w-full rounded-lg bg-white">`;
            wrap.addEventListener('click', () => wrap.remove());
            document.body.appendChild(wrap);
        } catch (e) { }
        return;
    }
    if (a === 'editpurchase') {
        const x = S.data.purchases.find(p => p.id === d.id); if (!x) return;
        S.pdraft = { id: x.id, channel: x.channel, date: x.date, total: x.total, shipJp: x.shipJp, note: x.note, hasShot: x.hasShot, shot: null,
            items: x.items.map(i => ({ pid: i.pid, variant: i.variant, qty: i.qty })) };
        render(); window.scrollTo({ top: 0, behavior: 'smooth' }); return;
    }
    if (a === 'cancelpurchase') { S.pdraft = null; render(); return; }
    if (a === 'delpurchase') {
        if (!confirm('刪除這張下單單？（截圖也會一起刪除）')) return;
        try { const r = await call('deletePurchase', { id: d.id }); S.data.purchases = r.purchases; if (S.pdraft && S.pdraft.id === d.id) S.pdraft = null; toast('已刪除'); render(); } catch (e) { }
        return;
    }
    if (a === 'bmsg') {
        const { rows } = batchCurrent();
        const r = rows.find(x => x.shop === d.shop);
        if (!r) return;
        if (!shopUrls()[r.shop]) { toast('請先貼上這個賣場的連結'); return; }
        copy(batchMsg(r));
        return;
    }
    if (a === 'bexport') {
        try { await batchExport(); } catch (x) { toast(x.message); }
        return;
    }
    if (a === 'copytally') {
        const g = G();
        copy(`${g.name} 叫貨清單\n` + tally(g).map(([, r]) => { const ks = Object.keys(r.v); return `${r.name} ×${r.n}` + (ks.length ? `（${ks.map(k => k + r.v[k]).join('、')}）` : ''); }).join('\n'));
    }
    if (a === 'copyall') {
        copy('買家\t狀態\t購買商品\t商品金額\t二補\t備註\n' + ordersOf(S.gid).filter(o => o.status !== '已取消').map(o => { const c = calc(o); return [o.buyer, o.status, groupLines(c.lines).map(groupText).join('／'), c.amt, c.ship, o.note].join('\t'); }).join('\n'));
    }
});

document.addEventListener('change', async e => {
    const t = e.target, d = t.dataset;
    if (d.pd === 'pid') {
        // 換商品：款式選項跟著變，先存下目前填的內容
        const dd = pReadForm(); const it = dd.items[+d.i]; if (it) { it.pid = t.value; it.variant = ''; }
        render(); return;
    }
    if (t.id === 'pshot' && t.files && t.files[0]) {
        try {
            const dd = pReadForm(); dd.shot = await shrinkImage(t.files[0]); S.pdraft = dd; render();
        } catch (x) { toast(x.message); }
        return;
    }
    if (d.ost) {
        try { await call('setStatus', { id: d.ost, status: t.value }); await load(); toast('已更新'); } catch (x) { }
        return;
    }
    if (d.sst !== undefined) {
        try { await call('setShipStatus', { id: d.sst, shipStatus: t.value }); await load(); toast('已更新'); } catch (x) { }
        return;
    }
    if (d.bgid !== undefined) { t.checked ? S.bgids.add(d.bgid) : S.bgids.delete(d.bgid); S.bsel.clear(); render(); return; }
    if (d.shopurl !== undefined) { setShopUrl(d.shopurl, t.value.trim()); return; }
    if (d.bsel !== undefined) { t.checked ? S.bsel.add(d.bsel) : S.bsel.delete(d.bsel); render(); return; }
    if (d.act === 'ballsel') { batchCurrent().ok.forEach(r => t.checked ? S.bsel.add(r.shop) : S.bsel.delete(r.shop)); render(); return; }
    if (d.sel) { t.checked ? S.sel.add(d.sel) : S.sel.delete(d.sel); render(); return; }
    if (d.act === 'selall') { const list = ordersOf(S.gid).filter(matchFilter); list.forEach(o => t.checked ? S.sel.add(o.id) : S.sel.delete(o.id)); render(); return; }
    if (d.act === 'filter') { S.filter = t.value.replace('（不含已取消）', ''); S.sel.clear(); render(); return; }
    if (d.act === 'skippending') { S.skipPending = t.checked; render(); return; }
    if (d.act === 'closedpick') { if (t.value) { S.gid = t.value; S.view = 'orders'; S.edit = null; render(); } return; }
    if (d.qs) { quickSaveGroup({ [d.qs]: d.qs === 'open' ? t.checked : t.value }); return; }
    if (d.ef) {
        S.edit[d.ef] = d.ef === 'open' ? t.checked : d.ef === 'members' ? t.value.split(/[,，、\n]/).map(s => s.trim()).filter(Boolean) : t.value;
        return;
    }
    if (d.pf) {
        const p = S.edit.products[+d.i];
        if (d.pf === 'options') { p.options = t.value.split(/[,，、\n]/).map(s => s.trim()).filter(Boolean); p.variants = p.variants || p.options.length > 0; return; }
        p[d.pf] = d.pf === 'variants' ? t.checked : d.pf === 'name' ? t.value : (+t.value || 0);
    }
});
document.addEventListener('input', e => {
    if (e.target.id === 'pch') { chRender(); return; }
    if (e.target.id === 'psearch') {
        S.pq = e.target.value; const pos = e.target.selectionStart; render();
        const i = $('#psearch'); i.focus(); i.setSelectionRange(pos, pos);
        return;
    }
    if (e.target.id === 'csearch') {
        S.cust = e.target.value; const pos = e.target.selectionStart; render();
        const i = $('#csearch'); i.focus(); i.setSelectionRange(pos, pos);
    }
});

$('#reloadBtn').addEventListener('click', () => { S.edit = null; load(); });
async function doLogin(e) {
    if (e) e.preventDefault();
    const btn = $('#loginBtn'), pwd = $('#pwd').value;
    if (!pwd || btn.disabled) return;
    btn.disabled = true; btn.textContent = '登入中…';
    $('#loginErr').classList.add('hidden');
    try {
        await api('adminLogin', { password: pwd });
        S.pwd = pwd;
        try { sessionStorage.setItem('adminPwd', pwd); } catch (x) { }
        btn.textContent = '載入中…';
        await load();
    } catch (x) {
        $('#loginErr').textContent = '❌ ' + x.message; $('#loginErr').classList.remove('hidden');
        btn.disabled = false; btn.textContent = '登入';
        $('#pwd').select();
    }
}
$('#loginForm').addEventListener('submit', doLogin);
// 輸入密碼後按 Enter 直接登入
$('#pwd').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) doLogin(e); });

// 同一個分頁重新整理時不用再輸入密碼（關掉分頁就要重新登入）
try {
    const saved = sessionStorage.getItem('adminPwd');
    if (saved) { S.pwd = saved; load(); }
} catch (x) { }
if (!apiReady()) { $('#loginErr').textContent = '⚠️ 還沒設定後端網址：請編輯 api.js 的 API_URL'; $('#loginErr').classList.remove('hidden'); }
})();
