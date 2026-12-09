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

        statusEl.className = "inline-block mt-2 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800";
        statusEl.innerText = "🟢 資料同步成功！";

        document.getElementById('buyerInput').disabled = false;
        const searchBtn = document.getElementById('searchBtn');
        searchBtn.disabled = false;
        searchBtn.className = "bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-6 py-3 rounded-xl transition shadow-sm cursor-pointer";
        searchBtn.innerText = "立即查詢";
    } catch (error) {
        console.error("同步失敗：", error);
        statusEl.className = "inline-block mt-2 px-3 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800";
        statusEl.innerText = "🔴 連線失敗：" + error.message;
    }
}

initSystem();
