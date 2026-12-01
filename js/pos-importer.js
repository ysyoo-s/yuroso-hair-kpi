/* =========================================================================
   YUROSO HAIR SALON | POS Vision & Excel/CSV 3-Second Auto-Importer (js/pos-importer.js)
   (AI API 키 설정·열람은 오직 '관리자(admin)' 화면에서만 허용)
   ========================================================================= */

const LOCAL_AI_KEY_STORAGE = 'yuroso_ai_api_key_v1';
const GEMINI_VISION_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash'
];

let detectedMultiPosRecords = [];

function resolveActiveAiApiKey() {
  const localKey = String(safeStorage.getItem(LOCAL_AI_KEY_STORAGE) || '').trim();
  if (localKey) return { key: localKey, source: 'local' };
  const sharedKey = (appState.aiSettings && appState.aiSettings.sharedApiKey)
    ? String(appState.aiSettings.sharedApiKey).trim()
    : '';
  if (sharedKey) return { key: sharedKey, source: 'shared' };
  return { key: '', source: 'none' };
}

function updateAdminAiKeyHeaderLabel() {
  const hdrBtn = document.getElementById('btnOpenAiKeyHeader');
  if (!hdrBtn) return;
  if (!isAdminViewVisible()) {
    hdrBtn.classList.add('hidden');
    return;
  }
  const resolved = resolveActiveAiApiKey();
  hdrBtn.textContent = resolved.key ? '🔑 AI 키 연동됨' : '🔑 AI API 키';
}

/* ---------- 관리자 전용 AI API 키 모달 제어 ---------- */
function openAiKeyModal() {
  if (!isAdminViewVisible()) {
    showToast('AI API 키 설정 및 열람은 관리자 화면에서만 가능합니다.', 'error');
    return;
  }
  const resolved = resolveActiveAiApiKey();
  const inputEl = document.getElementById('aiApiKeyInput');
  const showChk = document.getElementById('aiShowKeyTextChk');
  if (showChk) showChk.checked = false;
  if (inputEl) {
    inputEl.type = 'password';
    inputEl.value = resolved.key || '';
  }
  const resBar = document.getElementById('aiKeyTestResultBar');
  if (resBar) resBar.classList.add('hidden');
  document.getElementById('aiKeyConfigModal').classList.remove('hidden');
}

function closeAiKeyModal() {
  const modal = document.getElementById('aiKeyConfigModal');
  if (modal) modal.classList.add('hidden');
  const inputEl = document.getElementById('aiApiKeyInput');
  const showChk = document.getElementById('aiShowKeyTextChk');
  if (showChk) showChk.checked = false;
  if (inputEl) {
    inputEl.type = 'password';
    inputEl.value = '';
  }
}

async function callAiJsonPrompt(promptText, base64Jpeg, overrideKey) {
  const apiKey = overrideKey != null ? String(overrideKey).trim() : resolveActiveAiApiKey().key;
  if (!apiKey) return { ok: false, reason: 'no_key' };

  if (apiKey.indexOf('sk-') === 0) {
    const ctrl = new AbortController();
    const timer = setTimeout(function() { ctrl.abort(); }, 25000);
    try {
      const userContent = [{ type: 'text', text: promptText }];
      if (base64Jpeg) {
        userContent.push({
          type: 'image_url',
          image_url: { url: 'data:image/jpeg;base64,' + base64Jpeg }
        });
      }
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + apiKey
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0.1,
          messages: [{ role: 'user', content: userContent }]
        }),
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (resp.ok) {
        const data = await resp.json();
        const text = (((data.choices || [])[0] || {}).message || {}).content || '';
        if (text.trim()) return { ok: true, text: text.trim(), model: 'gpt-4o-mini' };
      }
      return { ok: false, reason: 'HTTP ' + resp.status };
    } catch (err) {
      clearTimeout(timer);
      return { ok: false, reason: String(err) };
    }
  }

  for (let i = 0; i < GEMINI_VISION_MODELS.length; i++) {
    const modelName = GEMINI_VISION_MODELS[i];
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + modelName + ':generateContent?key=' + encodeURIComponent(apiKey);
    const parts = [{ text: promptText }];
    if (base64Jpeg) {
      parts.push({ inlineData: { mimeType: 'image/jpeg', data: base64Jpeg } });
    }
    const ctrl = new AbortController();
    const timer = setTimeout(function() { ctrl.abort(); }, 22000);
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: parts }] }),
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (resp.ok) {
        const data = await resp.json();
        const outParts = ((((data.candidates || [])[0] || {}).content || {}).parts) || [];
        const text = outParts.map(function(p) { return p.text || ''; }).join('').trim();
        if (text) return { ok: true, text: text, model: modelName };
      }
    } catch (err) {
      clearTimeout(timer);
    }
  }
  return { ok: false, reason: 'AI 서버 응답 지연' };
}

