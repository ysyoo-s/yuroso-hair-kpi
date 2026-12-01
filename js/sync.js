/* =========================================================================
   YUROSO HAIR SALON | Cloud DB Sync Engine with Race-Condition Guard (js/sync.js)
   ========================================================================= */

let lastRemoteUpdatedAt = null;
let pollIntervalId = null;
let pushDebounceTimer = null;
let inFlightPushCount = 0;

function getDirtyMeta() {
  try {
    const raw = safeStorage.getItem(STORAGE_DIRTY_META_KEY);
    if (raw && raw.trim().startsWith('{')) {
      return JSON.parse(raw);
    }
  } catch (e) {}
  return { dirty: false, mutatedAt: null };
}

function setDirtyMeta(isDirty, mutatedAtIso) {
  safeStorage.setItem(STORAGE_DIRTY_META_KEY, JSON.stringify({
    dirty: Boolean(isDirty),
    mutatedAt: mutatedAtIso || null
  }));
}

function saveStateEverywhere(pushRemote) {
  invalidateKpiCache();
  safeStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(appState));
  if (typeof updateLoginMemberCount === 'function') {
    updateLoginMemberCount();
  }
  if (pushRemote !== false) {
    setDirtyMeta(true, new Date().toISOString());
    scheduleDebouncedPush();
  }
}

function scheduleDebouncedPush() {
  if (pushDebounceTimer) {
    clearTimeout(pushDebounceTimer);
  }
  pushDebounceTimer = setTimeout(function() {
    pushDebounceTimer = null;
    pushToSupabaseRest(false);
  }, 280);
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const ms = timeoutMs || 8000;
  if (typeof AbortController !== 'undefined') {
    const controller = new AbortController();
    const timer = setTimeout(function() { controller.abort(); }, ms);
    try {
      const mergedOptions = Object.assign({}, options || {}, { signal: controller.signal });
      return await fetch(url, mergedOptions);
    } finally {
      clearTimeout(timer);
    }
  }
  return await fetch(url, options);
}

function getDbConfig() {
  const keys = [STORAGE_DB_CFG_KEY, 'yuroso_clean_dbcfg_v6'];
  for (let i = 0; i < keys.length; i++) {
    try {
      const raw = safeStorage.getItem(keys[i]);
      if (raw && raw.trim().startsWith('{')) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.url && parsed.anonKey) {
          return {
            url: String(parsed.url).replace(/\/+$/, ''),
            anonKey: String(parsed.anonKey).trim(),
            table: String(parsed.table || DEFAULT_SUPABASE_TABLE).trim()
          };
        }
      }
    } catch (e) {}
  }
  return {
    url: DEFAULT_SUPABASE_URL,
    anonKey: DEFAULT_SUPABASE_KEY,
    table: DEFAULT_SUPABASE_TABLE
  };
}

function setDbStatusBadges(statusText, isOk) {
  const b2 = document.getElementById('workspaceDbStatusBadge');
  if (b2) {
    b2.textContent = statusText;
    b2.className = isOk ? 'badge badge-sage' : 'badge badge-dark';
  }
  const dbBtn = document.getElementById('btnOpenDbHeader');
  if (dbBtn) {
    dbBtn.textContent = isOk ? '☁️ DB 연동됨' : '☁️ DB 연동';
  }
}

