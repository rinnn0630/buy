// 初始化與啟動
async function initSystem() {
    const statusEl = document.getElementById('syncStatus');

    // 運費計算機：讀試算表，失敗不影響下單和查詢
    fetchShippingData().then(() => {
        document.getElementById('calcDescText').innerText = "運費資料同步成功";
        switchCalcMode('goods');
    }).catch(err => {
        console.error("運費資料讀取失敗：", err);
        document.getElementById('calcDescText').innerText = "運費資料讀取失敗";
    });

    try {
        const data = await api('publicData');
        publicGroups = data.groups || [];
        publicProducts = data.products || [];
        renderCartGroups();
        renderGroupTable();
        renderNotice(data.notice || {});

        statusEl.className = "text-xs font-medium text-emerald-700";
        statusEl.innerText = "● 已連線";

        document.getElementById('buyerInput').disabled = false;
        const searchBtn = document.getElementById('searchBtn');
        searchBtn.disabled = false;
        searchBtn.className = "bg-ink hover:bg-ink/90 text-white font-bold px-5 py-3 rounded-xl whitespace-nowrap cursor-pointer disabled:opacity-60";
        searchBtn.innerText = "查詢";
    } catch (error) {
        console.error("同步失敗：", error);
        statusEl.className = "text-xs font-medium text-rose-700";
        statusEl.innerText = "連線失敗：" + error.message + "，請稍後重新整理";
    }
}

initSystem();
