// 二補計算機的運費資料（由後端讀「運費計算」分頁後一起送來）
let shippingPrices = [];
let albumPrices = [];
let japanStepPrices = [];
let currentCalcMode = 'goods';

function loadShipping(s) {
    shippingPrices = (s && s.goods) || [];
    albumPrices = (s && s.albums) || [];
    japanStepPrices = ((s && s.steps) || []).slice().sort((a, b) => a.limit - b.limit);
}