async function pullFromSupabaseRest(manualNotice) {
  /* 로컬 변경사항 전송 대기 중이거나 전송 중일 때 백그라운드 폴링이 로컬 데이터를 덮어쓰지 않도록 보호 */
  if (!manualNotice && (pushDebounceTimer !== null || inFlightPushCount > 0)) {
    return false;
  }
  const dirtyMeta = getDirtyMeta();
  if (!manualNotice && dirtyMeta.dirty) {
    return await pushToSupabaseRest(false);
  }

  const cfg = getDbConfig();
  const diagEl = document.getElementById('dbDiagnosticText');
  const endpoint = cfg.url + '/rest/v1/' + encodeURIComponent(cfg.table) + '?id=eq.main&select=id,state_json,updated_at';

  try {
    const res = await fetchWithTimeout(endpoint, {
      method: 'GET',
      headers: {
        'apikey': cfg.anonKey,
        'Authorization': 'Bearer ' + cfg.anonKey,
        'Accept': 'application/json'
      }
    });

    if (res.status === 401 || res.status === 403) {
      setDbStatusBadges('☁️ 로컬 안전모드', false);
      if (diagEl) {
        diagEl.innerHTML = '• 상태: <strong style="color:#B84A39;">API 키 확인 대기 (HTTP ' + res.status + ')</strong><br/>• 현재 로컬 안전 저장소에서 모든 기능이 정상 작동 중입니다. Supabase 대시보드의 최신 Publishable/Anon Key를 입력하면 클라우드와 동기화됩니다.';
      }
      if (manualNotice) showToast('Supabase API 키 인증 확인이 필요합니다 (HTTP ' + res.status + ').', 'error');
      return false;
    }

    if (res.status === 404) {
      setDbStatusBadges('☁️ 테이블 생성 대기', false);
      if (diagEl) {
        diagEl.innerHTML = '• 상태: <strong style="color:#8E6A4B;">테이블 미생성 (' + escapeHtml(cfg.table) + ')</strong><br/>• 아래 [SQL 복사하기]를 눌러 Supabase SQL Editor에서 1회 실행해 주세요.';
      }
      if (manualNotice) showToast('테이블 생성 SQL을 1회 실행해 주세요.', 'error');
      return false;
    }

    if (!res.ok) {
      setDbStatusBadges('☁️ 로컬 안전모드', false);
      if (diagEl) diagEl.textContent = '응답 코드 HTTP ' + res.status + ' — 로컬 안전 저장 모드로 동작 중입니다.';
      return false;
    }

    /* 요청 도중 사용자가 로컬에서 수정을 수행했다면 덮어쓰기 중단 */
    if (!manualNotice && (pushDebounceTimer !== null || inFlightPushCount > 0 || getDirtyMeta().dirty)) {
      return false;
    }

    const textBody = await res.text();
    const rows = textBody && textBody.trim() ? JSON.parse(textBody) : [];
    const timeStr = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    setDbStatusBadges('☁️ DB 연동됨 (' + timeStr + ')', true);
    if (diagEl) {
      diagEl.innerHTML = '• 상태: <strong style="color:#526455;">정상 연결 완료 (' + escapeHtml(cfg.table) + ')</strong><br/>• 마지막 확인 시각: ' + timeStr;
    }

    if (Array.isArray(rows) && rows.length > 0 && rows[0].state_json) {
      const row = rows[0];
      if (!lastRemoteUpdatedAt || row.updated_at !== lastRemoteUpdatedAt || manualNotice) {
        lastRemoteUpdatedAt = row.updated_at || null;
        const parsed = typeof row.state_json === 'string' ? JSON.parse(row.state_json) : row.state_json;
        appState = normalizeState(parsed);
        invalidateKpiCache();
        setDirtyMeta(false, null);
        safeStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(appState));
        if (typeof resetCrmAutoLoadKey === 'function') {
          resetCrmAutoLoadKey();
        }
        if (typeof updateLoginMemberCount === 'function') {
          updateLoginMemberCount();
        }
        if (loggedInSession) {
          if (typeof validateActiveSessionAfterSync === 'function') {
            validateActiveSessionAfterSync();
          }
          if (typeof renderWorkspaceAll === 'function') {
            renderWorkspaceAll();
          }
        }
      }
      if (manualNotice) showToast('클라우드 DB에서 최신 데이터를 불러왔습니다.', 'success');
    } else {
      await pushToSupabaseRest(false);
    }
    return true;
  } catch (err) {
    setDbStatusBadges('☁️ 로컬 안전모드', false);
    if (diagEl) {
      diagEl.textContent = '네트워크 또는 미리보기 환경 정책에 따라 로컬 안전 저장 모드로 동작 중입니다.';
    }
    if (manualNotice) showToast('현재 로컬 안전 저장 모드로 동작합니다.', 'info');
    return false;
  }
}

