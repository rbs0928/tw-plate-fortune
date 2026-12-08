/**
 * 台灣汽車車牌號碼解析與吉凶計算引擎
 * 支援瀏覽器直接載入與 Node.js 單元測試
 */
(function (root) {
  'use strict';

  const Data = (typeof module !== 'undefined' && module.exports)
    ? require('./data.js')
    : root.PlateData;

  const { TIER_META, NUMEROLOGY_81, DIGIT_SUM_36 } = Data;

  /**
   * 將全形字元轉為半形並清理多餘空白
   */
  function toHalfWidth(str) {
    return String(str || '')
      .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
      .replace(/\u3000/g, ' ')
      .replace(/[—–－﹣＿_]/g, '-')
      .trim()
      .toUpperCase();
  }

  /**
   * 偵測車牌可能對應的台灣車牌樣式
   */
  function detectPlateStyle(prefixLetters) {
    if (!prefixLetters) return 'private';
    if (/^E[A-Z]{2}$/.test(prefixLetters)) return 'electric';
    if (/^R[A-Z]{2}$/.test(prefixLetters)) return 'rental';
    if (/^T[A-Z]{2}$/.test(prefixLetters)) return 'taxi';
    return 'private';
  }

  /**
   * 解析單筆台灣車牌或純數字輸入
   * 支援格式：ABC-1234, ABC1234, AB-1234, 1234-AB, A1-2345, 1234 等
   */
  function parsePlateInput(raw) {
    const cleaned = toHalfWidth(raw).replace(/\s+/g, '');
    if (!cleaned) {
      return { valid: false, error: '請輸入車牌號碼或四位數字（例如：ABC-8888 或 8888）' };
    }

    // 1. 純數字（1~6 碼，主要為 4 碼）
    if (/^\d{1,6}$/.test(cleaned)) {
      return {
        valid: true,
        raw: cleaned,
        normalized: cleaned,
        leftPart: '',
        rightPart: cleaned,
        hasHyphen: false,
        digits: cleaned,
        letters: '',
        isFourDigits: cleaned.length === 4,
        detectedStyle: 'private'
      };
    }

    // 2. 含連字號格式：如 ABC-1234, AB-1234, 1234-AB, A1-2345, 2345-A1
    const hyphenMatch = cleaned.match(/^([A-Z0-9]{1,4})-([A-Z0-9]{1,4})$/);
    if (hyphenMatch) {
      const [, left, right] = hyphenMatch;
      let digits = '';
      let letters = '';

      if (/^\d+$/.test(right)) {
        digits = right;
        letters = left;
      } else if (/^\d+$/.test(left)) {
        digits = left;
        letters = right;
      } else {
        const allDigits = cleaned.replace(/\D/g, '');
        if (!allDigits) {
          return { valid: false, error: '車牌中找不到可計算的數字部分。' };
        }
        digits = allDigits;
        letters = cleaned.replace(/[^A-Z]/g, '');
      }

      return {
        valid: true,
        raw: cleaned,
        normalized: `${left}-${right}`,
        leftPart: left,
        rightPart: right,
        hasHyphen: true,
        digits,
        letters,
        isFourDigits: digits.length === 4,
        detectedStyle: detectPlateStyle(letters)
      };
    }

    // 3. 無連字號：英文在前 + 數字在後（ABC1234, AB1234）
    const alphaNumMatch = cleaned.match(/^([A-Z]{2,3})(\d{3,4})$/);
    if (alphaNumMatch) {
      const [, left, right] = alphaNumMatch;
      return {
        valid: true,
        raw: cleaned,
        normalized: `${left}-${right}`,
        leftPart: left,
        rightPart: right,
        hasHyphen: true,
        digits: right,
        letters: left,
        isFourDigits: right.length === 4,
        detectedStyle: detectPlateStyle(left)
      };
    }

    // 4. 無連字號：數字在前 + 英文在後（1234AB）
    const numAlphaMatch = cleaned.match(/^(\d{3,4})([A-Z]{2})$/);
    if (numAlphaMatch) {
      const [, left, right] = numAlphaMatch;
      return {
        valid: true,
        raw: cleaned,
        normalized: `${left}-${right}`,
        leftPart: left,
        rightPart: right,
        hasHyphen: true,
        digits: left,
        letters: right,
        isFourDigits: left.length === 4,
        detectedStyle: detectPlateStyle(right)
      };
    }

    // 5. 寬鬆擷取：只要裡面有連續 3~4 碼數字
    const fallbackDigits = cleaned.match(/\d{3,4}/);
    if (fallbackDigits) {
      const digits = fallbackDigits[0];
      const letters = cleaned.replace(/[^A-Z]/g, '');
      const normalized = letters ? `${letters}-${digits}` : digits;
      return {
        valid: true,
        raw: cleaned,
        normalized,
        leftPart: letters,
        rightPart: digits,
        hasHyphen: Boolean(letters),
        digits,
        letters,
        isFourDigits: digits.length === 4,
        detectedStyle: detectPlateStyle(letters)
      };
    }

    return {
      valid: false,
      error: '格式無法辨識，請輸入台灣車牌（如 BQA-8888、AB-1234）或數字（如 1688）。'
    };
  }

  /**
   * 格式化浮點數避免 JS 精度雜訊（如 0.4250000000000007 -> 0.425）
   */
  function formatDecimal(num, maxDigits = 4) {
    return Number(num.toFixed(maxDigits)).toString();
  }

  /**
   * 計算 81 數理吉凶（除以 80 取餘數法）
   */
  function calculateMethod81(digits, options = {}) {
    const zeroRemainderAs81 = Boolean(options.zeroRemainderAs81);
    const numValue = parseInt(digits, 10);
    const quotientInt = Math.floor(numValue / 80);
    const exactDiv = numValue / 80;
    const rawRemainder = numValue % 80;
    const decimalPart = rawRemainder / 80;

    let lookupNum;
    let isZeroRemainder = false;
    if (rawRemainder === 0) {
      isZeroRemainder = true;
      lookupNum = zeroRemainderAs81 ? 81 : 80;
    } else {
      lookupNum = rawRemainder;
    }

    const entry = NUMEROLOGY_81[lookupNum];
    const meta = TIER_META[entry.tier];

    let formulaText;
    let formulaDetail;
    if (isZeroRemainder) {
      formulaText = `${numValue} ÷ 80 = ${quotientInt}（整除，餘數 0 → 取第 ${lookupNum} 數）`;
      formulaDetail = `${numValue} 除以 80 剛好整除（餘數為 0），依目前設定對應第 ${lookupNum} 數。`;
    } else {
      const decStr = formatDecimal(decimalPart, 4);
      const divStr = formatDecimal(exactDiv, 4);
      formulaText = `${numValue} ÷ 80 = ${divStr} → ${decStr} × 80 = ${rawRemainder}`;
      formulaDetail = `即 ${numValue} = 80 × ${quotientInt} + ${rawRemainder}，餘數為 ${rawRemainder}，對應 81 數理第 ${lookupNum} 數。`;
    }

    return {
      method: '81-mod-80',
      numValue,
      quotientInt,
      rawRemainder,
      isZeroRemainder,
      resultNum: lookupNum,
      formulaText,
      formulaDetail,
      ...entry,
      score: meta.score,
      isLucky: meta.isLucky,
      badgeClass: meta.badgeClass
    };
  }

  /**
   * 計算四碼數字相加吉凶（1–36 對照表，超過 36 時退回 81 數理）
   */
  function calculateDigitSum(digits) {
    const digitList = digits.split('').map((d) => parseInt(d, 10));
    const sum = digitList.reduce((acc, n) => acc + n, 0);

    let entry;
    let tableUsed = '四碼相加對照表（1–36）';
    if (sum <= 36) {
      entry = DIGIT_SUM_36[sum];
    } else {
      const mod81 = ((sum - 1) % 81) + 1;
      entry = NUMEROLOGY_81[mod81];
      tableUsed = '81 數理延伸表（總和超過 36）';
    }

    const meta = TIER_META[entry.tier];
    const formulaText = `${digitList.join(' + ')} = ${sum}`;
    const formulaDetail = `將數字各位相加得到總和 ${sum}，對照${tableUsed}第 ${entry.num} 數。`;

    return {
      method: 'digit-sum',
      digitList,
      resultNum: sum,
      tableUsed,
      formulaText,
      formulaDetail,
      ...entry,
      score: meta.score,
      isLucky: meta.isLucky,
      badgeClass: meta.badgeClass
    };
  }

  /**
   * 雙重規則綜合評定（依據掃描檔四級：吉、吉帶凶、凶帶吉、凶）
   */
  function buildCombinedVerdict(res81, resSum) {
    const totalScore = Math.round((res81.score + resSum.score) / 2);
    const isMixed = (t) => t === 'ji_xiong' || t === 'xiong_ji';

    const bothJi = res81.tier === 'ji' && resSum.tier === 'ji';
    const oneJi = (res81.tier === 'ji') !== (resSum.tier === 'ji');
    const anyMixed = isMixed(res81.tier) || isMixed(resSum.tier);
    const bothMixed = isMixed(res81.tier) && isMixed(resSum.tier);

    if (bothJi) {
      return {
        label: '雙重皆吉',
        seal: '雙吉',
        category: 'double-ji',
        badgeClass: 'verdict-double-great',
        score: totalScore,
        isDoubleLucky: true,
        summary: '81 數理與四碼相加皆為原檔純「吉」（無 ✕ 標記），屬於萬中選一的極佳好牌！'
      };
    }

    if (oneJi && anyMixed) {
      return {
        label: '吉中帶平',
        seal: '偏吉',
        category: 'ji-mixed',
        badgeClass: 'verdict-double-good',
        score: totalScore,
        isDoubleLucky: false,
        summary: '一法為純「吉」，另一法為「吉帶凶／凶帶吉」，整體偏向正面，可視偏好斟酌。'
      };
    }

    if (oneJi) {
      return {
        label: '吉凶參半',
        seal: '參半',
        category: 'mixed',
        badgeClass: 'verdict-mixed',
        score: totalScore,
        isDoubleLucky: false,
        summary: '兩套演算法一「吉」一「凶」，建議依您較看重的規則或再挑雙吉號碼。'
      };
    }

    if (bothMixed) {
      return {
        label: '吉凶互見',
        seal: '互見',
        category: 'both-mixed',
        badgeClass: 'verdict-neutral',
        score: totalScore,
        isDoubleLucky: false,
        summary: '兩法皆落於「吉帶凶／凶帶吉」（原檔皆標記 ✕），雖非純凶但波動較多。'
      };
    }

    if (anyMixed) {
      return {
        label: '偏凶宜慎',
        seal: '偏凶',
        category: 'mixed-bad',
        badgeClass: 'verdict-neutral-bad',
        score: totalScore,
        isDoubleLucky: false,
        summary: '一法為「凶」、另一法為「吉帶凶／凶帶吉」，選號時建議優先換選其他吉號。'
      };
    }

    return {
      label: '雙重皆凶',
      seal: '宜避',
      category: 'double-bad',
      badgeClass: 'verdict-double-bad',
      score: totalScore,
      isDoubleLucky: false,
      summary: '兩套演算法皆為原檔「凶」（標記 ✕），強烈建議於選號時避開此組號碼。'
    };
  }

  /**
   * 完整評估單一車牌號碼
   */
  function evaluatePlate(rawInput, options = {}) {
    const parsed = parsePlateInput(rawInput);
    if (!parsed.valid) {
      return { valid: false, error: parsed.error };
    }

    const method81 = calculateMethod81(parsed.digits, options);
    const methodSum = calculateDigitSum(parsed.digits);
    const combined = buildCombinedVerdict(method81, methodSum);

    return {
      valid: true,
      plate: parsed,
      method81,
      methodSum,
      combined,
      hasFour: parsed.digits.includes('4')
    };
  }

  /**
   * 從批次貼上的文字（如監理服務網選號頁面）智慧擷取所有車牌號碼
   * 會自動略過金額（$2,000 / 6,000元）、日期（115/12/08）、時間等雜訊
   */
  function extractBatchPlates(rawText) {
    if (!rawText || !String(rawText).trim()) return [];

    // 轉半形並移除金額、日期、時間雜訊
    let sanitized = toHalfWidth(rawText)
      .replace(/(?:NT\$|\$|新台幣)\s*\d{1,3}(?:,\d{3})*/gi, ' ')
      .replace(/\d{1,3}(?:,\d{3})+\s*元?/g, ' ')
      .replace(/\b\d{2,4}\/\d{1,2}\/\d{1,2}\b/g, ' ')
      .replace(/\b\d{4}-\d{1,2}-\d{1,2}\b/g, ' ')
      .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ');

    const seen = new Set();
    const results = [];

    function addPlate(candidate) {
      const parsed = parsePlateInput(candidate);
      if (parsed.valid && !seen.has(parsed.normalized)) {
        seen.add(parsed.normalized);
        results.push(parsed.normalized);
      }
    }

    // 逐行解析，避免跨行誤拼英數
    const lines = sanitized.split(/[\r\n,;，；、|]+/);
    const fullPlateRegex = /\b(?:[A-Z]{2,3}-\d{3,4}|\d{3,4}-[A-Z]{2}|[A-Z]\d-\d{4}|\d{4}-[A-Z]\d|[A-Z]{2,3}\d{4}|\d{4}[A-Z]{2})\b/g;
    const standaloneDigitsRegex = /\b\d{4}\b/g;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      const plateMatches = trimmed.match(fullPlateRegex);
      if (plateMatches && plateMatches.length > 0) {
        plateMatches.forEach(addPlate);
        continue;
      }

      // 該行沒有英文+數字的完整車牌時，才擷取獨立四位數字
      const digitMatches = trimmed.match(standaloneDigitsRegex);
      if (digitMatches && digitMatches.length > 0) {
        digitMatches.forEach(addPlate);
      }
    }

    return results;
  }

  /**
   * OCR 專用台灣車牌智慧擷取器
   * 針對相片／截圖辨識常見誤差（中點 ·、空白、0/O、8/B、5/S、1/I/L）做安全校正，
   * 並濾除電話、網址、日期、金額等非車牌雜訊。
   */
  function extractPlatesFromOcrText(rawText) {
    if (!rawText || !String(rawText).trim()) return [];

    const DIGIT_TO_LETTER = { '0': 'O', '1': 'I', '2': 'Z', '4': 'A', '5': 'S', '6': 'G', '8': 'B' };
    const LETTER_TO_DIGIT = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', G: '6', B: '8' };

    function fixToDigits(token) {
      const realDigits = (token.match(/\d/g) || []).length;
      if (realDigits < 2) return null;
      let out = '';
      for (const ch of token) {
        if (/\d/.test(ch)) {
          out += ch;
        } else if (LETTER_TO_DIGIT[ch]) {
          out += LETTER_TO_DIGIT[ch];
        } else {
          return null;
        }
      }
      return /^\d{3,4}$/.test(out) ? out : null;
    }

    function fixToLetters(token, expectedLen) {
      const realLetters = (token.match(/[A-Z]/g) || []).length;
      const minLetters = expectedLen === 3 ? 2 : 2;
      if (realLetters < minLetters) return null;
      let out = '';
      for (const ch of token) {
        if (/[A-Z]/.test(ch)) {
          out += ch;
        } else if (expectedLen === 3 && DIGIT_TO_LETTER[ch]) {
          out += DIGIT_TO_LETTER[ch];
        } else {
          return null;
        }
      }
      return /^[A-Z]{2,3}$/.test(out) ? out : null;
    }

    // 清理網址、電話、日期、時間、金額與常見幣別／上下午雜訊
    let sanitized = toHalfWidth(rawText)
      .replace(/HTTPS?:\/\/\S+/gi, ' ')
      .replace(/\b09\d{2}[-\s]?\d{3}[-\s]?\d{3}\b/g, ' ')
      .replace(/\b0\d{1,2}[-\s]\d{3,4}[-\s]?\d{4}\b/g, ' ')
      .replace(/(?:NT\$|NTD|TWD|USD|\$|新台幣)\s*\d{1,3}(?:,\d{3})*/gi, ' ')
      .replace(/\d{1,3}(?:,\d{3})+\s*(?:元|NT|NTD|TWD)?\b/gi, ' ')
      .replace(/\b\d{2,4}\/\d{1,2}\/\d{1,2}\b/g, ' ')
      .replace(/\b\d{4}-\d{1,2}-\d{1,2}\b/g, ' ')
      .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?\b/gi, ' ')
      .replace(/\b(?:NT|NTD|TWD|USD|AM|PM)\b/gi, ' ');

    const seen = new Set();
    const alphaPlates = [];

    function addAlpha(candidate) {
      const parsed = parsePlateInput(candidate);
      if (parsed.valid && parsed.letters && !/^0+$/.test(parsed.digits) && !seen.has(parsed.normalized)) {
        seen.add(parsed.normalized);
        alphaPlates.push(parsed.normalized);
      }
    }

    const lines = sanitized.split(/[\r\n,;，；、|]+/);

    // 1. 優先偵測帶分隔符（- · • . _ ~ 或單一空白）的英數車牌（避免跨欄位多個空白誤拼）
    const pairRegex = /\b([A-Z0-9]{2,4})(?:\s?[-·•._~=]\s?| )([A-Z0-9]{2,4})\b/g;
    // 2. 緊連無分隔符的標準車牌（如 BQA8888, AB1234, 1234AB）
    const tightRegex = /\b(?:([A-Z]{2,3})([0-9OQDIlLSGB]{4})|([0-9OQDIlLSGB]{4})([A-Z]{2}))\b/g;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      let match;
      pairRegex.lastIndex = 0;
      while ((match = pairRegex.exec(line)) !== null) {
        const [, left, right] = match;

        // 舊式英數混碼：A1-2345 或 2345-A1
        if (/^[A-Z]\d$/.test(left) && right.length === 4) {
          const d = fixToDigits(right);
          if (d) { addAlpha(`${left}-${d}`); continue; }
        }
        if (left.length === 4 && /^[A-Z]\d$/.test(right)) {
          const d = fixToDigits(left);
          if (d) { addAlpha(`${d}-${right}`); continue; }
        }

        // 新式七碼 / 舊式六碼（英在前，數在後）：AAA-1234, AA-1234, AA-123
        if ((left.length === 2 || left.length === 3) && (right.length === 3 || right.length === 4)) {
          const l = fixToLetters(left, left.length);
          const d = fixToDigits(right);
          if (l && d && (l.length === 3 ? d.length === 4 : true)) {
            addAlpha(`${l}-${d}`);
            continue;
          }
        }

        // 舊式六碼（數在前，英在後）：1234-AA, 123-AA
        if ((left.length === 3 || left.length === 4) && right.length === 2) {
          const d = fixToDigits(left);
          const l = fixToLetters(right, 2);
          if (d && l) {
            addAlpha(`${d}-${l}`);
            continue;
          }
        }
      }

      tightRegex.lastIndex = 0;
      while ((match = tightRegex.exec(line)) !== null) {
        const [, l1, d1, d2, l2] = match;
        if (l1 && d1) {
          const fixedD = fixToDigits(d1);
          if (fixedD) addAlpha(`${l1}-${fixedD}`);
        } else if (d2 && l2) {
          const fixedD = fixToDigits(d2);
          if (fixedD) addAlpha(`${fixedD}-${l2}`);
        }
      }
    }

    // 若已辨識出完整英數車牌，直接回傳以避免純數字雜訊（如年份、金額）干擾
    if (alphaPlates.length > 0) {
      return alphaPlates;
    }

    // 若畫面中沒有英數車牌（例如只裁切了四位數字特寫），退回擷取獨立四位數字
    return extractBatchPlates(sanitized);
  }

  /**
   * 批次評估多筆車牌
   */
  function evaluateBatch(rawText, options = {}) {
    const plates = extractBatchPlates(rawText);
    return plates
      .map((p) => evaluatePlate(p, options))
      .filter((item) => item.valid);
  }

  const exported = {
    toHalfWidth,
    parsePlateInput,
    calculateMethod81,
    calculateDigitSum,
    buildCombinedVerdict,
    evaluatePlate,
    extractBatchPlates,
    extractPlatesFromOcrText,
    evaluateBatch
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.PlateCalculator = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