async function testAiApiKeyConnection() {
  if (!isAdminViewVisible()) {
    showToast('AI API 키 테스트는 관리자 화면에서만 가능합니다.', 'error');
    return;
  }
  const rawKey = String((document.getElementById('aiApiKeyInput') || {}).value || '').trim();
  const resBar = document.getElementById('aiKeyTestResultBar');
  if (!resBar) return;
  resBar.classList.remove('hidden');
  if (!rawKey) {
    resBar.innerHTML = '⚠️ 테스트할 API 키를 입력해 주세요.';
    return;
  }
  resBar.innerHTML = '⏳ POS 캡처 인식 AI 서버 연결을 테스트 중입니다...';
  const res = await callAiJsonPrompt('연결 확인입니다. OK 두 글자만 답하세요.', null, rawKey);
  if (res.ok) {
    resBar.innerHTML = '✅ <strong>연결 성공!</strong> (' + escapeHtml(res.model) + ') — 우측 하단 <strong>[관리자 키 저장]</strong>을 눌러주세요.';
  } else {
    resBar.innerHTML = '⚠️ 연결 확인 필요 (' + escapeHtml(res.reason) + '). 키 형식을 다시 확인해 주세요.';
  }
}

function saveAiApiKeyConfig() {
  if (!isAdminViewVisible()) {
    showToast('AI API 키 저장은 관리자 화면에서만 가능합니다.', 'error');
    return;
  }
  const rawKey = String((document.getElementById('aiApiKeyInput') || {}).value || '').trim();
  if (!rawKey) {
    clearSavedAiApiKey();
    return;
  }
  safeStorage.setItem(LOCAL_AI_KEY_STORAGE, rawKey);
  const syncChk = document.getElementById('aiSyncToAllStaffChk');
  if (syncChk && syncChk.checked) {
    if (!appState.aiSettings) appState.aiSettings = {};
    appState.aiSettings.sharedApiKey = rawKey;
    appState.aiSettings.provider = rawKey.indexOf('sk-') === 0 ? 'openai' : 'gemini';
    appState.aiSettings.updatedAt = getLocalDateParts().ymd;
    saveStateEverywhere(true);
    showToast('🔑 관리자 API 키가 저장되어 전 지점 POS 사진 인식에 적용되었습니다.', 'success');
  } else {
    showToast('🔑 현재 관리자 기기에 API 키가 저장되었습니다.', 'success');
  }
  closeAiKeyModal();
  updateAdminAiKeyHeaderLabel();
}

function clearSavedAiApiKey() {
  if (!isAdminViewVisible()) {
    showToast('AI API 키 초기화는 관리자 화면에서만 가능합니다.', 'error');
    return;
  }
  safeStorage.removeItem(LOCAL_AI_KEY_STORAGE);
  if (appState.aiSettings) {
    appState.aiSettings.sharedApiKey = '';
    saveStateEverywhere(true);
  }
  closeAiKeyModal();
  updateAdminAiKeyHeaderLabel();
  showToast('API 키가 초기화되었습니다.', 'info');
}

/* ---------- 🧾 POS 캡처 이미지 · 엑셀(.xlsx/.xls/.csv) · 텍스트 3초 파서 ---------- */
function onPosDragOver(e) {
  e.preventDefault();
  e.stopPropagation();
  const dz = document.getElementById('posDropzone');
  if (dz) dz.classList.add('dragover');
}

function onPosDragLeave(e) {
  e.preventDefault();
  e.stopPropagation();
  const dz = document.getElementById('posDropzone');
  if (dz) dz.classList.remove('dragover');
}

function onPosDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  const dz = document.getElementById('posDropzone');
  if (dz) dz.classList.remove('dragover');
  const files = e.dataTransfer && e.dataTransfer.files;
  if (files && files.length > 0) {
    processUploadedPosFile(files[0]);
  }
}

function handlePosFileChange(e) {
  const file = e.target && e.target.files && e.target.files[0];
  if (file) {
    processUploadedPosFile(file);
  }
  e.target.value = '';
}

function togglePosTextPasteBox() {
  const box = document.getElementById('posTextPasteWrap');
  if (box) box.classList.toggle('hidden');
}

function setPosStatusUi(htmlMsg, thumbUrl, showQuickSave) {
  const box = document.getElementById('posParseStatusBox');
  const txt = document.getElementById('posParseStatusText');
  const thumb = document.getElementById('posPreviewThumb');
  const saveBtn = document.getElementById('posQuickSaveCrmBtn');
  if (!box || !txt) return;
  box.classList.remove('hidden');
  txt.innerHTML = htmlMsg;
  if (thumb) {
    if (thumbUrl) {
      thumb.src = thumbUrl;
      thumb.classList.remove('hidden');
    } else {
      thumb.classList.add('hidden');
    }
  }
  if (saveBtn) {
    saveBtn.classList.toggle('hidden', !showQuickSave);
  }
}

function normalizePosRevenueToManwon(rawNum) {
  const val = Math.max(0, Number(rawNum) || 0);
  if (val >= 100000) {
    return Number((val / 10000).toFixed(1));
  }
  return Number(val.toFixed(1));
}

function cleanNumericCell(val) {
  if (val == null) return 0;
  const s = String(val).replace(/,/g, '').replace(/원|명|건|만원|%/g, '').trim();
  const m = s.match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : 0;
}

function matchMemberByDetectedName(rawName) {
  if (!rawName) return null;
  const clean = String(rawName).replace(/\s+|디자이너|선생님|실장|부원장|원장|점장|쌤|님/g, '').toLowerCase();
  if (!clean) return null;
  const candidates = appState.members.filter(function(m) { return m.approved !== false; });
  return candidates.find(function(m) {
    const mClean = String(m.name || '').replace(/\s+|디자이너|원장/g, '').toLowerCase();
    return mClean && (mClean === clean || mClean.indexOf(clean) >= 0 || clean.indexOf(mClean) >= 0);
  }) || null;
}

