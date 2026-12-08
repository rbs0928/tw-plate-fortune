/**
 * 台灣車牌吉凶鑑定所 — 前端互動控制模組
 */
(function () {
  'use strict';

  const { TIER_META, NUMEROLOGY_81, DIGIT_SUM_36, SAMPLE_BATCH_TEXT } = window.PlateData;
  const Calc = window.PlateCalculator;
  const Ocr = window.PlateOcr;

  const STORAGE_KEYS = {
    HISTORY: 'tw_plate_fortune_history_v1',
    ZERO_AS_81: 'tw_plate_fortune_zero_as_81_v1'
  };

  // 全域應用狀態
  const state = {
    zeroRemainderAs81: false,
    manualPlateStyle: null,
    currentStyle: 'private',
    lastSinglePlate: 'BQA-8888',
    history: [],
    ocrFiles: [],
    ocrFilter: 'all',
    ocrExcludeFour: false,
    ocrBusy: false,
    ocrNextId: 1,
    batchRawResults: [],
    batchFilter: 'all',
    batchExcludeFour: false,
    batchExcludeDigits: '',
    batchSort: 'score-desc',
    refTable: '81',
    refTier: 'all',
    refSearch: ''
  };

  // DOM 參考
  const el = {
    zeroAs81Toggle: document.getElementById('zeroAs81Toggle'),
    zeroRuleLabel: document.getElementById('zeroRuleLabel'),
    navTabs: document.querySelectorAll('.nav-tab'),
    tabPanels: document.querySelectorAll('.tab-panel'),

    // 單筆查詢
    platePreview: document.getElementById('platePreview'),
    plateChars: document.getElementById('plateChars'),
    stylePills: document.querySelectorAll('.style-pill'),
    singleForm: document.getElementById('singleForm'),
    plateInput: document.getElementById('plateInput'),
    singleError: document.getElementById('singleError'),
    sampleBtns: document.querySelectorAll('[data-sample]'),
    historySection: document.getElementById('historySection'),
    historyChips: document.getElementById('historyChips'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),

    // 單筆結果
    verdictHero: document.getElementById('verdictHero'),
    verdictTitle: document.getElementById('verdictTitle'),
    verdictScore: document.getElementById('verdictScore'),
    verdictSummary: document.getElementById('verdictSummary'),
    verdictNotice: document.getElementById('verdictNotice'),
    fortuneSeal: document.getElementById('fortuneSeal'),

    m81Badge: document.getElementById('m81Badge'),
    m81Num: document.getElementById('m81Num'),
    m81Title: document.getElementById('m81Title'),
    m81Summary: document.getElementById('m81Summary'),
    m81Formula: document.getElementById('m81Formula'),
    m81Advice: document.getElementById('m81Advice'),

    mSumBadge: document.getElementById('mSumBadge'),
    mSumNum: document.getElementById('mSumNum'),
    mSumTitle: document.getElementById('mSumTitle'),
    mSumSummary: document.getElementById('mSumSummary'),
    mSumFormula: document.getElementById('mSumFormula'),
    mSumAdvice: document.getElementById('mSumAdvice'),

    // 相片／檔案 OCR 辨識
    ocrDropzone: document.getElementById('ocrDropzone'),
    ocrPickBtn: document.getElementById('ocrPickBtn'),
    ocrCameraBtn: document.getElementById('ocrCameraBtn'),
    ocrFileInput: document.getElementById('ocrFileInput'),
    ocrCameraInput: document.getElementById('ocrCameraInput'),
    ocrEnhancedToggle: document.getElementById('ocrEnhancedToggle'),
    ocrClearAllBtn: document.getElementById('ocrClearAllBtn'),
    ocrProgressBox: document.getElementById('ocrProgressBox'),
    ocrProgressText: document.getElementById('ocrProgressText'),
    ocrProgressPct: document.getElementById('ocrProgressPct'),
    ocrProgressFill: document.getElementById('ocrProgressFill'),
    ocrFileSection: document.getElementById('ocrFileSection'),
    ocrFileList: document.getElementById('ocrFileList'),
    ocrKpiGrid: document.getElementById('ocrKpiGrid'),
    ocrKpiTotal: document.getElementById('ocrKpiTotal'),
    ocrKpiDoubleLucky: document.getElementById('ocrKpiDoubleLucky'),
    ocrKpiAnyLucky: document.getElementById('ocrKpiAnyLucky'),
    ocrKpiDoubleBad: document.getElementById('ocrKpiDoubleBad'),
    ocrResultsCard: document.getElementById('ocrResultsCard'),
    ocrFilterPills: document.querySelectorAll('#ocrFilterPills .filter-pill'),
    ocrExcludeFourCheck: document.getElementById('ocrExcludeFourCheck'),
    ocrSendToBatchBtn: document.getElementById('ocrSendToBatchBtn'),
    ocrCopyBtn: document.getElementById('ocrCopyBtn'),
    ocrTableBody: document.getElementById('ocrTableBody'),

    // 批次篩選
    batchInput: document.getElementById('batchInput'),
    runBatchBtn: document.getElementById('runBatchBtn'),
    jumpToOcrBtn: document.getElementById('jumpToOcrBtn'),
    loadSampleBtn: document.getElementById('loadSampleBtn'),
    clearBatchBtn: document.getElementById('clearBatchBtn'),
    copyLuckyBtn: document.getElementById('copyLuckyBtn'),
    exportCsvBtn: document.getElementById('exportCsvBtn'),
    batchKpiGrid: document.getElementById('batchKpiGrid'),
    kpiTotal: document.getElementById('kpiTotal'),
    kpiDoubleLucky: document.getElementById('kpiDoubleLucky'),
    kpiAnyLucky: document.getElementById('kpiAnyLucky'),
    kpiDoubleBad: document.getElementById('kpiDoubleBad'),
    batchResultCard: document.getElementById('batchResultCard'),
    batchFilterPills: document.querySelectorAll('#batchFilterPills .filter-pill'),
    excludeFourCheck: document.getElementById('excludeFourCheck'),
    excludeDigitsInput: document.getElementById('excludeDigitsInput'),
    batchSortSelect: document.getElementById('batchSortSelect'),
    batchTableBody: document.getElementById('batchTableBody'),

    // 對照表
    refTableSwitch: document.querySelectorAll('#refTableSwitch .filter-pill'),
    refTierFilter: document.querySelectorAll('#refTierFilter .filter-pill'),
    refSearchInput: document.getElementById('refSearchInput'),
    refGrid: document.getElementById('refGrid'),

    toast: document.getElementById('toast')
  };

  let toastTimer = null;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove('show');
    }, 2400);
  }

  function getCalcOptions() {
    return { zeroRemainderAs81: state.zeroRemainderAs81 };
  }

  /* =========================================================================
     儲存設定與歷史紀錄
     ========================================================================= */
  function loadPersistedState() {
    try {
      const savedRule = localStorage.getItem(STORAGE_KEYS.ZERO_AS_81);
      if (savedRule === 'true') {
        state.zeroRemainderAs81 = true;
      }
      const savedHistory = JSON.parse(localStorage.getItem(STORAGE_KEYS.HISTORY) || '[]');
      if (Array.isArray(savedHistory)) {
        state.history = savedHistory.slice(0, 10);
      }
    } catch (_) {
      // 忽略瀏覽器隱私模式 storage 存取錯誤
    }

    el.zeroAs81Toggle.checked = state.zeroRemainderAs81;
    updateZeroRuleLabel();
    renderHistory();
  }

  function saveHistory(plateText) {
    const next = [plateText, ...state.history.filter((item) => item !== plateText)].slice(0, 10);
    state.history = next;
    try {
      localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(next));
    } catch (_) {}
    renderHistory();
  }

  function renderHistory() {
    if (!state.history.length) {
      el.historySection.hidden = true;
      return;
    }
    el.historySection.hidden = false;
    el.historyChips.innerHTML = state.history
      .map(
        (plate) =>
          `<button type="button" class="chip-btn" data-history="${escapeHtml(plate)}">${escapeHtml(plate)}</button>`
      )
      .join('');
  }

  function updateZeroRuleLabel() {
    el.zeroRuleLabel.textContent = state.zeroRemainderAs81
      ? '第 81 數（吉）'
      : '第 80 數（吉帶凶）';
  }

  /* =========================================================================
     分頁切換
     ========================================================================= */
  function switchTab(tabName) {
    el.navTabs.forEach((btn) => {
      const isActive = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
    el.tabPanels.forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });
  }

  /* =========================================================================
     車牌樣式視覺化
     ========================================================================= */
  function applyPlateStyle(styleName) {
    state.currentStyle = styleName;
    el.platePreview.className = `tw-plate plate-${styleName}`;
    el.stylePills.forEach((pill) => {
      pill.classList.toggle('active', pill.dataset.style === styleName);
    });
  }

  function renderPlatePreview(rawText, allowAutoStyle) {
    const parsed = Calc.parsePlateInput(rawText);
    if (!parsed.valid) {
      const display = Calc.toHalfWidth(rawText) || 'ABC-8888';
      el.plateChars.innerHTML = `<span>${escapeHtml(display)}</span>`;
      return;
    }

    if (parsed.hasHyphen) {
      el.plateChars.innerHTML = `<span>${escapeHtml(parsed.leftPart)}</span><span class="plate-hyphen">-</span><span>${escapeHtml(parsed.rightPart)}</span>`;
    } else {
      el.plateChars.innerHTML = `<span>${escapeHtml(parsed.normalized)}</span>`;
    }

    if (allowAutoStyle && !state.manualPlateStyle) {
      applyPlateStyle(parsed.detectedStyle);
    }
  }

  /* =========================================================================
     TAB 1: 單筆查詢渲染
     ========================================================================= */
  function runSingleEvaluation(rawInput, { addToHistory = false } = {}) {
    const result = Calc.evaluatePlate(rawInput, getCalcOptions());
    if (!result.valid) {
      el.singleError.textContent = result.error;
      el.singleError.classList.add('visible');
      return false;
    }

    el.singleError.classList.remove('visible');
    state.lastSinglePlate = result.plate.normalized;
    renderPlatePreview(result.plate.normalized, true);

    if (addToHistory) {
      saveHistory(result.plate.normalized);
    }

    // 綜合評定
    const { combined, method81, methodSum, plate } = result;
    el.verdictHero.className = `verdict-hero ${combined.badgeClass}`;
    el.verdictTitle.textContent = combined.label;
    el.verdictScore.textContent = `綜合 ${combined.score} 分`;
    el.verdictSummary.textContent = combined.summary;
    el.fortuneSeal.textContent = combined.seal;

    const notices = [];
    if (!plate.isFourDigits) {
      notices.push(`目前輸入為 ${plate.digits.length} 位數字（${plate.digits}），系統已依相同邏輯計算。`);
    }
    if (result.hasFour) {
      notices.push('號碼內含數字「4」，若介意民俗諧音可一併斟酌。');
    }
    el.verdictNotice.innerHTML = notices
      .map((n) => `<div class="note-pill">${escapeHtml(n)}</div>`)
      .join('');

    // 演算法一：81 數理
    el.m81Badge.className = `tier-badge ${method81.badgeClass}`;
    el.m81Badge.textContent = method81.level;
    el.m81Num.className = `method-num-circle ${method81.badgeClass}`;
    el.m81Num.textContent = method81.resultNum;
    el.m81Title.textContent = `${method81.stroke || '第 ' + method81.resultNum + ' 數'}（${method81.level}）`;
    el.m81Summary.textContent = method81.summary;
    el.m81Formula.textContent = `算式：${method81.formulaText}`;
    el.m81Advice.textContent = method81.advice;

    // 演算法二：四碼相加
    el.mSumBadge.className = `tier-badge ${methodSum.badgeClass}`;
    el.mSumBadge.textContent = methodSum.level;
    el.mSumNum.className = `method-num-circle ${methodSum.badgeClass}`;
    el.mSumNum.textContent = methodSum.resultNum;
    el.mSumTitle.textContent = `總和 ${methodSum.resultNum}・${methodSum.stroke || ''}（${methodSum.level}）`;
    el.mSumSummary.textContent = methodSum.summary;
    el.mSumFormula.textContent = `算式：${methodSum.formulaText}（${methodSum.tableUsed}）`;
    el.mSumAdvice.textContent = methodSum.advice;

    return true;
  }

  /* =========================================================================
     TAB 2: 相片／檔案 OCR 自動辨識
     ========================================================================= */
  function setOcrProgress(visible, text = '', percent = 0) {
    el.ocrProgressBox.hidden = !visible;
    if (visible) {
      const clamped = Math.max(0, Math.min(100, Math.round(percent)));
      el.ocrProgressText.textContent = text;
      el.ocrProgressPct.textContent = `${clamped}%`;
      el.ocrProgressFill.style.width = `${clamped}%`;
    }
  }

  function getAggregatedOcrPlates() {
    const map = new Map();
    for (const fileEntry of state.ocrFiles) {
      for (const plate of fileEntry.plates) {
        if (!map.has(plate)) {
          map.set(plate, new Set());
        }
        map.get(plate).add(fileEntry.fileName);
      }
    }

    const opts = getCalcOptions();
    const list = [];
    for (const [plate, sources] of map.entries()) {
      const evaluated = Calc.evaluatePlate(plate, opts);
      if (evaluated.valid) {
        list.push({
          ...evaluated,
          sources: Array.from(sources)
        });
      }
    }

    return list.sort(
      (a, b) =>
        b.combined.score - a.combined.score ||
        b.method81.score - a.method81.score ||
        a.plate.normalized.localeCompare(b.plate.normalized)
    );
  }

  function getFilteredOcrResults(allList) {
    return allList.filter((item) => {
      if (state.ocrExcludeFour && item.hasFour) return false;
      if (state.ocrFilter === 'double-lucky') return item.combined.isDoubleLucky;
      if (state.ocrFilter === 'no-bad') {
        return item.method81.tier !== 'xiong' && item.methodSum.tier !== 'xiong';
      }
      return true;
    });
  }

  function getVerdictBadgeClass(combined) {
    if (combined.isDoubleLucky) return 'tier-ji';
    if (combined.category === 'ji-mixed') return 'tier-good';
    if (combined.category === 'double-bad') return 'tier-xiong';
    if (combined.category === 'mixed-bad') return 'tier-xiong-ji';
    return 'tier-ji-xiong';
  }

  function renderOcrView() {
    const hasFiles = state.ocrFiles.length > 0;
    el.ocrClearAllBtn.hidden = !hasFiles;
    el.ocrFileSection.hidden = !hasFiles;

    if (!hasFiles) {
      el.ocrKpiGrid.hidden = true;
      el.ocrResultsCard.hidden = true;
      el.ocrFileList.innerHTML = '';
      el.ocrTableBody.innerHTML = '';
      return;
    }

    const opts = getCalcOptions();

    // 1. 渲染每個已匯入檔案的預覽卡片
    el.ocrFileList.innerHTML = state.ocrFiles
      .map((entry) => {
        const thumbHtml = entry.thumbnail
          ? `<img class="ocr-thumb" src="${entry.thumbnail}" alt="${escapeHtml(entry.fileName)}" />`
          : `<div class="ocr-thumb-placeholder">${entry.fileType === 'pdf' ? 'PDF' : 'TXT'}</div>`;

        const chipsHtml = entry.plates.length
          ? `<div class="ocr-chip-list">${entry.plates
              .map((plate) => {
                const ev = Calc.evaluatePlate(plate, opts);
                const luckyCls = ev.valid && ev.combined.isDoubleLucky ? 'chip-double-ji' : '';
                return `
                  <span class="ocr-plate-chip ${luckyCls}">
                    <span>${escapeHtml(plate)}</span>
                    <button type="button" data-ocr-del-plate="${escapeHtml(plate)}" data-ocr-file-id="${entry.id}" title="移除此車牌" aria-label="移除 ${escapeHtml(plate)}">×</button>
                  </span>
                `;
              })
              .join('')}</div>`
          : '';

        const noteText = entry.error || entry.note || '';
        const noteHtml = noteText ? `<p class="ocr-file-note">${escapeHtml(noteText)}</p>` : '';

        const rawHtml = entry.rawText
          ? `<details class="ocr-raw-details"><summary>查看原始辨識文字</summary><pre>${escapeHtml(entry.rawText.slice(0, 1500))}</pre></details>`
          : '';

        return `
          <article class="ocr-file-card">
            <div class="ocr-file-top">
              ${thumbHtml}
              <div class="ocr-file-meta">
                <div class="ocr-file-name">${escapeHtml(entry.fileName)}</div>
                <div class="ocr-file-count">辨識出 <strong>${entry.plates.length}</strong> 組車牌</div>
              </div>
              <button type="button" class="ocr-file-remove" data-ocr-del-file="${entry.id}" title="移除此檔案" aria-label="移除檔案">×</button>
            </div>
            ${chipsHtml}
            ${noteHtml}
            ${rawHtml}
          </article>
        `;
      })
      .join('');

    // 2. 彙整去重後自動判別所有車牌吉凶
    const allEvaluated = getAggregatedOcrPlates();
    if (!allEvaluated.length) {
      el.ocrKpiGrid.hidden = true;
      el.ocrResultsCard.hidden = true;
      return;
    }

    el.ocrKpiTotal.textContent = String(allEvaluated.length);
    el.ocrKpiDoubleLucky.textContent = String(allEvaluated.filter((x) => x.combined.isDoubleLucky).length);
    el.ocrKpiAnyLucky.textContent = String(allEvaluated.filter((x) => x.method81.isLucky || x.methodSum.isLucky).length);
    el.ocrKpiDoubleBad.textContent = String(allEvaluated.filter((x) => x.combined.category === 'double-bad').length);
    el.ocrKpiGrid.hidden = false;
    el.ocrResultsCard.hidden = false;

    const filtered = getFilteredOcrResults(allEvaluated);
    if (!filtered.length) {
      el.ocrTableBody.innerHTML = `
        <tr>
          <td colspan="6" class="empty-state">目前篩選條件下沒有符合的辨識車牌，請調整上方篩選條件。</td>
        </tr>
      `;
      return;
    }

    el.ocrTableBody.innerHTML = filtered
      .map((item, idx) => {
        const miniStyle =
          item.plate.detectedStyle === 'electric'
            ? 'mini-electric'
            : item.plate.detectedStyle === 'taxi'
            ? 'mini-taxi'
            : '';
        const verdictClass = getVerdictBadgeClass(item.combined);
        return `
          <tr>
            <td>${idx + 1}</td>
            <td>
              <button type="button" class="plate-mini ${miniStyle}" data-inspect="${escapeHtml(item.plate.normalized)}" title="點擊前往單筆詳細檢視">
                ${escapeHtml(item.plate.normalized)}
              </button>
            </td>
            <td>
              <span class="tier-badge ${verdictClass}">${escapeHtml(item.combined.label)}</span>
              ${item.hasFour ? '<span class="cell-sub">含數字 4</span>' : ''}
            </td>
            <td>
              <span class="tier-badge ${item.method81.badgeClass}">${escapeHtml(item.method81.level)}</span>
              <span class="cell-sub">第 ${item.method81.resultNum} 數・${escapeHtml(item.method81.title)}</span>
            </td>
            <td>
              <span class="tier-badge ${item.methodSum.badgeClass}">${escapeHtml(item.methodSum.level)}</span>
              <span class="cell-sub">總和 ${item.methodSum.resultNum}・${escapeHtml(item.methodSum.title)}</span>
            </td>
            <td><span class="cell-sub" style="margin-top:0;">${escapeHtml(item.sources.join('、'))}</span></td>
          </tr>
        `;
      })
      .join('');
  }

  async function handleOcrFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    if (state.ocrBusy) {
      showToast('正在辨識前一批檔案，請稍候完成後再匯入。');
      return;
    }

    state.ocrBusy = true;
    const enhancedMode = Boolean(el.ocrEnhancedToggle.checked);
    let newlyFound = 0;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const prefix = `(${i + 1}/${files.length}) ${file.name}`;
        setOcrProgress(true, `準備辨識 ${prefix}...`, Math.round((i / files.length) * 100));

        try {
          const res = await Ocr.processFile(file, {
            enhancedMode,
            onProgress: ({ stage, percent }) => {
              const overall = ((i + (percent || 0) / 100) / files.length) * 100;
              setOcrProgress(true, `${prefix} — ${stage}`, overall);
            }
          });
          newlyFound += res.plates.length;
          state.ocrFiles.unshift({
            id: state.ocrNextId++,
            ...res,
            error: ''
          });
        } catch (err) {
          state.ocrFiles.unshift({
            id: state.ocrNextId++,
            fileName: file.name,
            fileType: 'unknown',
            thumbnail: '',
            plates: [],
            rawText: '',
            note: '',
            error: err && err.message ? err.message : '檔案處理失敗'
          });
        }

        renderOcrView();
      }

      setOcrProgress(true, '全部辨識完成！', 100);
      setTimeout(() => setOcrProgress(false), 900);

      if (newlyFound > 0) {
        showToast(`辨識完成！本次共偵測到 ${newlyFound} 組車牌號碼`);
      } else {
        showToast('已完成掃描，但未辨識到車牌；可嘗試勾選「實景照片強化掃描」再試。');
      }
    } finally {
      state.ocrBusy = false;
      el.ocrFileInput.value = '';
      el.ocrCameraInput.value = '';
    }
  }

  function inspectPlateInSingle(plate) {
    state.manualPlateStyle = null;
    el.plateInput.value = plate;
    runSingleEvaluation(plate, { addToHistory: true });
    switchTab('single');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function copyOcrResults() {
    const rows = getFilteredOcrResults(getAggregatedOcrPlates());
    if (!rows.length) return;
    const text = rows
      .map(
        (r) =>
          `${r.plate.normalized}（${r.combined.label}｜81數理:${r.method81.resultNum}${r.method81.level}｜四碼和:${r.methodSum.resultNum}${r.methodSum.level}）`
      )
      .join('\n');

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const tmp = document.createElement('textarea');
        tmp.value = text;
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand('copy');
        document.body.removeChild(tmp);
      }
      showToast(`已複製 ${rows.length} 筆辨識結果到剪貼簿`);
    } catch (_) {
      showToast('複製失敗，請改用「送入批次篩選／匯出 CSV」');
    }
  }

  function sendOcrToBatch() {
    const all = getAggregatedOcrPlates();
    if (!all.length) return;
    el.batchInput.value = all.map((x) => x.plate.normalized).join('\n');
    runBatchAnalysis();
    switchTab('batch');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* =========================================================================
     TAB 3: 批次篩選渲染與匯出
     ========================================================================= */
  function getFilteredBatchResults() {
    const customExcluded = state.batchExcludeDigits.replace(/\D/g, '').split('');
    const excludeSet = new Set(customExcluded);
    if (state.batchExcludeFour) {
      excludeSet.add('4');
    }

    let list = state.batchRawResults.filter((item) => {
      // 數字排除檢查
      if (excludeSet.size > 0) {
        for (const digit of excludeSet) {
          if (item.plate.digits.includes(digit)) return false;
        }
      }

      // 條件篩選
      switch (state.batchFilter) {
        case 'double-lucky':
          return item.combined.isDoubleLucky;
        case '81-lucky':
          return item.method81.isLucky;
        case 'sum-lucky':
          return item.methodSum.isLucky;
        case 'no-bad':
          return (
            item.method81.tier !== 'xiong' &&
            item.methodSum.tier !== 'xiong'
          );
        default:
          return true;
      }
    });

    // 排序
    list = [...list].sort((a, b) => {
      switch (state.batchSort) {
        case 'm81-desc':
          return b.method81.score - a.method81.score || b.combined.score - a.combined.score;
        case 'sum-desc':
          return b.methodSum.score - a.methodSum.score || b.combined.score - a.combined.score;
        case 'plate-asc':
          return a.plate.normalized.localeCompare(b.plate.normalized);
        case 'score-desc':
        default:
          return (
            b.combined.score - a.combined.score ||
            b.method81.score - a.method81.score ||
            a.plate.normalized.localeCompare(b.plate.normalized)
          );
      }
    });

    return list;
  }

  function renderBatchView() {
    const all = state.batchRawResults;
    if (!all.length) {
      el.batchKpiGrid.hidden = true;
      el.batchResultCard.hidden = true;
      el.copyLuckyBtn.disabled = true;
      el.exportCsvBtn.disabled = true;
      return;
    }

    // KPI 統計
    const doubleLuckyCount = all.filter((x) => x.combined.isDoubleLucky).length;
    const anyLuckyCount = all.filter((x) => x.method81.isLucky || x.methodSum.isLucky).length;
    const doubleBadCount = all.filter((x) => x.combined.category === 'double-bad').length;

    el.kpiTotal.textContent = String(all.length);
    el.kpiDoubleLucky.textContent = String(doubleLuckyCount);
    el.kpiAnyLucky.textContent = String(anyLuckyCount);
    el.kpiDoubleBad.textContent = String(doubleBadCount);
    el.batchKpiGrid.hidden = false;
    el.batchResultCard.hidden = false;

    const filtered = getFilteredBatchResults();
    el.copyLuckyBtn.disabled = filtered.length === 0;
    el.exportCsvBtn.disabled = filtered.length === 0;

    if (!filtered.length) {
      el.batchTableBody.innerHTML = `
        <tr>
          <td colspan="6" class="empty-state">目前篩選條件下沒有符合的車牌號碼，請放寬篩選條件再試。</td>
        </tr>
      `;
      return;
    }

    el.batchTableBody.innerHTML = filtered
      .map((item, idx) => {
        const miniStyle =
          item.plate.detectedStyle === 'electric'
            ? 'mini-electric'
            : item.plate.detectedStyle === 'taxi'
            ? 'mini-taxi'
            : '';

        const verdictClass = item.combined.isDoubleLucky
          ? 'tier-ji'
          : item.combined.category === 'ji-mixed'
          ? 'tier-good'
          : item.combined.category === 'double-bad'
          ? 'tier-xiong'
          : item.combined.category === 'mixed-bad'
          ? 'tier-xiong-ji'
          : 'tier-ji-xiong';

        return `
          <tr>
            <td>${idx + 1}</td>
            <td>
              <button type="button" class="plate-mini ${miniStyle}" data-inspect="${escapeHtml(item.plate.normalized)}" title="點擊前往單筆詳細解析">
                ${escapeHtml(item.plate.normalized)}
              </button>
            </td>
            <td>
              <span class="tier-badge ${verdictClass}">${escapeHtml(item.combined.label)}</span>
              ${item.hasFour ? '<span class="cell-sub">含數字 4</span>' : ''}
            </td>
            <td>
              <span class="tier-badge ${item.method81.badgeClass}">${escapeHtml(item.method81.level)}</span>
              <span class="cell-sub">第 ${item.method81.resultNum} 數・${escapeHtml(item.method81.title)}</span>
            </td>
            <td>
              <span class="tier-badge ${item.methodSum.badgeClass}">${escapeHtml(item.methodSum.level)}</span>
              <span class="cell-sub">總和 ${item.methodSum.resultNum}・${escapeHtml(item.methodSum.title)}</span>
            </td>
            <td><strong>${item.combined.score}</strong></td>
          </tr>
        `;
      })
      .join('');
  }

  function runBatchAnalysis() {
    const rawText = el.batchInput.value;
    const results = Calc.evaluateBatch(rawText, getCalcOptions());
    state.batchRawResults = results;

    if (!results.length) {
      showToast('找不到可辨識的車牌或四位數字，請檢查貼上內容。');
    } else {
      const doubleLucky = results.filter((x) => x.combined.isDoubleLucky).length;
      showToast(`已成功解析 ${results.length} 組車牌，其中 ${doubleLucky} 組為雙重皆吉！`);
    }
    renderBatchView();
  }

  function exportFilteredCsv() {
    const rows = getFilteredBatchResults();
    if (!rows.length) return;

    const header = [
      '車牌號碼',
      '綜合評定',
      '綜合評分',
      '81數理餘數',
      '81數理吉凶',
      '81數理標題',
      '四碼加總',
      '四碼相加吉凶',
      '四碼相加標題',
      '是否含4'
    ];

    const csvEscape = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [
      header.map(csvEscape).join(','),
      ...rows.map((r) =>
        [
          r.plate.normalized,
          r.combined.label,
          r.combined.score,
          r.method81.resultNum,
          r.method81.level,
          r.method81.title,
          r.methodSum.resultNum,
          r.methodSum.level,
          r.methodSum.title,
          r.hasFour ? '是' : '否'
        ]
          .map(csvEscape)
          .join(',')
      )
    ];

    // 加入 UTF-8 BOM 確保 Windows Excel 開啟繁體中文不亂碼
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `台灣車牌吉凶篩選結果_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`已匯出 ${rows.length} 筆結果為 CSV 檔案`);
  }

  async function copyFilteredPlates() {
    const rows = getFilteredBatchResults();
    if (!rows.length) return;

    const text = rows
      .map(
        (r) =>
          `${r.plate.normalized}（${r.combined.label}｜81數理:${r.method81.resultNum}${r.method81.level}｜四碼和:${r.methodSum.resultNum}${r.methodSum.level}）`
      )
      .join('\n');

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const tmp = document.createElement('textarea');
        tmp.value = text;
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand('copy');
        document.body.removeChild(tmp);
      }
      showToast(`已複製 ${rows.length} 筆車牌結果到剪貼簿`);
    } catch (_) {
      showToast('複製失敗，請改用「匯出 CSV」下載結果');
    }
  }

  /* =========================================================================
     TAB 3: 對照表速查渲染
     ========================================================================= */
  function renderReferenceTable() {
    const sourceObj = state.refTable === '81' ? NUMEROLOGY_81 : DIGIT_SUM_36;
    const keys = Object.keys(sourceObj)
      .map(Number)
      .filter((n) => n >= 1)
      .sort((a, b) => a - b);

    const keyword = state.refSearch.trim().toLowerCase();

    const filtered = keys
      .map((k) => sourceObj[k])
      .filter((entry) => {
        if (state.refTier !== 'all' && entry.tier !== state.refTier) return false;
        if (keyword) {
          const hay = `${entry.num} ${entry.stroke || ''} ${entry.level} ${entry.title} ${entry.summary}`.toLowerCase();
          return hay.includes(keyword);
        }
        return true;
      });

    if (!filtered.length) {
      el.refGrid.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;">沒有符合搜尋條件的數理項目。</div>`;
      return;
    }

    el.refGrid.innerHTML = filtered
      .map((entry) => {
        const meta = TIER_META[entry.tier];
        const xMark = meta.hasRedX
          ? '<span class="pdf-x-mark" title="原掃描檔標記紅色 ✕">✕</span>'
          : '';
        const noteHtml = entry.note
          ? `<p class="ref-note">${escapeHtml(entry.note)}</p>`
          : '';
        return `
          <article class="ref-item">
            <div class="ref-item-head">
              <span class="ref-num">${xMark}#${entry.num} ${escapeHtml(entry.stroke || '')}</span>
              <span class="tier-badge ${meta.badgeClass}">${escapeHtml(entry.level)}</span>
            </div>
            <p class="ref-summary">${escapeHtml(entry.summary)}</p>
            ${noteHtml}
          </article>
        `;
      })
      .join('');
  }

  /* =========================================================================
     事件綁定
     ========================================================================= */
  function bindEvents() {
    // 整除規則切換
    el.zeroAs81Toggle.addEventListener('change', () => {
      state.zeroRemainderAs81 = el.zeroAs81Toggle.checked;
      updateZeroRuleLabel();
      try {
        localStorage.setItem(STORAGE_KEYS.ZERO_AS_81, String(state.zeroRemainderAs81));
      } catch (_) {}

      runSingleEvaluation(state.lastSinglePlate, { addToHistory: false });
      if (state.ocrFiles.length > 0) {
        renderOcrView();
      }
      if (el.batchInput.value.trim() && state.batchRawResults.length > 0) {
        state.batchRawResults = Calc.evaluateBatch(el.batchInput.value, getCalcOptions());
        renderBatchView();
      }
      showToast(
        state.zeroRemainderAs81
          ? '已切換：整除（餘數 0）對應第 81 數（吉）'
          : '已切換：整除（餘數 0）對應第 80 數（吉帶凶）'
      );
    });

    // 分頁切換
    el.navTabs.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // 車牌樣式手動切換
    el.stylePills.forEach((pill) => {
      pill.addEventListener('click', () => {
        state.manualPlateStyle = pill.dataset.style;
        applyPlateStyle(pill.dataset.style);
      });
    });

    // 單筆即時預覽與送出
    el.plateInput.addEventListener('input', () => {
      state.manualPlateStyle = null;
      renderPlatePreview(el.plateInput.value, true);
    });

    el.singleForm.addEventListener('submit', (e) => {
      e.preventDefault();
      runSingleEvaluation(el.plateInput.value, { addToHistory: true });
    });

    // 範例快速填入
    el.sampleBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.manualPlateStyle = null;
        el.plateInput.value = btn.dataset.sample;
        runSingleEvaluation(btn.dataset.sample, { addToHistory: true });
      });
    });

    // 歷史紀錄點擊與清除
    el.historyChips.addEventListener('click', (e) => {
      const target = e.target.closest('[data-history]');
      if (!target) return;
      state.manualPlateStyle = null;
      const plate = target.dataset.history;
      el.plateInput.value = plate;
      runSingleEvaluation(plate, { addToHistory: false });
    });

    el.clearHistoryBtn.addEventListener('click', () => {
      state.history = [];
      try {
        localStorage.removeItem(STORAGE_KEYS.HISTORY);
      } catch (_) {}
      renderHistory();
      showToast('已清除最近查詢紀錄');
    });

    // 相片／檔案 OCR 匯入與互動
    el.ocrPickBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      el.ocrFileInput.click();
    });

    el.ocrCameraBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      el.ocrCameraInput.click();
    });

    el.ocrDropzone.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      el.ocrFileInput.click();
    });

    el.ocrDropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        el.ocrFileInput.click();
      }
    });

    el.ocrFileInput.addEventListener('change', () => {
      if (el.ocrFileInput.files && el.ocrFileInput.files.length) {
        handleOcrFiles(el.ocrFileInput.files);
      }
    });

    el.ocrCameraInput.addEventListener('change', () => {
      if (el.ocrCameraInput.files && el.ocrCameraInput.files.length) {
        handleOcrFiles(el.ocrCameraInput.files);
      }
    });

    ['dragenter', 'dragover'].forEach((evt) => {
      el.ocrDropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        el.ocrDropzone.classList.add('drag-over');
      });
    });

    ['dragleave', 'drop'].forEach((evt) => {
      el.ocrDropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        el.ocrDropzone.classList.remove('drag-over');
      });
    });

    el.ocrDropzone.addEventListener('drop', (e) => {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) {
        handleOcrFiles(files);
      }
    });

    // 支援 Ctrl+V 直接貼上截圖進行 OCR 辨識
    window.addEventListener('paste', (e) => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      const imageFiles = [];
      for (const item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
            const namedFile = new File(
              [blob],
              `剪貼簿截圖_${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}.${ext}`,
              { type: blob.type }
            );
            imageFiles.push(namedFile);
          }
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        switchTab('ocr');
        handleOcrFiles(imageFiles);
      }
    });

    el.ocrClearAllBtn.addEventListener('click', () => {
      state.ocrFiles = [];
      renderOcrView();
      showToast('已清空全部辨識結果');
    });

    el.ocrFileList.addEventListener('click', (e) => {
      const delPlateBtn = e.target.closest('[data-ocr-del-plate]');
      if (delPlateBtn) {
        const fileId = Number(delPlateBtn.dataset.ocrFileId);
        const plate = delPlateBtn.dataset.ocrDelPlate;
        const targetFile = state.ocrFiles.find((f) => f.id === fileId);
        if (targetFile) {
          targetFile.plates = targetFile.plates.filter((p) => p !== plate);
          renderOcrView();
        }
        return;
      }

      const delFileBtn = e.target.closest('[data-ocr-del-file]');
      if (delFileBtn) {
        const fileId = Number(delFileBtn.dataset.ocrDelFile);
        state.ocrFiles = state.ocrFiles.filter((f) => f.id !== fileId);
        renderOcrView();
      }
    });

    el.ocrFilterPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        state.ocrFilter = pill.dataset.ocrfilter;
        el.ocrFilterPills.forEach((p) => p.classList.toggle('active', p === pill));
        renderOcrView();
      });
    });

    el.ocrExcludeFourCheck.addEventListener('change', () => {
      state.ocrExcludeFour = el.ocrExcludeFourCheck.checked;
      renderOcrView();
    });

    el.ocrSendToBatchBtn.addEventListener('click', sendOcrToBatch);
    el.ocrCopyBtn.addEventListener('click', copyOcrResults);

    el.ocrTableBody.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-inspect]');
      if (!btn) return;
      inspectPlateInSingle(btn.dataset.inspect);
    });

    // 批次篩選操作
    el.runBatchBtn.addEventListener('click', runBatchAnalysis);

    el.jumpToOcrBtn.addEventListener('click', () => {
      switchTab('ocr');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    el.loadSampleBtn.addEventListener('click', () => {
      el.batchInput.value = SAMPLE_BATCH_TEXT;
      runBatchAnalysis();
    });

    el.clearBatchBtn.addEventListener('click', () => {
      el.batchInput.value = '';
      state.batchRawResults = [];
      renderBatchView();
    });

    el.copyLuckyBtn.addEventListener('click', copyFilteredPlates);
    el.exportCsvBtn.addEventListener('click', exportFilteredCsv);

    el.batchFilterPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        state.batchFilter = pill.dataset.filter;
        el.batchFilterPills.forEach((p) => p.classList.toggle('active', p === pill));
        renderBatchView();
      });
    });

    el.excludeFourCheck.addEventListener('change', () => {
      state.batchExcludeFour = el.excludeFourCheck.checked;
      renderBatchView();
    });

    el.excludeDigitsInput.addEventListener('input', () => {
      state.batchExcludeDigits = el.excludeDigitsInput.value;
      renderBatchView();
    });

    el.batchSortSelect.addEventListener('change', () => {
      state.batchSort = el.batchSortSelect.value;
      renderBatchView();
    });

    // 點擊批次表格車牌跳轉單筆詳細檢視
    el.batchTableBody.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-inspect]');
      if (!btn) return;
      inspectPlateInSingle(btn.dataset.inspect);
    });

    // 對照表切換與搜尋
    el.refTableSwitch.forEach((pill) => {
      pill.addEventListener('click', () => {
        state.refTable = pill.dataset.reftable;
        el.refTableSwitch.forEach((p) => p.classList.toggle('active', p === pill));
        renderReferenceTable();
      });
    });

    el.refTierFilter.forEach((pill) => {
      pill.addEventListener('click', () => {
        state.refTier = pill.dataset.tier;
        el.refTierFilter.forEach((p) => p.classList.toggle('active', p === pill));
        renderReferenceTable();
      });
    });

    el.refSearchInput.addEventListener('input', () => {
      state.refSearch = el.refSearchInput.value;
      renderReferenceTable();
    });
  }

  // 初始化
  function init() {
    loadPersistedState();
    bindEvents();
    runSingleEvaluation(el.plateInput.value, { addToHistory: false });
    renderReferenceTable();
  }

  init();
})();
