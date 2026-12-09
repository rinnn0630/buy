// 購物車：選商品 → 直接送出訂單（不用再到 Google 表單貼明細）
let publicGroups = [];
let publicProducts = [];

function openGroups() {
    return publicGroups.filter(g => g.open);
}

function groupProducts(gid) {
    return publicProducts.filter(p => p.gid === gid);
}

function renderCartGroups() {
    const select = document.getElementById('cartGroupSelect');
    const gs = openGroups();
    select.innerHTML = gs.length
        ? gs.map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')
        : `<option value="">目前沒有開放下單的團</option>`;
    handleGroupChange();
}

let cartQty = {}; // "商品ID|款式" → 數量

function handleGroupChange() {
    cartQty = {};
    hideCartResult();
    renderCartProducts();
}

// 每個商品一張卡片；分成員的商品每個成員一個 −/＋，點一下就加一個
function renderCartProducts() {
    const gid = document.getElementById('cartGroupSelect').value;
    const g = publicGroups.find(x => x.id === gid);
    const box = document.getElementById('cartRowsContainer');
    document.getElementById('cartPanel').classList.toggle('hidden', !g);
    if (!g) {
        box.innerHTML = `<div class="bg-ice rounded-2xl p-5"><p class="font-bold">目前沒有收單中的團</p><p class="text-sm text-ink-soft mt-1">可以先看看下面的<a href="#groups" class="underline underline-offset-2">各團進度</a>，開團時會在這裡開放下單。</p></div>`;
        calculateCartTotal();
        return;
    }
    const ps = groupProducts(gid);
    box.innerHTML = ps.length ? ps.map(p => {
        const vs = p.variants && g.members.length ? g.members : [''];
        const sub = vs.reduce((s, v) => s + (cartQty[p.id + '|' + v] || 0), 0);
        return `<div class="bg-white p-3.5 rounded-2xl border ${sub ? 'border-ink' : 'border-frost'}">
            <div class="flex justify-between items-baseline gap-2 mb-2.5">
                <span class="font-bold">${esc(p.name)}</span>
                <span class="text-sm tabular-nums text-ink-soft whitespace-nowrap">$${p.price}${sub ? ` <b class="text-ink">× ${sub}</b>` : ''}</span>
            </div>
            <div class="flex flex-wrap gap-1.5">${vs.map(v => {
                const k = p.id + '|' + v, q = cartQty[k] || 0;
                return `<div class="flex items-center rounded-full border ${q ? 'border-ink bg-ink text-white' : 'border-frost bg-snow'}">
                    ${v ? `<button type="button" data-k="${esc(k)}" data-d="1" class="pl-3.5 pr-1 py-2 text-sm whitespace-nowrap">${esc(v)}</button>` : ''}
                    ${q || !v ? `<button type="button" data-k="${esc(k)}" data-d="-1" class="w-8 h-9 font-bold opacity-70" aria-label="減少">−</button><span class="min-w-5 text-center font-bold tabular-nums">${q}</span>` : ''}
                    <button type="button" data-k="${esc(k)}" data-d="1" class="w-9 h-9 font-bold" aria-label="增加">＋</button>
                </div>`;
            }).join('')}</div>
        </div>`;
    }).join('') : `<p class="text-sm text-ink-soft py-4">這個團還沒有上架商品，晚點再來看看。</p>`;
    calculateCartTotal();
}

function cartStep(k, d) {
    cartQty[k] = Math.max(0, Math.min(99, (cartQty[k] || 0) + d));
    if (!cartQty[k]) delete cartQty[k];
    hideCartResult();
    renderCartProducts();
}

function readCart() {
    const items = [];
    for (const [k, qty] of Object.entries(cartQty)) {
        const i = k.indexOf('|');
        const p = publicProducts.find(x => x.id === k.slice(0, i));
        if (p && qty) items.push({ pid: p.id, variant: k.slice(i + 1), qty, name: p.name, price: p.price });
    }
    const order = publicProducts.map(p => p.id);
    items.sort((a, b) => order.indexOf(a.pid) - order.indexOf(b.pid));
    return { items, problems: [] };
}

