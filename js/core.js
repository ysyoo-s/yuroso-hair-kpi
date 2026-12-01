/* =========================================================================
   YUROSO HAIR SALON | Core State, Constants, RBAC Policy & Utilities (js/core.js)
   ========================================================================= */

/* 1. 안전한 스토리지 래퍼 (iframe 샌드박스 및 시크릿 모드 SecurityError 방어) */
const memoryStore = {};
const safeStorage = {
  getItem: function(key) {
    try {
      if (window.localStorage) {
        const val = window.localStorage.getItem(key);
        if (val !== null) return val;
      }
    } catch (e) {}
    return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
  },
  setItem: function(key, value) {
    const str = String(value);
    memoryStore[key] = str;
    try {
      if (window.localStorage) {
        window.localStorage.setItem(key, str);
      }
    } catch (e) {}
  },
  removeItem: function(key) {
    delete memoryStore[key];
    try {
      if (window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch (e) {}
  }
};

/* 2. 고정 상수 정의 (사내 가입 코드: yuroso1004) */
const BRANCHES = ['파주 운정점', '운정역점', '마곡발산점'];
const MONTHS_KO = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];
const INVITE_CODE = 'yuroso1004';
const UNIFIED_MASTER_PASSWORD = '^^yuroso1004';
const CEO_MEMBER_ID = 'mem_ceo';

const DEFAULT_SUPABASE_URL = 'https://kveohlhceddavohapgnd.supabase.co';
const DEFAULT_SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt2ZW9obGhjZWRkYXZvaGFwZ25kIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMxODczOTEsImV4cCI6MjEwODc2MzM5MX0.BVjVZNScYblGHfcEMvzWyTs4O6tT4Xmom6gYl0SCjDw';
const DEFAULT_SUPABASE_TABLE = 'yuroso_app_state';

const STORAGE_STATE_KEY = 'yuroso_clean_state_v7';
const STORAGE_SESSION_KEY = 'yuroso_clean_session_v7';
const STORAGE_DB_CFG_KEY = 'yuroso_clean_dbcfg_v7';
const STORAGE_DIRTY_META_KEY = 'yuroso_clean_dirty_meta_v1';

/* 3. 날짜 · 문자열 · 클립보드 공통 유틸리티 */
function getLocalDateParts(dObj) {
  const d = dObj || new Date();
  const year = String(d.getFullYear());
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return {
    year: year,
    ym: year + '-' + month,
    ymd: year + '-' + month + '-' + day
  };
}

function formatSelectedMonthLabel(ymStr) {
  const safeYm = (ymStr && ymStr.indexOf('-') > 0) ? ymStr : getLocalDateParts().ym;
  const parts = safeYm.split('-');
  const y = parseInt(parts[0], 10) || new Date().getFullYear();
  const m = parseInt(parts[1], 10) || (new Date().getMonth() + 1);
  return y + '년 ' + m + '월';
}

function getPreviousMonthYm(ymStr) {
  const safeYm = (ymStr && typeof ymStr === 'string' && ymStr.indexOf('-') > 0)
    ? ymStr.slice(0, 7)
    : getLocalDateParts().ym;
  const parts = safeYm.split('-');
  let y = parseInt(parts[0], 10) || new Date().getFullYear();
  let m = (parseInt(parts[1], 10) || (new Date().getMonth() + 1)) - 1;
  if (m < 1) {
    m = 12;
    y -= 1;
  }
  return String(y) + '-' + String(m).padStart(2, '0');
}

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNumber(n, decimals) {
  const dec = decimals || 0;
  const num = Number(n) || 0;
  return num.toLocaleString('ko-KR', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec
  });
}

