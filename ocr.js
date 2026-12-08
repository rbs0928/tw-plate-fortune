/**
 * 台灣車牌相片與檔案自動辨識引擎（100% 瀏覽器本地端運算，不外傳圖片）
 * 支援格式：
 * - 相片／截圖：JPG, PNG, WEBP, BMP, GIF（透過 Tesseract.js + Canvas 影像增強）
 * - PDF 檔案：支援文字型 PDF（秒解）與掃描圖片型 PDF（自動轉影像 OCR）
 * - 純文字／表格檔：TXT, CSV, TSV
 */
(function (root) {
  'use strict';

  const Calc = root.PlateCalculator;

  const CDN = {
    TESSERACT: [
      'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
      'https://unpkg.com/tesseract.js@5/dist/tesseract.min.js'
    ],
    PDFJS: [
      {
        lib: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
        worker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
      },
      {
        lib: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
        worker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'
      }
    ]
  };

  let tesseractWorkerPromise = null;
  let pdfJsPromise = null;
  let activeProgressCallback = null;

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${url}"]`);
      if (existing) {
        if (existing.dataset.loaded === 'true') {
          resolve();
          return;
        }
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error(`載入失敗：${url}`)), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = url;
      script.async = true;
      script.onload = () => {
        script.dataset.loaded = 'true';
        resolve();
      };
      script.onerror = () => {
        script.remove();
        reject(new Error(`載入失敗：${url}`));
      };
      document.head.appendChild(script);
    });
  }

  async function loadScriptWithFallback(urls) {
    let lastError = null;
    for (const url of urls) {
      try {
        await loadScript(url);
        return url;
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error('無法載入辨識函式庫，請確認網路連線。');
  }

  async function ensureTesseractWorker(onProgress) {
    activeProgressCallback = onProgress || null;
    if (tesseractWorkerPromise) {
      return tesseractWorkerPromise;
    }

    tesseractWorkerPromise = (async () => {
      if (activeProgressCallback) {
        activeProgressCallback({ stage: '正在載入 OCR 辨識引擎（首次需下載約 4MB 模型）...', percent: 10 });
      }
      if (!root.Tesseract) {
        await loadScriptWithFallback(CDN.TESSERACT);
      }
      const worker = await root.Tesseract.createWorker('eng', 1, {
        logger: (m) => {
          if (!activeProgressCallback) return;
          if (m.status === 'loading tesseract core' || m.status === 'loading language traineddata') {
            const pct = Math.round(15 + (m.progress || 0) * 35);
            activeProgressCallback({ stage: '正在載入英數辨識模型（僅首次需要）...', percent: pct });
          } else if (m.status === 'recognizing text') {
            const pct = Math.round(50 + (m.progress || 0) * 48);
            activeProgressCallback({ stage: '正在辨識圖片中的車牌號碼...', percent: pct });
          }
        }
      });

      await worker.setParameters({
        preserve_interword_spaces: '1'
      });

      return worker;
    })().catch((err) => {
      tesseractWorkerPromise = null;
      throw err;
    });

    return tesseractWorkerPromise;
  }

  async function ensurePdfJs(onProgress) {
    if (pdfJsPromise) return pdfJsPromise;

    pdfJsPromise = (async () => {
      if (onProgress) {
        onProgress({ stage: '正在載入 PDF 解析引擎...', percent: 12 });
      }
      if (!root.pdfjsLib) {
        let loadedEntry = null;
        let lastErr = null;
        for (const entry of CDN.PDFJS) {
          try {
            await loadScript(entry.lib);
            loadedEntry = entry;
            break;
          } catch (err) {
            lastErr = err;
          }
        }
        if (!loadedEntry || !root.pdfjsLib) {
          throw lastErr || new Error('無法載入 PDF 解析引擎，請確認網路連線。');
        }
        root.pdfjsLib.GlobalWorkerOptions.workerSrc = loadedEntry.worker;
      }
      return root.pdfjsLib;
    })().catch((err) => {
      pdfJsPromise = null;
      throw err;
    });

    return pdfJsPromise;
  }

  /**
   * 讀取圖片檔案為 HTMLImageElement
   */
  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`無法讀取圖片檔案：${file.name}`));
      };
      img.src = url;
    });
  }

  /**
   * 產生縮圖 Data URL 供介面預覽
   */
  function createThumbnail(source, maxWidth = 360) {
    const srcW = source.naturalWidth || source.width;
    const srcH = source.naturalHeight || source.height;
    const scale = Math.min(1, maxWidth / Math.max(srcW, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(srcW * scale));
    canvas.height = Math.max(1, Math.round(srcH * scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  }

  /**
   * Otsu 自動最佳門檻值（針對車牌白底黑字／實拍照片強化對比）
   */
  function computeOtsuThreshold(grayData) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < grayData.length; i++) {
      hist[grayData[i]]++;
    }
    const total = grayData.length;
    let sum = 0;
    for (let t = 0; t < 256; t++) sum += t * hist[t];

    let sumB = 0;
    let wB = 0;
    let maxVar = -1;
    let threshold = 128;

    for (let t = 0; t < 256; t++) {
      wB += hist[t];
      if (wB === 0) continue;
      const wF = total - wB;
      if (wF === 0) break;
      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > maxVar) {
        maxVar = between;
        threshold = t;
      }
    }
    return threshold;
  }

  /**
   * 影像前處理：縮放至最佳 OCR 解析度並套用灰階對比或 Otsu 二值化
   */
  function preprocessSourceToCanvas(source, mode = 'contrast') {
    const srcW = source.naturalWidth || source.width;
    const srcH = source.naturalHeight || source.height;

    // 太小的截圖適度放大、過大的手機照片適度縮小以兼顧精度與速度
    let scale = 1;
    if (srcW > 1800) {
      scale = 1800 / srcW;
    } else if (srcW < 900) {
      scale = Math.min(2, 1400 / Math.max(srcW, 1));
    }

    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const pixelCount = width * height;
    const gray = new Uint8Array(pixelCount);

    let minG = 255;
    let maxG = 0;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const g = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      gray[p] = g;
      if (g < minG) minG = g;
      if (g > maxG) maxG = g;
    }

    const range = Math.max(1, maxG - minG);

    if (mode === 'binary') {
      // 先拉伸對比再計算 Otsu 二值化
      const stretched = new Uint8Array(pixelCount);
      for (let p = 0; p < pixelCount; p++) {
        stretched[p] = Math.round(((gray[p] - minG) / range) * 255);
      }
      const thr = computeOtsuThreshold(stretched);
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const v = stretched[p] >= thr ? 255 : 0;
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
      }
    } else {
      // 柔和對比強化（適合監理站截圖與清晰照片）
      const contrast = 1.28;
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const norm = ((gray[p] - minG) / range) * 255;
        const v = Math.max(0, Math.min(255, Math.round((norm - 128) * contrast + 128)));
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
  }

  /**
   * 合併多個車牌陣列並去重
   */
  function mergeUniquePlates(...lists) {
    const seen = new Set();
    const out = [];
    for (const list of lists) {
      for (const item of list || []) {
        if (!seen.has(item)) {
          seen.add(item);
          out.push(item);
        }
      }
    }
    return out;
  }

  /**
   * 對單一 Canvas／Image 執行 OCR（必要時自動進行二值化二次強化掃描）
   */
  async function recognizeSource(source, { enhancedMode = false, onProgress } = {}) {
    const worker = await ensureTesseractWorker(onProgress);
    activeProgressCallback = onProgress || null;

    // Pass 1：灰階對比強化
    const canvas1 = preprocessSourceToCanvas(source, 'contrast');
    const res1 = await worker.recognize(canvas1);
    const text1 = (res1 && res1.data && res1.data.text) || '';
    let plates = Calc.extractPlatesFromOcrText(text1);
    let combinedText = text1.trim();

    // Pass 2：若開啟「實景增強模式」或第一輪找不到車牌，自動進行 Otsu 黑白二值化二次辨識
    if (enhancedMode || plates.length === 0) {
      if (onProgress) {
        onProgress({ stage: '進行高對比二次掃描以提升辨識率...', percent: 76 });
      }
      const canvas2 = preprocessSourceToCanvas(source, 'binary');
      const res2 = await worker.recognize(canvas2);
      const text2 = (res2 && res2.data && res2.data.text) || '';
      const plates2 = Calc.extractPlatesFromOcrText(text2);
      plates = mergeUniquePlates(plates, plates2);
      if (text2.trim() && text2.trim() !== combinedText) {
        combinedText = combinedText ? `${combinedText}\n--- 高對比二次辨識 ---\n${text2.trim()}` : text2.trim();
      }
    }

    activeProgressCallback = null;
    return { plates, rawText: combinedText };
  }

  /**
   * 處理相片／截圖檔案
   */
  async function processImageFile(file, options = {}) {
    const img = await loadImageFromFile(file);
    const thumbnail = createThumbnail(img);
    const { plates, rawText } = await recognizeSource(img, options);

    return {
      fileName: file.name,
      fileType: 'image',
      thumbnail,
      plates,
      rawText,
      note: plates.length === 0 ? '未偵測到明確車牌，建議開啟「實景增強」或裁切靠近車牌區域再試。' : ''
    };
  }

  /**
   * 依 Y 座標將 PDF.js 的文字項目重新組成合理的文字行
   */
  function rebuildPdfLines(textContent) {
    const rows = [];
    for (const item of textContent.items || []) {
      const str = (item.str || '').trim();
      if (!str) continue;
      const y = item.transform ? Math.round(item.transform[5] / 4) : 0;
      let row = rows.find((r) => Math.abs(r.y - y) <= 2);
      if (!row) {
        row = { y, parts: [] };
        rows.push(row);
      }
      row.parts.push({ x: item.transform ? item.transform[4] : 0, str });
    }
    rows.sort((a, b) => b.y - a.y);
    return rows
      .map((r) => r.parts.sort((a, b) => a.x - b.x).map((p) => p.str).join(' '))
      .join('\n');
  }

  /**
   * 處理 PDF 檔案（優先讀取內嵌文字；若為掃描圖片型 PDF 則自動轉影像 OCR）
   */
  async function processPdfFile(file, options = {}) {
    const { onProgress, enhancedMode = false } = options;
    const pdfjsLib = await ensurePdfJs(onProgress);
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

    const maxPages = Math.min(pdf.numPages, 15);
    let allPlates = [];
    const textChunks = [];
    let thumbnail = '';
    let usedOcrPages = 0;

    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      if (onProgress) {
        const pct = Math.round(15 + ((pageNum - 1) / maxPages) * 80);
        onProgress({ stage: `正在解析 PDF 第 ${pageNum}/${maxPages} 頁...`, percent: pct });
      }

      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = rebuildPdfLines(textContent);

      // 產生第 1 頁縮圖預覽
      let renderedCanvas = null;
      async function getRenderedCanvas(scale) {
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        return canvas;
      }

      if (pageNum === 1) {
        const thumbCanvas = await getRenderedCanvas(0.6);
        thumbnail = createThumbnail(thumbCanvas, 320);
      }

      const directPlates = mergeUniquePlates(
        Calc.extractPlatesFromOcrText(pageText),
        Calc.extractBatchPlates(pageText)
      );

      if (directPlates.length > 0 && pageText.trim().length > 15) {
        allPlates = mergeUniquePlates(allPlates, directPlates);
        textChunks.push(`[第 ${pageNum} 頁文字]\n${pageText}`);
      } else {
        // 該頁為掃描影像或找不到文字型車牌 -> 轉成高解析 Canvas 做 OCR
        usedOcrPages++;
        if (onProgress) {
          onProgress({ stage: `PDF 第 ${pageNum}/${maxPages} 頁為掃描圖片，啟動 OCR 辨識...`, percent: Math.round(20 + ((pageNum - 1) / maxPages) * 75) });
        }
        renderedCanvas = await getRenderedCanvas(2.0);
        const ocrRes = await recognizeSource(renderedCanvas, { enhancedMode, onProgress });
        allPlates = mergeUniquePlates(allPlates, directPlates, ocrRes.plates);
        if (ocrRes.rawText) {
          textChunks.push(`[第 ${pageNum} 頁 OCR]\n${ocrRes.rawText}`);
        }
      }
    }

    const notes = [];
    if (pdf.numPages > maxPages) {
      notes.push(`檔案共 ${pdf.numPages} 頁，已自動解析前 ${maxPages} 頁。`);
    }
    if (usedOcrPages > 0) {
      notes.push(`其中 ${usedOcrPages} 頁已自動啟用圖片 OCR 掃描。`);
    }
    if (allPlates.length === 0) {
      notes.push('此 PDF 中未偵測到車牌號碼。');
    }

    return {
      fileName: file.name,
      fileType: 'pdf',
      thumbnail,
      plates: allPlates,
      rawText: textChunks.join('\n\n'),
      note: notes.join(' ')
    };
  }

  /**
   * 處理純文字／CSV 檔案
   */
  async function processTextFile(file) {
    const text = await file.text();
    const plates = mergeUniquePlates(
      Calc.extractBatchPlates(text),
      Calc.extractPlatesFromOcrText(text)
    );
    return {
      fileName: file.name,
      fileType: 'text',
      thumbnail: '',
      plates,
      rawText: text.slice(0, 4000),
      note: plates.length === 0 ? '檔案中未找到符合格式的車牌號碼。' : ''
    };
  }

  /**
   * 依據副檔名與 MIME 類型自動分派解析
   */
  async function processFile(file, options = {}) {
    const name = (file.name || '').toLowerCase();
    const type = (file.type || '').toLowerCase();

    if (type.startsWith('image/') || /\.(jpg|jpeg|png|webp|bmp|gif|tif|tiff)$/.test(name)) {
      return processImageFile(file, options);
    }
    if (type === 'application/pdf' || name.endsWith('.pdf')) {
      return processPdfFile(file, options);
    }
    if (type.startsWith('text/') || /\.(txt|csv|tsv|log|md)$/.test(name)) {
      return processTextFile(file);
    }

    throw new Error(`不支援的檔案格式：${file.name}（請匯入 JPG / PNG / WEBP / PDF / TXT / CSV）`);
  }

  root.PlateOcr = {
    processFile,
    mergeUniquePlates
  };
})(typeof window !== 'undefined' ? window : globalThis);