/* 브라우저 내장 DecompressionStream 기반 순수 JS .xlsx 파서 (외부 라이브러리 불필요) */
async function inflateRawBytes(compressedUint8) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('브라우저 압축 해제 미지원');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(compressedUint8);
  writer.close();
  const resp = new Response(ds.readable);
  const ab = await resp.arrayBuffer();
  return new Uint8Array(ab);
}

async function parseXlsxBufferToRows(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('유효한 .xlsx ZIP 구조가 아닙니다.');

  const cdCount = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const entries = {};
  let ptr = cdOffset;
  const utf8Dec = new TextDecoder('utf-8');

  for (let i = 0; i < cdCount; i++) {
    if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== 0x02014b50) break;
    const compMethod = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHdrOffset = view.getUint32(ptr + 42, true);
    const fileName = utf8Dec.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));

    const localNameLen = view.getUint16(localHdrOffset + 26, true);
    const localExtraLen = view.getUint16(localHdrOffset + 28, true);
    const dataStart = localHdrOffset + 30 + localNameLen + localExtraLen;
    entries[fileName] = {
      method: compMethod,
      data: bytes.subarray(dataStart, dataStart + compSize)
    };
    ptr += 46 + nameLen + extraLen + commentLen;
  }

  async function readXmlEntry(pathKey) {
    const entry = entries[pathKey];
    if (!entry) return null;
    const rawBytes = entry.method === 0 ? entry.data : await inflateRawBytes(entry.data);
    const xmlStr = utf8Dec.decode(rawBytes);
    return new DOMParser().parseFromString(xmlStr, 'application/xml');
  }

  const sharedStrings = [];
  const ssDoc = await readXmlEntry('xl/sharedStrings.xml');
  if (ssDoc) {
    const siNodes = ssDoc.getElementsByTagName('si');
    for (let i = 0; i < siNodes.length; i++) {
      const tNodes = siNodes[i].getElementsByTagName('t');
      let combined = '';
      for (let j = 0; j < tNodes.length; j++) {
        combined += tNodes[j].textContent || '';
      }
      sharedStrings.push(combined);
    }
  }

  const sheetKey = Object.keys(entries).find(function(k) {
    return /^xl\/worksheets\/sheet\d+\.xml$/i.test(k);
  });
  if (!sheetKey) throw new Error('엑셀 워크시트를 찾을 수 없습니다.');

  const sheetDoc = await readXmlEntry(sheetKey);
  const rowNodes = sheetDoc.getElementsByTagName('row');
  const rows = [];

  function colLettersToIdx(cellRef) {
    const letters = (cellRef.match(/^[A-Z]+/i) || ['A'])[0].toUpperCase();
    let idx = 0;
    for (let c = 0; c < letters.length; c++) {
      idx = idx * 26 + (letters.charCodeAt(c) - 64);
    }
    return Math.max(0, idx - 1);
  }

  for (let r = 0; r < rowNodes.length; r++) {
    const cNodes = rowNodes[r].getElementsByTagName('c');
    const rowArr = [];
    for (let c = 0; c < cNodes.length; c++) {
      const cell = cNodes[c];
      const ref = cell.getAttribute('r') || '';
      const colIdx = ref ? colLettersToIdx(ref) : c;
      const cellType = cell.getAttribute('t') || '';
      const vNode = cell.getElementsByTagName('v')[0];
      const isNode = cell.getElementsByTagName('is')[0];
      let val = '';
      if (cellType === 's' && vNode) {
        val = sharedStrings[parseInt(vNode.textContent, 10)] || '';
      } else if (cellType === 'inlineStr' && isNode) {
        val = isNode.textContent || '';
      } else if (vNode) {
        val = vNode.textContent || '';
      }
      rowArr[colIdx] = String(val).trim();
    }
    for (let k = 0; k < rowArr.length; k++) {
      if (rowArr[k] == null) rowArr[k] = '';
    }
    if (rowArr.some(function(x) { return x !== ''; })) {
      rows.push(rowArr);
    }
  }
  return rows;
}

function decodeBufferSmartKorean(arrayBuffer) {
  const uint8 = new Uint8Array(arrayBuffer);
  const utf8Text = new TextDecoder('utf-8').decode(uint8);
  if (utf8Text.indexOf('\uFFFD') >= 0) {
    try {
      return new TextDecoder('euc-kr').decode(uint8);
    } catch (e) {}
  }
  return utf8Text;
}

function parseSpreadsheetTextToRows(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return [];

  if (/<table[\s>]/i.test(trimmed) || /<tr[\s>]/i.test(trimmed)) {
    const doc = new DOMParser().parseFromString(trimmed, 'text/html');
    const trs = doc.querySelectorAll('tr');
    const htmlRows = [];
    trs.forEach(function(tr) {
      const cells = Array.from(tr.querySelectorAll('th, td')).map(function(td) {
        return (td.textContent || '').replace(/\s+/g, ' ').trim();
      });
      if (cells.some(function(c) { return c !== ''; })) {
        htmlRows.push(cells);
      }
    });
    if (htmlRows.length > 0) return htmlRows;
  }

  const lines = trimmed.split(/\r?\n/).filter(function(l) { return l.trim() !== ''; });
  return lines.map(function(line) {
    const delim = line.indexOf('\t') >= 0 ? '\t' : ',';
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === delim && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  });
}

function extractSalonPosRecordsFromRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  let headerIdx = -1;
  let colMap = { name: -1, rev: -1, retail: -1, revisit: -1, newCust: -1, totalCust: -1, unitPrice: -1 };

  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const r = rows[i].map(function(c) { return String(c || '').replace(/\s+/g, ''); });
    let score = 0;
    const candidate = { name: -1, rev: -1, retail: -1, revisit: -1, newCust: -1, totalCust: -1, unitPrice: -1 };

    r.forEach(function(cell, idx) {
      if (!cell) return;
      if (candidate.name < 0 && /디자이너|담당|성명|이름|직원/.test(cell)) { candidate.name = idx; score += 2; }
      if (candidate.retail < 0 && /점판|제품매출|상품매출/.test(cell)) { candidate.retail = idx; score += 1; }
      else if (candidate.rev < 0 && /개인매출|실매출|시술매출|총매출|결제금액|매출액|매출합계|^매출/.test(cell) && !/목표/.test(cell)) { candidate.rev = idx; score += 3; }
      if (candidate.revisit < 0 && /재방문|기존|고정|재방객|지명객/.test(cell) && !/비율|율|%/.test(cell)) { candidate.revisit = idx; score += 2; }
      if (candidate.newCust < 0 && /신규|첫방문|초방/.test(cell) && !/비율|율|%|목표/.test(cell)) { candidate.newCust = idx; score += 2; }
      if (candidate.totalCust < 0 && /총고객|총객수|시술객수|방문객|고객수|^객수/.test(cell)) { candidate.totalCust = idx; score += 2; }
      if (candidate.unitPrice < 0 && /객단가|평균단가|^단가/.test(cell) && !/목표|범위/.test(cell)) { candidate.unitPrice = idx; score += 1; }
    });

    if (score >= 3 && candidate.rev >= 0) {
      headerIdx = i;
      colMap = candidate;
      break;
    }
  }

  if (headerIdx < 0) return [];

  const rawRecords = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    const rawName = colMap.name >= 0 ? String(row[colMap.name] || '').trim() : '';
    const isSummaryRow = /^(합계|총계|소계|평균|전체|total|sum)$/i.test(rawName.replace(/\s+/g, ''));

    const rawRevVal = colMap.rev >= 0 ? cleanNumericCell(row[colMap.rev]) : 0;
    const revManwon = normalizePosRevenueToManwon(rawRevVal);
    const retailManwon = colMap.retail >= 0 ? normalizePosRevenueToManwon(cleanNumericCell(row[colMap.retail])) : 0;

    let revisit = colMap.revisit >= 0 ? Math.max(0, Math.round(cleanNumericCell(row[colMap.revisit]))) : 0;
    let newCust = colMap.newCust >= 0 ? Math.max(0, Math.round(cleanNumericCell(row[colMap.newCust]))) : 0;
    let totalCust = colMap.totalCust >= 0 ? Math.max(0, Math.round(cleanNumericCell(row[colMap.totalCust]))) : 0;

    if (revisit === 0 && totalCust > 0 && newCust > 0 && totalCust >= newCust) {
      revisit = totalCust - newCust;
    } else if (newCust === 0 && totalCust > 0 && revisit > 0 && totalCust >= revisit) {
      newCust = totalCust - revisit;
    } else if (totalCust === 0 && (revisit + newCust) > 0) {
      totalCust = revisit + newCust;
    }

    const unitPriceRaw = colMap.unitPrice >= 0 ? Math.round(cleanNumericCell(row[colMap.unitPrice])) : 0;
    const unitPrice = unitPriceRaw >= 1000
      ? unitPriceRaw
      : (totalCust > 0 ? Math.round((revManwon * 10000) / totalCust) : 0);

    if (revManwon <= 0 && totalCust <= 0) continue;

    rawRecords.push({
      name: rawName || '선택 디자이너',
      isSummaryRow: isSummaryRow,
      revenueManwon: revManwon,
      retailManwon: retailManwon,
      revisitCust: revisit,
      newCust: newCust,
      totalCust: totalCust,
      unitPrice: unitPrice
    });
  }

  const nonSummary = rawRecords.filter(function(item) { return !item.isSummaryRow; });
  return nonSummary.length > 0 ? nonSummary : rawRecords;
}