/* 만원 단위 수치를 1억(10,000만원) 이상일 때 자동으로 '억 + 만원'(또는 '억원')으로 변환 */
function formatManwon(val, maxDecimals, compact) {
  const num = Number(val) || 0;
  const sign = num < 0 ? '-' : '';
  const dec = maxDecimals != null ? maxDecimals : 1;
  const factor = Math.pow(10, dec);
  const absRounded = Math.round(Math.abs(num) * factor) / factor;
  const manSuffix = compact ? '만' : '만원';
  const eokOnlySuffix = compact ? '억' : '억원';

  if (absRounded < 10000) {
    const useDec = (absRounded % 1 !== 0) ? dec : 0;
    return sign + formatNumber(absRounded, useDec) + manSuffix;
  }

  const eok = Math.floor(absRounded / 10000);
  const remMan = Number((absRounded - eok * 10000).toFixed(dec));
  if (remMan <= 0) {
    return sign + formatNumber(eok, 0) + eokOnlySuffix;
  }
  const remDec = (remMan % 1 !== 0) ? dec : 0;
  return sign + formatNumber(eok, 0) + '억 ' + formatNumber(remMan, remDec) + manSuffix;
}

function formatSignedManwon(val, maxDecimals, compact) {
  const num = Number(val) || 0;
  if (num > 0) return '+' + formatManwon(num, maxDecimals, compact);
  if (num < 0) return '-' + formatManwon(Math.abs(num), maxDecimals, compact);
  return '+' + formatManwon(0, 0, compact);
}

/* 그래프 막대 · 눈금 · 12개월 미니 셀 전용 축약 포맷터 (1억 이상 시 '1.25억' 형태) */
function formatManwonChartCompact(val, includeManSuffixBelowEok) {
  const num = Number(val) || 0;
  if (num === 0) return includeManSuffixBelowEok ? '0만' : '0';
  const sign = num < 0 ? '-' : '';
  const absVal = Math.abs(num);

  if (absVal >= 10000 || Math.round(absVal) >= 10000) {
    const eokHundredths = Math.round((absVal / 10000) * 100);
    const eokVal = eokHundredths / 100;
    const dec = (eokHundredths % 100 === 0) ? 0 : (eokHundredths % 10 === 0 ? 1 : 2);
    return sign + formatNumber(eokVal, dec) + '억';
  }

  const roundedMan = Math.round(absVal * 10) / 10;
  const manTxt = roundedMan >= 1000
    ? formatNumber(Math.round(roundedMan), 0)
    : (roundedMan % 1 === 0 ? formatNumber(roundedMan, 0) : formatNumber(roundedMan, 1));
  return sign + manTxt + (includeManSuffixBelowEok ? '만' : '');
}

function fallbackCopyText(text, successMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(successMsg || '클립보드에 복사되었습니다.', 'success');
  } catch (e) {
    showToast('복사에 실패했습니다. 직접 복사해 주세요.', 'info');
  }
  document.body.removeChild(ta);
}

/* 4. 상태 스키마 생성 및 데이터 무결성 정규화 */
function createCeoMemberRecord(existing) {
  return Object.assign({
    id: CEO_MEMBER_ID,
    name: '영화 대표원장',
    password: '',
    branch: '전 지점 총괄',
    role: 'ceo',
    approved: true,
    isSystemCeo: true,
    createdAt: '기본 등록'
  }, existing || {}, {
    id: CEO_MEMBER_ID,
    name: '영화 대표원장',
    role: 'ceo',
    approved: true,
    isSystemCeo: true
  });
}

function ensureCeoInMembers(membersArr) {
  const list = Array.isArray(membersArr) ? membersArr.slice() : [];
  const existingCeo = list.find(function(m) { return m && (m.id === CEO_MEMBER_ID || m.role === 'ceo' || m.isSystemCeo); });
  const others = list.filter(function(m) { return m && m.id !== CEO_MEMBER_ID && m.role !== 'ceo' && !m.isSystemCeo; });
  return [createCeoMemberRecord(existingCeo)].concat(others);
}