function calculateCartTotal() {
    const { items } = readCart();
    const total = items.reduce((s, i) => s + i.qty * i.price, 0);
    document.getElementById('cartTotalPay').innerText = money(total);
}

function cartText(items) {
    const g = publicGroups.find(x => x.id === document.getElementById('cartGroupSelect').value);
    const buyer = document.getElementById('cartBuyerName').value.trim() || '買家';
    const total = items.reduce((s, i) => s + i.qty * i.price, 0);
    return `【⛄️ 燐的代購系統 - 訂單明細】\n跟團團名：${g ? g.name : ''}\n買家名稱：${buyer}\n-------------------------\n`
        + groupLines(items).map(g => g.parts.length && !g.plain ? `🔹 ${g.name}$${g.price}：${g.parts.join('、')}` : `🔹 ${g.name} x ${g.qty} ($${g.price}/件)`).join('\n')
        + `\n-------------------------\n💵 商品總金額：${money(total)}\n※ 此金額不包含後續二補的國內外運費。`;
}

function showCartResult(html, ok) {
    const el = document.getElementById('cartResult');
    el.className = 'mt-3 p-4 rounded-xl text-sm font-medium ' + (ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-800');
    el.innerHTML = html;
}

function hideCartResult() {
    const el = document.getElementById('cartResult');
    if (el) { el.className = 'hidden'; el.innerHTML = ''; }
}

async function copyCartDetails() {
    const { items } = readCart();
    if (!items.length) { showCartResult('請先選擇要購買的商品', false); return; }
    try {
        await navigator.clipboard.writeText(cartText(items));
        showCartResult('已複製訂單明細', true);
    } catch (e) {
        showCartResult('複製失敗，請手動選取：<pre class="whitespace-pre-wrap mt-2 text-slate-700">' + esc(cartText(items)) + '</pre>', false);
    }
}

async function submitCart() {
    const buyer = document.getElementById('cartBuyerName').value.trim();
    const gid = document.getElementById('cartGroupSelect').value;
    const note = document.getElementById('cartNote').value.trim();
    const { items, problems } = readCart();
    if (!buyer) { showCartResult('請先填寫您的名稱（FB 用戶名稱）', false); document.getElementById('cartBuyerName').focus(); return; }
    if (!gid) { showCartResult('目前沒有開放下單的團', false); return; }
    if (!items.length) { showCartResult('請先選擇要購買的商品', false); return; }
    if (problems.length) { showCartResult('請幫這些商品選款式：' + esc([...new Set(problems)].join('、')), false); return; }

    const btn = document.getElementById('cartSubmitBtn');
    btn.disabled = true;
    btn.innerText = '送出中…';
    try {
        await api('submitOrder', { gid, buyer, note, items: items.map(({ pid, variant, qty }) => ({ pid, variant, qty })) });
        const total = items.reduce((s, i) => s + i.qty * i.price, 0);
        showCartResult(`訂單已送出，商品金額 ${money(total)}<br><span class="text-xs font-normal">狀態會先顯示「待確認」，團主確認數量後會通知匯款。之後可以在下方「查詢我的訂單」輸入名稱查看進度。</span>`, true);
        cartQty = {};
        document.getElementById('cartNote').value = '';
        renderCartProducts();
        document.getElementById('buyerInput').value = buyer;
    } catch (e) {
        showCartResult('送出失敗：' + esc(e.message), false);
    } finally {
        btn.disabled = false;
        btn.innerText = '送出訂單';
    }
}

document.getElementById('cartRowsContainer').addEventListener('click', e => {
    const b = e.target.closest('button[data-k]');
    if (b) cartStep(b.dataset.k, +b.dataset.d);
});