function extractSalonPosFromFreeText(text) {
  const src = String(text || '');
  if (!src.trim()) return [];

  function pickNumAfter(regex) {
    const m = src.match(regex);
    if (!m) return { num: 0, isManwonExplicit: false };
    const numStr = (m[1] || '').replace(/,/g, '');
    const unitStr = m[2] || '';
    return {
      num: Number(numStr) || 0,
      isManwonExplicit: /만원|만/.test(unitStr)
    };
  }

  const revMatch = pickNumAfter(/(?:시술매출|실매출|개인매출|총매출|결제금액|매출액|매출)\s*[:：=]?\s*([\d,]+(?:\.\d+)?)\s*(만원|만|원)?/i);
  const retailMatch = pickNumAfter(/(?:점판매출|제품매출|점판)\s*[:：=]?\s*([\d,]+(?:\.\d+)?)\s*(만원|만|원)?/i);
  const revisitMatch = pickNumAfter(/(?:재방문고객수|재방문객|재방문|기존고객|고정객|기존)\s*[:：=]?\s*([\d,]+)\s*(명|건)?/i);
  const newMatch = pickNumAfter(/(?:신규고객수|신규객|첫방문|신규)\s*[:：=]?\s*([\d,]+)\s*(명|건)?/i);
  const totalMatch = pickNumAfter(/(?:총고객수|총객수|시술객수|방문객수|총방문|고객수|객수)\s*[:：=]?\s*([\d,]+)\s*(명|건)?/i);
  const unitMatch = pickNumAfter(/(?:객단가|평균단가)\s*[:：=]?\s*([\d,]+)\s*(원)?/i);

  const revManwon = revMatch.isManwonExplicit
    ? Number(revMatch.num.toFixed(1))
    : normalizePosRevenueToManwon(revMatch.num);
  const retailManwon = retailMatch.isManwonExplicit
    ? Number(retailMatch.num.toFixed(1))
    : normalizePosRevenueToManwon(retailMatch.num);

  let revisit = Math.round(revisitMatch.num);
  let newCust = Math.round(newMatch.num);
  let totalCust = Math.round(totalMatch.num);

  if (revisit === 0 && totalCust > 0 && newCust > 0 && totalCust >= newCust) {
    revisit = totalCust - newCust;
  } else if (newCust === 0 && totalCust > 0 && revisit > 0 && totalCust >= revisit) {
    newCust = totalCust - revisit;
  } else if (totalCust === 0) {
    totalCust = revisit + newCust;
  }

  if (revManwon <= 0 && totalCust <= 0) return [];
  const unitPrice = unitMatch.num >= 1000
    ? Math.round(unitMatch.num)
    : (totalCust > 0 ? Math.round((revManwon * 10000) / totalCust) : 0);

  return [{
    name: '선택 디자이너',
    revenueManwon: revManwon,
    retailManwon: retailManwon,
    revisitCust: revisit,
    newCust: newCust,
    totalCust: totalCust,
    unitPrice: unitPrice
  }];
}

function compressImageFileToBase64(file) {
  return new Promise(function(resolve, reject) {
    const reader = new FileReader();
    reader.onload = function(ev) {
      const dataUrl = ev.target.result;
      const img = new Image();
      img.onload = function() {
        const maxDim = 1440;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const jpegUrl = canvas.toDataURL('image/jpeg', 0.86);
        const base64 = jpegUrl.split(',')[1] || '';
        resolve({ base64: base64, thumbUrl: jpegUrl });
      };
      img.onerror = function() { reject(new Error('이미지를 불러올 수 없습니다.')); };
      img.src = dataUrl;
    };
    reader.onerror = function() { reject(new Error('파일 읽기 오류')); };
    reader.readAsDataURL(file);
  });
}

function parseJsonRecordsFromAiResponse(aiText) {
  const cleaned = String(aiText || '').replace(/```json|```/gi, '').trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace < 0 || lastBrace <= firstBrace) return [];
  const parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
  const arr = Array.isArray(parsed.records) ? parsed.records : [];
  return arr.map(function(item) {
    const revRaw = Number(item.revenueManwon != null ? item.revenueManwon : item.revenue) || 0;
    const retailRaw = Number(item.retailManwon != null ? item.retailManwon : item.retail) || 0;
    const revManwon = normalizePosRevenueToManwon(revRaw);
    const retailManwon = normalizePosRevenueToManwon(retailRaw);
    let revisit = Math.max(0, Math.round(Number(item.revisitCust) || 0));
    let newCust = Math.max(0, Math.round(Number(item.newCust) || 0));
    let totalCust = Math.max(0, Math.round(Number(item.totalCust) || 0));
    if (revisit === 0 && totalCust > 0 && newCust > 0 && totalCust >= newCust) {
      revisit = totalCust - newCust;
    } else if (totalCust === 0) {
      totalCust = revisit + newCust;
    }
    const unitRaw = Math.round(Number(item.unitPrice) || 0);
    const unitPrice = unitRaw >= 1000
      ? unitRaw
      : (totalCust > 0 ? Math.round((revManwon * 10000) / totalCust) : 0);

    return {
      name: String(item.name || '선택 디자이너').trim(),
      revenueManwon: revManwon,
      retailManwon: retailManwon,
      revisitCust: revisit,
      newCust: newCust,
      totalCust: totalCust,
      unitPrice: unitPrice
    };
  }).filter(function(r) { return r.revenueManwon > 0 || r.totalCust > 0; });
}