function normalizeCrmRecordItem(r) {
  if (!r || typeof r !== 'object') return null;
  const revenue = Math.max(0, Number(r.revenue) || 0);
  const revisitCust = Math.max(0, Math.round(Number(r.revisitCust) || 0));
  const newCust = Math.max(0, Math.round(Number(r.newCust) || 0));
  const totalCust = (revisitCust + newCust) > 0
    ? (revisitCust + newCust)
    : Math.max(0, Math.round(Number(r.totalCust) || 0));
  const rawUp = Math.max(0, Math.round(Number(r.unitPrice) || 0));
  const autoUp = (totalCust > 0 && revenue > 0) ? Math.round((revenue * 10000) / totalCust) : 0;

  /* 수동 객단가 여부 추론 및 보존 */
  let isManualUnitPrice = false;
  if (typeof r.isManualUnitPrice === 'boolean') {
    isManualUnitPrice = r.isManualUnitPrice;
  } else if (rawUp > 0 && autoUp > 0 && Math.abs(rawUp - autoUp) > 5) {
    isManualUnitPrice = true;
  } else if (rawUp > 0 && totalCust === 0) {
    isManualUnitPrice = true;
  }

  return {
    id: String(r.id || ('crm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6))),
    memberId: String(r.memberId || ''),
    memberName: String(r.memberName || ''),
    branch: String(r.branch || ''),
    date: String(r.date || getLocalDateParts().ym),
    revenue: revenue,
    totalCust: totalCust,
    newCust: newCust,
    revisitCust: revisitCust,
    unitPrice: rawUp > 0 ? rawUp : autoUp,
    isManualUnitPrice: isManualUnitPrice,
    revisitRate: Number(r.revisitRate) || (totalCust > 0 ? Number(((revisitCust / totalCust) * 100).toFixed(1)) : 0),
    kpiScore: Number(r.kpiScore) || 0,
    memo: String(r.memo || '')
  };
}

function stripLegacyUnitPriceConfig(targetObj) {
  if (!targetObj || typeof targetObj !== 'object') return;
  delete targetObj.presetUnitPrice;
  delete targetObj.unitPriceRange;
}

function createDefaultState() {
  const defaultTarget = {
    targetRevenue: 1800,
    targetRevisitRate: 72,
    targetNewCustomers: 40,
    targetUnitPrice: 100000
  };
  const initialMemberTargets = {};
  initialMemberTargets[CEO_MEMBER_ID] = Object.assign({}, defaultTarget);

  return {
    members: [createCeoMemberRecord()],
    crmRecords: [],
    coachingNotes: [],
    branchTargets: {
      '파주 운정점': { targetRevenue: 11000, prevRevenue: 9800, actualProfit: 0, targetProfit: 2800 },
      '운정역점': { targetRevenue: 9500, prevRevenue: 8600, actualProfit: 0, targetProfit: 2400 },
      '마곡발산점': { targetRevenue: 10500, prevRevenue: 9200, actualProfit: 0, targetProfit: 2600 }
    },
    directorTargets: {
      '파주 운정점': { targetRevenue: 11000, targetAvgGrowth: 12, targetRevisitRate: 72, retentionScore: 90, targetUnitPrice: 100000 },
      '운정역점': { targetRevenue: 9500, targetAvgGrowth: 12, targetRevisitRate: 72, retentionScore: 90, targetUnitPrice: 100000 },
      '마곡발산점': { targetRevenue: 10500, targetAvgGrowth: 12, targetRevisitRate: 72, retentionScore: 90, targetUnitPrice: 100000 }
    },
    defaultDesignerTarget: defaultTarget,
    memberTargets: initialMemberTargets,
    monthlyTargets: {},
    visibility: {
      directorShowKpi: true,
      directorShowCharts: true,
      directorShowProfit: true,
      directorShowBranchTab: false,
      directorAllowCrmInput: true,
      designerShowKpi: true,
      designerShowTrend: true,
      designerShowHistory: true,
      designerShowCoaching: true,
      colRevenue: true,
      colTotalCust: true,
      colNewCust: true,
      colRevisitRate: true,
      colUnitPrice: true,
      colKpiScore: true
    },
    aiSettings: {
      sharedApiKey: '',
      provider: 'auto',
      updatedAt: ''
    }
  };
}

function normalizeState(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object') return base;
  const normalizedRecords = Array.isArray(raw.crmRecords)
    ? raw.crmRecords.map(normalizeCrmRecordItem).filter(Boolean)
    : [];

  const merged = Object.assign({}, base, {
    members: ensureCeoInMembers(raw.members),
    crmRecords: normalizedRecords,
    coachingNotes: Array.isArray(raw.coachingNotes) ? raw.coachingNotes : [],
    branchTargets: Object.assign({}, base.branchTargets, raw.branchTargets || {}),
    directorTargets: Object.assign({}, base.directorTargets, raw.directorTargets || {}),
    defaultDesignerTarget: Object.assign({}, base.defaultDesignerTarget, raw.defaultDesignerTarget || {}),
    memberTargets: Object.assign({}, base.memberTargets, raw.memberTargets || {}),
    monthlyTargets: (raw.monthlyTargets && typeof raw.monthlyTargets === 'object') ? raw.monthlyTargets : {},
    visibility: Object.assign({}, base.visibility, raw.visibility || {}),
    aiSettings: Object.assign({}, base.aiSettings, raw.aiSettings || {})
  });
  if (!merged.memberTargets[CEO_MEMBER_ID]) {
    merged.memberTargets[CEO_MEMBER_ID] = Object.assign({}, merged.defaultDesignerTarget);
  }
  BRANCHES.forEach(function(b) {
    merged.branchTargets[b] = Object.assign({}, base.branchTargets[b], merged.branchTargets[b] || {});
    merged.directorTargets[b] = Object.assign({}, base.directorTargets[b], merged.directorTargets[b] || {});
  });

  /* 레거시 지정 객단가(presetUnitPrice)로 덮어써졌던 기록은 자동계산(매출÷총고객)으로 복원 */
  if (Array.isArray(raw.crmRecords)) {
    const rawDefPreset = (raw.defaultDesignerTarget && Number(raw.defaultDesignerTarget.presetUnitPrice)) || 0;
    raw.crmRecords.forEach(function(origRec, idx) {
      const normRec = merged.crmRecords[idx];
      if (!origRec || !normRec) return;
      if (typeof origRec.isManualUnitPrice !== 'boolean') {
        const ym = (normRec.date && normRec.date.length >= 7) ? normRec.date.slice(0, 7) : '';
        const mMonth = (ym && raw.monthlyTargets && raw.monthlyTargets[ym] && raw.monthlyTargets[ym].memberTargets && raw.monthlyTargets[ym].memberTargets[normRec.memberId]) || {};
        const mBase = (raw.memberTargets && raw.memberTargets[normRec.memberId]) || {};
        const effPreset = Number(mMonth.presetUnitPrice != null ? mMonth.presetUnitPrice : (mBase.presetUnitPrice != null ? mBase.presetUnitPrice : rawDefPreset)) || 0;
        if (effPreset > 0 && Math.abs(normRec.unitPrice - effPreset) <= 5) {
          normRec.isManualUnitPrice = false;
        }
      }
      if (!normRec.isManualUnitPrice && normRec.totalCust > 0 && normRec.revenue > 0) {
        normRec.unitPrice = Math.round((normRec.revenue * 10000) / normRec.totalCust);
      }
    });
  }

  /* 개별 목표 객단가(targetUnitPrice) 외 불필요한 객단가 설정 필드 정리 */
  stripLegacyUnitPriceConfig(merged.defaultDesignerTarget);
  Object.keys(merged.directorTargets || {}).forEach(function(b) {
    stripLegacyUnitPriceConfig(merged.directorTargets[b]);
  });
  Object.keys(merged.memberTargets || {}).forEach(function(mId) {
    stripLegacyUnitPriceConfig(merged.memberTargets[mId]);
  });
  Object.keys(merged.monthlyTargets || {}).forEach(function(ym) {
    const bucket = merged.monthlyTargets[ym];
    if (!bucket || typeof bucket !== 'object') return;
    stripLegacyUnitPriceConfig(bucket.defaultDesignerTarget);
    Object.keys(bucket.directorTargets || {}).forEach(function(b) {
      stripLegacyUnitPriceConfig(bucket.directorTargets[b]);
    });
    Object.keys(bucket.memberTargets || {}).forEach(function(mId) {
      stripLegacyUnitPriceConfig(bucket.memberTargets[mId]);
    });
  });

  return merged;
}

function loadLocalState() {
  const candidateKeys = [STORAGE_STATE_KEY, 'yuroso_clean_state_v6', 'yuroso_clean_state_v5'];
  for (let i = 0; i < candidateKeys.length; i++) {
    try {
      const saved = safeStorage.getItem(candidateKeys[i]);
      if (saved && saved.trim().startsWith('{')) {
        return normalizeState(JSON.parse(saved));
      }
    } catch (e) {}
  }
  return createDefaultState();
}

/* 5. 전역 런타임 상태 및 메모이제이션 캐시 */
let appState = loadLocalState();
let loggedInSession = null;
let activeView = { role: 'ceo', branch: '파주 운정점', memberId: '' };
let selectedAdminLoginRole = 'ceo';
let currentTab = 'dashboard';
let currentPeriod = 'monthly';
let selectedPeriodMonth = getLocalDateParts().ym;
let selectedPeriodYear = getLocalDateParts().year;
let targetModalSelectedMonth = getLocalDateParts().ym;
let activeTargetModalTab = 1;
let crmHistoryFilterMode = 'month';
let indivGraphUnit = 'month';
let pendingConfirmFn = null;

/* KPI 연산 캐시 (불필요한 중복 루프 제거용 — 상태/기간 변경 시 자동 무효화) */
let kpiMemoCache = new Map();
function invalidateKpiCache() {
  kpiMemoCache.clear();
}

function getStaffMembersOnly() {
  return appState.members.filter(function(m) { return !m.isSystemCeo && m.role !== 'ceo'; });
}

function formatMemberOptionText(m) {
  if (!m) return '';
  if (m.role === 'ceo' || m.isSystemCeo) {
    return '👑 ' + m.name + ' (대표원장)';
  }
  return m.name + ' (' + m.branch + ' · ' + (m.role === 'director' ? '지점원장' : '디자이너') + ')';
}

function formatMemberRoleLabel(m) {
  if (!m) return '디자이너';
  if (m.role === 'ceo' || m.isSystemCeo) return '대표원장';
  return m.role === 'director' ? '지점원장' : '디자이너';
}

/* 6. 중앙 집중형 RBAC 권한 정책 엔진 */
function isTopAdminLogged() {
  return Boolean(loggedInSession && (loggedInSession.role === 'ceo' || loggedInSession.role === 'admin'));
}

function isCeoViewVisible() {
  return Boolean(isTopAdminLogged() && activeView.role === 'ceo');
}

function isAdminViewVisible() {
  return Boolean(isTopAdminLogged() && activeView.role === 'admin');
}

function isBranchDirectorLogged() {
  return Boolean(!isTopAdminLogged() && loggedInSession && loggedInSession.role === 'director');
}

/* 목표치 설정 모달 접근 가능 여부: 대표원장 · 관리자 · 지점원장 */
function canOpenTargetModal() {
  return Boolean(isTopAdminLogged() || isBranchDirectorLogged());
}

/* 지점원장이 본인 소속 지점의 디자이너만 목표치를 설정하는 제한 모드인지 여부 */
function isDirectorScopedTargetMode() {
  return isBranchDirectorLogged();
}

function getDirectorManagedBranch() {
  if (isBranchDirectorLogged()) {
    return loggedInSession.branch || activeView.branch || BRANCHES[0];
  }
  return activeView.branch || BRANCHES[0];
}

/* 특정 멤버의 목표치 및 객단가 설정을 수정할 수 있는 권한이 있는지 검사 */
function canManageMemberTarget(member) {
  if (!member) return false;
  if (isTopAdminLogged()) return true;
  if (isBranchDirectorLogged()) {
    return Boolean(!member.isSystemCeo && member.role === 'designer' && member.branch === getDirectorManagedBranch());
  }
  return false;
}

/* 7. 토스트 알림 & 커스텀 확인 모달 */
function showToast(message, type) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  const tone = type === 'error' ? ' toast-error' : (type === 'success' ? ' toast-success' : '');
  el.className = 'toast-item' + tone;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(function() {
    if (el.parentNode) el.parentNode.removeChild(el);
  }, 3300);
}

function openConfirmModal(title, message, onConfirm) {
  const titleEl = document.getElementById('confirmModalTitle');
  const msgEl = document.getElementById('confirmModalMessage');
  const modalEl = document.getElementById('confirmModal');
  if (titleEl) titleEl.textContent = title;
  if (msgEl) msgEl.textContent = message;
  pendingConfirmFn = onConfirm;
  if (modalEl) modalEl.classList.remove('hidden');
}

function closeConfirmModal() {
  pendingConfirmFn = null;
  const modalEl = document.getElementById('confirmModal');
  if (modalEl) modalEl.classList.add('hidden');
}
