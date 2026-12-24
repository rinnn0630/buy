// 購物車：可以跨團挑商品，最後一次送出（每個團各成立一筆訂單）
let publicGroups = [];
let publicProducts = [];

const CART_KEY = 'rin_cart_v1';
let cart = {};          // "團ID|商品ID|款式" → 數量
let cartBuyer = '';
let cartNoteText = '';

function openGroups() { return publicGroups.filter(g => g.open); }
function groupProducts(gid) { return publicProducts.filter(p => p.gid === gid); }

/* ---------- 保存（關掉網頁再回來，購物車還在） ---------- */
function saveCart() {
    try { localStorage.setItem(CART_KEY, JSON.stringify({ cart, buyer: cartBuyer, note: cartNoteText })); } catch (e) { }
}
function loadCart() {
    try {
        const s = JSON.parse(localStorage.getItem(CART_KEY) || '{}');
        cart = s.cart && typeof s.cart === 'object' ? s.cart : {};
        cartBuyer = s.buyer || '';
        cartNoteText = s.note || '';
    } catch (e) { cart = {}; }
}
// 已經不開放下單的團、下架的商品，從購物車拿掉
function pruneCart() {
    const removed = [];
    for (const k of Object.keys(cart)) {
        const [gid, pid, variant] = splitKey(k);
        const g = openGroups().find(x => x.id === gid);
        const p = publicProducts.find(x => x.id === pid && x.gid === gid);
        const okVariant = g && p && (!p.variants ? variant === '' : optionsOf(p, g).includes(variant));
        if (!g || !p || !okVariant || !(cart[k] > 0)) { removed.push(k); delete cart[k]; }
    }
    if (removed.length) saveCart();
    return removed.length;
}
const cartKey = (gid, pid, v) => gid + '|' + pid + '|' + v;
function splitKey(k) {
    const a = k.indexOf('|'), b = k.indexOf('|', a + 1);
    return [k.slice(0, a), k.slice(a + 1, b), k.slice(b + 1)];
}

/* ---------- 購物車內容 ---------- */
// 款式在商品選項裡的順序（用來排序購物車）
function optIndex(g, pid, variant) {
    const p = publicProducts.find(x => x.id === pid);
    return optionsOf(p, g).indexOf(variant);
}
// 依團整理：[{ group, items:[{key,pid,name,variant,qty,price}], total }]
function cartByGroup() {
    const out = [];
    for (const g of openGroups()) {
        const order = groupProducts(g.id).map(p => p.id);
        const items = Object.entries(cart).map(([k, qty]) => {
            const [gid, pid, variant] = splitKey(k);
            if (gid !== g.id || !qty) return null;
            const p = publicProducts.find(x => x.id === pid);
            return p ? { key: k, pid, name: p.name, variant, qty, price: p.price } : null;
        }).filter(Boolean).sort((a, b) => (order.indexOf(a.pid) - order.indexOf(b.pid)) || (optIndex(g, a.pid, a.variant) - optIndex(g, b.pid, b.variant)));
        if (items.length) out.push({ group: g, items, total: items.reduce((s, i) => s + i.qty * i.price, 0) });
    }
    return out;
}
function cartCount() { return Object.values(cart).reduce((s, q) => s + (q || 0), 0); }
function cartTotal() { return cartByGroup().reduce((s, g) => s + g.total, 0); }

/* ---------- 選團、商品卡片 ---------- */
function renderCartGroups() {
    loadCart();
    const dropped = pruneCart();
    const select = document.getElementById('cartGroupSelect');
    const gs = openGroups();
    const prev = select.value;
    select.innerHTML = gs.length
        ? `<option value="" ${prev ? '' : 'selected'}>請選擇要瀏覽的團</option>` + gs.map(g => `<option value="${esc(g.id)}" ${g.id === prev ? 'selected' : ''}>${esc(groupLabel(g))}</option>`).join('')
        : `<option value="">目前沒有開放下單的團</option>`;
    document.getElementById('cartBuyerName').value = cartBuyer;
    document.getElementById('cartNote').value = cartNoteText;
    renderCartProducts();
    renderCartBox();
    if (dropped) showCartResult(`購物車裡有 ${dropped} 件商品的團已經結束收單，已自動移除。`, false);
}

function handleGroupChange() {
    hideCartResult();
    renderCartProducts();
}