async function pushToSupabaseRest(manualNotice) {
  if (pushDebounceTimer) {
    clearTimeout(pushDebounceTimer);
    pushDebounceTimer = null;
  }

  const cfg = getDbConfig();
  const endpoint = cfg.url + '/rest/v1/' + encodeURIComponent(cfg.table) + '?on_conflict=id';
  const nowIso = new Date().toISOString();
  const snapshotJson = JSON.stringify({
    id: 'main',
    state_json: appState,
    updated_at: nowIso
  });

  inFlightPushCount += 1;
  try {
    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        'apikey': cfg.anonKey,
        'Authorization': 'Bearer ' + cfg.anonKey,
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates,return=minimal'
      },
      body: snapshotJson
    });

    if (res.ok) {
      lastRemoteUpdatedAt = nowIso;
      setDirtyMeta(false, null);
      const timeStr = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      setDbStatusBadges('☁️ DB 동기화됨 (' + timeStr + ')', true);
      if (manualNotice) showToast('현재 데이터를 Supabase DB에 저장했습니다.', 'success');
      return true;
    }
    if (manualNotice) showToast('DB 저장 실패 (HTTP ' + res.status + ')', 'error');
    return false;
  } catch (err) {
    if (manualNotice) showToast('로컬 저장소에 안전하게 보관되었습니다.', 'info');
    return false;
  } finally {
    inFlightPushCount = Math.max(0, inFlightPushCount - 1);
  }
}

function startSafePolling() {
  if (pollIntervalId) clearInterval(pollIntervalId);
  pollIntervalId = setInterval(function() {
    if (document.visibilityState !== 'hidden') {
      pullFromSupabaseRest(false);
    }
  }, 18000);

  window.addEventListener('online', function() {
    if (getDirtyMeta().dirty) {
      pushToSupabaseRest(false);
    } else {
      pullFromSupabaseRest(false);
    }
  });
}

function openDbModal() {
  if (!isAdminViewVisible()) {
    showToast('DB 연동 설정은 관리자 화면에서만 열람할 수 있습니다.', 'error');
    return;
  }
  const cfg = getDbConfig();
  document.getElementById('dbUrlInput').value = cfg.url;
  document.getElementById('dbKeyInput').value = cfg.anonKey;
  document.getElementById('dbTableInput').value = cfg.table;
  document.getElementById('dbModal').classList.remove('hidden');
  pullFromSupabaseRest(false);
}

function closeDbModal() {
  document.getElementById('dbModal').classList.add('hidden');
}

function testAndSyncSupabase(manual) {
  const url = document.getElementById('dbUrlInput').value.trim();
  const anonKey = document.getElementById('dbKeyInput').value.trim();
  const table = document.getElementById('dbTableInput').value.trim() || DEFAULT_SUPABASE_TABLE;
  if (url && anonKey) {
    safeStorage.setItem(STORAGE_DB_CFG_KEY, JSON.stringify({ url: url, anonKey: anonKey, table: table }));
  }
  pullFromSupabaseRest(Boolean(manual));
}

function saveDbConfigFromModal() {
  const url = document.getElementById('dbUrlInput').value.trim();
  const anonKey = document.getElementById('dbKeyInput').value.trim();
  const table = document.getElementById('dbTableInput').value.trim() || DEFAULT_SUPABASE_TABLE;
  if (!url || !anonKey) {
    showToast('URL과 API Key를 모두 입력해 주세요.', 'error');
    return;
  }
  safeStorage.setItem(STORAGE_DB_CFG_KEY, JSON.stringify({ url: url, anonKey: anonKey, table: table }));
  pullFromSupabaseRest(true);
  closeDbModal();
}

function resetDefaultDbConfig() {
  safeStorage.removeItem(STORAGE_DB_CFG_KEY);
  const cfg = getDbConfig();
  document.getElementById('dbUrlInput').value = cfg.url;
  document.getElementById('dbKeyInput').value = cfg.anonKey;
  document.getElementById('dbTableInput').value = cfg.table;
  pullFromSupabaseRest(true);
}

function copySqlSnippet() {
  const sql = document.getElementById('sqlSnippetPre').textContent;
  fallbackCopyText(sql, '초기 테이블 생성 SQL이 클립보드에 복사되었습니다.');
}
