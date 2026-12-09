// 全域資料（二補計算機與換檔公告用，仍直接讀試算表的「運費計算」分頁）
let shippingPrices = [];
let albumPrices = [];
let japanStepPrices = [];
let currentCalcMode = 'goods';

const SPREADSHEET_ID = "1iRFTcgHfn75kGTYMPlIihpUg-wzNoIuKJUQUEM8AwK4";

// ---- 讀取「運費計算」分頁（用舊版 JSON API，不加 headers=0） ----
async function fetchShippingData() {
    const SHIPPING_URL = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=運費計算`;
    const response = await fetch(SHIPPING_URL);
    const text = await response.text();
    const jsonString = text.substring(text.indexOf('{'), text.lastIndexOf('}') + 1);
    const data = JSON.parse(jsonString);

    shippingPrices = [];
    albumPrices = [];
    japanStepPrices = [];

    let liveNoticeOpenVal = "目前開放中：暫無資料";
    let liveNoticePendingVal = "待開放：暫無資料";

    data.table.rows.forEach((row, rowIndex) => {
        // A、B 欄：週邊與國際運費
        if (row.c[0] && row.c[0].v !== null) {
            const val = String(row.c[0].v).trim();
            if (val !== "" && val !== "品名" && val !== "週邊品名") {
                shippingPrices.push({
                    name: val,
                    price: row.c[1] && row.c[1].v !== null ? parseInt(row.c[1].v) : 0
                });
            }
        }

        // D、E 欄：日本國內運費階梯
        if (row.c[3] && row.c[3].v !== null) {
            const val = String(row.c[3].v).trim();
            if (val !== "" && val !== "週邊數量" && val !== "週邊數量上限") {
                japanStepPrices.push({
                    limit: parseInt(row.c[3].v) || 99999,
                    fee: row.c[4] && row.c[4].v !== null ? parseInt(row.c[4].v) : 0
                });
            }
        }

        // G、H、I 欄：專輯資料
        if (row.c[6] && row.c[6].v !== null) {
            const val = String(row.c[6].v).trim();
            if (val !== "" && val !== "專輯版本") {
                const albumName = val;
                const domesticPrice = row.c[7] && row.c[7].v !== null ? parseInt(row.c[7].v) : 0;
                const internationalPrice = row.c[8] && row.c[8].v !== null ? parseInt(row.c[8].v) : 0;
                albumPrices.push({
                    name: albumName,
                    price: domesticPrice + internationalPrice
                });
            }
        }

        // K、L 欄：換檔公告（第一列）
        if (rowIndex === 0) {
            if (row.c[10] && row.c[10].v !== null && String(row.c[10].v).trim() !== "") {
                liveNoticeOpenVal = String(row.c[10].v).trim();
            }
            if (row.c[11] && row.c[11].v !== null && String(row.c[11].v).trim() !== "") {
                liveNoticePendingVal = String(row.c[11].v).trim();
            }
        }
    });

    document.getElementById('liveNoticeOpen').innerText = liveNoticeOpenVal;
    document.getElementById('liveNoticePending').innerText = liveNoticePendingVal;
    japanStepPrices.sort((a, b) => a.limit - b.limit);
}
