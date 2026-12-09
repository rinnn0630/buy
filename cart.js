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

function handleGroupChange() {
    document.getElementById('cartRowsContainer').innerHTML = '';
    hideCartResult();
    if (document.getElementById('cartGroupSelect').value) addCartRow();
    calculateCartTotal();
}

function addCartRow() {
    const gid = document.getElementById('cartGroupSelect').value;
    if (!gid) return;
    const container = document.getElementById('cartRowsContainer');
    const rowId = 'cart_row_' + Date.now() + Math.floor(Math.random() * 1000);
    const options = `<option value="">選擇商品...</option>` + groupProducts(gid)
        .map(p => `<option value="${esc(p.id)}">${esc(p.name)} ($${p.price})</option>`).join('');

    container.insertAdjacentHTML('beforeend', `
        <div id="${rowId}" class="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center bg-white p-3 rounded-xl border border-slate-100 shadow-sm animate-fadeIn">
            <select class="cartItemSelect w-full sm:flex-[2] px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none text-slate-700 text-sm" onchange="onCartItemChange('${rowId}')">
                ${options}
            </select>
            <div class="flex gap-2 items-center w-full sm:flex-[1]">
                <select class="cartItemStyle hidden flex-1 min-w-0 px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none text-slate-700 text-sm"></select>
                <input type="number" min="1" max="99" value="1" oninput="calculateCartTotal()" class="cartItemQty w-16 px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none text-slate-700 font-mono text-center text-sm shrink-0 ml-auto" aria-label="數量">
                <button onclick="removeCartRow('${rowId}')" class="text-rose-500 hover:text-rose-700 font-bold px-2 text-sm cursor-pointer shrink-0" aria-label="刪除這列">✕</button>
            </div>
        </div>`);
    calculateCartTotal();
}

function onCartItemChange(rowId) {
    const row = document.getElementById(rowId);
    const gid = document.getElementById('cartGroupSelect').value;
    const p = publicProducts.find(x => x.id === row.querySelector('.cartItemSelect').value);
    const styleSel = row.querySelector('.cartItemStyle');
    const g = publicGroups.find(x => x.id === gid);
    if (p && p.variants && g && g.members.length) {
        styleSel.innerHTML = `<option value="">選擇款式...</option>` + g.members.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join('');
        styleSel.classList.remove('hidden');
    } else {
        styleSel.innerHTML = '';
        styleSel.classList.add('hidden');
    }
    calculateCartTotal();
}

function removeCartRow(rowId) {
    const row = document.getElementById(rowId);
    if (row) row.remove();
    calculateCartTotal();
}

// 讀出購物車內容；problems 會列出還沒選款式的商品
function readCart() {
    const items = [], problems = [];
    document.querySelectorAll('#cartRowsContainer > div').forEach(row => {
        const p = publicProducts.find(x => x.id === row.querySelector('.cartItemSelect').value);
        if (!p) return;
        const styleSel = row.querySelector('.cartItemStyle');
        const variant = styleSel.classList.contains('hidden') ? '' : styleSel.value;
        const qty = Math.max(0, Math.min(99, parseInt(row.querySelector('.cartItemQty').value) || 0));
        if (!qty) return;
        if (!styleSel.classList.contains('hidden') && !variant) problems.push(p.name);
        items.push({ pid: p.id, variant, qty, name: p.name, price: p.price });
    });
    return { items, problems };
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
        + items.map(i => `🔹 ${i.name}${i.variant ? ' ' + i.variant : ''} x ${i.qty} ($${i.price}/件)`).join('\n')
        + `\n-------------------------\n💵 商品總金額：${money(total)}\n※ 此金額不包含後續二補的國內外運費。`;
}

function showCartResult(html, ok) {
    const el = document.getElementById('cartResult');
    el.className = 'p-4 rounded-xl text-sm font-medium ' + (ok ? 'bg-emerald-50 text-emerald-800 border border-emerald-100' : 'bg-rose-50 text-rose-700 border border-rose-100');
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
        showCartResult(`🎉 訂單已送出！商品金額 ${money(total)}<br><span class="text-xs font-normal">狀態會先顯示「待確認」，團主確認數量後會通知匯款。之後可以在下方「查詢我的訂單」輸入名稱查看進度。</span>`, true);
        document.getElementById('cartRowsContainer').innerHTML = '';
        document.getElementById('cartNote').value = '';
        addCartRow();
        calculateCartTotal();
        document.getElementById('buyerInput').value = buyer;
    } catch (e) {
        showCartResult('送出失敗：' + esc(e.message), false);
    } finally {
        btn.disabled = false;
        btn.innerText = '✅ 送出訂單';
    }
}