async function processUploadedPosFile(file) {
  const nameLower = String(file.name || '').toLowerCase();
  const isImage = (file.type && file.type.indexOf('image/') === 0) || /\.(jpg|jpeg|png|webp|heic|bmp)$/i.test(nameLower);
  document.getElementById('posMultiResultWrap').classList.add('hidden');

  if (isImage) {
    try {
      const imgData = await compressImageFileToBase64(file);
      const resolvedKey = resolveActiveAiApiKey();
      if (!resolvedKey.key) {
        setPosStatusUi(
          '⚠️ <strong>POS 사진 자동 판독을 위해 관리자 화면에서 AI 키 1회 설정이 필요합니다.</strong><br />' +
          '<span style="font-size:11.5px; color:var(--espresso-muted);">엑셀(<code>.xlsx</code> · <code>.xls</code> · <code>.csv</code>) 정산 파일이나 [📋 정산 텍스트 붙여넣기]는 지금 바로 인식됩니다!</span>',
          imgData.thumbUrl,
          false
        );
        return;
      }

      setPosStatusUi('⏳ <strong>POS 화면 캡처 사진에서 매출·고객수·점판 숫자를 판독하고 있습니다...</strong> (약 2~3초 소요)', imgData.thumbUrl, false);

      const visionPrompt =
        '미용실 POS(핸드SOS, 뷰티짱, 헤어짱, 네이버페이, 정산표) 화면 캡처 이미지입니다. ' +
        '이미지 속 디자이너별(또는 단일 합계) 실적을 정확히 읽어 오직 아래 JSON 형식으로만 응답하세요. 부연설명은 절대 쓰지 마세요.\n' +
        '규칙:\n' +
        '1) 금액이 원 단위(예: 18,500,000)로 적혀 있으면 10000으로 나누어 만원 단위(예: 1850)로 변환해 revenueManwon에 넣으세요.\n' +
        '2) 점판(제품) 매출이 별도로 있으면 retailManwon에 만원 단위로 넣고 없으면 0으로 넣으세요.\n' +
        '3) 재방문(기존/고정/지명) 고객수는 revisitCust, 신규(첫방문) 고객수는 newCust, 총 고객수는 totalCust에 정수로 넣으세요.\n' +
        '4) 디자이너가 여러 명인 표라면 합계(총계) 행은 제외하고 개별 디자이너 행만 records 배열에 담으세요.\n' +
        '형식: {"records":[{"name":"이름","revenueManwon":1850,"retailManwon":0,"revisitCust":138,"newCust":42,"totalCust":180,"unitPrice":102778}]}';

      const aiRes = await callAiJsonPrompt(visionPrompt, imgData.base64);
      if (!aiRes.ok) {
        setPosStatusUi('⚠️ 이미지 판독 서버 응답이 지연되었습니다. 다시 한 번 선택하거나 엑셀/텍스트 붙여넣기를 이용해 주세요.', imgData.thumbUrl, false);
        return;
      }

      const records = parseJsonRecordsFromAiResponse(aiRes.text);
      if (!records.length) {
        setPosStatusUi('⚠️ 사진에서 매출·고객수 숫자를 찾지 못했습니다. 글자가 선명하게 보이도록 캡처해 다시 올려주세요.', imgData.thumbUrl, false);
        return;
      }

      applyExtractedPosRecords(records, imgData.thumbUrl, 'POS 캡처 사진');
    } catch (err) {
      setPosStatusUi('⚠️ 이미지 처리 중 오류가 발생했습니다: ' + escapeHtml(err.message || String(err)), null, false);
    }
    return;
  }

  setPosStatusUi('⏳ <strong>정산 파일(' + escapeHtml(file.name) + ')을 분석하고 있습니다...</strong>', null, false);
  try {
    const ab = await file.arrayBuffer();
    let rows = [];
    const sig = new Uint8Array(ab.slice(0, 4));
    const isZipXlsx = sig[0] === 0x50 && sig[1] === 0x4b;

    if (isZipXlsx || /\.xlsx$/i.test(nameLower)) {
      rows = await parseXlsxBufferToRows(ab);
    } else {
      const decodedText = decodeBufferSmartKorean(ab);
      rows = parseSpreadsheetTextToRows(decodedText);
      if (rows.length <= 1) {
        const freeRecs = extractSalonPosFromFreeText(decodedText);
        if (freeRecs.length > 0) {
          applyExtractedPosRecords(freeRecs, null, '정산 텍스트 파일');
          return;
        }
      }
    }

    let records = extractSalonPosRecordsFromRows(rows);

    if (records.length === 0 && rows.length > 0 && resolveActiveAiApiKey().key) {
      const sampleCsv = rows.slice(0, 40).map(function(r) { return r.join(' | '); }).join('\n');
      const aiRes = await callAiJsonPrompt(
        '다음 미용실 정산표 텍스트에서 디자이너별 실적을 추출해 JSON으로만 답하세요. 금액은 만원 단위 변환(예: 18500000 -> 1850).\n' +
        '형식: {"records":[{"name":"이름","revenueManwon":1850,"retailManwon":0,"revisitCust":138,"newCust":42,"totalCust":180,"unitPrice":102778}]}\n\n' + sampleCsv,
        null
      );
      if (aiRes.ok) {
        records = parseJsonRecordsFromAiResponse(aiRes.text);
      }
    }

    if (!records.length) {
      setPosStatusUi(
        '⚠️ 정산 파일에서 [매출 / 재방문 / 신규] 컬럼을 찾지 못했습니다.<br />' +
        '<span style="font-size:11.5px; color:var(--espresso-muted);">POS 화면을 캡처해 사진으로 올리거나 [📋 정산 텍스트 붙여넣기]를 이용해 보세요!</span>',
        null,
        false
      );
      return;
    }

    applyExtractedPosRecords(records, null, '정산 엑셀·CSV');
  } catch (err) {
    setPosStatusUi('⚠️ 파일 분석 중 오류가 발생했습니다 (' + escapeHtml(err.message || String(err)) + '). CSV 또는 화면 캡처 사진으로 업로드해 보세요.', null, false);
  }
}

