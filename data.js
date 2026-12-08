/**
 * 台灣汽車車牌號碼吉凶資料庫
 * 完全依據使用者提供之 81 畫數理掃描檔（一畫～八十一畫）建立：
 * - 四種原檔評級：吉（34 數）、吉帶凶（15 數）、凶帶吉（4 數）、凶（28 數）
 * - 演算法一（81 數理）：車牌數字除以 80 取餘數，對照一～八十一畫
 * - 演算法二（四碼數字相加）：四碼加總（1–36），對照同檔案一～三十六畫
 * - 註：原掃描檔第 2 頁漏印「六十九畫」，此處依同版本八十一畫詩籤補齊並加註說明。
 */
(function (root) {
  'use strict';

  const TIER_META = {
    ji: { label: '吉', score: 100, isLucky: true, hasRedX: false, badgeClass: 'tier-ji' },
    ji_xiong: { label: '吉帶凶', score: 58, isLucky: false, hasRedX: true, badgeClass: 'tier-ji-xiong' },
    xiong_ji: { label: '凶帶吉', score: 42, isLucky: false, hasRedX: true, badgeClass: 'tier-xiong-ji' },
    xiong: { label: '凶', score: 10, isLucky: false, hasRedX: true, badgeClass: 'tier-xiong' }
  };

  /**
   * 完整 81 畫數理吉凶對照表（逐字依掃描檔建置）
   */
  const NUMEROLOGY_81 = {
    1:  { num: 1,  stroke: '一畫',   level: '吉',   tier: 'ji',       summary: '繁榮發達，信用得固，萬人仰望，可獲成功。' },
    2:  { num: 2,  stroke: '二畫',   level: '凶',   tier: 'xiong',    summary: '動搖不安，一榮一枯，一盛一衰，勞而無功。' },
    3:  { num: 3,  stroke: '三畫',   level: '吉',   tier: 'ji',       summary: '立身出世，有貴人助，天賜吉祥，四海名揚。' },
    4:  { num: 4,  stroke: '四畫',   level: '凶',   tier: 'xiong',    summary: '日被雲遮，苦難折磨，非有毅力，難望成功。' },
    5:  { num: 5,  stroke: '五畫',   level: '吉',   tier: 'ji',       summary: '陰陽和合，精神愉快，榮譽達利，一門興隆。' },
    6:  { num: 6,  stroke: '六畫',   level: '吉',   tier: 'ji',       summary: '萬寶集門，天降幸運，立志奮發，得成大功。' },
    7:  { num: 7,  stroke: '七畫',   level: '吉',   tier: 'ji',       summary: '精力旺盛，頭腦明敏，排除萬難，必獲成功。' },
    8:  { num: 8,  stroke: '八畫',   level: '吉',   tier: 'ji',       summary: '努力發達，貫徹志望，不忘進退，可期成功。' },
    9:  { num: 9,  stroke: '九畫',   level: '凶',   tier: 'xiong',    summary: '雖抱奇才，有才無命，獨營無力，財利難望。' },
    10: { num: 10, stroke: '十畫',   level: '凶',   tier: 'xiong',    summary: '烏雲遮月，暗淡無光，空費心力，徒勞無功。' },

    11: { num: 11, stroke: '十一畫', level: '吉',   tier: 'ji',       summary: '草木逢春，枝葉沾露，穩建著實，必得人望。' },
    12: { num: 12, stroke: '十二畫', level: '凶',   tier: 'xiong',    summary: '薄弱無力，孤立無援，外祥內苦，謀事難成。' },
    13: { num: 13, stroke: '十三畫', level: '吉',   tier: 'ji',       summary: '天賦吉運，能得人望，善用智慧，必獲成功。' },
    14: { num: 14, stroke: '十四畫', level: '凶',   tier: 'xiong',    summary: '忍得苦難，必有後福，是成是敗，惟靠堅毅。' },
    15: { num: 15, stroke: '十五畫', level: '吉',   tier: 'ji',       summary: '謙恭做事，外得人和，大事成就，一門興隆。' },
    16: { num: 16, stroke: '十六畫', level: '吉',   tier: 'ji',       summary: '能獲眾望，成就大業，名利雙收，盟主四方。' },
    17: { num: 17, stroke: '十七畫', level: '吉',   tier: 'ji',       summary: '排除萬難，有貴人助，把握時機，可得成功。' },
    18: { num: 18, stroke: '十八畫', level: '吉',   tier: 'ji',       summary: '經商做事，順利昌隆，如能慎始，百事亨通。' },
    19: { num: 19, stroke: '十九畫', level: '凶',   tier: 'xiong',    summary: '成功雖早，慎防虧空，內外不和，障礙重重。' },
    20: { num: 20, stroke: '二十畫', level: '凶',   tier: 'xiong',    summary: '智高志大，歷盡艱難，焦心憂勞，進退兩難。' },

    21: { num: 21, stroke: '二十一畫', level: '吉',     tier: 'ji',       summary: '先歷困苦，後得幸福，霜雪梅花，春來怒放。' },
    22: { num: 22, stroke: '二十二畫', level: '凶',     tier: 'xiong',    summary: '秋草逢霜，懷才不遇，憂愁怨苦，事不如意。' },
    23: { num: 23, stroke: '二十三畫', level: '吉',     tier: 'ji',       summary: '旭日昇天，名顯四方，漸次進展，終成大業。' },
    24: { num: 24, stroke: '二十四畫', level: '吉',     tier: 'ji',       summary: '錦繡前程，須靠自力，多用智謀，能奏大功。' },
    25: { num: 25, stroke: '二十五畫', level: '吉',     tier: 'ji',       summary: '天時地利，只欠人和，講信修睦，即可成功。' },
    26: { num: 26, stroke: '二十六畫', level: '凶帶吉', tier: 'xiong_ji', summary: '波瀾起伏，千變萬化，凌駕萬難，必可成功。' },
    27: { num: 27, stroke: '二十七畫', level: '吉帶凶', tier: 'ji_xiong', summary: '一成一敗，一盛一衰，惟靠謹慎，可守成功。' },
    28: { num: 28, stroke: '二十八畫', level: '凶',     tier: 'xiong',    summary: '魚臨旱地，難逃惡運，此數大凶，不如更名。' },
    29: { num: 29, stroke: '二十九畫', level: '吉',     tier: 'ji',       summary: '如龍得雲，青雲直上，智謀奮進，才略奏功。' },
    30: { num: 30, stroke: '三十畫',   level: '吉帶凶', tier: 'ji_xiong', summary: '吉凶參半，得失相伴，投機取巧，如賭一樣。' },

    31: { num: 31, stroke: '三十一畫', level: '吉',     tier: 'ji',       summary: '此數大吉，名利雙收，漸進向上，大業成就。' },
    32: { num: 32, stroke: '三十二畫', level: '吉',     tier: 'ji',       summary: '池中之龍，風雲際會，一躍上天，成功可望。' },
    33: { num: 33, stroke: '三十三畫', level: '吉',     tier: 'ji',       summary: '意氣用事，人和必失，如能慎始，必可昌隆。' },
    34: { num: 34, stroke: '三十四畫', level: '凶',     tier: 'xiong',    summary: '災難不絕，難望成功，此數大凶，不如更名。' },
    35: { num: 35, stroke: '三十五畫', level: '吉',     tier: 'ji',       summary: '處事嚴謹，進退保守，學智兼具，成就非凡。' },
    36: { num: 36, stroke: '三十六畫', level: '凶',     tier: 'xiong',    summary: '波瀾重疊，常陷窮困，動不如靜，有才無命。' },
    37: { num: 37, stroke: '三十七畫', level: '吉',     tier: 'ji',       summary: '逢凶化吉，吉人天相，以德取眾，必成大功。' },
    38: { num: 38, stroke: '三十八畫', level: '凶帶吉', tier: 'xiong_ji', summary: '名雖可得，利則難獲，藝界發展，可望成功。' },
    39: { num: 39, stroke: '三十九畫', level: '吉',     tier: 'ji',       summary: '雲開見月，雖有勞碌，光明坦途，指日可期。' },
    40: { num: 40, stroke: '四十畫',   level: '吉帶凶', tier: 'ji_xiong', summary: '一盛一衰，浮沉不定，知難而退，自獲天佑。' },

    41: { num: 41, stroke: '四十一畫', level: '吉',     tier: 'ji',       summary: '天賦吉運，德望兼備，繼續努力，前途無限。' },
    42: { num: 42, stroke: '四十二畫', level: '吉帶凶', tier: 'ji_xiong', summary: '事業不專，十九不成，專心進取，可望成功。' },
    43: { num: 43, stroke: '四十三畫', level: '吉帶凶', tier: 'ji_xiong', summary: '雨夜之花，外祥內苦，忍耐自重，轉凶為吉。' },
    44: { num: 44, stroke: '四十四畫', level: '凶',     tier: 'xiong',    summary: '雖用心計，事難遂願，貪功好進，必招失敗。' },
    45: { num: 45, stroke: '四十五畫', level: '吉',     tier: 'ji',       summary: '楊柳遇春，綠葉發枝，沖破難關，一舉成名。' },
    46: { num: 46, stroke: '四十六畫', level: '凶',     tier: 'xiong',    summary: '坎坷不平，艱難重重，若無耐心，難望有成。' },
    47: { num: 47, stroke: '四十七畫', level: '吉',     tier: 'ji',       summary: '有貴人助，可成大業，雖遇不幸，浮沉不大。' },
    48: { num: 48, stroke: '四十八畫', level: '吉',     tier: 'ji',       summary: '美花豐實，鶴立雞群，名利俱全，繁榮富貴。' },
    49: { num: 49, stroke: '四十九畫', level: '凶',     tier: 'xiong',    summary: '遇吉則吉，遇凶則凶，惟靠謹慎，逢凶化吉。' },
    50: { num: 50, stroke: '五十畫',   level: '吉帶凶', tier: 'ji_xiong', summary: '吉凶互見，一成一敗，凶中有吉，吉中有凶。' },

    51: { num: 51, stroke: '五十一畫', level: '吉帶凶', tier: 'ji_xiong', summary: '一盛一衰，浮沉不常，自重自處，可保平安。' },
    52: { num: 52, stroke: '五十二畫', level: '吉',     tier: 'ji',       summary: '草木逢春，雨過天晴，渡過難關，即獲成功。' },
    53: { num: 53, stroke: '五十三畫', level: '吉帶凶', tier: 'ji_xiong', summary: '盛衰參半，外祥內苦，先吉後凶，先凶後吉。' },
    54: { num: 54, stroke: '五十四畫', level: '凶',     tier: 'xiong',    summary: '雖傾全力，難望成功，此數大凶，最好改名。' },
    55: { num: 55, stroke: '五十五畫', level: '吉帶凶', tier: 'ji_xiong', summary: '外觀隆昌，內隱禍患，克服難關，開出泰運。' },
    56: { num: 56, stroke: '五十六畫', level: '凶',     tier: 'xiong',    summary: '事與願違，終難成功，欲速不達，有始無終。' },
    57: { num: 57, stroke: '五十七畫', level: '凶帶吉', tier: 'xiong_ji', summary: '雖有困難，時來運轉，曠野枯草，春來花開。' },
    58: { num: 58, stroke: '五十八畫', level: '凶帶吉', tier: 'xiong_ji', summary: '半凶半吉，浮沉多端，始凶終吉，能保成功。' },
    59: { num: 59, stroke: '五十九畫', level: '凶',     tier: 'xiong',    summary: '遇事猶疑，難望成事，大刀闊斧，始可有成。' },
    60: { num: 60, stroke: '六十畫',   level: '凶',     tier: 'xiong',    summary: '黑暗無光，心迷意亂，出爾反爾，難定方針。' },

    61: { num: 61, stroke: '六十一畫', level: '吉帶凶', tier: 'ji_xiong', summary: '雲遮半月，內隱風波，應自謹慎，始保平安。' },
    62: { num: 62, stroke: '六十二畫', level: '凶',     tier: 'xiong',    summary: '煩悶懊惱，事業難展，自防災禍，始免困境。' },
    63: { num: 63, stroke: '六十三畫', level: '吉',     tier: 'ji',       summary: '萬物化育，繁榮之象，專心一意，必能成功。' },
    64: { num: 64, stroke: '六十四畫', level: '凶',     tier: 'xiong',    summary: '見異思遷，十九不成，徒勞無功，不好更名。' },
    65: { num: 65, stroke: '六十五畫', level: '吉',     tier: 'ji',       summary: '吉運自來，能享盛名，把握機會，必獲成功。' },
    66: { num: 66, stroke: '六十六畫', level: '凶',     tier: 'xiong',    summary: '黑夜漫長，進退維谷，內外不和，信用缺乏。' },
    67: { num: 67, stroke: '六十七畫', level: '吉',     tier: 'ji',       summary: '獨營事業，事事如意，功成名就，富貴自來。' },
    68: { num: 68, stroke: '六十八畫', level: '吉',     tier: 'ji',       summary: '思慮週祥，計劃力行，不失先機，可望成功。' },
    69: {
      num: 69,
      stroke: '六十九畫',
      level: '凶',
      tier: 'xiong',
      missingInPdf: true,
      summary: '動搖不安，常陷逆境，不得時運，難得利潤。',
      note: '原掃描檔第 2 頁漏印「六十九畫」，此處依同版本傳統八十一數理補齊為「凶」。'
    },
    70: { num: 70, stroke: '七十畫',   level: '凶',     tier: 'xiong',    summary: '慘淡經營，難免貧困，此數不吉，最好改名。' },

    71: { num: 71, stroke: '七十一畫', level: '吉帶凶', tier: 'ji_xiong', summary: '吉凶參半，惟賴勇氣，貫徹力行，始可成功。' },
    72: { num: 72, stroke: '七十二畫', level: '凶',     tier: 'xiong',    summary: '利害混集，凶多吉少，得而復失，難以安順。' },
    73: { num: 73, stroke: '七十三畫', level: '吉',     tier: 'ji',       summary: '安樂自來，自然吉祥，力行不懈，必能成功。' },
    74: { num: 74, stroke: '七十四畫', level: '凶',     tier: 'xiong',    summary: '利不及費，坐食山空，如無智謀，難望成功。' },
    75: { num: 75, stroke: '七十五畫', level: '吉帶凶', tier: 'ji_xiong', summary: '吉中帶凶，欲速不達，進不好守，可保安祥。' },
    76: { num: 76, stroke: '七十六畫', level: '凶',     tier: 'xiong',    summary: '此數大凶，破產之象，宜速改名，以避厄運。' },
    77: { num: 77, stroke: '七十七畫', level: '吉帶凶', tier: 'ji_xiong', summary: '先苦後甘，先甘後苦，如能守成，不致失敗。' },
    78: { num: 78, stroke: '七十八畫', level: '吉帶凶', tier: 'ji_xiong', summary: '有得有失，華而不實，須防劫財，始保安順。' },
    79: { num: 79, stroke: '七十九畫', level: '凶',     tier: 'xiong',    summary: '如走夜路，前途無光，希望不大，勞而無功。' },
    80: { num: 80, stroke: '八十畫',   level: '吉帶凶', tier: 'ji_xiong', summary: '得而復失，枉費心機，守成無貪，可保安穩。' },
    81: { num: 81, stroke: '八十一畫', level: '吉',     tier: 'ji',       summary: '最極之數，還本歸元，能得繁榮，發達成功。' }
  };

  // 為每條自動補齊 title（取詩籤第一句）與 advice（依四種原檔評級說明）
  const DEFAULT_ADVICE = {
    ji: '原檔評為純「吉」（未標記 ✕），屬於首選吉祥數理。',
    ji_xiong: '原檔評為「吉帶凶」（標記 ✕），吉中帶憂，行車與處事宜謹慎守成。',
    xiong_ji: '原檔評為「凶帶吉」（標記 ✕），波折較多但具轉機，選號時可斟酌是否避開。',
    xiong: '原檔評為「凶」（標記 ✕），傳統選號建議優先避開。'
  };

  Object.keys(NUMEROLOGY_81).forEach((key) => {
    const item = NUMEROLOGY_81[key];
    item.title = item.summary.split('，')[0];
    item.advice = item.note ? `${item.note} ${DEFAULT_ADVICE[item.tier]}` : DEFAULT_ADVICE[item.tier];
  });

  /**
   * 四碼數字相加對照表（1–36）：直接與同掃描檔一畫～三十六畫保持一致
   */
  const DIGIT_SUM_36 = {
    0: {
      num: 0,
      stroke: '零畫',
      level: '吉帶凶',
      tier: 'ji_xiong',
      title: '歸零之數',
      summary: '萬象歸空，無吉無凶，靜待起點。',
      advice: '僅出現於 0000（台灣正式車牌不會發行 0000）。'
    }
  };

  for (let i = 1; i <= 36; i++) {
    DIGIT_SUM_36[i] = { ...NUMEROLOGY_81[i] };
  }

  const SAMPLE_BATCH_TEXT = `監理服務網選號清單範例（可直接從網頁複製貼上）：
BQA-8888  $6,000
BQA-1688  $2,000
BQA-5678  $2,000
BQA-2357  $2,000
BQA-3579  $2,000
BQA-6689  $2,000
BQA-7788  $3,000
BQA-1234  $2,000
BQA-5981  $2,000
BQA-8023  $2,000
BQA-6159  $2,000
BQA-9365  $2,000
BQA-4428  $2,000
EAA-3165  $2,000
EAA-5268  $2,000
EAA-8160  $2,000`;

  const exported = {
    TIER_META,
    NUMEROLOGY_81,
    DIGIT_SUM_36,
    SAMPLE_BATCH_TEXT
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.PlateData = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
