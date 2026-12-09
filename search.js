// 查詢我的訂單：輸入名稱（要和下單時填的一樣）
const STATUS_COLORS = {
    '待確認': 'bg-amber-100 text-amber-800',
    '待匯款': 'bg-rose-100 text-rose-800',
    '已匯款': 'bg-emerald-100 text-emerald-800',
    '已下單': 'bg-blue-100 text-blue-800',
    '已到貨': 'bg-teal-100 text-teal-800',
    '已寄件': 'bg-slate-200 text-slate-700'
};

document.getElementById('searchForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const keyword = document.getElementById('buyerInput').value.trim();
    const container = document.getElementById('ordersContainer');
    const btn = document.getElementById('searchBtn');
    if (!keyword) return;

    btn.disabled = true;
    btn.innerText = '查詢中…';
    document.getElementById('noResultArea').classList.add('hidden');
    document.getElementById('resultArea').classList.add('hidden');
    try {
        const { orders } = await api('lookup', { name: keyword });
        if (!orders.length) {
            document.getElementById('noResultArea').innerText = '⚠️ 找不到這個名稱的訂單，請確認和下單時填的名稱一模一樣。';
            document.getElementById('noResultArea').classList.remove('hidden');
            return;
        }
        document.getElementById('resultBuyerName').innerText = orders[0].buyer;
        const due = orders.filter(o => o.status === '待匯款').reduce((s, o) => s + o.amount, 0);
        container.innerHTML = (due ? `<div class="p-4 rounded-xl bg-rose-50 border border-rose-100 text-rose-800 text-sm font-semibold">💰 待匯款合計：${money(due)}</div>` : '')
            + orders.map(o => `
            <div class="p-5 bg-slate-50 rounded-2xl border border-slate-100 space-y-3 shadow-sm">
                <div class="flex flex-wrap justify-between items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-sm font-semibold">📍 ${esc(o.group)}</span>
                    <div class="flex gap-1.5 flex-wrap">
                        <span class="px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_COLORS[o.status] || 'bg-slate-100 text-slate-700'}">我的訂單：${esc(o.status)}</span>
                        ${o.groupStatus ? `<span class="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-200 text-slate-700">大團：${esc(o.groupStatus)}${o.eta ? '・' + esc(o.eta) : ''}</span>` : ''}
                    </div>
                </div>
                <div class="text-sm bg-white p-3 rounded-xl border border-slate-100">
                    <span class="text-slate-400 text-xs block mb-1">購買商品</span>
                    ${o.legacy ? `<p class="text-slate-800">${esc(o.itemsText || '無')}</p>` : ''}
                    <ul class="space-y-2">${groupLines(o.lines).map(g => `<li>
                        <div class="flex justify-between gap-3"><span class="font-semibold text-slate-800">${esc(g.name)}</span><span class="font-mono text-slate-500 whitespace-nowrap">${g.qty} 件・${money(g.amt)}</span></div>
                        ${g.parts.length ? `<p class="text-slate-600 leading-relaxed">${esc(g.parts.join('、'))}</p>` : ''}
                    </li>`).join('')}</ul>
                </div>
                <div class="grid grid-cols-2 gap-3 text-sm">
                    <div class="bg-white p-3 rounded-xl border border-slate-100">
                        <span class="text-slate-400 text-xs block mb-1">商品金額</span>
                        <p class="font-bold text-slate-900 font-mono">${money(o.amount)}</p>
                    </div>
                    <div class="bg-white p-3 rounded-xl border border-slate-100">
                        <span class="text-slate-400 text-xs block mb-1">二補運費（預估）</span>
                        <p class="font-bold text-indigo-600 font-mono">${o.legacy ? esc(o.shipText || '無') : money(o.ship)}</p>
                    </div>
                </div>
                ${o.note ? `<p class="text-xs text-slate-600 bg-white p-3 rounded-xl border border-slate-100"><span class="text-slate-400">團主備註：</span>${esc(o.note)}</p>` : ''}
                ${o.shipNote ? `<p class="text-xs text-slate-500">📦 二補說明：${esc(o.shipNote)}</p>` : ''}
            </div>`).join('');
        document.getElementById('resultArea').classList.remove('hidden');
    } catch (err) {
        document.getElementById('noResultArea').innerText = '⚠️ 查詢失敗：' + err.message;
        document.getElementById('noResultArea').classList.remove('hidden');
    } finally {
        btn.disabled = false;
        btn.innerText = '立即查詢';
    }
});
