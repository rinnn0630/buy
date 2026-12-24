// 各團進度（資料來自後端「系統_團」）
const GROUP_STATUS_COLORS = {
    '開團中': 'bg-emerald-100 text-emerald-800',
    '待下單': 'bg-amber-100 text-amber-900',
    '已下單': 'bg-blue-100 text-blue-800',
    '運送中': 'bg-violet-100 text-violet-800',
    '已抵台': 'bg-teal-100 text-teal-800'
};

function renderNotice(n) {
    document.getElementById('liveNoticeOpen').innerText = '開放中：' + (n.open || '目前沒有');
    document.getElementById('liveNoticePending').innerText = '待開放：' + (n.pending || '目前沒有');
}

function renderGroupTable() {
    const box = document.getElementById('groupStatusTableMobile');
    if (!publicGroups.length) {
        box.innerHTML = `<p class="text-sm text-ink-soft py-4">目前沒有進行中的團。</p>`;
        return;
    }
    box.innerHTML = publicGroups.map(g => `
        <div class="py-4 flex gap-4 items-start">
            <div class="flex-1 min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                    <h3 class="font-bold text-[17px]">${esc(groupLabel(g))}</h3>
                    ${g.open ? `<a href="#order" class="text-xs font-bold text-ink underline underline-offset-2">收單中</a>` : ''}
                </div>
                ${g.shipNote ? `<p class="text-sm text-ink-soft mt-0.5">${esc(g.shipNote)}</p>` : ''}
            </div>
            <div class="text-right shrink-0">
                <span class="inline-block px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap ${GROUP_STATUS_COLORS[g.status] || 'bg-ice text-ink-soft'}">${esc(g.status || '未定')}</span>
                ${g.eta ? `<p class="text-xs text-ink-soft mt-1 whitespace-nowrap">${esc(g.eta)} 運回</p>` : ''}
            </div>
        </div>`).join('');
}
