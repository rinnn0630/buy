// 團主後台：開團、商品、訂單、叫貨統計（資料都存在 Google 試算表的「系統_」分頁）
(() => {
const PRESETS = {
    'Snow Man': '岩本💛,深澤💜,ラウ🤍,渡辺💙,向井🧡,阿部💚,目黒🖤,宮舘❤️,佐久間🩷',
    '浪花（顏色）': '❤️,🧡,🩷,💜,💛,💙,💚'
};
const S = {
    pwd: '', data: null, gid: null, view: 'orders', filter: '全部', skipPending: false,
    sel: new Set(), cust: '', edit: null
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
const GST = () => S.data.groupStatuses;

/* ---------- 連線 ---------- */
async function call(action, data) {
    $('#syncText').textContent = '儲存中…';
    try {
        const r = await api(action, { ...data, password: S.pwd });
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
const lineTxt = l => l.name + (l.variant ? ' ' + l.variant : '') + (l.qty > 1 ? '×' + l.qty : '');
const pill = s => `<span class="px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${STATUS_CLS[s] || 'bg-slate-100'}">${esc(s)}</span>`;

/* ---------- 畫面 ---------- */
function render() {
    const gs = S.data.groups;
    if (S.gid !== '__cust' && !G()) S.gid = gs.length ? (gs.find(g => g.status !== '已結團') || gs[0]).id : null;
    const tab = (id, label, sub) => `<button data-g="${esc(id)}" class="shrink-0 px-4 py-2.5 rounded-t-xl text-sm font-bold ${id === S.gid ? 'bg-slate-50 text-slate-800' : 'bg-slate-700 text-slate-200 hover:bg-slate-600'}">${label}${sub ? `<span class="ml-1.5 text-xs font-normal opacity-70">${sub}</span>` : ''}</button>`;
    $('#tabs').innerHTML = gs.filter(g => g.status !== '已結團' || g.id === S.gid).map(g => tab(g.id, esc(g.name), esc(g.status) + (g.open ? '・收單中' : ''))).join('')
        + `<button data-act="newgroup" class="shrink-0 px-4 py-2.5 rounded-t-xl text-sm font-bold border-2 border-dashed border-slate-500 border-b-0 text-slate-200">＋ 開新團</button>`
        + tab('__cust', '👥 客人總覽')
        + (gs.some(g => g.status === '已結團') ? `<select data-act="closedpick" class="shrink-0 ml-1 my-1 text-sm bg-slate-700 text-slate-200 rounded-lg px-2" aria-label="已結團"><option value="">已結團…</option>${gs.filter(g => g.status === '已結團').map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')}</select>` : '');
    $('#reloadBtn').classList.remove('hidden');
    const app = $('#app');
    if (S.gid === '__cust') { app.innerHTML = custView(); return; }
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
        <h2 class="text-2xl sm:text-3xl font-bold text-slate-800">${esc(g.name)}</h2>
        <select data-qs="status" class="${INPUT} text-sm py-1.5" aria-label="團的狀態">${GST().map(s => `<option ${s === g.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <label class="flex items-center gap-2 text-sm font-bold ${g.open ? 'text-teal-700' : 'text-slate-500'}"><input type="checkbox" data-qs="open" ${g.open ? 'checked' : ''} class="w-5 h-5 accent-teal-600"> 前台開放下單</label>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        ${[[os.length, '筆訂單'], [money(A), '商品金額'], [money(SH), '二補運費'], [cnt('待確認') + ' / ' + cnt('待匯款'), '待確認 / 待匯款']].map(([v, l]) => `<div class="bg-white rounded-xl border border-slate-100 p-3"><div class="text-xl font-bold text-slate-800 whitespace-nowrap">${v}</div><div class="text-xs text-slate-500">${l}</div></div>`).join('')}
    </div>
    <div class="flex gap-1 border-b-2 border-slate-200 mb-4 overflow-x-auto">
        ${[['orders', '訂單'], ['tally', '叫貨統計'], ['setup', '團與商品設定']].map(([k, t]) => `<button data-view="${k}" class="shrink-0 px-4 py-2.5 font-bold text-sm -mb-0.5 border-b-[3px] ${S.view === k ? 'text-indigo-600 border-indigo-600' : 'text-slate-500 border-transparent'}">${t}</button>`).join('')}
    </div>
    ${S.view === 'orders' ? ordersView(g) : S.view === 'tally' ? tallyView(g) : setupView(g)}`;
}

function ordersView(g) {
    const all = ordersOf(g.id);
    const list = all.filter(o => S.filter === '全部' ? o.status !== '已取消' : o.status === S.filter);
    const selN = list.filter(o => S.sel.has(o.id)).length;
    return `
    <div class="flex flex-wrap gap-2 items-center mb-3">
        <button data-act="neworder" class="${B_MAIN}">＋ 手動新增訂單</button>
        <select data-act="filter" class="${INPUT} text-sm" aria-label="篩選狀態">${['全部', ...OST()].map(s => `<option ${s === S.filter ? 'selected' : ''}>${s}${s === '全部' ? '（不含已取消）' : ''}</option>`).join('')}</select>
        <button data-act="copyall" class="${B_GHOST}">複製訂單表</button>
    </div>
    ${list.length ? `
    <div class="flex flex-wrap gap-2 items-center mb-3 text-sm bg-slate-100 rounded-xl px-3 py-2">
        <label class="flex items-center gap-2"><input type="checkbox" data-act="selall" class="w-5 h-5" ${selN && selN === list.length ? 'checked' : ''}> 全選</label>
        <span class="text-slate-500">已選 ${selN} 筆，改成</span>
        <select id="bulkStatus" class="${INPUT} text-sm py-1" aria-label="批次狀態">${OST().map(s => `<option>${s}</option>`).join('')}</select>
        <button data-act="bulk" class="${B_GHOST} py-1" ${selN ? '' : 'disabled'}>套用</button>
    </div>
    <div class="space-y-2.5">${list.map(o => {
        const c = calc(o);
        return `<article class="bg-white rounded-xl border ${S.sel.has(o.id) ? 'border-indigo-300' : 'border-slate-100'} p-3.5 flex gap-3">
            <input type="checkbox" data-sel="${esc(o.id)}" ${S.sel.has(o.id) ? 'checked' : ''} class="w-5 h-5 mt-1 shrink-0" aria-label="選取">
            <div class="flex-1 min-w-0">
                <div class="flex flex-wrap items-center gap-2 justify-between">
                    <h3 class="font-bold text-slate-800 text-base flex items-center gap-2 flex-wrap">${esc(o.buyer)} ${pill(o.status)}</h3>
                    <div class="text-right"><span class="font-bold font-mono">${money(c.amt)}</span> <span class="text-xs text-slate-500 whitespace-nowrap">二補 ${money(c.ship)}</span></div>
                </div>
                <p class="text-sm text-slate-600 mt-1">${esc(c.lines.map(lineTxt).join('、') || '（沒有商品）')}</p>
                ${o.note ? `<p class="text-xs text-slate-500 mt-1">備註：${esc(o.note)}</p>` : ''}
                <div class="flex flex-wrap gap-2 mt-2">
                    <select data-ost="${esc(o.id)}" class="${INPUT} text-sm py-1" aria-label="訂單狀態">${OST().map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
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
            ${f('運回時間', `<input data-ef="eta" value="${esc(e.eta)}" placeholder="例：2月上" class="${INPUT} w-full">`)}
            ${f('狀態', `<select data-ef="status" class="${INPUT} w-full">${GST().map(s => `<option ${s === e.status ? 'selected' : ''}>${s}</option>`).join('')}</select>`)}
            <label class="flex items-center gap-2 text-sm font-bold sm:mt-7"><input type="checkbox" data-ef="open" ${e.open ? 'checked' : ''} class="w-5 h-5 accent-teal-600"> 前台開放下單</label>
        </div>
        ${f('二補說明（前台顯示）', `<input data-ef="shipNote" value="${esc(e.shipNote)}" placeholder="例：日本國內 第1~3樣 $15/1" class="${INPUT} w-full">`)}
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

function custView() {
    const m = {};
    S.data.orders.filter(o => o.status !== '已取消').forEach(o => {
        const g = S.data.groups.find(x => x.id === o.gid); if (!g) return;
        const k = norm(o.buyer);
        (m[k] = m[k] || { name: o.buyer, list: [] }).list.push({ o, g, c: calc(o) });
    });
    const rows = Object.values(m).filter(r => !S.cust || norm(r.name).includes(norm(S.cust))).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
    return `<h2 class="text-2xl font-bold mb-3">客人總覽</h2>
    <input id="csearch" value="${esc(S.cust)}" placeholder="搜尋客人名稱" class="${INPUT} w-full sm:w-72 mb-4" aria-label="搜尋客人">
    ${rows.length ? `<div class="space-y-2.5">${rows.map(r => {
        const due = r.list.filter(x => x.o.status === '待匯款').reduce((s, x) => s + x.c.amt, 0);
        return `<article class="bg-white rounded-xl border border-slate-100 p-3.5">
            <div class="flex justify-between gap-2 flex-wrap"><h3 class="font-bold">${esc(r.name)}</h3>${due ? `<span class="text-rose-600 font-bold text-sm">待匯款 ${money(due)}</span>` : '<span class="text-xs text-slate-400">無待匯款</span>'}</div>
            <ul class="text-sm text-slate-600 mt-1 space-y-1">${r.list.map(x => `<li><b>${esc(x.g.name)}</b> ${pill(x.o.status)} ${esc(x.c.lines.map(lineTxt).join('、'))} <span class="font-mono whitespace-nowrap">${money(x.c.amt)}</span></li>`).join('')}</ul>
        </article>`;
    }).join('')}</div>` : `<p class="text-slate-400">沒有找到客人</p>`}`;
}

/* ---------- 訂單編輯 ---------- */
function openOrder(id) {
    const o = id ? S.data.orders.find(x => x.id === id) : { gid: S.gid, buyer: '', status: '待匯款', shipAdj: 0, note: '' };
    const items = {};
    if (id) itemsOf(id).forEach(i => { const k = i.pid + '|' + i.variant; items[k] = (items[k] || 0) + i.qty; });
    draft = { id, gid: o.gid, buyer: o.buyer, status: o.status, shipAdj: o.shipAdj || 0, note: o.note || '', items, newProducts: [], msg: '', confirm: false };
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
    <div class="mb-3 space-y-2"><span class="text-sm font-bold">貼上購物車明細（選填）</span>
        <textarea id="dpaste" rows="3" class="${INPUT} w-full" placeholder="🔹 立牌 目黒🖤 x 1 ($300/件)&#10;🔹 場刊 x 1 ($620/件)"></textarea>
        <button data-act="parse" class="${B_GHOST} py-1">解析並填入數量</button>${draft.msg}</div>
    <div class="space-y-2">${products.map(p => {
        const vs = p.variants ? g.members : [''];
        const extra = Object.keys(draft.items).filter(k => k.startsWith(p.id + '|')).map(k => k.slice(p.id.length + 1)).filter(v => !vs.includes(v));
        return `<div class="bg-slate-50 rounded-xl p-2.5"><div class="flex justify-between text-sm font-bold mb-1.5"><span>${esc(p.name)}</span><span class="text-slate-500 font-mono">$${p.price}</span></div>
        <div class="flex flex-wrap gap-1.5">${[...vs, ...extra].map(v => {
            const k = p.id + '|' + v, q = draft.items[k] || 0;
            return `<div class="stp flex items-center rounded-lg border ${q ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 bg-white'}">${v ? `<span class="pl-2 text-sm whitespace-nowrap">${esc(v)}</span>` : ''}<button data-dec="${esc(k)}" aria-label="減少">−</button><b class="min-w-5 text-center">${q}</b><button data-inc="${esc(k)}" aria-label="增加">＋</button></div>`;
        }).join('')}</div></div>`;
    }).join('') || '<p class="text-sm text-slate-400">這個團還沒有商品，貼上明細會自動建立。</p>'}</div>
    <div class="grid grid-cols-2 gap-3 mt-3">
        <label><span class="text-sm font-bold">狀態</span><select id="dstat" class="${INPUT} w-full">${OST().map(s => `<option ${s === draft.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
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
    draft.buyer = $('#dbuyer').value; draft.status = $('#dstat').value;
    draft.shipAdj = +$('#dadj').value || 0; draft.note = $('#dnote').value;
}
function locate(str, pre) {
    let i = 0, j = 0; const P = pre.replace(/\s/g, '');
    while (i < str.length && j < P.length) {
        if (/\s/.test(str[i])) { i++; continue; }
        if (str[i].toLowerCase() === P[j].toLowerCase()) { i++; j++; } else break;
    }
    return i;
}
function parseCart(text) {
    const { g, products } = draftCtx();
    const miss = []; let n = 0;
    const sorted = () => [...products, ...draft.newProducts.filter(p => !products.includes(p))].sort((a, b) => norm(b.name).length - norm(a.name).length);
    const findV = rest => {
        const r = norm(rest), e = emo(rest);
        return g.members.find(m => norm(m) === r) || g.members.find(m => r && (norm(m).includes(r) || r.includes(norm(m)))) || (e && g.members.find(m => emo(m) === e));
    };
    for (let line of text.split(/\r?\n/)) {
        line = line.replace(/^[\s\p{Extended_Pictographic}\u{FE0F}・•\-–—*]+/u, '').trim();
        if (!line || /^[-=]{3,}|總金額|團名|買家名稱|注意|【/.test(line)) continue;
        const m = line.match(/^(.*?)\s*[x×X＊*]\s*(\d+)\s*(?:[（(]\s*\$?\s*(\d+)[^)）]*[)）])?\s*$/u);
        const name = (m ? m[1] : line.replace(/[（(].*$/, '')).trim();
        const q = m ? +m[2] : 1, price = m && m[3] ? +m[3] : 0;
        let p = sorted().find(x => norm(name).startsWith(norm(x.name)));
        let v = '';
        if (p) {
            const rest = name.slice(locate(name, p.name)).trim();
            if (p.variants && rest) v = findV(rest) || rest;
            else if (!p.variants && rest) p = null;
        }
        if (!p) {
            const mem = g.members.find(mm => norm(name).endsWith(norm(mm))) || g.members.find(mm => emo(mm) && emo(name) === emo(mm));
            let pname = name;
            if (mem) {
                v = mem;
                if (norm(name).endsWith(norm(mem))) {
                    let i = name.length, k = mem.replace(/\s/g, '').length;
                    while (i > 0 && k > 0) { if (!/\s/.test(name[i - 1])) k--; i--; }
                    pname = name.slice(0, i).trim();
                } else pname = name.slice(0, name.lastIndexOf(' ') > 0 ? name.lastIndexOf(' ') : name.length).trim();
            }
            if (!pname) { miss.push(line); continue; }
            p = sorted().find(x => norm(x.name) === norm(pname));
            if (!p) { p = { id: nid('P'), gid: draft.gid, name: pname, price, ship: 0, variants: !!mem }; draft.newProducts.push(p); products.push(p); }
            else if (mem && !p.variants) { miss.push(line); continue; }
        }
        const k = p.id + '|' + (p.variants ? v : '');
        draft.items[k] = (draft.items[k] || 0) + q; n += q;
    }
    const np = draft.newProducts.length;
    draft.msg = (n ? `<p class="text-sm bg-emerald-50 text-emerald-800 rounded-lg px-3 py-2">已填入 ${n} 件${np ? `，會新增 ${np} 個商品到這個團（國際運費預設 0，之後到「團與商品設定」修改）` : ''}</p>` : '')
        + (miss.length ? `<p class="text-sm bg-amber-50 text-amber-800 rounded-lg px-3 py-2">這幾行看不懂，請手動選：${esc(miss.join('／'))}</p>` : '')
        || '<p class="text-sm bg-amber-50 text-amber-800 rounded-lg px-3 py-2">沒有讀到商品</p>';
}
async function saveOrder() {
    keepFields();
    if (!draft.buyer.trim()) { toast('請填買家名稱'); return; }
    const d = draft;
    try {
        if (d.newProducts.length) {
            const g = S.data.groups.find(x => x.id === d.gid);
            await call('saveGroup', { group: g, products: [...prodsOf(d.gid), ...d.newProducts] });
        }
        const items = Object.entries(d.items).filter(([, q]) => q > 0).map(([k, qty]) => { const i = k.indexOf('|'); return { pid: k.slice(0, i), variant: k.slice(i + 1), qty }; });
        await call('saveOrder', { order: { id: d.id, gid: d.gid, buyer: d.buyer.trim(), status: d.status, shipAdj: d.shipAdj, note: d.note }, items });
        closeOv(); toast('已儲存'); S.edit = null; await load();
    } catch (e) { }
}

/* ---------- 文字 ---------- */
function orderText(o) {
    const g = S.data.groups.find(x => x.id === o.gid), c = calc(o);
    return `${o.buyer} 您好～這是「${g.name}」的訂單明細：\n${c.lines.map(l => `・${l.name}${l.variant ? ' ' + l.variant : ''} ×${l.qty}　${money(l.price * l.qty)}`).join('\n')}\n商品金額：${money(c.amt)}\n二補運費（預估）：${money(c.ship)}`;
}
async function copy(t) {
    try { await navigator.clipboard.writeText(t); toast('已複製'); }
    catch (e) {
        $('#dlg').innerHTML = `<h2 class="text-xl font-bold mb-2">請手動複製</h2><textarea rows="10" class="${INPUT} w-full" readonly>${esc(t)}</textarea><div class="text-right mt-2"><button data-act="oclose" class="${B_MAIN}">關閉</button></div>`;
        $('#ov').classList.remove('hidden'); $('#ov').classList.add('flex');
    }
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
    if (d.g) { S.gid = d.g; S.view = 'orders'; S.sel.clear(); S.edit = null; render(); return; }
    if (d.view) { S.view = d.view; render(); return; }
    if (d.edit) { openOrder(d.edit); return; }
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
    if (a === 'savegroup') {
        const e2 = S.edit;
        if (!e2.name.trim()) { toast('請填團名'); return; }
        try { await call('saveGroup', { group: e2, products: e2.products.filter(p => p.name.trim()) }); S.edit = null; toast('已儲存'); await load(); } catch (e) { }
    }
    if (a === 'delgroup') {
        if (!S.edit.confirmDel) { S.edit.confirmDel = true; render(); return; }
        try { await call('deleteGroup', { id: S.gid }); S.gid = null; S.edit = null; toast('已刪除'); await load(); } catch (e) { }
    }
    if (a === 'copytally') {
        const g = G();
        copy(`${g.name} 叫貨清單\n` + tally(g).map(([, r]) => { const ks = Object.keys(r.v); return `${r.name} ×${r.n}` + (ks.length ? `（${ks.map(k => k + r.v[k]).join('、')}）` : ''); }).join('\n'));
    }
    if (a === 'copyall') {
        copy('買家\t狀態\t購買商品\t商品金額\t二補\t備註\n' + ordersOf(S.gid).filter(o => o.status !== '已取消').map(o => { const c = calc(o); return [o.buyer, o.status, c.lines.map(lineTxt).join('、'), c.amt, c.ship, o.note].join('\t'); }).join('\n'));
    }
});

document.addEventListener('change', async e => {
    const t = e.target, d = t.dataset;
    if (d.ost) {
        try { await call('setStatus', { id: d.ost, status: t.value }); await load(); toast('已更新'); } catch (x) { }
        return;
    }
    if (d.sel) { t.checked ? S.sel.add(d.sel) : S.sel.delete(d.sel); render(); return; }
    if (d.act === 'selall') { const list = ordersOf(S.gid).filter(o => S.filter === '全部' ? o.status !== '已取消' : o.status === S.filter); list.forEach(o => t.checked ? S.sel.add(o.id) : S.sel.delete(o.id)); render(); return; }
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
        p[d.pf] = d.pf === 'variants' ? t.checked : d.pf === 'name' ? t.value : (+t.value || 0);
    }
});
document.addEventListener('input', e => {
    if (e.target.id === 'csearch') {
        S.cust = e.target.value; const pos = e.target.selectionStart; render();
        const i = $('#csearch'); i.focus(); i.setSelectionRange(pos, pos);
    }
});

$('#reloadBtn').addEventListener('click', () => { S.edit = null; load(); });
$('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const pwd = $('#pwd').value;
    try {
        await api('adminLogin', { password: pwd });
        S.pwd = pwd;
        try { sessionStorage.setItem('adminPwd', pwd); } catch (x) { }
        load();
    } catch (x) {
        $('#loginErr').textContent = '❌ ' + x.message; $('#loginErr').classList.remove('hidden');
    }
});

// 同一個分頁重新整理時不用再輸入密碼（關掉分頁就要重新登入）
try {
    const saved = sessionStorage.getItem('adminPwd');
    if (saved) { S.pwd = saved; load(); }
} catch (x) { }
if (!apiReady()) { $('#loginErr').textContent = '⚠️ 還沒設定後端網址：請編輯 api.js 的 API_URL'; $('#loginErr').classList.remove('hidden'); }
})();
