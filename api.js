// 後端連線設定
// ⚠️ 部署 Apps Script 後，把「網頁應用程式網址」貼在這裡（README 有步驟）
const API_URL = "https://script.google.com/macros/s/AKfycbwso7SSC6ciX8tuTl1dvW5NcDo7ilsPWaHGVDWaLPc6PdeTm9M8tafT9VpZT2GcwnQ6tg/exec";

function apiReady() {
    return /^https:\/\/script\.google\.com\//.test(API_URL);
}

// 用 text/plain 送出，避免瀏覽器的跨網域預檢（Apps Script 不支援）
async function api(action, data = {}) {
    if (!apiReady()) throw new Error("系統尚未設定後端網址（api.js）");
    const send = () => fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action, ...data })
    });
    let res;
    try { res = await send(); }
    catch (e) {
        // 網路偶爾斷線：等一下自動再試一次（送出訂單不重試，避免重複下單）
        if (action === "submitOrder") throw new Error("網路連線中斷，請確認訂單是否已送出（可用下方查詢）再重試");
        await new Promise(r => setTimeout(r, 1200));
        try { res = await send(); } catch (e2) { throw new Error("網路連線失敗，請稍後再試"); }
    }
    let json;
    try { json = await res.json(); } catch (e) { throw new Error("伺服器回應格式錯誤"); }
    if (!json.ok) throw new Error(json.error || "發生錯誤");
    return json;
}

// 把文字轉成安全的 HTML（客人輸入的名字、備註都要經過這裡）
function esc(v) {
    return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function money(n) {
    return "NT$ " + Math.round(Number(n) || 0).toLocaleString("en-US");
}

// 把訂單明細依商品分類：迷你照：渡辺翔太、目黒蓮×3
// 商品的款式選項：有自訂選項（分團體）用自訂的；否則分成員的商品用團的成員名單
function optionsOf(p, g) {
    if (!p || !p.variants) return [];
    if (p.options && p.options.length) return p.options;
    return g && g.members ? g.members : [];
}

function groupLines(lines) {
    const map = new Map();
    lines.forEach(l => {
        if (!l.qty) return;
        const g = map.get(l.name) || { name: l.name, price: l.price, qty: 0, amt: 0, parts: [], plain: 0 };
        g.qty += l.qty;
        g.amt += l.qty * l.price;
        if (l.variant) g.parts.push(l.variant + (l.qty > 1 ? '×' + l.qty : ''));
        else g.plain += l.qty;
        map.set(l.name, g);
    });
    return [...map.values()].map(g => {
        if (g.plain && g.parts.length) g.parts.push('×' + g.plain);
        return g;
    });
}

// 一行文字：「迷你照：A、B×3」或「場刊 ×2」
function groupText(g) {
    return g.name + (g.parts.length ? '：' + g.parts.join('、') : (g.qty > 1 ? ' ×' + g.qty : ''));
}

// 團名後面附上日本出貨時間，例：浪花12單（2/17）（只用在畫面顯示，不影響訂單文字）
function groupLabel(g) { return g.name + (g.eta ? `（${g.eta}）` : ''); }