function renderCartProducts() {
    const gid = document.getElementById('cartGroupSelect').value;
    const g = publicGroups.find(x => x.id === gid);
    const box = document.getElementById('cartRowsContainer');
    if (!gid && openGroups().length) {
        box.innerHTML = `<div class="bg-ice rounded-2xl p-5"><p class="font-bold">請先選一個團</p><p class="text-sm text-ink-soft mt-1">從上面「瀏覽哪一團的商品」選好團，再看商品與下單。</p></div>`;
        return;
    }
    if (!g) {
        box.innerHTML = `<div class="bg-ice rounded-2xl p-5"><p class="font-bold">目前沒有收單中的團</p><p class="text-sm text-ink-soft mt-1">可以先看看下面的<a href="#groups" class="underline underline-offset-2">各團進度</a>，開團時會在這裡開放下單。</p></div>`;
        return;
    }
    const ps = groupProducts(gid);
    box.innerHTML = ps.length ? ps.map(p => {
        const vs = p.variants && optionsOf(p, g).length ? optionsOf(p, g) : [''];
        const sub = vs.reduce((s, v) => s + (cart[cartKey(gid, p.id, v)] || 0), 0);
        return `<div class="bg-white p-3.5 rounded-2xl border ${sub ? 'border-ink' : 'border-frost'}">
            <div class="flex justify-between items-baseline gap-2 mb-2.5">
                <span class="font-bold">${esc(p.name)}</span>
                <span class="text-sm tabular-nums text-ink-soft whitespace-nowrap">$${p.price}${sub ? ` <b class="text-ink">× ${sub}</b>` : ''}</span>
            </div>
            <div class="flex flex-wrap gap-1.5">${vs.map(v => stepper(cartKey(gid, p.id, v), v)).join('')}</div>
        </div>`;
    }).join('') : `<p class="text-sm text-ink-soft py-4">這個團還沒有上架商品，晚點再來看看。</p>`;
}

function stepper(k, label) {
    const q = cart[k] || 0;
    return `<div class="flex items-center rounded-full border ${q ? 'border-ink bg-ink text-white' : 'border-frost bg-snow'}">
        ${label ? `<button type="button" data-k="${esc(k)}" data-d="1" class="pl-3.5 pr-1 py-2 text-sm whitespace-nowrap">${esc(label)}</button>` : ''}
        ${q || !label ? `<button type="button" data-k="${esc(k)}" data-d="-1" class="w-8 h-9 font-bold opacity-70" aria-label="減少">−</button><span class="min-w-5 text-center font-bold tabular-nums">${q}</span>` : ''}
        <button type="button" data-k="${esc(k)}" data-d="1" class="w-9 h-9 font-bold" aria-label="增加">＋</button>
    </div>`;
}

function cartStep(k, d) {
    cart[k] = Math.max(0, Math.min(99, (cart[k] || 0) + d));
    if (!cart[k]) delete cart[k];
    saveCart();
    hideCartResult();
    renderCartProducts();
    renderCartBox();
}

/* ---------- 購物車區塊＋底部購物車列 ---------- */
function renderCartBox() {
    const groups = cartByGroup();
    const n = cartCount(), total = cartTotal();
    const list = document.getElementById('cartList');
    list.innerHTML = groups.length ? groups.map(({ group, items, total }) => `
        <div class="bg-white/5 rounded-xl p-3">
            <div class="flex justify-between items-baseline gap-2 mb-2">
                <span class="font-bold">${esc(groupLabel(group))}</span>
                <span class="text-sm tabular-nums text-white/70">${money(total)}</span>
            </div>
            <ul class="space-y-1.5">${items.map(i => `
                <li class="flex items-center gap-2">
                    <span class="flex-1 min-w-0 text-sm">${esc(i.name)}${i.variant ? ` <span class="text-white/70">${esc(i.variant)}</span>` : ''}</span>
                    <span class="flex items-center rounded-full bg-white/10 shrink-0">
                        <button type="button" data-k="${esc(i.key)}" data-d="-1" class="w-8 h-8 font-bold" aria-label="減少">−</button>
                        <span class="min-w-5 text-center font-bold tabular-nums text-sm">${i.qty}</span>
                        <button type="button" data-k="${esc(i.key)}" data-d="1" class="w-8 h-8 font-bold" aria-label="增加">＋</button>
                    </span>
                    <span class="w-16 text-right text-sm tabular-nums shrink-0">${money(i.qty * i.price).replace('NT$ ', '$')}</span>
                </li>`).join('')}</ul>
        </div>`).join('') : `<p class="text-sm text-white/70 py-2">購物車是空的。在上面點成員名字或＋，就會加進來。</p>`;
    document.getElementById('cartTotalPay').innerText = money(total);
    document.getElementById('cartCountText').innerText = n ? `${n} 件${groups.length > 1 ? `・${groups.length} 個團` : ''}` : '';
    document.getElementById('cartClearBtn').classList.toggle('hidden', !n);
    const btn = document.getElementById('cartSubmitBtn');
    btn.disabled = !n;
    btn.innerText = groups.length > 1 ? `送出 ${groups.length} 個團的訂單` : '送出訂單';
    // 底部購物車列
    document.getElementById('cartBarCount').innerText = `${n} 件`;
    document.getElementById('cartBarTotal').innerText = money(total);
    updateCartBar();
}