async function parsePastedPosText() {
  const raw = String((document.getElementById('posTextPasteInput') || {}).value || '').trim();
  if (!raw) {
    showToast('붙여넣을 정산 텍스트를 입력해 주세요.', 'error');
    return;
  }

  const rows = parseSpreadsheetTextToRows(raw);
  let records = extractSalonPosRecordsFromRows(rows);
  if (!records.length) {
    records = extractSalonPosFromFreeText(raw);
  }
  if (!records.length && resolveActiveAiApiKey().key) {
    setPosStatusUi('⏳ 텍스트에서 정산 수치를 AI로 추출하고 있습니다...', null, false);
    const aiRes = await callAiJsonPrompt(
      '다음 미용실 정산 메모에서 실적을 추출해 JSON으로만 답하세요. 원 단위 금액은 만원 단위로 변환.\n' +
      '형식: {"records":[{"name":"이름","revenueManwon":1850,"retailManwon":0,"revisitCust":138,"newCust":42,"totalCust":180,"unitPrice":102778}]}\n\n' + raw,
      null
    );
    if (aiRes.ok) records = parseJsonRecordsFromAiResponse(aiRes.text);
  }

  if (!records.length) {
    showToast('텍스트에서 매출 또는 고객수 숫자를 찾지 못했습니다. (예: 매출 1850만원 재방문 138명 신규 42명)', 'error');
    return;
  }

  document.getElementById('posTextPasteWrap').classList.add('hidden');
  applyExtractedPosRecords(records, null, '정산 텍스트');
}

function fillSinglePosRecordIntoForm(rec) {
  const matched = matchMemberByDetectedName(rec.name);
  const memSel = document.getElementById('crmMemberSelect');
  if (matched && memSel && Array.from(memSel.options).some(function(o) { return o.value === matched.id; })) {
    memSel.value = matched.id;
    syncInlineUnitPriceInputs();
  }

  const revisit = Math.max(0, Math.round(rec.revisitCust || 0));
  const newCust = Math.max(0, Math.round(rec.newCust || 0));
  const totalCust = (revisit + newCust) > 0 ? (revisit + newCust) : Math.max(0, Math.round(rec.totalCust || 0));
  const revManwon = Number(rec.revenueManwon) || 0;
  const autoUp = (totalCust > 0 && revManwon > 0) ? Math.round((revManwon * 10000) / totalCust) : 0;

  document.getElementById('crmRevenueInput').value = revManwon;
  document.getElementById('crmRevisitCustInput').value = revisit;
  document.getElementById('crmNewCustInput').value = newCust;
  document.getElementById('crmTotalCustInput').value = totalCust;

  if (rec.unitPrice > 0) {
    document.getElementById('crmUnitPriceInput').value = Math.round(rec.unitPrice);
    isCrmUnitPriceManuallyEdited = Boolean(autoUp > 0 && Math.abs(rec.unitPrice - autoUp) > 5);
  } else {
    isCrmUnitPriceManuallyEdited = false;
    syncComputedUnitPriceInputIfAuto();
  }

  updateCrmRevenueHelperUi();
  recalcCrmLive();
}

function applyExtractedPosRecords(records, thumbUrl, sourceLabel) {
  if (records.length === 1) {
    const r = records[0];
    fillSinglePosRecordIntoForm(r);
    document.getElementById('posMultiResultWrap').classList.add('hidden');
    setPosStatusUi(
      '✅ <strong>[' + escapeHtml(sourceLabel) + '] 3초 자동 입력 완료!</strong><br />' +
      '개인매출 <strong>' + formatManwon(r.revenueManwon, 1) + '</strong>' +
      ' · 재방문 <strong>' + r.revisitCust + '명</strong> · 신규 <strong>' + r.newCust + '명</strong> (총 ' + (r.revisitCust + r.newCust || r.totalCust) + '명) → 아래 CRM 5대 지표 입력칸에 자동 반영되었습니다.',
      thumbUrl,
      true
    );
    showToast('POS 정산 수치가 CRM 5대 지표 입력칸에 자동 입력되었습니다!', 'success');
    return;
  }

  detectedMultiPosRecords = records.map(function(r) {
    const matched = matchMemberByDetectedName(r.name);
    return Object.assign({}, r, { matchedMember: matched });
  });

  fillSinglePosRecordIntoForm(detectedMultiPosRecords[0]);

  const tbody = document.getElementById('posMultiResultTbody');
  let matchedCount = 0;
  tbody.innerHTML = detectedMultiPosRecords.map(function(item, idx) {
    if (item.matchedMember) matchedCount++;
    const totCust = (item.revisitCust + item.newCust) || item.totalCust || 0;
    const matchBadge = item.matchedMember
      ? ('<span class="badge badge-sage">' + escapeHtml(item.matchedMember.branch + ' · ' + item.matchedMember.name) + '</span>')
      : '<span class="badge badge-champagne-soft">미등록 이름</span>';
    return '<tr>' +
      '<td><strong>' + escapeHtml(item.name) + '</strong></td>' +
      '<td>' + matchBadge + '</td>' +
      '<td><strong>' + formatManwon(item.revenueManwon, 1) + '</strong></td>' +
      '<td>재방문 ' + item.revisitCust + ' / 신규 ' + item.newCust + '명 (총 ' + totCust + '명)</td>' +
      '<td>' + formatNumber(item.unitPrice || 0) + '원</td>' +
      '<td><button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px; font-size:11px;" onclick="selectMultiPosRow(' + idx + ')">폼에 채우기</button></td>' +
    '</tr>';
  }).join('');

  document.getElementById('posMultiResultTitle').textContent =
    '📋 총 ' + detectedMultiPosRecords.length + '명 정산 데이터 인식됨 (자동 매칭 ' + matchedCount + '명)';
  document.getElementById('posMultiResultWrap').classList.remove('hidden');

  setPosStatusUi(
    '✅ <strong>[' + escapeHtml(sourceLabel) + '] 총 ' + detectedMultiPosRecords.length + '명의 디자이너 정산표를 한 번에 읽었습니다!</strong><br />' +
    '아래 목록에서 개별 확인하거나 <strong>[⚡ 매칭된 디자이너 전원 CRM 일괄 저장]</strong>을 누르면 한 번에 등록됩니다.',
    thumbUrl,
    false
  );
  showToast('총 ' + detectedMultiPosRecords.length + '명의 정산 데이터가 자동 추출되었습니다!', 'success');
}

