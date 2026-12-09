// 查詢我的訂單：輸入名稱（要和下單時填的一樣），結果畫成票根
const STATUS_COLORS = {
    '待確認': 'bg-amber-100 text-amber-900',
    '待匯款': 'bg-rose-100 text-rose-800',
    '已匯款': 'bg-emerald-100 text-emerald-800',
    '已下單': 'bg-blue-100 text-blue-800',
    '已到貨': 'bg-teal-100 text-teal-800',
    '已寄件': 'bg-ice text-ink-soft'
};

function ticketHtml(o) {
    const groups = groupLines(o.lines);
    const items = o.legacy
        ? `<p class="leading-relaxed">${esc(o.itemsText || '無')}</p>`
        : `<ul class="space-y-3">${groups.map(g => `<li>
                <div class="flex justify-between gap-3"><span class="font-bold">${esc(g.name)}</span><span class="tabular-nums text-ink-soft whitespace-nowrap">${g.qty} 件・${money(g.amt)}</span></div>
                ${g.parts.length ? `<p class="text-ink-soft leading-relaxed mt-0.5">${esc(g.parts.join('、'))}</p>` : ''}
            </li>`).join('')}</ul>`;
    return `<article class="ticket">
        <div class="penlight h-1.5" aria-hidden="true"></div>
        <div class="p-5 space-y-4">
            <div class="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h3 class="text-xl font-black leading-tight">${esc(o.group)}</h3>
                    ${o.groupStatus ? `<p class="text-xs text-ink-soft mt-1">大團${esc(o.groupStatus)}${o.eta ? '，預計 ' + esc(o.eta) + ' 運回' : ''}</p>` : ''}
                </div>
                <span class="px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap ${STATUS_COLORS[o.status] || 'bg-ice text-ink-soft'}">${esc(o.status)}</span>
            </div>
            <div class="text-[15px]">${items}</div>
        </div>
        <div class="stub px-5 py-4 grid grid-cols-2 gap-3">
            <div><span class="text-xs text-ink-soft block">商品金額</span><span class="text-lg font-black tabular-nums">${money(o.amount)}</span></div>
            <div><span class="text-xs text-ink-soft block">二補運費${o.shipStatus ? '' : '（預估）'}</span><span class="text-lg font-black tabular-nums">${o.legacy ? esc(o.shipText || '—') : money(o.ship)}</span>
                ${o.shipStatus ? `<span class="ml-1 px-2 py-0.5 rounded-full text-xs font-bold align-middle ${o.shipStatus === '待付' ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}">${esc(o.shipStatus)}</span>` : ''}</div>
            ${o.note ? `<p class="col-span-2 text-sm"><span class="text-ink-soft">團主備註：</span>${esc(o.note)}</p>` : ''}
            ${o.shipNote ? `<p class="col-span-2 text-xs text-ink-soft">二補說明：${esc(o.shipNote)}</p>` : ''}
        </div>
    </article>`;
}

document.getElementById('searchForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const keyword = document.getElementById('buyerInput').value.trim();
    const container = document.getElementById('ordersContainer');
    const btn = document.getElementById('searchBtn');
    const noRes = document.getElementById('noResultArea');
    if (!keyword) return;

    btn.disabled = true;
    btn.innerText = '查詢中…';
    noRes.classList.add('hidden');
    document.getElementById('resultArea').classList.add('hidden');
    try {
        const { orders } = await api('lookup', { name: keyword });
        if (!orders.length) {
            noRes.innerText = '找不到這個名稱的訂單。請輸入和下單時一模一樣的名稱，大小寫和空格不影響。';
            noRes.classList.remove('hidden');
            return;
        }
        document.getElementById('resultBuyerName').innerText = orders[0].buyer;
        const dueGoods = orders.filter(o => o.status === '待匯款').reduce((s, o) => s + o.amount, 0);
        const dueShip = orders.filter(o => o.shipStatus === '待付').reduce((s, o) => s + o.ship, 0);
        const due = dueGoods + dueShip;
        container.innerHTML = (due ? `<div class="p-4 rounded-2xl bg-rose-50 text-rose-900">
                <div class="flex items-center justify-between gap-3"><span class="font-bold">待匯款合計</span><span class="text-xl font-black tabular-nums">${money(due)}</span></div>
                ${dueGoods && dueShip ? `<p class="text-sm mt-1">商品 ${money(dueGoods)}＋二補 ${money(dueShip)}</p>` : dueShip ? `<p class="text-sm mt-1">二補運費</p>` : ''}
            </div>` : '')
            + orders.map(ticketHtml).join('');
        document.getElementById('resultArea').classList.remove('hidden');
    } catch (err) {
        noRes.innerText = '查詢失敗：' + err.message + '。請稍後再試一次。';
        noRes.classList.remove('hidden');
    } finally {
        btn.disabled = false;
        btn.innerText = '查詢';
    }
});