let cartBoxVisible = false;
function updateCartBar() {
    const show = cartCount() > 0 && !cartBoxVisible;
    document.getElementById('cartBar').classList.toggle('hidden', !show);
    document.body.style.paddingBottom = show ? '76px' : '';
}
try {
    new IntersectionObserver(es => { cartBoxVisible = es[0].isIntersecting; updateCartBar(); }, { threshold: 0.15 })
        .observe(document.getElementById('cartBox'));
} catch (e) { }

function clearCart() {
    const btn = document.getElementById('cartClearBtn');
    if (!btn.dataset.sure) { btn.dataset.sure = '1'; btn.innerText = '確定清空？'; setTimeout(() => { delete btn.dataset.sure; btn.innerText = '清空'; }, 3000); return; }
    cart = {}; saveCart(); delete btn.dataset.sure; btn.innerText = '清空';
    renderCartProducts(); renderCartBox();
}

/* ---------- 訊息 ---------- */
function showCartResult(html, ok) {
    const el = document.getElementById('cartResult');
    el.className = 'mt-3 p-4 rounded-xl text-sm font-medium ' + (ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-800');
    el.innerHTML = html;
}
function hideCartResult() {
    const el = document.getElementById('cartResult');
    if (el) { el.className = 'hidden'; el.innerHTML = ''; }
}

/* ---------- 複製明細（私訊用，後台可以直接貼上解析） ---------- */
function cartText() {
    const buyer = document.getElementById('cartBuyerName').value.trim() || '買家';
    return `【⛄️ 燐的代購 - 訂單明細】\n買家名稱：${buyer}\n` + cartByGroup().map(({ group, items, total }) =>
        `\n📍 ${group.name}\n` + groupLines(items).map(g => g.parts.length && !g.plain ? `🔹 ${g.name}$${g.price}：${g.parts.join('、')}` : `🔹 ${g.name} x ${g.qty} ($${g.price}/件)`).join('\n') + `\n小計：${money(total)}`
    ).join('\n') + `\n-------------------------\n💵 商品總金額：${money(cartTotal())}\n※ 不包含後續二補的國內外運費。`;
}
async function copyCartDetails() {
    if (!cartCount()) { showCartResult('購物車是空的', false); return; }
    try { await navigator.clipboard.writeText(cartText()); showCartResult('已複製訂單明細', true); }
    catch (e) { showCartResult('複製失敗，請手動選取：<pre class="whitespace-pre-wrap mt-2 text-slate-700">' + esc(cartText()) + '</pre>', false); }
}

/* ---------- 送出：每個團各送一筆 ---------- */
async function submitCart() {
    const buyer = document.getElementById('cartBuyerName').value.trim();
    const note = document.getElementById('cartNote').value.trim();
    const groups = cartByGroup();
    if (!buyer) { showCartResult('請先填寫你的名稱（FB 用戶名稱）', false); document.getElementById('cartBuyerName').focus(); return; }
    if (!groups.length) { showCartResult('購物車是空的', false); return; }

    const btn = document.getElementById('cartSubmitBtn');
    btn.disabled = true;
    const done = [], failed = [];
    for (const [i, { group, items, total }] of groups.entries()) {
        btn.innerText = groups.length > 1 ? `送出中…（${i + 1}/${groups.length}）` : '送出中…';
        try {
            await api('submitOrder', { gid: group.id, buyer, note, items: items.map(({ pid, variant, qty }) => ({ pid, variant, qty })) });
            items.forEach(it => delete cart[it.key]);
            done.push(`${esc(group.name)} ${money(total)}`);
        } catch (e) {
            failed.push(`${esc(group.name)}：${esc(e.message)}`);
        }
    }
    if (!failed.length) { cartNoteText = ''; document.getElementById('cartNote').value = ''; }
    saveCart();
    renderCartProducts();
    renderCartBox();
    document.getElementById('buyerInput').value = buyer;
    showCartResult(
        (done.length ? `訂單已送出：${done.join('、')}<br><span class="text-xs font-normal">狀態會先顯示「待確認」，團主確認數量後會通知匯款，之後可以在「查詢我的訂單」看進度。</span>` : '')
        + (failed.length ? `<div class="${done.length ? 'mt-2 ' : ''}text-rose-800">沒有送出：${failed.join('；')}。這些商品還留在購物車，可以稍後再送一次。</div>` : ''),
        !failed.length);
    document.getElementById('cartResult').scrollIntoView({ block: 'center', behavior: 'smooth' });
}

/* ---------- 事件 ---------- */
document.getElementById('order').addEventListener('click', e => {
    const b = e.target.closest('button[data-k]');
    if (b) cartStep(b.dataset.k, +b.dataset.d);
});
document.getElementById('cartBuyerName').addEventListener('input', e => { cartBuyer = e.target.value.trim(); saveCart(); });
document.getElementById('cartNote').addEventListener('input', e => { cartNoteText = e.target.value; saveCart(); });
