// 各團進度（資料來自後端「系統_團」）
const GROUP_STATUS_COLORS = {
    '開團中': 'bg-teal-50 text-teal-700 border border-teal-200/50',
    '待下單': 'bg-rose-50 text-rose-700 border border-rose-200/50',
    '已下單': 'bg-blue-50 text-blue-700 border border-blue-200/50',
    '運送中': 'bg-amber-50 text-amber-700 border border-amber-200/50',
    '已抵台': 'bg-emerald-50 text-emerald-700 border border-emerald-200/50'
};

function renderGroupTable() {
    const desktopBody = document.getElementById('groupStatusTableDesktop');
    const mobileContainer = document.getElementById('groupStatusTableMobile');

    if (!publicGroups.length) {
        desktopBody.innerHTML = `<tr><td colspan="4" class="p-4 text-center text-slate-400">目前暫無團務資料。</td></tr>`;
        mobileContainer.innerHTML = `<p class="text-center text-slate-400 text-sm py-4">目前暫無團務資料。</p>`;
        return;
    }

    const pill = g => `<span class="px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${GROUP_STATUS_COLORS[g.status] || 'bg-slate-100 text-slate-700'}">${esc(g.status || '未知')}</span>`
        + (g.open ? ` <span class="px-2 py-0.5 rounded-full text-xs font-medium bg-teal-500 text-white whitespace-nowrap">可下單</span>` : '');

    desktopBody.innerHTML = publicGroups.map(g => `
        <tr class="hover:bg-slate-50 transition">
            <td class="p-4 font-semibold text-slate-700">${esc(g.name)}</td>
            <td class="p-4 text-slate-500 text-sm whitespace-nowrap">${esc(g.eta || '-')}</td>
            <td class="p-4">${pill(g)}</td>
            <td class="p-4 text-slate-500 text-xs break-words">${esc(g.shipNote || '-')}</td>
        </tr>`).join('');

    mobileContainer.innerHTML = publicGroups.map(g => `
        <div class="p-4 bg-slate-50/70 rounded-xl border border-slate-100 space-y-2.5 shadow-sm">
            <div class="flex justify-between items-center gap-2">
                <h4 class="font-bold text-slate-800 text-base">${esc(g.name)}</h4>
                <div>${pill(g)}</div>
            </div>
            <div class="grid grid-cols-3 gap-2 text-xs">
                <div class="bg-white p-2 rounded-lg border border-slate-100 flex flex-col justify-center items-center">
                    <span class="text-slate-400 block mb-0.5">運回時間</span>
                    <span class="font-medium text-slate-700">${esc(g.eta || '-')}</span>
                </div>
                <div class="bg-white p-2 rounded-lg border border-slate-100 col-span-2 px-3 flex flex-col justify-center">
                    <span class="text-slate-400 block mb-0.5">二補計算與說明</span>
                    <span class="text-slate-600 break-words">${esc(g.shipNote || '-')}</span>
                </div>
            </div>
        </div>`).join('');
}