function selectMultiPosRow(idx) {
  const item = detectedMultiPosRecords[idx];
  if (!item) return;
  fillSinglePosRecordIntoForm(item);
  showToast(item.name + '님의 정산 수치가 아래 CRM 입력폼에 채워졌습니다.', 'info');
}

function quickSaveAutoFilledCrm() {
  const submitBtn = document.getElementById('crmSubmitBtn');
  if (submitBtn) submitBtn.click();
}

function applyAllMatchedPosRecordsToCrm() {
  const matchedItems = detectedMultiPosRecords.filter(function(item) { return Boolean(item.matchedMember); });
  if (!matchedItems.length) {
    showToast('앱에 등록된 디자이너 이름과 일치하는 항목이 없습니다. 개별 [폼에 채우기] 후 대상 디자이너를 선택해 저장해 주세요.', 'error');
    return;
  }

  const recYm = getCrmTargetMonthKey();
  matchedItems.forEach(function(item) {
    const member = item.matchedMember;
    const revenue = Math.max(0, Number(item.revenueManwon) || 0);
    const revisitCust = Math.max(0, Math.round(item.revisitCust || 0));
    const newCust = Math.max(0, Math.round(item.newCust || 0));
    const totalCust = revisitCust + newCust;
    const autoUp = (totalCust > 0 && revenue > 0) ? Math.round((revenue * 10000) / totalCust) : 0;
    const target = getMemberTarget(member.id, recYm);
    const hasExplicitDiffUp = item.unitPrice > 0 && autoUp > 0 && Math.abs(item.unitPrice - autoUp) > 5;
    const unitPrice = hasExplicitDiffUp
      ? Math.round(item.unitPrice)
      : (target.presetUnitPrice > 0 ? Math.round(target.presetUnitPrice) : (autoUp || Math.round(item.unitPrice || 0)));

    const kpi = computeDesignerKpiFromMetrics({
      revenue: revenue,
      totalCust: totalCust,
      newCust: newCust,
      revisitCust: revisitCust,
      unitPrice: unitPrice
    }, target);

    const existingIdx = appState.crmRecords.findIndex(function(r) {
      return r.memberId === member.id && r.date && r.date.slice(0, 7) === recYm;
    });

    const recObj = {
      id: existingIdx >= 0 ? appState.crmRecords[existingIdx].id : ('crm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
      memberId: member.id,
      memberName: member.name,
      branch: member.branch,
      date: recYm,
      revenue: revenue,
      totalCust: totalCust,
      newCust: newCust,
      revisitCust: revisitCust,
      unitPrice: unitPrice,
      isManualUnitPrice: Boolean(hasExplicitDiffUp),
      revisitRate: Number(kpi.revisitRate.toFixed(1)),
      kpiScore: Number(kpi.totalScore.toFixed(1)),
      memo: 'POS·엑셀 자동정산 반영' + (item.retailManwon > 0 ? (' (점판 ' + formatManwon(item.retailManwon, 1) + ')') : '')
    };

    if (existingIdx >= 0) {
      appState.crmRecords[existingIdx] = recObj;
    } else {
      appState.crmRecords.unshift(recObj);
    }
  });

  resetCrmAutoLoadKey();
  saveStateEverywhere(true);
  renderWorkspaceAll();
  showToast('⚡ 총 ' + matchedItems.length + '명의 ' + formatSelectedMonthLabel(recYm) + ' CRM 실적 및 KPI 점수가 일괄 저장되었습니다!', 'success');
}

function loadSamplePosDemoData() {
  const memSel = document.getElementById('crmMemberSelect');
  const curMem = appState.members.find(function(m) { return memSel && m.id === memSel.value; });
  const sampleRec = [{
    name: curMem ? curMem.name : '샘플 디자이너',
    revenueManwon: 2140,
    retailManwon: 85,
    revisitCust: 152,
    newCust: 46,
    totalCust: 198,
    unitPrice: 108081
  }];
  applyExtractedPosRecords(sampleRec, null, '샘플 POS 정산표');
}
