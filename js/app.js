/* =========================================================================
   YUROSO HAIR SALON | Application Controller, Auth, CRM, Modals & PWA (js/app.js)
   ========================================================================= */

/* 1. CRM 입력 폼 및 시뮬레이터 런타임 상태 */
let editingCrmRecordId = null;
let lastAutoLoadedCrmPairKey = '';
let isCrmUnitPriceManuallyEdited = false;
let simDeltaRevenue = 0;
let simDeltaRevisit = 0;
let simDeltaNew = 0;

function isEditingCrmRecord() {
  return Boolean(editingCrmRecordId);
}

function resetCrmAutoLoadKey() {
  lastAutoLoadedCrmPairKey = '';
}

/* =========================================================================
   2. 로그인 · 회원가입 (가입코드 yuroso1004) · 세션 관리
   ========================================================================= */
function selectAdminLoginRole(role) {
  selectedAdminLoginRole = role === 'admin' ? 'admin' : 'ceo';
  document.getElementById('adminRoleBtnCeo').classList.toggle('active', selectedAdminLoginRole === 'ceo');
  document.getElementById('adminRoleBtnAdmin').classList.toggle('active', selectedAdminLoginRole === 'admin');
}

function switchAuthTab(tab) {
  const isLogin = tab === 'login';
  document.getElementById('authTabLoginBtn').classList.toggle('active', isLogin);
  document.getElementById('authTabSignupBtn').classList.toggle('active', !isLogin);
  document.getElementById('memberLoginForm').classList.toggle('hidden', !isLogin);
  document.getElementById('memberSignupForm').classList.toggle('hidden', isLogin);
}

function updateLoginMemberCount() {
  const el = document.getElementById('loginRegisteredCountLabel');
  if (el) el.textContent = '등록 디자이너 ' + getStaffMembersOnly().length + '명';
}

function handleAdminDirectLogin(e) {
  e.preventDefault();
  const pw = document.getElementById('adminPasswordInput').value;
  const keep = document.getElementById('adminKeepLogin').checked;

  if (pw !== UNIFIED_MASTER_PASSWORD) {
    showToast('패스워드가 일치하지 않습니다.', 'error');
    return;
  }

  const targetRole = selectedAdminLoginRole === 'admin' ? 'admin' : 'ceo';
  const session = {
    role: targetRole,
    name: targetRole === 'ceo' ? '영화 대표원장' : '관리자',
    branch: '전 지점 총괄',
    memberId: targetRole === 'ceo' ? CEO_MEMBER_ID : 'admin'
  };

  document.getElementById('adminPasswordInput').value = '';
  establishSession(session, keep);
  pullFromSupabaseRest(false);
  showToast(session.name + ' 권한으로 접속되었습니다.', 'success');
}

function handleMemberSignup(e) {
  e.preventDefault();
  const name = document.getElementById('signupNameInput').value.trim();
  const password = document.getElementById('signupPasswordInput').value;
  const code = document.getElementById('signupCodeInput').value.trim();
  const branch = document.getElementById('signupBranchSelect').value;
  const role = document.getElementById('signupRoleSelect').value;

  if (!name || !password) {
    showToast('이름과 비밀번호를 입력해 주세요.', 'error');
    return;
  }
  if (code !== INVITE_CODE) {
    showToast('사내 가입 코드가 일치하지 않습니다.', 'error');
    return;
  }
  if (name === '대표원장' || name === '영화 대표원장' || name === '관리자' || appState.members.some(function(m) { return m.name === name; })) {
    showToast('이미 동일한 이름으로 가입된 디자이너가 있습니다.', 'error');
    return;
  }

  const newMember = {
    id: 'mem_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    name: name,
    password: password,
    branch: branch,
    role: role,
    approved: true,
    createdAt: getLocalDateParts().ymd
  };

  appState.members.push(newMember);
  appState.memberTargets[newMember.id] = Object.assign({}, appState.defaultDesignerTarget);
  saveStateEverywhere(true);

  document.getElementById('memberSignupForm').reset();

  establishSession({
    role: newMember.role,
    name: newMember.name,
    branch: newMember.branch,
    memberId: newMember.id
  }, true);
  showToast(newMember.branch + ' ' + newMember.name + '님 회원가입 및 로그인 완료!', 'success');
}

function handleMemberLogin(e) {
  e.preventDefault();
  const name = document.getElementById('loginNameInput').value.trim();
  const pw = document.getElementById('loginPasswordInput').value;
  const keep = document.getElementById('memberKeepLogin').checked;

  if (pw === UNIFIED_MASTER_PASSWORD && (name === '영화' || name === '대표원장' || name === '영화 대표원장')) {
    document.getElementById('loginPasswordInput').value = '';
    establishSession({ role: 'ceo', name: '영화 대표원장', branch: '전 지점 총괄', memberId: CEO_MEMBER_ID }, keep);
    pullFromSupabaseRest(false);
    showToast('영화 대표원장님 환영합니다.', 'success');
    return;
  }
  if (pw === UNIFIED_MASTER_PASSWORD && name === '관리자') {
    document.getElementById('loginPasswordInput').value = '';
    establishSession({ role: 'admin', name: '관리자', branch: '전 지점 총괄', memberId: 'admin' }, keep);
    pullFromSupabaseRest(false);
    showToast('관리자 권한으로 접속되었습니다.', 'success');
    return;
  }

  const found = getStaffMembersOnly().find(function(m) { return m.name === name && m.password === pw; });
  if (!found) {
    showToast('이름 또는 비밀번호가 일치하지 않거나 미가입 계정입니다.', 'error');
    return;
  }
  if (found.approved === false) {
    showToast('열람이 일시 제한된 계정입니다.', 'error');
    return;
  }

  document.getElementById('loginPasswordInput').value = '';
  establishSession({
    role: found.role,
    name: found.name,
    branch: found.branch,
    memberId: found.id
  }, keep);
  pullFromSupabaseRest(false);
  showToast(found.branch + ' ' + found.name + '님 환영합니다.', 'success');
}

function establishSession(session, persist) {
  if (session.role === 'creator') {
    session.role = 'admin';
    session.name = '관리자';
  }
  loggedInSession = session;
  if (persist) {
    safeStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(session));
  } else {
    safeStorage.removeItem(STORAGE_SESSION_KEY);
  }

  if (session.role === 'ceo' || session.role === 'admin') {
    activeView = {
      role: session.role,
      branch: '파주 운정점',
      memberId: CEO_MEMBER_ID
    };
  } else if (session.role === 'director') {
    activeView = {
      role: 'director',
      branch: session.branch,
      memberId: session.memberId
    };
  } else {
    activeView = {
      role: 'designer',
      branch: session.branch,
      memberId: session.memberId
    };
  }

  editingCrmRecordId = null;
  lastAutoLoadedCrmPairKey = '';
  isCrmUnitPriceManuallyEdited = false;
  invalidateKpiCache();

  currentTab = 'dashboard';
  document.getElementById('tabBtnDashboard').classList.add('active');
  document.getElementById('tabBtnCrm').classList.remove('active');
  document.getElementById('tabBtnBranchCompare').classList.remove('active');
  document.getElementById('tabBtnCoaching').classList.remove('active');
  document.getElementById('tabPanelDashboard').classList.remove('hidden');
  document.getElementById('tabPanelCrm').classList.add('hidden');
  document.getElementById('tabPanelBranches').classList.add('hidden');
  document.getElementById('tabPanelCoaching').classList.add('hidden');

  document.getElementById('authGateView').classList.add('hidden');
  document.getElementById('appWorkspaceView').classList.remove('hidden');
  renderWorkspaceAll();
}

function validateActiveSessionAfterSync() {
  if (!loggedInSession) return;
  if (loggedInSession.role === 'director' || loggedInSession.role === 'designer') {
    const stillExists = appState.members.find(function(m) { return m.id === loggedInSession.memberId; });
    if (!stillExists || stillExists.approved === false) {
      handleLogout();
      showToast('계정 상태가 변경되어 로그아웃되었습니다.', 'info');
    } else {
      loggedInSession.branch = stillExists.branch;
      loggedInSession.role = stillExists.role;
      loggedInSession.name = stillExists.name;
      if (!isTopAdminLogged()) {
        activeView.branch = stillExists.branch;
        activeView.role = stillExists.role;
      }
    }
  }
}

function handleLogout() {
  loggedInSession = null;
  editingCrmRecordId = null;
  lastAutoLoadedCrmPairKey = '';
  isCrmUnitPriceManuallyEdited = false;
  safeStorage.removeItem(STORAGE_SESSION_KEY);
  if (typeof closeAiKeyModal === 'function') closeAiKeyModal();
  document.getElementById('appWorkspaceView').classList.add('hidden');
  document.getElementById('authGateView').classList.remove('hidden');
  updateLoginMemberCount();
}

/* =========================================================================
   3. RBAC 프리뷰 전환 · 메인 탭 · 글로벌 기간 필터 제어
   ========================================================================= */
function switchAdminPreview(viewRole) {
  if (!isTopAdminLogged()) return;
  activeView.role = viewRole;
  if (viewRole === 'designer') {
    if (!appState.members.some(function(m) { return m.id === activeView.memberId; })) {
      activeView.memberId = appState.members[0] ? appState.members[0].id : '';
    }
    if (currentTab === 'branches') currentTab = 'dashboard';
  } else if (viewRole === 'director') {
    if (!appState.visibility.directorShowBranchTab && currentTab === 'branches') {
      currentTab = 'dashboard';
    }
  }
  resetCrmAutoLoadKey();
  renderWorkspaceAll();
}

function onRbacBranchChange(branch) {
  if (!isTopAdminLogged()) return;
  activeView.branch = branch;
  activeView.role = 'director';
  resetCrmAutoLoadKey();
  renderWorkspaceAll();
}

function onRbacDesignerChange(memberId) {
  if (!isTopAdminLogged()) return;
  activeView.memberId = memberId;
  activeView.role = 'designer';
  if (currentTab === 'branches') currentTab = 'dashboard';
  resetCrmAutoLoadKey();
  renderWorkspaceAll();
}

function switchMainTab(tab) {
  if (activeView.role === 'designer' && tab === 'branches') return;
  if (activeView.role === 'director' && tab === 'branches' && !isTopAdminLogged() && !appState.visibility.directorShowBranchTab) return;

  currentTab = tab;
  document.getElementById('tabBtnDashboard').classList.toggle('active', tab === 'dashboard');
  document.getElementById('tabBtnCrm').classList.toggle('active', tab === 'crm');
  document.getElementById('tabBtnBranchCompare').classList.toggle('active', tab === 'branches');
  document.getElementById('tabBtnCoaching').classList.toggle('active', tab === 'coaching');

  document.getElementById('tabPanelDashboard').classList.toggle('hidden', tab !== 'dashboard');
  document.getElementById('tabPanelCrm').classList.toggle('hidden', tab !== 'crm');
  document.getElementById('tabPanelBranches').classList.toggle('hidden', tab !== 'branches');
  document.getElementById('tabPanelCoaching').classList.toggle('hidden', tab !== 'coaching');

  renderWorkspaceAll();
}

function syncGlobalPeriodPickerUi() {
  const monthWrap = document.getElementById('globalMonthPickerWrap');
  const monthInput = document.getElementById('globalPeriodMonthInput');
  const yearSelect = document.getElementById('globalPeriodYearSelect');

  const now = new Date();
  const curYear = String(now.getFullYear());
  const defaultYm = curYear + '-' + String(now.getMonth() + 1).padStart(2, '0');
  if (!selectedPeriodMonth) {
    selectedPeriodMonth = defaultYm;
  }
  if (!selectedPeriodYear) {
    selectedPeriodYear = selectedPeriodMonth.slice(0, 4) || curYear;
  }

  if (monthInput) {
    monthInput.value = selectedPeriodMonth;
  }

  if (yearSelect) {
    const yearsSet = new Set([curYear, String(Number(curYear) - 1), selectedPeriodYear, selectedPeriodMonth.slice(0, 4)]);
    appState.crmRecords.forEach(function(r) {
      if (r.date && r.date.length >= 4) yearsSet.add(r.date.slice(0, 4));
    });
    const years = Array.from(yearsSet).filter(Boolean).sort().reverse();
    yearSelect.innerHTML = years.map(function(y) {
      return '<option value="' + y + '">' + y + '년 전체</option>';
    }).join('');
    yearSelect.value = years.indexOf(selectedPeriodYear) >= 0 ? selectedPeriodYear : curYear;
  }

  if (monthWrap) {
    monthWrap.classList.toggle('hidden', currentPeriod === 'yearly');
  }
  if (yearSelect) {
    yearSelect.classList.toggle('hidden', currentPeriod !== 'yearly');
  }
}

function setPeriodFilter(period) {
  currentPeriod = period === 'yearly' ? 'yearly' : 'monthly';
  invalidateKpiCache();
  const btnMonthly = document.getElementById('periodBtnMonthly');
  const btnYearly = document.getElementById('periodBtnYearly');
  if (btnMonthly) btnMonthly.classList.toggle('active', currentPeriod === 'monthly');
  if (btnYearly) btnYearly.classList.toggle('active', currentPeriod === 'yearly');
  indivGraphUnit = currentPeriod === 'yearly' ? 'year' : 'month';
  const indivBtnMonth = document.getElementById('indivUnitBtnMonth');
  const indivBtnYear = document.getElementById('indivUnitBtnYear');
  if (indivBtnMonth) indivBtnMonth.classList.toggle('active', indivGraphUnit === 'month');
  if (indivBtnYear) indivBtnYear.classList.toggle('active', indivGraphUnit === 'year');
  const indivBadge = document.getElementById('indivUnitBadge');
  if (indivBadge) indivBadge.textContent = indivGraphUnit === 'year' ? '연별 성과 (1~12월)' : '월별 성과';
  syncGlobalPeriodPickerUi();
  renderWorkspaceAll();
}

function shiftGlobalPeriodMonth(delta) {
  const safeYm = (selectedPeriodMonth && selectedPeriodMonth.indexOf('-') > 0)
    ? selectedPeriodMonth
    : getLocalDateParts().ym;
  const parts = safeYm.split('-');
  let y = parseInt(parts[0], 10) || new Date().getFullYear();
  let m = (parseInt(parts[1], 10) || (new Date().getMonth() + 1)) + delta;
  if (m < 1) {
    m = 12;
    y -= 1;
  } else if (m > 12) {
    m = 1;
    y += 1;
  }
  selectedPeriodMonth = String(y) + '-' + String(m).padStart(2, '0');
  selectedPeriodYear = String(y);
  invalidateKpiCache();
  const indivCalInput = document.getElementById('indivCalendarMonthInput');
  if (indivCalInput) {
    indivCalInput.value = selectedPeriodMonth;
  }
  if (currentPeriod === 'yearly') {
    currentPeriod = 'monthly';
    indivGraphUnit = 'month';
    const btnMonthly = document.getElementById('periodBtnMonthly');
    const btnYearly = document.getElementById('periodBtnYearly');
    if (btnMonthly) btnMonthly.classList.add('active');
    if (btnYearly) btnYearly.classList.remove('active');
  }
  syncGlobalPeriodPickerUi();
  renderWorkspaceAll();
}

function onGlobalPeriodMonthChange(val) {
  if (!val || val.indexOf('-') < 0) return;
  selectedPeriodMonth = val.slice(0, 7);
  selectedPeriodYear = val.slice(0, 4);
  invalidateKpiCache();
  const indivCalInput = document.getElementById('indivCalendarMonthInput');
  if (indivCalInput) {
    indivCalInput.value = selectedPeriodMonth;
  }
  const crmDateEl = document.getElementById('crmDateInput');
  if (crmDateEl && !editingCrmRecordId) {
    crmDateEl.value = selectedPeriodMonth;
  }
  syncGlobalPeriodPickerUi();
  renderWorkspaceAll();
}

function onGlobalPeriodYearChange(val) {
  if (!val) return;
  selectedPeriodYear = String(val);
  if (selectedPeriodMonth && selectedPeriodMonth.length >= 7) {
    selectedPeriodMonth = selectedPeriodYear + selectedPeriodMonth.slice(4, 7);
  }
  invalidateKpiCache();
  const indivYearSel = document.getElementById('indivYearSelect');
  if (indivYearSel) {
    indivYearSel.value = selectedPeriodYear;
  }
  syncGlobalPeriodPickerUi();
  renderWorkspaceAll();
}

/* =========================================================================
   4. 전체 워크스페이스 및 TAB 1 대시보드 렌더링
   ========================================================================= */
function renderWorkspaceAll() {
  if (!loggedInSession) return;

  const topAdmin = isTopAdminLogged();
  const allowTargetModal = canOpenTargetModal();
  const dirScopedTarget = isDirectorScopedTargetMode();
  const showAdminDbUi = isAdminViewVisible();
  const viewRole = activeView.role;

  const rbacBar = document.getElementById('rbacSwitchBar');
  if (rbacBar) rbacBar.classList.add('hidden');

  const roleLabels = {
    ceo: '대표원장',
    admin: '관리자',
    director: '지점원장',
    designer: '디자이너'
  };
  document.getElementById('headerRoleBadge').textContent = roleLabels[viewRole] || '디자이너';

  if (viewRole === 'ceo') {
    document.getElementById('headerUserBadge').textContent = '영화 대표원장';
  } else if (viewRole === 'admin') {
    document.getElementById('headerUserBadge').textContent = '관리자 · 전 지점';
  } else if (viewRole === 'director') {
    document.getElementById('headerUserBadge').textContent = topAdmin
      ? (activeView.branch + ' 지점원장 뷰')
      : (loggedInSession.branch + ' · ' + loggedInSession.name);
  } else {
    const targetMem = appState.members.find(function(m) { return m.id === activeView.memberId; });
    document.getElementById('headerUserBadge').textContent = targetMem
      ? (targetMem.branch + ' · ' + targetMem.name)
      : loggedInSession.name;
  }

  /* 목표치 설정 버튼: 대표원장 · 관리자 + 지점원장(소속 디자이너 목표설정) 노출 */
  const headerTargetBtn = document.getElementById('btnOpenTargets');
  const bannerTargetBtn = document.getElementById('bannerTargetBtn');
  headerTargetBtn.classList.toggle('hidden', !allowTargetModal);
  bannerTargetBtn.classList.toggle('hidden', !allowTargetModal);
  headerTargetBtn.textContent = dirScopedTarget ? '🎯 소속 디자이너 목표설정' : '🎯 목표치 설정';
  bannerTargetBtn.textContent = dirScopedTarget ? '🎯 소속 디자이너 목표치 설정' : '🎯 목표치 설정';

  document.getElementById('btnOpenVisibility').classList.toggle('hidden', !topAdmin);
  document.getElementById('btnOpenQuickSignup').classList.toggle('hidden', !topAdmin);
  document.getElementById('btnOpenDbHeader').classList.toggle('hidden', !showAdminDbUi);
  const aiKeyHdrBtn = document.getElementById('btnOpenAiKeyHeader');
  if (aiKeyHdrBtn) {
    aiKeyHdrBtn.classList.toggle('hidden', !showAdminDbUi);
    if (showAdminDbUi && typeof updateAdminAiKeyHeaderLabel === 'function') {
      updateAdminAiKeyHeaderLabel();
    }
  }
  if (!showAdminDbUi && typeof closeAiKeyModal === 'function') closeAiKeyModal();
  document.getElementById('branchTabTargetBtn').classList.toggle('hidden', !topAdmin);

  const showBranchTab = (viewRole === 'ceo' || viewRole === 'admin') ||
    (viewRole === 'director' && appState.visibility.directorShowBranchTab);
  document.getElementById('tabBtnBranchCompare').classList.toggle('hidden', !showBranchTab);

  if (viewRole === 'designer') {
    document.getElementById('tabBtnCoaching').textContent = '💬 나의 1:1 코칭 노트';
    if (!appState.visibility.designerShowCoaching && !topAdmin) {
      document.getElementById('tabBtnCoaching').classList.add('hidden');
      if (currentTab === 'coaching') currentTab = 'dashboard';
    } else {
      document.getElementById('tabBtnCoaching').classList.remove('hidden');
    }
  } else {
    document.getElementById('tabBtnCoaching').textContent = '💬 1:1 코칭 노트';
    document.getElementById('tabBtnCoaching').classList.remove('hidden');
  }

  renderDashboardPanel();
  renderCrmPanel();
  if (showBranchTab) renderBranchComparePanel();
  renderCoachingPanel();
  syncGlobalPeriodPickerUi();
  renderAllCharts();
}

function formatMomDeltaChipHtml(currVal, prevVal, unitSuffix, decimals, hasPrevData) {
  if (currentPeriod === 'yearly' || !hasPrevData) return '';
  const dec = decimals != null ? decimals : 1;
  const diff = (Number(currVal) || 0) - (Number(prevVal) || 0);
  if (Math.abs(diff) < 0.05) {
    return '<span style="display:inline-block; font-size:11px; font-weight:600; color:var(--espresso-muted); background:var(--ivory-soft); border-radius:999px; padding:1px 7px;">전월과 동일</span>';
  }
  const isUp = diff > 0;
  const absDiff = Math.abs(diff);
  const color = isUp ? '#3B6E4C' : '#B84A39';
  const bg = isUp ? 'rgba(107, 127, 110, 0.16)' : 'rgba(184, 74, 57, 0.13)';

  if (unitSuffix === '만원' || unitSuffix === '만') {
    const arrow = isUp ? '▲ +' : '▼ -';
    const manFormatted = formatManwon(absDiff, dec, unitSuffix === '만');
    return '<span style="display:inline-block; font-size:11px; font-weight:700; color:' + color + '; background:' + bg + '; border-radius:999px; padding:1px 7px;">전월 대비 ' + arrow + manFormatted + '</span>';
  }

  const sign = isUp ? '▲ +' : '▼ -';
  const dispVal = dec === 0 ? formatNumber(Math.round(absDiff)) : formatNumber(absDiff, dec);
  return '<span style="display:inline-block; font-size:11px; font-weight:700; color:' + color + '; background:' + bg + '; border-radius:999px; padding:1px 7px;">전월 대비 ' + sign + dispVal + (unitSuffix || '') + '</span>';
}

function copyKakaoBriefingText() {
  const viewRole = activeView.role;
  const isYearly = currentPeriod === 'yearly';
  const yearStr = selectedPeriodYear || (selectedPeriodMonth ? selectedPeriodMonth.slice(0, 4) : getLocalDateParts().year);
  const periodTitle = isYearly ? (yearStr + '년 연간') : formatSelectedMonthLabel(selectedPeriodMonth);
  const prevYm = getPreviousMonthYm(selectedPeriodMonth);
  const lines = [];

  if (viewRole === 'ceo' || viewRole === 'admin') {
    const ceo = aggregateCeoMetrics();
    const prevCeo = !isYearly ? aggregateCeoMetricsForMonth(prevYm) : null;
    const momRevTxt = (prevCeo && prevCeo.hasData)
      ? (' (전월 대비 ' + formatSignedManwon(ceo.totalRevenue - prevCeo.totalRevenue, 1) + ')')
      : '';
    lines.push('📋 [유로소 헤어 ' + periodTitle + ' 전 지점 KPI 브리핑]');
    lines.push('• 전 지점 종합 KPI: ' + ceo.totalKpiScore.toFixed(1) + '점 / 100점');
    lines.push('• 전 지점 매출: ' + formatManwon(ceo.totalRevenue, 1) + ' / 목표 ' + formatManwon(ceo.totalTargetRev, 0) + ' (' + ceo.targetAchRate.toFixed(1) + '%)' + momRevTxt);
    lines.push('• 전 지점 영업이익: ' + formatManwon(ceo.totalProfit, 0) + ' / 목표 ' + formatManwon(ceo.totalTargetProfit, 0));
    lines.push('');
    lines.push('[3대 지점별 현황]');
    BRANCHES.forEach(function(b) {
      const bst = aggregateBranchMetrics(b);
      const bAch = bst.targetRevenue > 0 ? ((bst.totalRevenue / bst.targetRevenue) * 100).toFixed(1) : '0.0';
      lines.push('▪ ' + b + ': 매출 ' + formatManwon(bst.totalRevenue, 1, true) + '(' + bAch + '%) | 재방문 ' + bst.avgRevisitRate.toFixed(1) + '% | KPI ' + bst.directorKpiScore.toFixed(1) + '점');
    });
  } else if (viewRole === 'director') {
    const br = aggregateBranchMetrics(activeView.branch);
    const prevBr = !isYearly ? aggregateBranchMetricsForMonth(activeView.branch, prevYm) : null;
    const brAch = br.targetRevenue > 0 ? ((br.totalRevenue / br.targetRevenue) * 100).toFixed(1) : '0.0';
    const momTxt = (prevBr && prevBr.hasData)
      ? (' (전월 대비 ' + formatSignedManwon(br.totalRevenue - prevBr.totalRevenue, 1) + ')')
      : '';
    lines.push('📋 [유로소 헤어 ' + activeView.branch + ' ' + periodTitle + ' KPI 브리핑]');
    lines.push('• 지점 종합 KPI: ' + br.directorKpiScore.toFixed(1) + '점 / 100점');
    lines.push('• 지점 매출: ' + formatManwon(br.totalRevenue, 1) + ' / 목표 ' + formatManwon(br.targetRevenue, 0) + ' (' + brAch + '%)' + momTxt);
    lines.push('• 평균 재방문율: ' + br.avgRevisitRate.toFixed(1) + '% | 평균 객단가: ' + formatNumber(br.avgUnitPrice) + '원');
    if (br.branchMembers.length > 0) {
      lines.push('');
      lines.push('[소속 디자이너 KPI 현황]');
      br.branchMembers.forEach(function(m) {
        const mst = aggregateMemberMetrics(m);
        lines.push('▪ ' + m.name + ': 매출 ' + formatManwon(mst.revenue, 1, true) + ' | 총고객 ' + mst.totalCust + '명(재방문 ' + mst.revisitCust + '+신규 ' + mst.newCust + ') | KPI ' + mst.totalScore.toFixed(1) + '점');
      });
    }
  } else {
    const me = appState.members.find(function(m) { return m.id === activeView.memberId; });
    if (!me) {
      showToast('공유할 디자이너 정보가 없습니다.', 'error');
      return;
    }
    const myStat = aggregateMemberMetrics(me);
    const prevMy = !isYearly ? aggregateMemberMetrics(me, prevYm) : null;
    const myAch = myStat.target.targetRevenue > 0 ? ((myStat.revenue / myStat.target.targetRevenue) * 100).toFixed(1) : '0.0';
    const momTxt = (prevMy && prevMy.recordCount > 0)
      ? (' (전월 대비 ' + formatSignedManwon(myStat.revenue - prevMy.revenue, 1) + ')')
      : '';
    lines.push('📋 [유로소 헤어 ' + me.branch + ' ' + me.name + ' ' + periodTitle + ' KPI 성적표]');
    lines.push('• 종합 KPI 달성 점수: ' + myStat.totalScore.toFixed(1) + '점 / 100점');
    lines.push('• 개인매출: ' + formatManwon(myStat.revenue, 1) + ' / 목표 ' + formatManwon(myStat.target.targetRevenue, 0) + ' (' + myAch + '%)' + momTxt);
    lines.push('• 총 고객수: ' + formatNumber(myStat.totalCust) + '명 (재방문 ' + formatNumber(myStat.revisitCust) + '명 + 신규 ' + formatNumber(myStat.newCust) + '명)');
    lines.push('• 재방문율: ' + myStat.revisitRate.toFixed(1) + '% (목표 ' + myStat.target.targetRevisitRate + '%)');
    lines.push('• 객단가: ' + formatNumber(myStat.unitPrice) + '원 (목표 ' + formatNumber(myStat.target.targetUnitPrice) + '원)');
  }

  const textToCopy = lines.join('\n');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(textToCopy).then(function() {
      showToast('💬 카카오톡 공유용 KPI 성적표 브리핑이 복사되었습니다! 단톡방에 붙여넣기 하세요.', 'success');
    }).catch(function() {
      fallbackCopyText(textToCopy, '💬 카카오톡 공유용 KPI 성적표 브리핑이 복사되었습니다!');
    });
  } else {
    fallbackCopyText(textToCopy, '💬 카카오톡 공유용 KPI 성적표 브리핑이 복사되었습니다!');
  }
}

function renderDashboardPanel() {
  const viewRole = activeView.role;
  const topAdmin = isTopAdminLogged();
  const vis = appState.visibility;
  const monthLabelKo = formatSelectedMonthLabel(selectedPeriodMonth);
  const yearLabelKo = (selectedPeriodYear || (selectedPeriodMonth ? selectedPeriodMonth.slice(0, 4) : String(new Date().getFullYear()))) + '년';
  const periodNames = {
    monthly: '월별 기준 · ' + monthLabelKo + ' 목표 적용',
    yearly: '연별 기준 · ' + yearLabelKo + ' (월별 목표치 기준 연간 통계)'
  };
  document.getElementById('summaryPeriodLabel').textContent = periodNames[currentPeriod] || ('월별 기준 · ' + monthLabelKo);
  const periodShortSuffix = currentPeriod === 'yearly' ? (' (' + yearLabelKo + ' 월별목표 연간통계)') : (' (' + monthLabelKo + ')');
  const prevYm = getPreviousMonthYm(selectedPeriodMonth);
  const momBannerBadge = document.getElementById('summaryMomDeltaBadge');

  const kpiContainer = document.getElementById('kpiCardsContainer');
  const chartsGrid = document.getElementById('dashboardChartsGrid');
  const secondaryChartCard = document.getElementById('secondaryChartCard');
  const memberPerfCard = document.getElementById('memberPerformanceCard');
  const adminManageSec = document.getElementById('adminMemberManageSection');

  adminManageSec.classList.toggle('hidden', !(topAdmin && (viewRole === 'ceo' || viewRole === 'admin')));
  if (topAdmin && (viewRole === 'ceo' || viewRole === 'admin')) {
    renderAdminMemberWithdrawalTable();
  }

  populateIndividualMonthlySelectors();

  const guideTextEl = document.getElementById('summaryCoachGuideText');
  const guideChipEl = document.getElementById('summaryCoachGuideChip');
  const periodWord = currentPeriod === 'yearly' ? (yearLabelKo + ' 연간') : monthLabelKo;

  if (viewRole === 'ceo' || viewRole === 'admin') {
    const ceo = aggregateCeoMetrics();
    const prevCeo = currentPeriod === 'monthly' ? aggregateCeoMetricsForMonth(prevYm) : null;
    const hasPrevCeo = Boolean(prevCeo && prevCeo.hasData);

    document.getElementById('summaryBannerBadge').textContent = viewRole === 'ceo' ? '대표원장 종합 KPI' : '관리자 종합 KPI';
    document.getElementById('summaryBannerTitle').textContent =
      '전 지점 종합 KPI 달성 점수' + periodShortSuffix + ': ' + ceo.totalKpiScore.toFixed(1) + '점 / 100점';

    if (momBannerBadge) {
      if (hasPrevCeo) {
        const sDiff = ceo.totalKpiScore - prevCeo.totalKpiScore;
        momBannerBadge.classList.remove('hidden');
        momBannerBadge.textContent = '전월 대비 ' + (sDiff >= 0 ? '▲ +' : '▼ ') + sDiff.toFixed(1) + '점';
      } else {
        momBannerBadge.classList.add('hidden');
      }
    }

    if (guideTextEl && guideChipEl) {
      const remainRev = Math.max(0, ceo.totalTargetRev - ceo.totalRevenue);
      if (remainRev <= 0 && ceo.totalTargetRev > 0) {
        guideTextEl.innerHTML = '🎉 <strong>' + periodWord + ' 전 지점 목표 매출(' + formatManwon(ceo.totalTargetRev, 0) + ')을 100% 초과 달성</strong>했습니다! (현재 ' + formatManwon(ceo.totalRevenue, 1) + ')';
        guideChipEl.textContent = '목표 달성 완료';
        guideChipEl.className = 'badge badge-sage';
      } else {
        guideTextEl.innerHTML = '💡 <strong>' + periodWord + ' 전 지점 목표 매출까지 ' + formatManwon(remainRev, 1) + '</strong> 남았습니다. (현재 달성률 <strong>' + ceo.targetAchRate.toFixed(1) + '%</strong> · 디자이너 평균 KPI <strong>' + ceo.avgTalentScore.toFixed(1) + '점</strong>)';
        guideChipEl.textContent = '달성률 ' + ceo.targetAchRate.toFixed(1) + '%';
        guideChipEl.className = 'badge badge-champagne';
      }
    }

    kpiContainer.classList.remove('hidden');
    kpiContainer.innerHTML = [
      buildKpiCardHtml('전 지점 매출 성장', '30%', formatManwon(ceo.totalRevenue, 1), '목표 합계 ' + formatManwon(ceo.totalTargetRev, 0), ceo.scoreRevGrowth.toFixed(1) + ' / 30점', false, formatMomDeltaChipHtml(ceo.totalRevenue, hasPrevCeo ? prevCeo.totalRevenue : 0, '만원', 1, hasPrevCeo)),
      buildKpiCardHtml('전 지점 영업이익', '30%', formatManwon(ceo.totalProfit, 0), '목표 영업이익 ' + formatManwon(ceo.totalTargetProfit, 0), ceo.scoreProfit.toFixed(1) + ' / 30점', true, formatMomDeltaChipHtml(ceo.totalProfit, hasPrevCeo ? prevCeo.totalProfit : 0, '만원', 0, hasPrevCeo)),
      buildKpiCardHtml('3대 지점 목표 달성률', '20%', ceo.targetAchRate.toFixed(1) + '%', '파주 운정 · 운정역 · 마곡발산', ceo.scoreBranchAch.toFixed(1) + ' / 20점', false, formatMomDeltaChipHtml(ceo.targetAchRate, hasPrevCeo ? prevCeo.targetAchRate : 0, '%p', 1, hasPrevCeo)),
      buildKpiCardHtml('리더 · 인재 성장 지수', '20%', ceo.avgTalentScore.toFixed(1) + '점', '등록 디자이너 ' + appState.members.length + '명 평균', ceo.scoreTalent.toFixed(1) + ' / 20점', true, formatMomDeltaChipHtml(ceo.avgTalentScore, hasPrevCeo ? prevCeo.avgTalentScore : 0, '점', 1, hasPrevCeo))
    ].join('');

    chartsGrid.classList.remove('hidden');
    secondaryChartCard.classList.remove('hidden');
    document.getElementById('primaryChartTitle').textContent = '3대 지점 기간별 성과 추이';
    document.getElementById('secondaryChartTitle').textContent = '전 지점 디자이너 KPI 점수 비교' + periodShortSuffix;

    memberPerfCard.classList.remove('hidden');
    document.getElementById('memberTableTitle').textContent = '전 지점 지점원장 · 디자이너 KPI 현황' + periodShortSuffix;
    renderMemberPerformanceTable(appState.members, true);

  } else if (viewRole === 'director') {
    const br = aggregateBranchMetrics(activeView.branch);
    const prevBr = currentPeriod === 'monthly' ? aggregateBranchMetricsForMonth(activeView.branch, prevYm) : null;
    const hasPrevBr = Boolean(prevBr && prevBr.hasData);
    const curDirTarget = br.directorTarget || getDirectorTarget(activeView.branch, selectedPeriodMonth);
    document.getElementById('summaryBannerBadge').textContent = activeView.branch + ' 지점원장 KPI';
    document.getElementById('summaryBannerTitle').textContent =
      activeView.branch + ' 종합 KPI 달성 점수' + periodShortSuffix + ': ' + br.directorKpiScore.toFixed(1) + '점 / 100점';

    if (momBannerBadge) {
      if (hasPrevBr) {
        const sDiff = br.directorKpiScore - prevBr.directorKpiScore;
        momBannerBadge.classList.remove('hidden');
        momBannerBadge.textContent = '전월 대비 ' + (sDiff >= 0 ? '▲ +' : '▼ ') + sDiff.toFixed(1) + '점';
      } else {
        momBannerBadge.classList.add('hidden');
      }
    }

    if (guideTextEl && guideChipEl) {
      const remainBrRev = Math.max(0, br.targetRevenue - br.totalRevenue);
      const brAchPct = br.targetRevenue > 0 ? (br.totalRevenue / br.targetRevenue) * 100 : 0;
      if (remainBrRev <= 0 && br.targetRevenue > 0) {
        guideTextEl.innerHTML = '🎉 <strong>' + periodWord + ' ' + escapeHtml(activeView.branch) + ' 목표 매출(' + formatManwon(br.targetRevenue, 0) + ') 달성 완료!</strong> (현재 ' + formatManwon(br.totalRevenue, 1) + ' · 재방문율 ' + br.avgRevisitRate.toFixed(1) + '%)';
        guideChipEl.textContent = '지점 목표 달성';
        guideChipEl.className = 'badge badge-sage';
      } else {
        guideTextEl.innerHTML = '💡 <strong>' + periodWord + ' ' + escapeHtml(activeView.branch) + ' 목표 매출까지 ' + formatManwon(remainBrRev, 1) + '</strong> 남았습니다! (현재 달성률 <strong>' + brAchPct.toFixed(1) + '%</strong> · 평균 재방문율 <strong>' + br.avgRevisitRate.toFixed(1) + '%</strong>)';
        guideChipEl.textContent = '달성률 ' + brAchPct.toFixed(1) + '%';
        guideChipEl.className = 'badge badge-champagne';
      }
    }

    kpiContainer.classList.toggle('hidden', !vis.directorShowKpi && !topAdmin);
    const profitSub = (vis.directorShowProfit || topAdmin)
      ? ('영업이익 ' + formatManwon(br.actualProfit, 0))
      : ('목표 ' + formatManwon(br.targetRevenue, 0));

    kpiContainer.innerHTML = [
      buildKpiCardHtml('지점 매출 달성', '35%', formatManwon(br.totalRevenue, 1), profitSub, br.scoreBranchRev.toFixed(1) + ' / 35점', false, formatMomDeltaChipHtml(br.totalRevenue, hasPrevBr ? prevBr.totalRevenue : 0, '만원', 1, hasPrevBr)),
      buildKpiCardHtml('디자이너 평균매출 성장', '30%', (br.growthPct >= 0 ? '+' : '') + br.growthPct.toFixed(1) + '%', '목표 성장률 ' + curDirTarget.targetAvgGrowth + '%', br.scoreAvgGrowth.toFixed(1) + ' / 30점', true, ''),
      buildKpiCardHtml('재방문 고객 비율', '20%', br.avgRevisitRate.toFixed(1) + '%', '목표 재방문율 ' + curDirTarget.targetRevisitRate + '%', br.scoreRevisit.toFixed(1) + ' / 20점', false, formatMomDeltaChipHtml(br.avgRevisitRate, hasPrevBr ? prevBr.avgRevisitRate : 0, '%p', 1, hasPrevBr)),
      buildKpiCardHtml('직원 성장 · 유지', '15%', br.branchMembers.length + '명', '소속 디자이너 ' + br.designers.length + '명', br.scoreRetention.toFixed(1) + ' / 15점', true, '')
    ].join('');

    chartsGrid.classList.toggle('hidden', !vis.directorShowCharts && !topAdmin);
    secondaryChartCard.classList.remove('hidden');
    document.getElementById('primaryChartTitle').textContent = activeView.branch + ' 지점 전체 기간별 성과 추이';
    document.getElementById('secondaryChartTitle').textContent = activeView.branch + ' 소속 인원 KPI 비교' + periodShortSuffix;

    memberPerfCard.classList.remove('hidden');
    document.getElementById('memberTableTitle').textContent = activeView.branch + ' 소속 인원 KPI 현황' + periodShortSuffix;
    renderMemberPerformanceTable(br.branchMembers, topAdmin);

  } else {
    const me = appState.members.find(function(m) { return m.id === activeView.memberId; }) || null;
    if (!me) {
      document.getElementById('summaryBannerBadge').textContent = '디자이너 KPI';
      document.getElementById('summaryBannerTitle').textContent = '등록된 디자이너 계정이 없습니다.';
      if (guideTextEl) guideTextEl.textContent = '등록된 디자이너 계정이 없습니다.';
      kpiContainer.innerHTML = '';
      chartsGrid.classList.add('hidden');
      memberPerfCard.classList.add('hidden');
      return;
    }

    const myStat = aggregateMemberMetrics(me);
    const prevMy = currentPeriod === 'monthly' ? aggregateMemberMetrics(me, prevYm) : null;
    const hasPrevMy = Boolean(prevMy && prevMy.recordCount > 0);
    document.getElementById('summaryBannerBadge').textContent = me.branch + ' · ' + me.name;
    document.getElementById('summaryBannerTitle').textContent =
      me.name + '님 종합 KPI 달성 점수' + periodShortSuffix + ': ' + myStat.totalScore.toFixed(1) + '점 / 100점';

    if (momBannerBadge) {
      if (hasPrevMy) {
        const sDiff = myStat.totalScore - prevMy.totalScore;
        momBannerBadge.classList.remove('hidden');
        momBannerBadge.textContent = '전월 대비 ' + (sDiff >= 0 ? '▲ +' : '▼ ') + sDiff.toFixed(1) + '점';
      } else {
        momBannerBadge.classList.add('hidden');
      }
    }

    if (guideTextEl && guideChipEl) {
      const remainMyRev = Math.max(0, myStat.target.targetRevenue - myStat.revenue);
      const remainMyNew = Math.max(0, myStat.target.targetNewCustomers - myStat.newCust);
      const myRevPct = myStat.target.targetRevenue > 0 ? (myStat.revenue / myStat.target.targetRevenue) * 100 : 0;
      if (remainMyRev <= 0 && remainMyNew <= 0 && myStat.recordCount > 0) {
        guideTextEl.innerHTML = '🎉 <strong>' + escapeHtml(me.name) + '님, ' + periodWord + ' 목표 매출(' + formatManwon(myStat.target.targetRevenue, 0) + ')과 신규 고객 목표(' + formatNumber(myStat.target.targetNewCustomers) + '명)를 모두 달성</strong>하셨어요! 최고예요 ✨';
        guideChipEl.textContent = '목표 100% 달성';
        guideChipEl.className = 'badge badge-sage';
      } else {
        const revMsg = remainMyRev > 0
          ? ('목표 매출까지 <strong>' + formatManwon(remainMyRev, 1) + '</strong>')
          : '<strong>목표 매출 달성 완료!</strong>';
        const newMsg = remainMyNew > 0
          ? ('신규 고객 목표까지 <strong>' + formatNumber(remainMyNew) + '명</strong> 남았어요')
          : '<strong>신규 고객 목표 달성 완료!</strong>';
        guideTextEl.innerHTML = '✨ <strong>' + periodWord + ' 목표 가이드:</strong> ' + revMsg + ' · ' + newMsg + '! (현재 재방문율 <strong>' + myStat.revisitRate.toFixed(1) + '%</strong> / 목표 ' + myStat.target.targetRevisitRate + '%) 화이팅!';
        guideChipEl.textContent = '매출 달성률 ' + myRevPct.toFixed(1) + '%';
        guideChipEl.className = 'badge badge-champagne';
      }
    }

    kpiContainer.classList.toggle('hidden', !vis.designerShowKpi && !topAdmin);
    const unitSub = myStat.target.unitPriceRange
      ? ('목표 ' + formatNumber(myStat.target.targetUnitPrice) + '원 (' + escapeHtml(myStat.target.unitPriceRange) + ')')
      : ('목표 ' + formatNumber(myStat.target.targetUnitPrice) + '원');

    kpiContainer.innerHTML = [
      buildKpiCardHtml('① 개인매출', '40%', (vis.colRevenue || topAdmin) ? formatManwon(myStat.revenue, 1) : '비공개', '목표 ' + formatManwon(myStat.target.targetRevenue, 0), myStat.scoreRev.toFixed(1) + ' / 40점', false, (vis.colRevenue || topAdmin) ? formatMomDeltaChipHtml(myStat.revenue, hasPrevMy ? prevMy.revenue : 0, '만원', 1, hasPrevMy) : ''),
      buildKpiCardHtml('④ 재방문 고객 비율', '30%', (vis.colRevisitRate || topAdmin) ? (myStat.revisitRate.toFixed(1) + '%') : '비공개', '재방문 ' + myStat.revisitCust + '명 / 총 ' + myStat.totalCust + '명', myStat.scoreRevRate.toFixed(1) + ' / 30점', true, (vis.colRevisitRate || topAdmin) ? formatMomDeltaChipHtml(myStat.revisitRate, hasPrevMy ? prevMy.revisitRate : 0, '%p', 1, hasPrevMy) : ''),
      buildKpiCardHtml('⑤ 객단가', '20%', (vis.colUnitPrice || topAdmin) ? (formatNumber(myStat.unitPrice) + '원') : '비공개', unitSub, myStat.scoreUnit.toFixed(1) + ' / 20점', false, (vis.colUnitPrice || topAdmin) ? formatMomDeltaChipHtml(myStat.unitPrice, hasPrevMy ? prevMy.unitPrice : 0, '원', 0, hasPrevMy) : ''),
      buildKpiCardHtml('③ 신규 고객수', '10%', (vis.colNewCust || topAdmin) ? (formatNumber(myStat.newCust) + '명') : '비공개', '목표 ' + formatNumber(myStat.target.targetNewCustomers) + '명', myStat.scoreNew.toFixed(1) + ' / 10점', true, (vis.colNewCust || topAdmin) ? formatMomDeltaChipHtml(myStat.newCust, hasPrevMy ? prevMy.newCust : 0, '명', 0, hasPrevMy) : '')
    ].join('');

    chartsGrid.classList.add('hidden');
    secondaryChartCard.classList.add('hidden');

    memberPerfCard.classList.remove('hidden');
    document.getElementById('memberTableTitle').textContent = me.name + '님 KPI 요약' + periodShortSuffix;
    renderMemberPerformanceTable([me], topAdmin);
  }
}

function buildKpiCardHtml(title, weight, mainVal, subText, scoreText, useSage, momHtml) {
  return '<div class="kpi-card' + (useSage ? ' sage-accent' : '') + '">' +
    '<div class="kpi-top">' +
      '<span class="kpi-title">' + escapeHtml(title) + '</span>' +
      '<span class="badge ' + (useSage ? 'badge-sage' : 'badge-champagne-soft') + '">가중치 ' + escapeHtml(weight) + '</span>' +
    '</div>' +
    '<div style="display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:6px;">' +
      '<div class="kpi-value">' + mainVal + '</div>' +
      (momHtml || '') +
    '</div>' +
    '<div class="kpi-foot">' +
      '<span>' + subText + '</span>' +
      '<strong style="color:var(--espresso);">' + escapeHtml(scoreText) + '</strong>' +
    '</div>' +
  '</div>';
}

function renderMemberPerformanceTable(memberList, unmasked) {
  const vis = appState.visibility;
  const prevYm = getPreviousMonthYm(selectedPeriodMonth);
  const hasAnyManageable = memberList.some(function(m) { return canManageMemberTarget(m); });
  document.getElementById('memberTableCountBadge').textContent = memberList.length + '명';

  const thead = document.getElementById('memberPerfThead');
  const tbody = document.getElementById('memberPerfTbody');

  thead.innerHTML =
    '<tr>' +
      '<th>이름</th>' +
      '<th>직급</th>' +
      '<th>소속 지점</th>' +
      ((vis.colRevenue || unmasked) ? '<th>개인매출 / 목표 (전월대비)</th>' : '') +
      ((vis.colTotalCust || unmasked) ? '<th>총 고객수 (재방문+신규)</th>' : '') +
      ((vis.colNewCust || unmasked) ? '<th>신규 고객수</th>' : '') +
      ((vis.colRevisitRate || unmasked) ? '<th>재방문 비율</th>' : '') +
      ((vis.colUnitPrice || unmasked) ? '<th>객단가 / 목표(범위)</th>' : '') +
      ((vis.colKpiScore || unmasked) ? '<th>KPI 점수 (전월대비)</th>' : '') +
      '<th>' + (hasAnyManageable ? '성과 그래프 · 목표 설정' : '성과 그래프') + '</th>' +
    '</tr>';

  if (memberList.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="10" style="text-align:center; padding:28px; color:var(--espresso-muted);">' +
      '등록된 디자이너가 없습니다. 회원가입을 완료하면 실시간으로 집계됩니다.' +
      '</td></tr>';
    return;
  }

  tbody.innerHTML = memberList.map(function(m) {
    const st = aggregateMemberMetrics(m);
    const prevSt = currentPeriod === 'monthly' ? aggregateMemberMetrics(m, prevYm) : null;
    const hasPrev = Boolean(prevSt && prevSt.recordCount > 0);
    const revMomChip = hasPrev ? (' ' + formatMomDeltaChipHtml(st.revenue, prevSt.revenue, '만', 1, true)) : '';
    const kpiMomChip = hasPrev ? (' ' + formatMomDeltaChipHtml(st.totalScore, prevSt.totalScore, '점', 1, true)) : '';
    const rangeLabel = st.target.unitPriceRange ? (' · ' + escapeHtml(st.target.unitPriceRange)) : '';
    const roleBadgeClass = (m.role === 'ceo' || m.isSystemCeo)
      ? 'badge-champagne'
      : (m.role === 'director' ? 'badge-champagne-soft' : 'badge-sage');
    const targetBtnHtml = canManageMemberTarget(m)
      ? (' <button type="button" class="btn btn-champagne btn-sm" onclick="openMemberTargetEditorFromTable(\'' + escapeHtml(m.id) + '\')">🎯 목표 설정</button>')
      : '';
    return '<tr>' +
      '<td><strong>' + escapeHtml(m.name) + '</strong></td>' +
      '<td><span class="badge ' + roleBadgeClass + '">' + formatMemberRoleLabel(m) + '</span></td>' +
      '<td>' + escapeHtml(m.branch) + '</td>' +
      ((vis.colRevenue || unmasked) ? ('<td><strong>' + formatManwon(st.revenue, 1) + '</strong> / ' + formatManwon(st.target.targetRevenue, 0) + revMomChip + '</td>') : '') +
      ((vis.colTotalCust || unmasked) ? ('<td><strong>' + formatNumber(st.totalCust) + '명</strong> <span style="font-size:11.5px; color:var(--espresso-muted);">(' + st.revisitCust + '+' + st.newCust + ')</span></td>') : '') +
      ((vis.colNewCust || unmasked) ? ('<td>' + formatNumber(st.newCust) + ' / ' + formatNumber(st.target.targetNewCustomers) + '명</td>') : '') +
      ((vis.colRevisitRate || unmasked) ? ('<td>' + st.revisitRate.toFixed(1) + '% (목표 ' + st.target.targetRevisitRate + '%)</td>') : '') +
      ((vis.colUnitPrice || unmasked) ? ('<td><strong>' + formatNumber(st.unitPrice) + '원</strong> / 목표 ' + formatNumber(st.target.targetUnitPrice) + '원' + rangeLabel + '</td>') : '') +
      ((vis.colKpiScore || unmasked) ? ('<td><span class="badge badge-champagne">' + st.totalScore.toFixed(1) + '점</span>' + kpiMomChip + '</td>') : '') +
      '<td><div style="display:inline-flex; flex-wrap:wrap; align-items:center; gap:5px;"><button type="button" class="btn btn-outline btn-sm" onclick="selectMemberMonthlyChart(\'' + escapeHtml(m.id) + '\')">📈 그래프 보기</button>' + targetBtnHtml + '</div></td>' +
    '</tr>';
  }).join('');
}

function openMemberTargetEditorFromTable(memberId) {
  const member = appState.members.find(function(x) { return x.id === memberId; });
  if (!canManageMemberTarget(member)) {
    showToast('해당 인원의 목표치를 설정할 권한이 없습니다.', 'error');
    return;
  }
  openTargetModal(selectedPeriodMonth);
  switchTargetModalTab(3);
  setTimeout(function() {
    const el = document.getElementById('mt_rev_' + memberId) || document.getElementById('mt_range_' + memberId);
    if (el) {
      if (el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
    }
  }, 80);
}

function renderAdminMemberWithdrawalTable() {
  const tbody = document.getElementById('adminMemberManageTbody');
  if (!tbody) return;

  const allList = appState.members.slice();
  if (allList.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="8" style="text-align:center; padding:26px; color:var(--espresso-muted);">' +
      '현재 등록된 디자이너가 없습니다.' +
      '</td></tr>';
    return;
  }

  tbody.innerHTML = allList.map(function(m) {
    const isCeoMem = (m.role === 'ceo' || m.isSystemCeo);
    const t = getMemberTarget(m.id, selectedPeriodMonth);
    const roleBadgeCls = isCeoMem
      ? 'badge-champagne'
      : (m.role === 'director' ? 'badge-champagne-soft' : 'badge-sage');
    return '<tr>' +
      '<td><strong>' + (isCeoMem ? '👑 ' : '') + escapeHtml(m.name) + '</strong></td>' +
      '<td><span class="badge ' + roleBadgeCls + '">' + formatMemberRoleLabel(m) + '</span></td>' +
      '<td>' + escapeHtml(m.branch) + '</td>' +
      '<td>' + (isCeoMem ? '<span style="font-size:12px; color:var(--espresso-muted);">마스터 패스워드</span>' : ('<code>' + escapeHtml(m.password) + '</code>')) + '</td>' +
      '<td>' +
        '<div style="display:flex; flex-wrap:wrap; align-items:center; gap:6px;">' +
          '<span>목표매출 <strong>' + formatManwon(t.targetRevenue, 0, true) + '</strong> · 객단가 <strong>' + formatNumber(t.targetUnitPrice) + '원</strong> ' + (t.unitPriceRange ? ('(' + escapeHtml(t.unitPriceRange) + ')') : '') + '</span>' +
          '<button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px; font-size:11.5px;" onclick="openMemberTargetEditorFromTable(\'' + escapeHtml(m.id) + '\')">✏️ 개별 목표 수정</button>' +
        '</div>' +
      '</td>' +
      '<td>' + (isCeoMem
        ? '<span class="badge badge-champagne">최상위 권한</span>'
        : ('<button type="button" class="btn btn-sm ' + (m.approved !== false ? 'btn-sage' : 'btn-outline') + '" onclick="toggleMemberApproval(\'' + escapeHtml(m.id) + '\')">' + (m.approved !== false ? '승인됨' : '차단됨') + '</button>')) +
      '</td>' +
      '<td>' + escapeHtml(m.createdAt || '-') + '</td>' +
      '<td>' + (isCeoMem
        ? '-'
        : ('<button type="button" class="btn btn-danger btn-sm" onclick="promptWithdrawMember(\'' + escapeHtml(m.id) + '\')">회원탈퇴</button>')) +
      '</td>' +
    '</tr>';
  }).join('');
}

function toggleMemberApproval(memberId) {
  if (!isTopAdminLogged()) return;
  const m = appState.members.find(function(x) { return x.id === memberId; });
  if (!m) return;
  m.approved = m.approved === false ? true : false;
  saveStateEverywhere(true);
  renderWorkspaceAll();
  showToast(m.name + '님의 열람 상태가 변경되었습니다.', 'info');
}

function promptWithdrawMember(memberId) {
  if (!isTopAdminLogged() || memberId === CEO_MEMBER_ID) return;
  const m = appState.members.find(function(x) { return x.id === memberId; });
  if (!m || m.isSystemCeo) return;
  openConfirmModal(
    '디자이너 회원탈퇴 처리',
    '[' + m.branch + '] ' + m.name + ' (' + (m.role === 'director' ? '지점원장' : '디자이너') + ') 계정을 회원탈퇴 처리하시겠습니까? 관련 CRM 기록도 함께 정리됩니다.',
    function() {
      appState.members = appState.members.filter(function(x) { return x.id !== memberId; });
      appState.crmRecords = appState.crmRecords.filter(function(r) { return r.memberId !== memberId; });
      appState.coachingNotes = appState.coachingNotes.filter(function(c) { return c.memberId !== memberId; });
      delete appState.memberTargets[memberId];
      if (appState.monthlyTargets && typeof appState.monthlyTargets === 'object') {
        Object.keys(appState.monthlyTargets).forEach(function(ymKey) {
          const bucket = appState.monthlyTargets[ymKey];
          if (bucket && bucket.memberTargets) {
            delete bucket.memberTargets[memberId];
          }
        });
      }
      if (activeView.memberId === memberId) {
        activeView.memberId = appState.members[0] ? appState.members[0].id : '';
      }
      resetCrmAutoLoadKey();
      saveStateEverywhere(true);
      renderWorkspaceAll();
      showToast(m.name + ' 계정이 회원탈퇴 처리되었습니다.', 'success');
    }
  );
}

/* =========================================================================
   5. TAB 2: CRM 5대 지표 입력 · 객단가 실시간 동기화 · CRM 시뮬레이터
   ========================================================================= */
function getCrmTargetMonthKey() {
  const dateInput = document.getElementById('crmDateInput');
  const val = dateInput ? dateInput.value : '';
  if (val && val.length >= 7) return val.slice(0, 7);
  return resolveTargetMonthKey(selectedPeriodMonth);
}

function getPermittedMembersForCrm() {
  if (activeView.role === 'ceo' || activeView.role === 'admin') {
    return appState.members;
  }
  if (activeView.role === 'director') {
    if (!appState.visibility.directorAllowCrmInput && !isTopAdminLogged()) {
      return appState.members.filter(function(m) { return m.id === loggedInSession.memberId; });
    }
    return appState.members.filter(function(m) { return !m.isSystemCeo && m.role !== 'ceo' && m.branch === activeView.branch; });
  }
  return appState.members.filter(function(m) { return m.id === activeView.memberId; });
}

function resolveEffectiveUnitPrice(memId, revenueManwon, totalCust, ymKey) {
  const target = getMemberTarget(memId, ymKey || getCrmTargetMonthKey());
  const unitInputEl = document.getElementById('crmUnitPriceInput');
  const typedVal = unitInputEl ? Math.max(0, Math.round(Number(unitInputEl.value) || 0)) : 0;

  /* 1순위: 사용자가 ⑤ 객단가(원) 입력란에 직접 수동 수정한 값 */
  if (isCrmUnitPriceManuallyEdited && typedVal > 0) {
    return typedVal;
  }
  /* 2순위: 목표 설정 / 인라인 패널에서 지정된 객단가 */
  if (target.presetUnitPrice > 0) {
    return Math.round(target.presetUnitPrice);
  }
  /* 3순위: 개인매출 ÷ 총 고객수 자동계산 */
  if (totalCust > 0 && revenueManwon > 0) {
    return Math.round((revenueManwon * 10000) / totalCust);
  }
  return typedVal;
}

function syncComputedUnitPriceInputIfAuto() {
  if (isCrmUnitPriceManuallyEdited) return;
  const unitInputEl = document.getElementById('crmUnitPriceInput');
  if (!unitInputEl) return;
  const memId = document.getElementById('crmMemberSelect').value;
  const crmYm = getCrmTargetMonthKey();
  const target = getMemberTarget(memId, crmYm);
  const rev = Number(document.getElementById('crmRevenueInput').value) || 0;
  const rc = Math.max(0, Math.round(Number(document.getElementById('crmRevisitCustInput').value) || 0));
  const nc = Math.max(0, Math.round(Number(document.getElementById('crmNewCustInput').value) || 0));
  const tc = rc + nc;

  if (target.presetUnitPrice > 0) {
    unitInputEl.value = Math.round(target.presetUnitPrice);
  } else if (tc > 0 && rev > 0) {
    unitInputEl.value = Math.round((rev * 10000) / tc);
  } else {
    unitInputEl.value = '';
  }
}

function updateCrmUnitPriceModeHint(memId, ymKey, effUnitPrice) {
  const hintEl = document.getElementById('crmUnitPriceModeHint');
  if (!hintEl) return;
  const target = getMemberTarget(memId, ymKey);
  if (isCrmUnitPriceManuallyEdited && effUnitPrice > 0) {
    hintEl.innerHTML = '✏️ <strong style="color:var(--champagne-dark);">직접 입력 객단가(' + formatNumber(effUnitPrice) + '원)</strong> 적용 중 · 비우면 자동계산 복귀';
  } else if (target.presetUnitPrice > 0) {
    hintEl.innerHTML = '📌 지정 객단가(<strong>' + formatNumber(target.presetUnitPrice) + '원</strong>) 적용 중 · 직접 입력하여 수정 가능';
  } else if (effUnitPrice > 0) {
    hintEl.innerHTML = '⚡ 매출÷총고객 자동계산(<strong>' + formatNumber(effUnitPrice) + '원</strong>) · 직접 입력 수정 가능';
  } else {
    hintEl.innerHTML = '💡 매출·고객 입력 시 자동 계산되며, 직접 숫자를 입력해 수정할 수 있습니다.';
  }
}

function renderCrmPanel() {
  const dateInput = document.getElementById('crmDateInput');
  if (!dateInput.value || dateInput.value.length > 7) {
    dateInput.value = (selectedPeriodMonth && selectedPeriodMonth.indexOf('-') > 0)
      ? selectedPeriodMonth.slice(0, 7)
      : getLocalDateParts().ym;
  }

  const permitted = getPermittedMembersForCrm();
  const sel = document.getElementById('crmMemberSelect');
  const prevVal = sel.value;

  if (permitted.length === 0) {
    sel.innerHTML = '<option value="">등록된 디자이너 없음 (회원가입 필요)</option>';
  } else {
    sel.innerHTML = permitted.map(function(m) {
      return '<option value="' + escapeHtml(m.id) + '">' + escapeHtml(formatMemberOptionText(m)) + '</option>';
    }).join('');
    if (prevVal && permitted.some(function(m) { return m.id === prevVal; })) {
      sel.value = prevVal;
    } else if (activeView.role === 'designer' && activeView.memberId) {
      sel.value = activeView.memberId;
    } else {
      sel.value = permitted[0].id;
    }
  }

  sel.disabled = activeView.role === 'designer';

  /* ⑤ 객단가(원) 입력 필드는 모든 CRM 입력 사용자에게 노출하여 언제든 직접 확인·수정이 가능하도록 보장 */
  const unitFieldWrap = document.getElementById('crmUnitPriceFieldWrap');
  if (unitFieldWrap) unitFieldWrap.classList.remove('hidden');

  const curPairKey = (sel.value || '') + '__' + getCrmTargetMonthKey();
  if (curPairKey !== lastAutoLoadedCrmPairKey) {
    autoLoadExistingMonthlyCrmRecordIfPresent(false);
  } else {
    syncInlineUnitPriceInputs();
    syncComputedUnitPriceInputIfAuto();
    updateCrmRevenueHelperUi();
    recalcCrmLive();
  }
  renderCrmHistoryTable();
}

function autoLoadExistingMonthlyCrmRecordIfPresent(forceLoad) {
  const memId = document.getElementById('crmMemberSelect').value;
  const crmYm = getCrmTargetMonthKey();
  lastAutoLoadedCrmPairKey = (memId || '') + '__' + crmYm;

  const existingRec = appState.crmRecords.find(function(r) {
    return r.memberId === memId && r.date && r.date.slice(0, 7) === crmYm;
  });

  if (existingRec) {
    editingCrmRecordId = existingRec.id;
    const revisitVal = Math.max(0, Math.round(Number(existingRec.revisitCust) || 0));
    const newVal = Math.max(0, Math.round(Number(existingRec.newCust) || 0));
    const totalVal = (revisitVal + newVal) > 0 ? (revisitVal + newVal) : Math.max(0, Math.round(Number(existingRec.totalCust) || 0));
    const target = getMemberTarget(memId, crmYm);
    const effUp = computeRecordEffectiveUnitPrice(existingRec, target);

    isCrmUnitPriceManuallyEdited = Boolean(existingRec.isManualUnitPrice && effUp > 0);

    document.getElementById('crmRevenueInput').value = existingRec.revenue;
    document.getElementById('crmRevisitCustInput').value = revisitVal;
    document.getElementById('crmNewCustInput').value = newVal;
    document.getElementById('crmTotalCustInput').value = totalVal;
    document.getElementById('crmUnitPriceInput').value = effUp > 0 ? effUp : '';
    document.getElementById('crmMemoInput').value = existingRec.memo || '';

    const editLbl = document.getElementById('crmEditModeLabel');
    if (editLbl) {
      editLbl.textContent = '[' + formatSelectedMonthLabel(crmYm) + ' · ' + (existingRec.memberName || '') + '] 저장된 월간 실적을 자동으로 불러왔습니다';
    }
  } else if (forceLoad || editingCrmRecordId) {
    editingCrmRecordId = null;
    isCrmUnitPriceManuallyEdited = false;
    document.getElementById('crmRevenueInput').value = '';
    document.getElementById('crmRevisitCustInput').value = '';
    document.getElementById('crmNewCustInput').value = '';
    document.getElementById('crmTotalCustInput').value = '';
    document.getElementById('crmUnitPriceInput').value = '';
    document.getElementById('crmMemoInput').value = '';
  }

  updateCrmEditModeUi();
  syncInlineUnitPriceInputs();
  syncComputedUnitPriceInputIfAuto();
  updateCrmRevenueHelperUi();
  recalcCrmLive();
}

function onCrmMemberSelectChange() {
  isCrmUnitPriceManuallyEdited = false;
  document.getElementById('crmUnitPriceInput').value = '';
  autoLoadExistingMonthlyCrmRecordIfPresent(true);
  renderCrmHistoryTable();
}

function onCrmDateMonthChange() {
  const crmYm = getCrmTargetMonthKey();
  selectedPeriodMonth = crmYm;
  selectedPeriodYear = crmYm.slice(0, 4);
  invalidateKpiCache();
  const indivCalInput = document.getElementById('indivCalendarMonthInput');
  if (indivCalInput) indivCalInput.value = crmYm;
  syncGlobalPeriodPickerUi();
  isCrmUnitPriceManuallyEdited = false;
  autoLoadExistingMonthlyCrmRecordIfPresent(true);
  renderCrmHistoryTable();
}

function updateCrmRevenueHelperUi() {
  const helperEl = document.getElementById('crmRevenueHelperText');
  if (!helperEl) return;
  const rawVal = document.getElementById('crmRevenueInput').value;
  const numVal = Number(rawVal) || 0;
  if (!rawVal || numVal <= 0) {
    helperEl.innerHTML = '💡 1,850만 원이면 <strong>1850</strong>만 입력하세요. (1억 이상 시 자동으로 억 단위로 표시됩니다)';
    return;
  }
  if (numVal >= 100000) {
    const convertedManwon = Number((numVal / 10000).toFixed(1));
    helperEl.innerHTML =
      '<span style="color:#B84A39; font-weight:600;">⚠️ 만원 단위 입력칸입니다! 혹시 ' + formatNumber(numVal) + '원(' + formatManwon(convertedManwon, 1) + ')을 입력하셨나요?</span> ' +
      '<button type="button" class="btn btn-champagne btn-sm" style="padding:2px 8px; font-size:11px; margin-left:4px;" onclick="convertCrmRevenueWonToManwon(' + convertedManwon + ')">👉 ' + convertedManwon + ' (' + formatManwon(convertedManwon, 1) + ')으로 변환</button>';
    return;
  }
  const wonAmount = Math.round(numVal * 10000);
  helperEl.innerHTML = '💰 입력 금액 확인: <strong style="color:var(--espresso);">' + formatManwon(numVal, 1) + '</strong> (= ' + formatNumber(wonAmount) + '원)';
}

function convertCrmRevenueWonToManwon(manwonVal) {
  const revInput = document.getElementById('crmRevenueInput');
  if (!revInput) return;
  revInput.value = manwonVal;
  onCrmRevenueInput();
  showToast(formatManwon(manwonVal, 1) + '으로 단위가 자동 보정되었습니다.', 'info');
}

function onCrmRevenueInput() {
  updateCrmRevenueHelperUi();
  syncComputedUnitPriceInputIfAuto();
  recalcCrmLive();
}

function onCrmCustomerCountInput() {
  const revisitRaw = document.getElementById('crmRevisitCustInput').value;
  const newRaw = document.getElementById('crmNewCustInput').value;
  const revisitCust = Math.max(0, Math.round(Number(revisitRaw) || 0));
  const newCust = Math.max(0, Math.round(Number(newRaw) || 0));

  if (revisitRaw === '' && newRaw === '') {
    document.getElementById('crmTotalCustInput').value = '';
  } else {
    document.getElementById('crmTotalCustInput').value = revisitCust + newCust;
  }
  syncComputedUnitPriceInputIfAuto();
  recalcCrmLive();
}

function onCrmUnitPriceManualInput() {
  const unitInputEl = document.getElementById('crmUnitPriceInput');
  const raw = unitInputEl ? unitInputEl.value.trim() : '';
  isCrmUnitPriceManuallyEdited = Boolean(raw !== '' && Number(raw) > 0);
  recalcCrmLive();
}

function autoFillTotalFromRevisitAndNew() {
  const revisitCust = Math.max(0, Math.round(Number(document.getElementById('crmRevisitCustInput').value) || 0));
  const newCust = Math.max(0, Math.round(Number(document.getElementById('crmNewCustInput').value) || 0));
  document.getElementById('crmTotalCustInput').value = revisitCust + newCust;
  syncComputedUnitPriceInputIfAuto();
  recalcCrmLive();
}

function autoFillUnitPriceFromRevenue() {
  const memId = document.getElementById('crmMemberSelect').value;
  const crmYm = getCrmTargetMonthKey();
  const target = getMemberTarget(memId, crmYm);
  const revManwon = Number(document.getElementById('crmRevenueInput').value) || 0;
  const revisitCust = Math.max(0, Math.round(Number(document.getElementById('crmRevisitCustInput').value) || 0));
  const newCust = Math.max(0, Math.round(Number(document.getElementById('crmNewCustInput').value) || 0));
  const totalCust = revisitCust + newCust;
  if (totalCust <= 0) {
    showToast('재방문 고객수와 신규 고객수를 먼저 입력해 주세요.', 'error');
    return;
  }
  document.getElementById('crmTotalCustInput').value = totalCust;
  const computed = Math.round((revManwon * 10000) / totalCust);
  document.getElementById('crmUnitPriceInput').value = computed;
  /* 지정 객단가가 설정된 상태에서도 [매출÷고객수 자동계산]을 누르면 계산값이 우선 적용되도록 처리 */
  isCrmUnitPriceManuallyEdited = Boolean(target.presetUnitPrice > 0 && computed !== target.presetUnitPrice);
  recalcCrmLive();
  showToast('매출÷총고객 기준 객단가(' + formatNumber(computed) + '원)가 반영되었습니다.', 'info');
}

function syncInlineUnitPriceInputs() {
  const memId = document.getElementById('crmMemberSelect').value;
  const crmYm = getCrmTargetMonthKey();
  const target = getMemberTarget(memId, crmYm);
  const selectedMem = appState.members.find(function(m) { return m.id === memId; }) || null;
  const canManageSelected = memId ? canManageMemberTarget(selectedMem) : isTopAdminLogged();

  const rangeBadge = document.getElementById('crmLiveTargetRangeBadge');
  rangeBadge.textContent = target.unitPriceRange
    ? ('[' + formatSelectedMonthLabel(crmYm) + '] 목표 객단가: ' + formatNumber(target.targetUnitPrice) + '원 (' + target.unitPriceRange + ')')
    : ('[' + formatSelectedMonthLabel(crmYm) + '] 목표 객단가: ' + formatNumber(target.targetUnitPrice) + '원');

  document.getElementById('liveUnitPriceLabel').textContent =
    '객단가 (20% · 목표 ' + formatNumber(target.targetUnitPrice) + '원' + (target.unitPriceRange ? (' / ' + target.unitPriceRange) : '') + ')';

  const adminUnitPanel = document.getElementById('crmAdminUnitPricePanel');
  if (adminUnitPanel) {
    adminUnitPanel.classList.toggle('hidden', !canManageSelected);
  }
  const panelTitleEl = document.getElementById('crmInlineUnitPanelTitle');
  if (panelTitleEl) {
    panelTitleEl.textContent = isDirectorScopedTargetMode()
      ? '👔 지점원장 권한 — 선택 소속 디자이너 지정 객단가 · 목표 객단가 · 값 범위 설정'
      : '👑 대표원장 · 관리자 — 선택 인원 지정 객단가 · 목표 객단가 · 값 범위 자유 설정';
  }

  if (canManageSelected) {
    document.getElementById('inlinePresetUnitPrice').value = target.presetUnitPrice > 0 ? target.presetUnitPrice : '';
    document.getElementById('inlineTargetUnitPrice').value = target.targetUnitPrice || '';
    document.getElementById('inlineUnitPriceRange').value = target.unitPriceRange || '';
  }
}

function saveInlineUnitPriceSettings() {
  const memId = document.getElementById('crmMemberSelect').value;
  const selectedMem = appState.members.find(function(m) { return m.id === memId; }) || null;
  const canManageSelected = memId ? canManageMemberTarget(selectedMem) : isTopAdminLogged();

  if (!canManageSelected) {
    showToast('해당 인원의 객단가 목표 설정 권한이 없습니다.', 'error');
    return;
  }

  const crmYm = getCrmTargetMonthKey();
  const presetVal = Math.max(0, Math.round(Number(document.getElementById('inlinePresetUnitPrice').value) || 0));
  const targetVal = Math.max(1, Math.round(Number(document.getElementById('inlineTargetUnitPrice').value) || 100000));
  const rangeStr = document.getElementById('inlineUnitPriceRange').value.trim();
  const bucket = ensureMonthlyTargetBucket(crmYm);

  if (memId) {
    const existingMonth = getMemberTarget(memId, crmYm);
    const updatedObj = Object.assign({}, existingMonth, {
      presetUnitPrice: presetVal,
      targetUnitPrice: targetVal,
      unitPriceRange: rangeStr
    });
    bucket.memberTargets[memId] = updatedObj;
    appState.memberTargets[memId] = Object.assign({}, appState.memberTargets[memId] || existingMonth, {
      presetUnitPrice: presetVal,
      targetUnitPrice: targetVal,
      unitPriceRange: rangeStr
    });

    if (isTopAdminLogged() && selectedMem && selectedMem.role === 'director' && selectedMem.branch) {
      const curDt = getDirectorTarget(selectedMem.branch, crmYm);
      bucket.directorTargets[selectedMem.branch] = Object.assign({}, curDt, {
        targetUnitPrice: targetVal,
        unitPriceRange: rangeStr
      });
      appState.directorTargets[selectedMem.branch] = Object.assign({}, appState.directorTargets[selectedMem.branch] || curDt, {
        targetUnitPrice: targetVal,
        unitPriceRange: rangeStr
      });
    }
  } else if (isTopAdminLogged()) {
    appState.defaultDesignerTarget.presetUnitPrice = presetVal;
    appState.defaultDesignerTarget.targetUnitPrice = targetVal;
    appState.defaultDesignerTarget.unitPriceRange = rangeStr;
  }

  /* 새 지정 객단가(또는 0=자동계산 해제)가 입력란과 기존 저장된 CRM 실적 모두에 즉시 반영되도록 동기화 */
  isCrmUnitPriceManuallyEdited = false;
  syncCrmRecordsForTargetChanges(
    new Set([crmYm]),
    memId ? new Set([memId]) : null,
    new Set([memId || '*'])
  );
  resetCrmAutoLoadKey();
  saveStateEverywhere(true);
  renderWorkspaceAll();
  showToast(formatSelectedMonthLabel(crmYm) + ' 객단가 설정이 저장되어 실적·점수·그래프에 즉시 반영되었습니다.', 'success');
}

function onKpiSimulatorDirectInput() {
  const revIn = document.getElementById('simDeltaRevInput');
  const revisitIn = document.getElementById('simDeltaRevisitInput');
  const newIn = document.getElementById('simDeltaNewInput');

  simDeltaRevenue = revIn && revIn.value !== '' ? Number(revIn.value) || 0 : 0;
  simDeltaRevisit = revisitIn && revisitIn.value !== '' ? Math.round(Number(revisitIn.value) || 0) : 0;
  simDeltaNew = newIn && newIn.value !== '' ? Math.round(Number(newIn.value) || 0) : 0;
  updateKpiSimulatorUi(false);
}

function adjustKpiSimulator(field, delta) {
  if (field === 'rev') {
    simDeltaRevenue = Math.max(-5000, Number((simDeltaRevenue + delta).toFixed(1)));
  } else if (field === 'revisit') {
    simDeltaRevisit = Math.max(-500, Math.round(simDeltaRevisit + delta));
  } else if (field === 'new') {
    simDeltaNew = Math.max(-500, Math.round(simDeltaNew + delta));
  }
  updateKpiSimulatorUi(true);
}

function resetKpiSimulator() {
  simDeltaRevenue = 0;
  simDeltaRevisit = 0;
  simDeltaNew = 0;
  const revIn = document.getElementById('simDeltaRevInput');
  const revisitIn = document.getElementById('simDeltaRevisitInput');
  const newIn = document.getElementById('simDeltaNewInput');
  if (revIn) revIn.value = '';
  if (revisitIn) revisitIn.value = '';
  if (newIn) newIn.value = '';
  updateKpiSimulatorUi(false);
}

function updateKpiSimulatorUi(syncInputBoxes) {
  const revLbl = document.getElementById('simDeltaRevLabel');
  const revisitLbl = document.getElementById('simDeltaRevisitLabel');
  const newLbl = document.getElementById('simDeltaNewLabel');
  const revIn = document.getElementById('simDeltaRevInput');
  const revisitIn = document.getElementById('simDeltaRevisitInput');
  const newIn = document.getElementById('simDeltaNewInput');
  const resTextEl = document.getElementById('simResultText');
  const resBadgeEl = document.getElementById('simResultScoreBadge');
  const breakdownEl = document.getElementById('simResultBreakdownBar');
  if (!resTextEl || !resBadgeEl) return;

  if (syncInputBoxes) {
    if (revIn) revIn.value = simDeltaRevenue !== 0 ? simDeltaRevenue : '';
    if (revisitIn) revisitIn.value = simDeltaRevisit !== 0 ? simDeltaRevisit : '';
    if (newIn) newIn.value = simDeltaNew !== 0 ? simDeltaNew : '';
  }

  if (revLbl) revLbl.textContent = formatSignedManwon(simDeltaRevenue, 1);
  if (revisitLbl) revisitLbl.textContent = (simDeltaRevisit >= 0 ? '+' : '') + formatNumber(simDeltaRevisit) + '명';
  if (newLbl) newLbl.textContent = (simDeltaNew >= 0 ? '+' : '') + formatNumber(simDeltaNew) + '명';

  const memId = document.getElementById('crmMemberSelect').value;
  const crmYm = getCrmTargetMonthKey();
  const target = getMemberTarget(memId, crmYm);

  const baseRev = Number(document.getElementById('crmRevenueInput').value) || 0;
  const baseRevisit = Math.max(0, Math.round(Number(document.getElementById('crmRevisitCustInput').value) || 0));
  const baseNew = Math.max(0, Math.round(Number(document.getElementById('crmNewCustInput').value) || 0));
  const baseTotal = baseRevisit + baseNew;
  const baseUnit = resolveEffectiveUnitPrice(memId, baseRev, baseTotal, crmYm);
  const baseKpi = computeDesignerKpiFromMetrics({
    revenue: baseRev,
    totalCust: baseTotal,
    newCust: baseNew,
    revisitCust: baseRevisit,
    unitPrice: baseUnit
  }, target);

  const simRev = Math.max(0, baseRev + simDeltaRevenue);
  const simRevisit = Math.max(0, baseRevisit + simDeltaRevisit);
  const simNew = Math.max(0, baseNew + simDeltaNew);
  const simTotal = simRevisit + simNew;
  const hasSimDelta = (simDeltaRevenue !== 0 || simDeltaRevisit !== 0 || simDeltaNew !== 0);

  let simUnit = baseUnit;
  if (hasSimDelta) {
    if (isCrmUnitPriceManuallyEdited && baseUnit > 0) {
      if (simTotal > 0) {
        const impliedBaseWon = baseTotal > 0 ? (baseUnit * baseTotal) : (baseRev * 10000);
        simUnit = Math.max(0, Math.round((impliedBaseWon + simDeltaRevenue * 10000) / simTotal));
      } else {
        simUnit = baseUnit;
      }
    } else if (target.presetUnitPrice > 0) {
      simUnit = Math.round(target.presetUnitPrice);
    } else if (simTotal > 0 && simRev > 0) {
      simUnit = Math.round((simRev * 10000) / simTotal);
    } else {
      simUnit = 0;
    }
  }

  const simKpi = computeDesignerKpiFromMetrics({
    revenue: simRev,
    totalCust: simTotal,
    newCust: simNew,
    revisitCust: simRevisit,
    unitPrice: simUnit
  }, target);

  const scoreDiff = simKpi.totalScore - baseKpi.totalScore;
  const gradeLabel = simKpi.totalScore >= 90 ? '🏆 S등급(우수)' : (simKpi.totalScore >= 80 ? '✨ A등급' : '📈 성장 중');
  resBadgeEl.textContent = '예상 ' + simKpi.totalScore.toFixed(1) + '점 (' + (scoreDiff >= 0 ? '+' : '') + scoreDiff.toFixed(1) + '점)';

  if (!hasSimDelta) {
    if (breakdownEl) breakdownEl.classList.add('hidden');
    const needFor90 = Math.max(0, 90 - baseKpi.totalScore);
    if (needFor90 <= 0) {
      resTextEl.innerHTML = '🎉 현재 입력 실적으로 이미 <strong>90점 이상(' + baseKpi.totalScore.toFixed(1) + '점 · S등급)</strong>을 달성했습니다!';
    } else {
      resTextEl.innerHTML = '💡 현재 <strong>' + baseKpi.totalScore.toFixed(1) + '점</strong>입니다. 위 입력칸에 숫자를 직접 타이핑하거나 버튼(<code>+100만</code>, <code>+5명</code>)을 눌러 예상 점수를 확인해 보세요!';
    }
  } else {
    resTextEl.innerHTML =
      '🎯 시뮬레이션 결과: 예상 매출 <strong>' + formatManwon(simRev, 1) + '</strong> · 총고객 <strong>' + simTotal + '명</strong>(재방문 ' + simRevisit + '+신규 ' + simNew + ' · 재방문율 ' + simKpi.revisitRate.toFixed(1) + '%) · 객단가 <strong>' + formatNumber(simUnit) + '원</strong> → <strong>종합 ' + simKpi.totalScore.toFixed(1) + '점 (' + gradeLabel + ')</strong>';
    if (breakdownEl) {
      breakdownEl.classList.remove('hidden');
      breakdownEl.innerHTML =
        '<span>• 매출점수: <strong>' + simKpi.scoreRev.toFixed(1) + '</strong>/40점</span>' +
        '<span>• 재방문율점수: <strong>' + simKpi.scoreRevRate.toFixed(1) + '</strong>/30점</span>' +
        '<span>• 객단가점수: <strong>' + simKpi.scoreUnit.toFixed(1) + '</strong>/20점</span>' +
        '<span>• 신규고객점수: <strong>' + simKpi.scoreNew.toFixed(1) + '</strong>/10점</span>';
    }
  }
}

function recalcCrmLive() {
  const memId = document.getElementById('crmMemberSelect').value;
  const crmYm = getCrmTargetMonthKey();
  const target = getMemberTarget(memId, crmYm);

  const revenue = Number(document.getElementById('crmRevenueInput').value) || 0;
  const revisitCust = Math.max(0, Math.round(Number(document.getElementById('crmRevisitCustInput').value) || 0));
  const newCust = Math.max(0, Math.round(Number(document.getElementById('crmNewCustInput').value) || 0));
  const totalCust = revisitCust + newCust;
  const unitPrice = resolveEffectiveUnitPrice(memId, revenue, totalCust, crmYm);

  updateCrmUnitPriceModeHint(memId, crmYm, unitPrice);

  const kpi = computeDesignerKpiFromMetrics({
    revenue: revenue,
    totalCust: totalCust,
    newCust: newCust,
    revisitCust: revisitCust,
    unitPrice: unitPrice
  }, target);

  document.getElementById('liveRevisitRateText').textContent = kpi.revisitRate.toFixed(1) + '%';
  document.getElementById('liveKpiScoreText').textContent = kpi.totalScore.toFixed(1) + '점';

  document.getElementById('liveBreakRev').textContent = kpi.scoreRev.toFixed(1) + ' / 40.0점';
  document.getElementById('liveBreakRevRate').textContent = kpi.scoreRevRate.toFixed(1) + ' / 30.0점';
  document.getElementById('liveBreakUnit').textContent = kpi.scoreUnit.toFixed(1) + ' / 20.0점';
  document.getElementById('liveBreakNew').textContent = kpi.scoreNew.toFixed(1) + ' / 10.0점';

  document.getElementById('liveBarRev').style.width = ((kpi.scoreRev / 40) * 100) + '%';
  document.getElementById('liveBarRevRate').style.width = ((kpi.scoreRevRate / 30) * 100) + '%';
  document.getElementById('liveBarUnit').style.width = ((kpi.scoreUnit / 20) * 100) + '%';
  document.getElementById('liveBarNew').style.width = ((kpi.scoreNew / 10) * 100) + '%';

  updateKpiSimulatorUi(false);
}

function updateCrmEditModeUi() {
  const editBanner = document.getElementById('crmEditModeBanner');
  const submitBtn = document.getElementById('crmSubmitBtn');
  const cancelBtn = document.getElementById('crmCancelEditBtn');
  if (editingCrmRecordId) {
    if (editBanner) editBanner.classList.remove('hidden');
    if (submitBtn) {
      submitBtn.textContent = '✏️ 수정 내용 저장 및 성과 그래프 반영';
      submitBtn.className = 'btn btn-champagne btn-lg';
    }
    if (cancelBtn) cancelBtn.textContent = '입력칸 비우기';
  } else {
    if (editBanner) editBanner.classList.add('hidden');
    if (submitBtn) {
      submitBtn.textContent = 'CRM 월간 지표 저장 및 성과 그래프 반영';
      submitBtn.className = 'btn btn-espresso btn-lg';
    }
    if (cancelBtn) cancelBtn.textContent = '초기화';
  }
}

function resetCrmForm() {
  editingCrmRecordId = null;
  isCrmUnitPriceManuallyEdited = false;
  document.getElementById('crmRevenueInput').value = '';
  document.getElementById('crmRevisitCustInput').value = '';
  document.getElementById('crmNewCustInput').value = '';
  document.getElementById('crmTotalCustInput').value = '';
  document.getElementById('crmUnitPriceInput').value = '';
  document.getElementById('crmMemoInput').value = '';
  resetKpiSimulator();
  updateCrmEditModeUi();
  syncInlineUnitPriceInputs();
  syncComputedUnitPriceInputIfAuto();
  updateCrmRevenueHelperUi();
  recalcCrmLive();
  renderCrmHistoryTable();
}

function startEditCrmRecord(recId) {
  const rec = appState.crmRecords.find(function(r) { return r.id === recId; });
  if (!rec) return;

  editingCrmRecordId = rec.id;

  const memSel = document.getElementById('crmMemberSelect');
  if (memSel && Array.from(memSel.options).some(function(opt) { return opt.value === rec.memberId; })) {
    memSel.value = rec.memberId;
  }

  const recYm = (rec.date && rec.date.length >= 7) ? rec.date.slice(0, 7) : getLocalDateParts().ym;
  lastAutoLoadedCrmPairKey = (rec.memberId || '') + '__' + recYm;
  const revisitVal = Math.max(0, Math.round(Number(rec.revisitCust) || 0));
  const newVal = Math.max(0, Math.round(Number(rec.newCust) || 0));
  const totalVal = (revisitVal + newVal) > 0 ? (revisitVal + newVal) : Math.max(0, Math.round(Number(rec.totalCust) || 0));
  const target = getMemberTarget(rec.memberId, recYm);
  const effUp = computeRecordEffectiveUnitPrice(rec, target);

  isCrmUnitPriceManuallyEdited = Boolean(rec.isManualUnitPrice && effUp > 0);

  document.getElementById('crmDateInput').value = recYm;
  document.getElementById('crmRevenueInput').value = rec.revenue;
  document.getElementById('crmRevisitCustInput').value = revisitVal;
  document.getElementById('crmNewCustInput').value = newVal;
  document.getElementById('crmTotalCustInput').value = totalVal;
  document.getElementById('crmUnitPriceInput').value = effUp > 0 ? effUp : '';
  document.getElementById('crmMemoInput').value = rec.memo || '';

  const editLbl = document.getElementById('crmEditModeLabel');
  if (editLbl) {
    editLbl.textContent = '[' + formatSelectedMonthLabel(recYm) + ' · ' + (rec.memberName || '') + '] 월간 입력 내역 수정 중';
  }

  updateCrmEditModeUi();
  syncInlineUnitPriceInputs();
  syncComputedUnitPriceInputIfAuto();
  updateCrmRevenueHelperUi();
  recalcCrmLive();
  renderCrmHistoryTable();

  const formCard = document.getElementById('crmFormCard');
  if (formCard && formCard.scrollIntoView) {
    formCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const revInput = document.getElementById('crmRevenueInput');
  if (revInput) revInput.focus();
}

function handleSaveCrmRecord(e) {
  e.preventDefault();
  const memId = document.getElementById('crmMemberSelect').value;
  const member = appState.members.find(function(m) { return m.id === memId; });
  if (!member) {
    showToast('대상 디자이너를 선택해 주세요.', 'error');
    return;
  }

  const rawDate = document.getElementById('crmDateInput').value;
  const recYm = (rawDate && rawDate.length >= 7) ? rawDate.slice(0, 7) : getCrmTargetMonthKey();
  const revenue = Math.max(0, Number(document.getElementById('crmRevenueInput').value) || 0);
  const revisitCust = Math.max(0, Math.round(Number(document.getElementById('crmRevisitCustInput').value) || 0));
  const newCust = Math.max(0, Math.round(Number(document.getElementById('crmNewCustInput').value) || 0));
  const totalCust = revisitCust + newCust;
  document.getElementById('crmTotalCustInput').value = totalCust;

  const unitPrice = resolveEffectiveUnitPrice(member.id, revenue, totalCust, recYm);
  const manualFlag = Boolean(isCrmUnitPriceManuallyEdited && unitPrice > 0);
  const memo = document.getElementById('crmMemoInput').value.trim();

  const target = getMemberTarget(member.id, recYm);
  const kpi = computeDesignerKpiFromMetrics({
    revenue: revenue,
    totalCust: totalCust,
    newCust: newCust,
    revisitCust: revisitCust,
    unitPrice: unitPrice
  }, target);

  const wasEditingId = editingCrmRecordId;
  let existingIdx = wasEditingId
    ? appState.crmRecords.findIndex(function(r) { return r.id === wasEditingId; })
    : -1;

  if (existingIdx < 0) {
    existingIdx = appState.crmRecords.findIndex(function(r) {
      return r.memberId === member.id && r.date && r.date.slice(0, 7) === recYm;
    });
  }

  const rec = {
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
    isManualUnitPrice: manualFlag,
    revisitRate: Number(kpi.revisitRate.toFixed(1)),
    kpiScore: Number(kpi.totalScore.toFixed(1)),
    memo: memo
  };

  if (existingIdx >= 0) {
    appState.crmRecords[existingIdx] = rec;
  } else {
    appState.crmRecords.unshift(rec);
  }

  selectedPeriodMonth = recYm;
  selectedPeriodYear = recYm.slice(0, 4);
  const calInput = document.getElementById('indivCalendarMonthInput');
  if (calInput) calInput.value = selectedPeriodMonth;
  resetCrmAutoLoadKey();

  saveStateEverywhere(true);
  renderWorkspaceAll();
  showToast(
    existingIdx >= 0
      ? (member.name + '님의 ' + formatSelectedMonthLabel(selectedPeriodMonth) + ' 월간 CRM 지표(객단가 ' + formatNumber(unitPrice) + '원)가 갱신되었습니다.')
      : (member.name + '님의 ' + formatSelectedMonthLabel(selectedPeriodMonth) + ' 월간 CRM 5대 지표가 실적 및 점수에 반영되었습니다.'),
    'success'
  );
}

function setCrmHistoryFilterMode(mode) {
  crmHistoryFilterMode = mode === 'all' ? 'all' : 'month';
  const btnMonth = document.getElementById('crmHistFilterMonthBtn');
  const btnAll = document.getElementById('crmHistFilterAllBtn');
  if (btnMonth) btnMonth.classList.toggle('active', crmHistoryFilterMode === 'month');
  if (btnAll) btnAll.classList.toggle('active', crmHistoryFilterMode === 'all');
  renderCrmHistoryTable();
}

function renderCrmHistoryTable() {
  const historyCard = document.getElementById('crmHistoryCard');
  const topAdmin = isTopAdminLogged();
  if (activeView.role === 'designer' && !appState.visibility.designerShowHistory && !topAdmin) {
    historyCard.classList.add('hidden');
    return;
  }
  historyCard.classList.remove('hidden');

  let list = [];
  if (activeView.role === 'ceo' || activeView.role === 'admin') {
    list = appState.crmRecords;
  } else if (activeView.role === 'director') {
    const bIds = new Set(appState.members.filter(function(m) { return m.branch === activeView.branch; }).map(function(m) { return m.id; }));
    list = appState.crmRecords.filter(function(r) { return bIds.has(r.memberId); });
  } else {
    list = appState.crmRecords.filter(function(r) { return r.memberId === activeView.memberId; });
  }

  const monthLabelKo = formatSelectedMonthLabel(selectedPeriodMonth);
  const histTitle = document.getElementById('crmHistoryTitle');
  if (crmHistoryFilterMode === 'month' && selectedPeriodMonth) {
    list = list.filter(function(r) { return r.date && r.date.indexOf(selectedPeriodMonth) === 0; });
    if (histTitle) histTitle.textContent = '📋 CRM 월간 입력 이력 (' + monthLabelKo + ')';
  } else {
    if (histTitle) histTitle.textContent = '📋 CRM 월간 입력 이력 (전체 연도·월)';
  }

  document.getElementById('crmHistoryCountBadge').textContent = list.length + '건';
  const thead = document.getElementById('crmHistoryThead');
  const tbody = document.getElementById('crmHistoryTbody');

  thead.innerHTML =
    '<tr>' +
      '<th>기준 월</th><th>이름</th><th>지점</th><th>개인매출</th>' +
      '<th>재방문 (비율)</th><th>신규</th><th>총 고객수 (재방문+신규)</th>' +
      '<th>객단가</th><th>KPI 점수</th><th>메모</th><th>수정 · 삭제</th>' +
    '</tr>';

  if (list.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="11" style="text-align:center; padding:26px; color:var(--espresso-muted);">' +
      (crmHistoryFilterMode === 'month'
        ? (monthLabelKo + '에 저장된 CRM 월간 지표 내역이 없습니다. (상단 월 선택기를 변경하거나 [전체 연도·월 보기]를 눌러 확인하세요)')
        : '저장된 CRM 월간 지표 내역이 없습니다.') +
      '</td></tr>';
    return;
  }

  tbody.innerHTML = list.map(function(r) {
    const isEditingRow = editingCrmRecordId === r.id;
    const rowStyle = isEditingRow ? ' style="background:var(--champagne-bg);"' : '';
    const recYm = r.date ? r.date.slice(0, 7) : selectedPeriodMonth;
    const dispYm = r.date ? formatSelectedMonthLabel(recYm) : '-';
    const revisitVal = Math.max(0, Number(r.revisitCust) || 0);
    const newVal = Math.max(0, Number(r.newCust) || 0);
    const totalVal = (revisitVal + newVal) > 0 ? (revisitVal + newVal) : Math.max(0, Number(r.totalCust) || 0);
    const target = getMemberTarget(r.memberId, recYm);
    const effUp = computeRecordEffectiveUnitPrice(r, target);
    const kpi = computeDesignerKpiFromMetrics({
      revenue: r.revenue,
      totalCust: totalVal,
      newCust: newVal,
      revisitCust: revisitVal,
      unitPrice: effUp
    }, target);

    return '<tr' + rowStyle + '>' +
      '<td><strong>' + escapeHtml(dispYm) + '</strong></td>' +
      '<td><strong>' + escapeHtml(r.memberName) + '</strong></td>' +
      '<td>' + escapeHtml(r.branch) + '</td>' +
      '<td>' + formatManwon(r.revenue, 1) + '</td>' +
      '<td>' + formatNumber(revisitVal) + '명 (' + kpi.revisitRate.toFixed(1) + '%)</td>' +
      '<td>' + formatNumber(newVal) + '명</td>' +
      '<td><strong>' + formatNumber(totalVal) + '명</strong></td>' +
      '<td>' + formatNumber(effUp) + '원</td>' +
      '<td><span class="badge badge-champagne">' + kpi.totalScore.toFixed(1) + '점</span></td>' +
      '<td>' + escapeHtml(r.memo || '-') + '</td>' +
      '<td>' +
        '<div style="display:inline-flex; align-items:center; gap:5px;">' +
          '<button type="button" class="btn btn-outline btn-sm" onclick="startEditCrmRecord(\'' + escapeHtml(r.id) + '\')">✏️ 수정</button>' +
          '<button type="button" class="btn btn-danger btn-sm" onclick="deleteCrmRecord(\'' + escapeHtml(r.id) + '\')">삭제</button>' +
        '</div>' +
      '</td>' +
    '</tr>';
  }).join('');
}

function deleteCrmRecord(recId) {
  openConfirmModal('CRM 기록 삭제', '선택한 CRM 입력 기록을 삭제하시겠습니까?', function() {
    if (editingCrmRecordId === recId) {
      resetCrmForm();
    }
    appState.crmRecords = appState.crmRecords.filter(function(r) { return r.id !== recId; });
    resetCrmAutoLoadKey();
    saveStateEverywhere(true);
    renderWorkspaceAll();
    showToast('CRM 기록이 삭제되었습니다.', 'info');
  });
}

/* =========================================================================
   6. TAB 3: 3대 지점원장 & 총 결과 KPI 비교 분석
   ========================================================================= */
function renderBranchComparePanel() {
  const container = document.getElementById('branchComparisonCards');
  const tbody = document.getElementById('branchCompareTbody');
  const bStats = BRANCHES.map(function(b) { return aggregateBranchMetrics(b); });

  container.innerHTML = bStats.map(function(st) {
    const achRate = st.targetRevenue > 0 ? Math.min(999, (st.totalRevenue / st.targetRevenue) * 100) : 0;
    const dirLabel = st.director ? (escapeHtml(st.director.name) + ' 지점원장') : '지점원장 미등록';
    return '<div class="card" style="display:flex; flex-direction:column; gap:12px;">' +
      '<div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">' +
        '<h3 style="font-size:17px; font-weight:700;">' + escapeHtml(st.branchName) + '</h3>' +
        '<span class="badge badge-champagne">' + st.directorKpiScore.toFixed(1) + '점</span>' +
      '</div>' +
      '<div style="display:flex; flex-wrap:wrap; align-items:center; gap:6px;">' +
        '<span class="badge badge-champagne-soft">' + dirLabel + '</span>' +
        '<span class="badge badge-sage">디자이너 ' + st.designers.length + '명</span>' +
      '</div>' +
      '<div style="background:var(--ivory); padding:12px; border-radius:12px; display:grid; grid-template-columns:1fr 1fr; gap:10px;">' +
        '<div><div style="font-size:11.5px; color:var(--espresso-muted);">지점 매출 / 목표</div><div style="font-size:15px; font-weight:700;">' + formatManwon(st.totalRevenue, 1) + ' / ' + formatManwon(st.targetRevenue, 0) + '</div></div>' +
        '<div><div style="font-size:11.5px; color:var(--espresso-muted);">영업이익 / 목표</div><div style="font-size:15px; font-weight:700;">' + formatManwon(st.actualProfit, 0) + ' / ' + formatManwon(st.targetProfit, 0) + '</div></div>' +
        '<div><div style="font-size:11.5px; color:var(--espresso-muted);">재방문 고객 비율</div><div style="font-size:15px; font-weight:700;">' + st.avgRevisitRate.toFixed(1) + '%</div></div>' +
        '<div><div style="font-size:11.5px; color:var(--espresso-muted);">평균 객단가</div><div style="font-size:15px; font-weight:700;">' + formatNumber(st.avgUnitPrice) + '원</div></div>' +
      '</div>' +
      '<div>' +
        '<div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px;"><span>지점 매출 목표 달성률</span><strong>' + achRate.toFixed(1) + '%</strong></div>' +
        '<div class="progress-track"><div class="progress-fill" style="width:' + Math.min(100, achRate) + '%;"></div></div>' +
      '</div>' +
    '</div>';
  }).join('');

  tbody.innerHTML = bStats.map(function(st) {
    return '<tr>' +
      '<td><strong>' + escapeHtml(st.branchName) + '</strong></td>' +
      '<td>' + (st.director ? (escapeHtml(st.director.name) + ' 지점원장') : '미등록') + '</td>' +
      '<td>' + st.designers.length + '명</td>' +
      '<td><strong>' + formatManwon(st.totalRevenue, 1) + '</strong> / ' + formatManwon(st.targetRevenue, 0) + '</td>' +
      '<td>' + formatManwon(st.actualProfit, 0) + ' / ' + formatManwon(st.targetProfit, 0) + '</td>' +
      '<td>' + st.avgRevisitRate.toFixed(1) + '%</td>' +
      '<td>' + formatNumber(st.avgUnitPrice) + '원</td>' +
      '<td><span class="badge badge-champagne">' + st.directorKpiScore.toFixed(1) + '점</span></td>' +
    '</tr>';
  }).join('');
}

/* =========================================================================
   7. TAB 4: 1:1 코칭 노트 (당월 KPI 성적표 자동 첨부 + 1분 코칭 템플릿)
   ========================================================================= */
function buildCoachingKpiSnapshotString(member, ymKey) {
  if (!member) return '';
  const targetYm = resolveTargetMonthKey(ymKey || selectedPeriodMonth);
  const st = aggregateMemberMetrics(member, targetYm);
  return '[' + formatSelectedMonthLabel(targetYm) + ' KPI 성적표] 매출 ' +
    formatManwon(st.revenue, 1) + ' / ' + formatManwon(st.target.targetRevenue, 0) + ' · ' +
    '총고객 ' + st.totalCust + '명(재방문 ' + st.revisitCust + '+신규 ' + st.newCust + ') · ' +
    '재방문율 ' + st.revisitRate.toFixed(1) + '%(목표 ' + st.target.targetRevisitRate + '%) · ' +
    '객단가 ' + formatNumber(st.unitPrice) + '원 · 종합 ' + st.totalScore.toFixed(1) + '점';
}

function updateCoachingMemberKpiPreview() {
  const previewEl = document.getElementById('coachingMemberKpiPreviewBar');
  const targetSel = document.getElementById('coachingTargetSelect');
  if (!previewEl || !targetSel) return;
  const member = appState.members.find(function(m) { return m.id === targetSel.value; });
  if (!member) {
    previewEl.innerHTML = '📊 대상 디자이너를 선택하면 해당 월 KPI 성적표 요약이 자동으로 첨부됩니다.';
    return;
  }
  const snapStr = buildCoachingKpiSnapshotString(member, selectedPeriodMonth);
  previewEl.innerHTML = '📌 <strong>' + escapeHtml(member.name) + ' (' + escapeHtml(member.branch) + ') 자동 첨부 성적표:</strong> ' + escapeHtml(snapStr);
}

function applyCoachingTemplate(templateType) {
  const targetSel = document.getElementById('coachingTargetSelect');
  const titleInput = document.getElementById('coachingTitleInput');
  const contentInput = document.getElementById('coachingContentInput');
  if (!targetSel || !titleInput || !contentInput) return;

  const member = appState.members.find(function(m) { return m.id === targetSel.value; });
  const memName = member ? member.name : '디자이너';
  const st = member ? aggregateMemberMetrics(member, selectedPeriodMonth) : null;
  const monthKo = formatSelectedMonthLabel(selectedPeriodMonth);

  if (templateType === 'revisit') {
    titleInput.value = '[' + monthKo + '] 재방문 고객 고정화 및 리텐션 향상 코칭';
    contentInput.value =
      '1. 현재 현황: ' + memName + '님 현재 재방문율 ' + (st ? st.revisitRate.toFixed(1) : '0.0') + '% (목표 ' + (st ? st.target.targetRevisitRate : 72) + '%)\n' +
      '2. 핵심 피드백: 시술 후 2주 차 홈케어 안부 메시지 발송 및 다음 시술 권장 주기(펌/염색 골든타임) 사전 예약 안내 강화\n' +
      '3. 다음 달 액션플랜: 기존 방문 고객 대상 두피/클리닉 연계 혜택 안내로 재방문 고객 +10명 추가 확보 목표';
  } else if (templateType === 'unitPrice') {
    titleInput.value = '[' + monthKo + '] 프리미엄 시술 제안 및 객단가 업셀링 코칭';
    contentInput.value =
      '1. 현재 현황: ' + memName + '님 현재 객단가 ' + (st ? formatNumber(st.unitPrice) : '0') + '원 (목표 ' + (st ? formatNumber(st.target.targetUnitPrice) : '100,000') + '원)\n' +
      '2. 핵심 피드백: 커트·단품 시술 고객 상담 시 모발 손상도 진단 후 맞춤형 케어/클리닉 세트 메뉴 자연스러운 제안\n' +
      '3. 다음 달 액션플랜: 세트 메뉴 선택 비중 20% 확대하여 목표 객단가 달성';
  } else if (templateType === 'newCust') {
    titleInput.value = '[' + monthKo + '] 신규 고객 첫 방문 만족도 및 재방문 전환 코칭';
    contentInput.value =
      '1. 현재 현황: ' + memName + '님 당월 신규 고객 ' + (st ? st.newCust : 0) + '명 (목표 ' + (st ? st.target.targetNewCustomers : 40) + '명)\n' +
      '2. 핵심 피드백: 첫 방문 고객 시술 전 스타일북/체크리스트 상담 5분 집중 및 네이버 리뷰/포트폴리오 사진 확보\n' +
      '3. 다음 달 액션플랜: 신규 고객 첫 시술 후 재방문 쿠폰 안내 100% 실행';
  } else {
    titleInput.value = '[' + monthKo + '] 월간 목표 달성 우수 성과 격려 및 성장 피드백';
    contentInput.value =
      '1. 현재 현황: ' + memName + '님 당월 매출 ' + (st ? formatManwon(st.revenue, 1) : '0만원') + ' · 종합 KPI ' + (st ? st.totalScore.toFixed(1) : '0.0') + '점 달성!\n' +
      '2. 칭찬 포인트: 꾸준한 고객 관리와 밝은 매장 에너지로 지점 매출 성장에 크게 기여함\n' +
      '3. 다음 달 성장 목표: 현재의 높은 재방문율을 유지하면서 시그니처 스타일 브랜딩 강화';
  }
  showToast('✨ 1분 코칭 양식이 자동 입력되었습니다. 내용을 자유롭게 다듬어 등록하세요!', 'info');
}

function renderCoachingPanel() {
  const writeCard = document.getElementById('coachingWriteCard');
  const targetSel = document.getElementById('coachingTargetSelect');
  const listEl = document.getElementById('coachingListContainer');

  if (activeView.role === 'designer') {
    writeCard.classList.add('hidden');
    document.getElementById('coachingListTitle').textContent = '📒 나의 1:1 코칭 노트';
    const myNotes = appState.coachingNotes.filter(function(n) { return n.memberId === activeView.memberId; });
    document.getElementById('coachingCountBadge').textContent = myNotes.length + '건';
    renderCoachingItems(listEl, myNotes, false);
    return;
  }

  writeCard.classList.remove('hidden');
  document.getElementById('coachingListTitle').textContent = '📒 소속 디자이너 1:1 코칭 노트 내역';

  const targets = (activeView.role === 'ceo' || activeView.role === 'admin')
    ? appState.members
    : appState.members.filter(function(m) { return !m.isSystemCeo && m.role !== 'ceo' && m.branch === activeView.branch; });

  const prevSelectedId = targetSel.value;
  if (targets.length === 0) {
    targetSel.innerHTML = '<option value="">등록된 디자이너 없음</option>';
  } else {
    targetSel.innerHTML = targets.map(function(m) {
      return '<option value="' + escapeHtml(m.id) + '">' + escapeHtml(formatMemberOptionText(m)) + '</option>';
    }).join('');
    if (prevSelectedId && targets.some(function(m) { return m.id === prevSelectedId; })) {
      targetSel.value = prevSelectedId;
    }
  }

  updateCoachingMemberKpiPreview();

  const targetIds = new Set(targets.map(function(m) { return m.id; }));
  const notes = (activeView.role === 'ceo' || activeView.role === 'admin')
    ? appState.coachingNotes
    : appState.coachingNotes.filter(function(n) { return targetIds.has(n.memberId); });

  document.getElementById('coachingCountBadge').textContent = notes.length + '건';
  renderCoachingItems(listEl, notes, true);
}

function renderCoachingItems(container, notes, allowDelete) {
  if (notes.length === 0) {
    container.innerHTML = '<div style="text-align:center; padding:28px; color:var(--espresso-muted); background:var(--ivory); border-radius:12px;">등록된 1:1 코칭 노트가 없습니다.</div>';
    return;
  }

  container.innerHTML = notes.map(function(n) {
    const snapTagHtml = n.kpiSnapshot
      ? ('<div style="background:var(--champagne-bg); border:1px solid rgba(176,137,104,0.35); border-radius:9px; padding:7px 11px; margin-bottom:8px; font-size:12px; color:var(--espresso); font-weight:600;">📊 ' + escapeHtml(n.kpiSnapshot) + '</div>')
      : '';
    return '<div style="background:var(--ivory); border:1px solid var(--ivory-border); border-radius:12px; padding:14px;">' +
      '<div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px;">' +
        '<div style="display:flex; flex-wrap:wrap; align-items:center; gap:6px;">' +
          '<span class="badge badge-champagne-soft">' + escapeHtml(n.branch) + ' · ' + escapeHtml(n.memberName) + '</span>' +
          '<strong style="font-size:14px;">' + escapeHtml(n.title) + '</strong>' +
        '</div>' +
        '<div style="display:flex; align-items:center; gap:8px; font-size:12px; color:var(--espresso-muted);">' +
          '<span>작성: ' + escapeHtml(n.author) + ' · ' + escapeHtml(n.date) + '</span>' +
          (allowDelete ? ('<button type="button" class="btn btn-danger btn-sm" onclick="deleteCoachingNote(\'' + escapeHtml(n.id) + '\')">삭제</button>') : '') +
        '</div>' +
      '</div>' +
      snapTagHtml +
      '<p style="font-size:13.5px; color:var(--espresso); white-space:pre-line; line-height:1.55;">' + escapeHtml(n.content) + '</p>' +
    '</div>';
  }).join('');
}

function handleSaveCoachingNote(e) {
  e.preventDefault();
  const memId = document.getElementById('coachingTargetSelect').value;
  const member = appState.members.find(function(m) { return m.id === memId; });
  if (!member) {
    showToast('코칭 대상 디자이너를 먼저 등록해 주세요.', 'error');
    return;
  }
  const title = document.getElementById('coachingTitleInput').value.trim();
  const content = document.getElementById('coachingContentInput').value.trim();
  const kpiSnapshot = buildCoachingKpiSnapshotString(member, selectedPeriodMonth);

  appState.coachingNotes.unshift({
    id: 'coach_' + Date.now(),
    memberId: member.id,
    memberName: member.name,
    branch: member.branch,
    author: loggedInSession ? loggedInSession.name : '관리자',
    date: getLocalDateParts().ymd,
    ym: selectedPeriodMonth,
    kpiSnapshot: kpiSnapshot,
    title: title,
    content: content
  });

  document.getElementById('coachingTitleInput').value = '';
  document.getElementById('coachingContentInput').value = '';
  saveStateEverywhere(true);
  renderCoachingPanel();
  showToast(member.name + '님 코칭 노트가 등록되었습니다.', 'success');
}

function deleteCoachingNote(noteId) {
  appState.coachingNotes = appState.coachingNotes.filter(function(n) { return n.id !== noteId; });
  saveStateEverywhere(true);
  renderCoachingPanel();
  showToast('코칭 노트가 삭제되었습니다.', 'info');
}

/* =========================================================================
   8. 월별 목표치 & 객단가 설정 모달 (대표원장·관리자 전체 + 지점원장 소속 디자이너 전용)
   ========================================================================= */
function openTargetModal(explicitYm) {
  if (!canOpenTargetModal()) {
    showToast('목표치 설정 권한이 없습니다.', 'error');
    return;
  }

  targetModalSelectedMonth = resolveTargetMonthKey(explicitYm || selectedPeriodMonth);
  const monthInput = document.getElementById('targetModalMonthInput');
  if (monthInput) monthInput.value = targetModalSelectedMonth;

  const dirScoped = isDirectorScopedTargetMode();
  const managedBranch = getDirectorManagedBranch();

  document.getElementById('targetSubTab1').classList.toggle('hidden', dirScoped);
  document.getElementById('targetSubTab2').classList.toggle('hidden', dirScoped);

  if (dirScoped) {
    document.getElementById('targetModalBadge').textContent = managedBranch + ' 지점원장';
    document.getElementById('targetModalTitle').textContent =
      '🎯 ' + managedBranch + ' 소속 디자이너 월별 목표치 · 객단가 설정';
    document.getElementById('targetSubTab3').textContent =
      '✂️ ' + managedBranch + ' 소속 디자이너 개별 목표치 · 객단가 범위';
  } else {
    const ceoOnly = isCeoViewVisible();
    document.getElementById('targetModalBadge').textContent = ceoOnly ? '대표원장 전용' : '관리자 목표 관리';
    document.getElementById('targetModalTitle').textContent =
      '🎯 월별 매장 · 지점원장 · 디자이너 목표치 및 객단가 범위 설정';
    document.getElementById('targetSubTab3').textContent =
      '③ 대표원장 · 지점원장 · 디자이너 개별 목표치 · 객단가 범위';
  }

  renderTargetModalPanes();
  switchTargetModalTab(dirScoped ? 3 : 1);
  document.getElementById('targetModal').classList.remove('hidden');
}

function closeTargetModal() {
  document.getElementById('targetModal').classList.add('hidden');
}

function switchTargetModalTab(idx) {
  const targetIdx = isDirectorScopedTargetMode() ? 3 : idx;
  activeTargetModalTab = targetIdx;
  [1, 2, 3].forEach(function(n) {
    const btn = document.getElementById('targetSubTab' + n);
    const pane = document.getElementById('targetModalPane' + n);
    if (btn) btn.className = (n === targetIdx ? 'btn btn-espresso btn-sm' : 'btn btn-outline btn-sm') + ((isDirectorScopedTargetMode() && n !== 3) ? ' hidden' : '');
    if (pane) pane.classList.toggle('hidden', n !== targetIdx);
  });
}

function shiftTargetModalMonth(delta) {
  const safeYm = resolveTargetMonthKey(targetModalSelectedMonth);
  const parts = safeYm.split('-');
  let y = parseInt(parts[0], 10) || new Date().getFullYear();
  let m = (parseInt(parts[1], 10) || (new Date().getMonth() + 1)) + delta;
  if (m < 1) {
    m = 12;
    y -= 1;
  } else if (m > 12) {
    m = 1;
    y += 1;
  }
  targetModalSelectedMonth = String(y) + '-' + String(m).padStart(2, '0');
  const monthInput = document.getElementById('targetModalMonthInput');
  if (monthInput) monthInput.value = targetModalSelectedMonth;
  renderTargetModalPanes();
}

function onTargetModalMonthChange(val) {
  if (!val || val.indexOf('-') < 0) return;
  targetModalSelectedMonth = val.slice(0, 7);
  renderTargetModalPanes();
}

function renderTargetModalPanes(sourceMonthOverride) {
  const ym = resolveTargetMonthKey(sourceMonthOverride || targetModalSelectedMonth);
  const dispMonth = formatSelectedMonthLabel(targetModalSelectedMonth);
  const dirScoped = isDirectorScopedTargetMode();
  const managedBranch = getDirectorManagedBranch();

  const titleLbl = document.getElementById('targetModalMonthTitleLabel');
  if (titleLbl) titleLbl.textContent = dispMonth + ' 목표치 · 객단가 범위';

  const hasMonthCustom = Boolean(appState.monthlyTargets && appState.monthlyTargets[targetModalSelectedMonth]);
  const customBadge = document.getElementById('targetModalMonthCustomBadge');
  if (customBadge) {
    customBadge.textContent = hasMonthCustom ? (dispMonth + ' 전용 목표 저장됨') : '기본 목표 적용 중 (수정 시 월별 저장)';
    customBadge.className = hasMonthCustom ? 'badge badge-champagne' : 'badge badge-sage';
  }

  const pane1 = document.getElementById('targetModalPane1');
  const pane2 = document.getElementById('targetModalPane2');
  const pane3 = document.getElementById('targetModalPane3');

  if (dirScoped) {
    pane1.innerHTML = '';
    pane2.innerHTML = '';

    const branchDesigners = appState.members.filter(function(m) {
      return canManageMemberTarget(m);
    });

    const scopeNoticeHtml =
      '<div style="background:var(--champagne-bg); border:1px solid rgba(176,137,104,0.4); border-radius:12px; padding:14px 16px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px;">' +
        '<div style="font-size:13px; color:var(--espresso); line-height:1.5;">' +
          '👔 <strong>' + escapeHtml(managedBranch) + ' 지점원장 권한:</strong> 소속 디자이너(<strong>' + branchDesigners.length + '명</strong>)의 월별 목표매출 · 목표 재방문율 · 목표 신규고객수 · 지정/목표 객단가를 직접 설정할 수 있습니다.' +
        '</div>' +
        '<span class="badge badge-sage">소속 디자이너 ' + branchDesigners.length + '명</span>' +
      '</div>';

    if (branchDesigners.length === 0) {
      pane3.innerHTML = scopeNoticeHtml +
        '<div style="background:var(--ivory); border:1px solid var(--ivory-border); border-radius:12px; padding:28px; text-align:center; color:var(--espresso-muted); font-size:13.5px;">' +
          '현재 <strong>' + escapeHtml(managedBranch) + '</strong>에 가입된 소속 디자이너가 없습니다.<br/>디자이너가 회원가입(소속 지점: ' + escapeHtml(managedBranch) + ')을 완료하면 이곳에서 목표치를 바로 설정할 수 있습니다.' +
        '</div>';
      return;
    }

    const designerBoxes = branchDesigners.map(function(m) {
      const mt = getMemberTarget(m.id, ym);
      return '<div style="background:var(--ivory); border:1px solid var(--ivory-border); border-radius:12px; padding:16px;">' +
        '<div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:12px;">' +
          '<div style="display:flex; align-items:center; gap:8px;">' +
            '<strong>✂️ ' + escapeHtml(m.name) + '</strong>' +
            '<span class="badge badge-sage">' + escapeHtml(m.branch) + ' · 디자이너</span>' +
          '</div>' +
          '<span style="font-size:11.5px; color:var(--espresso-muted);">' + dispMonth + ' 개별 목표치 · 객단가 설정</span>' +
        '</div>' +
        '<div class="target-form-grid-3">' +
          '<div><label class="field-label">개별 월 목표매출 (만원)</label><input type="number" class="input" id="mt_rev_' + m.id + '" value="' + mt.targetRevenue + '" /></div>' +
          '<div><label class="field-label">개별 목표 재방문율 (%)</label><input type="number" step="0.1" class="input" id="mt_revrate_' + m.id + '" value="' + mt.targetRevisitRate + '" /></div>' +
          '<div><label class="field-label">개별 목표 신규고객수 (명)</label><input type="number" class="input" id="mt_new_' + m.id + '" value="' + mt.targetNewCustomers + '" /></div>' +
          '<div><label class="field-label">지정 객단가 직접 작성 (원, 0=자동)</label><input type="number" class="input" id="mt_preset_up_' + m.id + '" value="' + (mt.presetUnitPrice || 0) + '" /></div>' +
          '<div><label class="field-label">개별 목표 객단가 (원)</label><input type="number" class="input" id="mt_up_' + m.id + '" value="' + mt.targetUnitPrice + '" /></div>' +
          '<div><label class="field-label">개별 목표 객단가 값 범위 (자유 작성)</label><input type="text" class="input" id="mt_range_' + m.id + '" value="' + escapeHtml(mt.unitPriceRange || '') + '" placeholder="예: 90,000원 ~ 140,000원" /></div>' +
        '</div>' +
      '</div>';
    }).join('');

    pane3.innerHTML = scopeNoticeHtml + designerBoxes;
    return;
  }

  /* 최상위 관리자(대표원장 · 관리자) 전체 목표 설정 모드 */
  pane1.innerHTML = BRANCHES.map(function(b, idx) {
    const bt = getBranchTarget(b, ym);
    return '<div style="background:var(--ivory); border:1px solid var(--ivory-border); border-radius:12px; padding:16px;">' +
      '<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:12px;">' +
        '<strong style="font-size:14.5px;">🏢 ' + escapeHtml(b) + ' — ' + dispMonth + ' 매장 목표치</strong>' +
        '<span class="badge badge-champagne-soft">' + dispMonth + ' 기준</span>' +
      '</div>' +
      '<div class="target-form-grid-4">' +
        '<div><label class="field-label">월 목표 매출 (만원)</label><input type="number" class="input" id="bt_rev_' + idx + '" value="' + bt.targetRevenue + '" /></div>' +
        '<div><label class="field-label">전월 기준 매출 (만원)</label><input type="number" class="input" id="bt_prev_' + idx + '" value="' + bt.prevRevenue + '" /></div>' +
        '<div><label class="field-label">월 목표 영업이익 (만원)</label><input type="number" class="input" id="bt_tprof_' + idx + '" value="' + bt.targetProfit + '" /></div>' +
        '<div><label class="field-label">당월 영업이익 직접지정 (만원, 0=자동)</label><input type="number" class="input" id="bt_aprof_' + idx + '" value="' + (bt.actualProfit || 0) + '" /></div>' +
      '</div>' +
    '</div>';
  }).join('');

  pane2.innerHTML = BRANCHES.map(function(b, idx) {
    const dt = getDirectorTarget(b, ym);
    const dir = appState.members.find(function(m) { return m.branch === b && m.role === 'director'; });
    const dirMt = dir ? getMemberTarget(dir.id, ym) : null;
    const effTargetUnit = dirMt ? dirMt.targetUnitPrice : (dt.targetUnitPrice || 100000);
    const effRange = dirMt ? dirMt.unitPriceRange : (dt.unitPriceRange || '80,000원 ~ 150,000원');
    const syncUpAttr = dir ? (' oninput="syncDirectorModalFieldToMember(\'' + escapeHtml(dir.id) + '\', \'up\', this.value)"') : '';
    const syncRangeAttr = dir ? (' oninput="syncDirectorModalFieldToMember(\'' + escapeHtml(dir.id) + '\', \'range\', this.value)"') : '';
    return '<div style="background:var(--ivory); border:1px solid var(--ivory-border); border-radius:12px; padding:16px;">' +
      '<div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:12px;">' +
        '<strong style="font-size:14.5px;">👔 ' + escapeHtml(b) + ' 지점원장 월별 목표치 (' + (dir ? (escapeHtml(dir.name) + ' 지점원장') : '지점원장 미등록') + ')</strong>' +
        '<span class="badge badge-champagne-soft">' + dispMonth + ' 기준</span>' +
      '</div>' +
      '<div class="target-form-grid-3">' +
        '<div><label class="field-label">지점 목표매출 (만원, 35%)</label><input type="number" class="input" id="dt_rev_' + idx + '" value="' + dt.targetRevenue + '" /></div>' +
        '<div><label class="field-label">디자이너 평균 목표성장률 (%, 30%)</label><input type="number" step="0.1" class="input" id="dt_grow_' + idx + '" value="' + dt.targetAvgGrowth + '" /></div>' +
        '<div><label class="field-label">지점 목표 재방문율 (%, 20%)</label><input type="number" step="0.1" class="input" id="dt_revrate_' + idx + '" value="' + dt.targetRevisitRate + '" /></div>' +
        '<div><label class="field-label">직원 성장·유지 평가점수 (0~100, 15%)</label><input type="number" min="0" max="100" class="input" id="dt_ret_' + idx + '" value="' + dt.retentionScore + '" /></div>' +
        '<div><label class="field-label">지점원장 목표 객단가 (원)</label><input type="number" class="input" id="dt_up_' + idx + '" value="' + effTargetUnit + '"' + syncUpAttr + ' /></div>' +
        '<div><label class="field-label">지점원장 목표 객단가 범위</label><input type="text" class="input" id="dt_range_' + idx + '" value="' + escapeHtml(effRange) + '" placeholder="예: 90,000원 ~ 160,000원"' + syncRangeAttr + ' /></div>' +
      '</div>' +
    '</div>';
  }).join('');

  const def = getDefaultDesignerTargetForMonth(ym);
  const defaultBox =
    '<div style="background:var(--champagne-bg); border:1px solid rgba(176,137,104,0.35); border-radius:12px; padding:16px;">' +
      '<div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:12px;">' +
        '<strong style="font-size:14px;">📌 신규 가입 디자이너 기본 목표치 · 기본 객단가 범위 (' + dispMonth + ')</strong>' +
        '<span class="badge badge-champagne">기본 기준값</span>' +
      '</div>' +
      '<div class="target-form-grid-3">' +
        '<div><label class="field-label">기본 목표매출 (만원)</label><input type="number" class="input" id="def_t_rev" value="' + def.targetRevenue + '" /></div>' +
        '<div><label class="field-label">기본 목표 재방문율 (%)</label><input type="number" step="0.1" class="input" id="def_t_revrate" value="' + def.targetRevisitRate + '" /></div>' +
        '<div><label class="field-label">기본 목표 신규고객수 (명)</label><input type="number" class="input" id="def_t_new" value="' + def.targetNewCustomers + '" /></div>' +
        '<div><label class="field-label">기본 지정 객단가 (원, 0=자동)</label><input type="number" class="input" id="def_t_preset_up" value="' + (def.presetUnitPrice || 0) + '" /></div>' +
        '<div><label class="field-label">기본 목표 객단가 (원)</label><input type="number" class="input" id="def_t_up" value="' + def.targetUnitPrice + '" /></div>' +
        '<div><label class="field-label">기본 목표 객단가 범위 (자유 작성)</label><input type="text" class="input" id="def_t_range" value="' + escapeHtml(def.unitPriceRange || '') + '" placeholder="예: 80,000원 ~ 150,000원" /></div>' +
      '</div>' +
    '</div>';

  const roleOrder = { ceo: 0, director: 1, designer: 2 };
  const sortedMembers = appState.members.slice().sort(function(a, b) {
    const ra = (a.role === 'ceo' || a.isSystemCeo) ? 0 : (roleOrder[a.role] || 2);
    const rb = (b.role === 'ceo' || b.isSystemCeo) ? 0 : (roleOrder[b.role] || 2);
    if (ra !== rb) return ra - rb;
    return String(a.branch || '').localeCompare(String(b.branch || ''));
  });

  const memberBoxes = sortedMembers.map(function(m) {
    const mt = getMemberTarget(m.id, ym);
    const isCeoMem = (m.role === 'ceo' || m.isSystemCeo);
    const isDirMem = (m.role === 'director');
    const dirBranchIdx = isDirMem ? BRANCHES.indexOf(m.branch) : -1;
    const syncToDirUpAttr = dirBranchIdx >= 0 ? (' oninput="syncMemberModalFieldToDirector(' + dirBranchIdx + ', \'up\', this.value)"') : '';
    const syncToDirRangeAttr = dirBranchIdx >= 0 ? (' oninput="syncMemberModalFieldToDirector(' + dirBranchIdx + ', \'range\', this.value)"') : '';
    const roleBadgeCls = isCeoMem
      ? 'badge-champagne'
      : (isDirMem ? 'badge-champagne-soft' : 'badge-sage');
    const roleIcon = isCeoMem ? '👑 ' : (isDirMem ? '👔 ' : '✂️ ');
    return '<div style="background:var(--ivory); border:1px solid var(--ivory-border); border-radius:12px; padding:16px;">' +
      '<div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:12px;">' +
        '<div style="display:flex; align-items:center; gap:8px;">' +
          '<strong>' + roleIcon + escapeHtml(m.name) + '</strong>' +
          '<span class="badge ' + roleBadgeCls + '">' + escapeHtml(m.branch) + ' · ' + formatMemberRoleLabel(m) + '</span>' +
        '</div>' +
        '<span style="font-size:11.5px; color:var(--espresso-muted);">' + dispMonth + ' 개별 목표치 · 객단가 범위</span>' +
      '</div>' +
      '<div class="target-form-grid-3">' +
        '<div><label class="field-label">개별 월 목표매출 (만원)</label><input type="number" class="input" id="mt_rev_' + m.id + '" value="' + mt.targetRevenue + '" /></div>' +
        '<div><label class="field-label">개별 목표 재방문율 (%)</label><input type="number" step="0.1" class="input" id="mt_revrate_' + m.id + '" value="' + mt.targetRevisitRate + '" /></div>' +
        '<div><label class="field-label">개별 목표 신규고객수 (명)</label><input type="number" class="input" id="mt_new_' + m.id + '" value="' + mt.targetNewCustomers + '" /></div>' +
        '<div><label class="field-label">지정 객단가 직접 작성 (원, 0=자동)</label><input type="number" class="input" id="mt_preset_up_' + m.id + '" value="' + (mt.presetUnitPrice || 0) + '" /></div>' +
        '<div><label class="field-label">개별 목표 객단가 (원)</label><input type="number" class="input" id="mt_up_' + m.id + '" value="' + mt.targetUnitPrice + '"' + syncToDirUpAttr + ' /></div>' +
        '<div><label class="field-label">개별 목표 객단가 값 범위 (자유 작성)</label><input type="text" class="input" id="mt_range_' + m.id + '" value="' + escapeHtml(mt.unitPriceRange || '') + '" placeholder="예: 90,000원 ~ 140,000원"' + syncToDirRangeAttr + ' /></div>' +
      '</div>' +
    '</div>';
  }).join('');

  pane3.innerHTML = defaultBox + memberBoxes;
}

function syncDirectorModalFieldToMember(memberId, fieldKey, val) {
  const targetEl = document.getElementById('mt_' + fieldKey + '_' + memberId);
  if (targetEl) targetEl.value = val;
}

function syncMemberModalFieldToDirector(branchIdx, fieldKey, val) {
  const targetEl = document.getElementById('dt_' + fieldKey + '_' + branchIdx);
  if (targetEl) targetEl.value = val;
}

function collectModalTargetsSnapshot() {
  if (isDirectorScopedTargetMode()) {
    const memberTargetsSnap = {};
    appState.members.forEach(function(m) {
      if (!canManageMemberTarget(m)) return;
      const revEl = document.getElementById('mt_rev_' + m.id);
      if (!revEl) return;
      const presetEl = document.getElementById('mt_preset_up_' + m.id);
      const upEl = document.getElementById('mt_up_' + m.id);
      const rangeEl = document.getElementById('mt_range_' + m.id);
      memberTargetsSnap[m.id] = {
        targetRevenue: Math.max(1, Number(revEl.value) || 1800),
        targetRevisitRate: Math.max(1, Number(document.getElementById('mt_revrate_' + m.id).value) || 72),
        targetNewCustomers: Math.max(1, Number(document.getElementById('mt_new_' + m.id).value) || 40),
        presetUnitPrice: presetEl ? Math.max(0, Math.round(Number(presetEl.value) || 0)) : 0,
        targetUnitPrice: upEl ? Math.max(1, Math.round(Number(upEl.value) || 100000)) : 100000,
        unitPriceRange: rangeEl ? rangeEl.value.trim() : ''
      };
    });
    return {
      directorScoped: true,
      memberTargets: memberTargetsSnap
    };
  }

  const branchTargetsSnap = {};
  const directorTargetsSnap = {};
  BRANCHES.forEach(function(b, idx) {
    branchTargetsSnap[b] = {
      targetRevenue: Math.max(0, Number(document.getElementById('bt_rev_' + idx).value) || 0),
      prevRevenue: Math.max(0, Number(document.getElementById('bt_prev_' + idx).value) || 0),
      targetProfit: Math.max(0, Number(document.getElementById('bt_tprof_' + idx).value) || 0),
      actualProfit: Math.max(0, Number(document.getElementById('bt_aprof_' + idx).value) || 0)
    };
    const dtUpEl = document.getElementById('dt_up_' + idx);
    const dtRangeEl = document.getElementById('dt_range_' + idx);
    directorTargetsSnap[b] = {
      targetRevenue: Math.max(0, Number(document.getElementById('dt_rev_' + idx).value) || 0),
      targetAvgGrowth: Number(document.getElementById('dt_grow_' + idx).value) || 12,
      targetRevisitRate: Math.max(0, Number(document.getElementById('dt_revrate_' + idx).value) || 72),
      retentionScore: Math.min(100, Math.max(0, Number(document.getElementById('dt_ret_' + idx).value) || 90)),
      targetUnitPrice: dtUpEl ? Math.max(1, Math.round(Number(dtUpEl.value) || 100000)) : 100000,
      unitPriceRange: dtRangeEl ? dtRangeEl.value.trim() : '80,000원 ~ 150,000원'
    };
  });

  const defaultDesignerTargetSnap = {
    targetRevenue: Math.max(1, Number(document.getElementById('def_t_rev').value) || 1800),
    targetRevisitRate: Math.max(1, Number(document.getElementById('def_t_revrate').value) || 72),
    targetNewCustomers: Math.max(1, Number(document.getElementById('def_t_new').value) || 40),
    presetUnitPrice: Math.max(0, Math.round(Number(document.getElementById('def_t_preset_up').value) || 0)),
    targetUnitPrice: Math.max(1, Math.round(Number(document.getElementById('def_t_up').value) || 100000)),
    unitPriceRange: document.getElementById('def_t_range').value.trim()
  };

  const memberTargetsSnap = {};
  appState.members.forEach(function(m) {
    const revEl = document.getElementById('mt_rev_' + m.id);
    if (!revEl) return;
    const presetEl = document.getElementById('mt_preset_up_' + m.id);
    const upEl = document.getElementById('mt_up_' + m.id);
    const rangeEl = document.getElementById('mt_range_' + m.id);
    memberTargetsSnap[m.id] = {
      targetRevenue: Math.max(1, Number(revEl.value) || 1800),
      targetRevisitRate: Math.max(1, Number(document.getElementById('mt_revrate_' + m.id).value) || 72),
      targetNewCustomers: Math.max(1, Number(document.getElementById('mt_new_' + m.id).value) || 40),
      presetUnitPrice: presetEl ? Math.max(0, Math.round(Number(presetEl.value) || 0)) : 0,
      targetUnitPrice: upEl ? Math.max(1, Math.round(Number(upEl.value) || 100000)) : 100000,
      unitPriceRange: rangeEl ? rangeEl.value.trim() : ''
    };
  });

  return {
    directorScoped: false,
    branchTargets: branchTargetsSnap,
    directorTargets: directorTargetsSnap,
    defaultDesignerTarget: defaultDesignerTargetSnap,
    memberTargets: memberTargetsSnap
  };
}

function detectPresetChangedMemberIds(ymKey, snap) {
  const changed = new Set();
  if (!snap.directorScoped && snap.defaultDesignerTarget) {
    const prevDef = getDefaultDesignerTargetForMonth(ymKey);
    if ((Number(prevDef.presetUnitPrice) || 0) !== (Number(snap.defaultDesignerTarget.presetUnitPrice) || 0)) {
      changed.add('*');
    }
  }
  Object.keys(snap.memberTargets || {}).forEach(function(memId) {
    const prevMt = getMemberTarget(memId, ymKey);
    const nextMt = snap.memberTargets[memId];
    if ((Number(prevMt.presetUnitPrice) || 0) !== (Number(nextMt.presetUnitPrice) || 0)) {
      changed.add(memId);
    }
  });
  return changed;
}

function applySnapshotToMonthBucket(ymKey, snap, updateGlobalFallback) {
  const bucket = ensureMonthlyTargetBucket(ymKey);

  if (snap.directorScoped) {
    Object.keys(snap.memberTargets).forEach(function(memId) {
      const memObj = appState.members.find(function(m) { return m.id === memId; });
      if (!canManageMemberTarget(memObj)) return;
      bucket.memberTargets[memId] = Object.assign({}, snap.memberTargets[memId]);
      if (updateGlobalFallback) {
        appState.memberTargets[memId] = Object.assign({}, snap.memberTargets[memId]);
      }
    });
    return;
  }

  BRANCHES.forEach(function(b) {
    bucket.branchTargets[b] = Object.assign({}, snap.branchTargets[b]);
    bucket.directorTargets[b] = Object.assign({}, snap.directorTargets[b]);
    if (updateGlobalFallback) {
      appState.branchTargets[b] = Object.assign({}, snap.branchTargets[b]);
      appState.directorTargets[b] = Object.assign({}, snap.directorTargets[b]);
    }
  });
  bucket.defaultDesignerTarget = Object.assign({}, snap.defaultDesignerTarget);
  if (updateGlobalFallback) {
    appState.defaultDesignerTarget = Object.assign({}, snap.defaultDesignerTarget);
  }
  Object.keys(snap.memberTargets).forEach(function(memId) {
    bucket.memberTargets[memId] = Object.assign({}, snap.memberTargets[memId]);
    if (updateGlobalFallback) {
      appState.memberTargets[memId] = Object.assign({}, snap.memberTargets[memId]);
    }
  });
}

function copyPrevMonthTargetsToCurrentModal() {
  if (!canOpenTargetModal()) return;
  const prevYm = getPreviousMonthYm(targetModalSelectedMonth);
  renderTargetModalPanes(prevYm);
  showToast(formatSelectedMonthLabel(prevYm) + ' 목표치를 불러왔습니다. 확인 후 [저장]을 눌러주세요.', 'info');
}

function applyCurrentModalTargetsToAllYear() {
  if (!canOpenTargetModal()) return;
  const safeYm = resolveTargetMonthKey(targetModalSelectedMonth);
  const yearStr = safeYm.slice(0, 4);
  const snap = collectModalTargetsSnapshot();

  if (snap.directorScoped && Object.keys(snap.memberTargets).length === 0) {
    showToast('현재 소속 지점에 설정할 디자이너가 없습니다.', 'error');
    return;
  }

  const presetChangedAll = new Set();
  const yearMonthsSet = new Set();
  for (let m = 1; m <= 12; m++) {
    const ym = yearStr + '-' + String(m).padStart(2, '0');
    yearMonthsSet.add(ym);
    detectPresetChangedMemberIds(ym, snap).forEach(function(id) { presetChangedAll.add(id); });
    applySnapshotToMonthBucket(ym, snap, m === 12);
  }

  const affectedMembers = snap.directorScoped ? new Set(Object.keys(snap.memberTargets)) : null;
  syncCrmRecordsForTargetChanges(yearMonthsSet, affectedMembers, presetChangedAll);
  if (presetChangedAll.size > 0) {
    isCrmUnitPriceManuallyEdited = false;
  }
  resetCrmAutoLoadKey();
  saveStateEverywhere(true);
  renderTargetModalPanes();
  renderWorkspaceAll();
  showToast(
    snap.directorScoped
      ? (yearStr + '년 1월~12월 전체에 ' + getDirectorManagedBranch() + ' 소속 디자이너 목표치가 일괄 적용되었습니다.')
      : (yearStr + '년 1월~12월 전체에 목표치 및 디자이너별 객단가 범위가 일괄 적용되었습니다.'),
    'success'
  );
}

function saveAllTargetsFromModal() {
  if (!canOpenTargetModal()) return;
  const ymKey = resolveTargetMonthKey(targetModalSelectedMonth);
  const alsoDefaultEl = document.getElementById('targetModalAlsoSetDefaultChk');
  const updateDefault = alsoDefaultEl ? Boolean(alsoDefaultEl.checked) : true;
  const snap = collectModalTargetsSnapshot();

  if (snap.directorScoped && Object.keys(snap.memberTargets).length === 0) {
    showToast('현재 소속 지점에 설정할 디자이너가 없습니다.', 'error');
    return;
  }

  const presetChanged = detectPresetChangedMemberIds(ymKey, snap);
  applySnapshotToMonthBucket(ymKey, snap, updateDefault);

  const affectedMembers = snap.directorScoped ? new Set(Object.keys(snap.memberTargets)) : null;
  syncCrmRecordsForTargetChanges(updateDefault ? null : new Set([ymKey]), affectedMembers, presetChanged);
  if (presetChanged.size > 0) {
    isCrmUnitPriceManuallyEdited = false;
  }

  selectedPeriodMonth = ymKey;
  selectedPeriodYear = ymKey.slice(0, 4);
  const indivCalInput = document.getElementById('indivCalendarMonthInput');
  if (indivCalInput) indivCalInput.value = ymKey;

  resetCrmAutoLoadKey();
  saveStateEverywhere(true);
  closeTargetModal();
  renderWorkspaceAll();
  showToast(
    snap.directorScoped
      ? (formatSelectedMonthLabel(ymKey) + ' ' + getDirectorManagedBranch() + ' 소속 디자이너 목표치 및 객단가 설정이 저장되었습니다.')
      : (formatSelectedMonthLabel(ymKey) + ' 매장 · 지점원장 · 디자이너별 목표치 및 객단가 설정이 저장되었습니다.'),
    'success'
  );
}

/* =========================================================================
   9. 열람 데이터 설정 모달 & 신규 디자이너 직접 등록 모달
   ========================================================================= */
function openVisibilityModal() {
  if (!isTopAdminLogged()) return;
  const v = appState.visibility;
  const items = [
    { key: 'directorShowKpi', group: '지점원장 열람 설정', label: '지점원장 KPI 카드 노출' },
    { key: 'directorShowCharts', group: '지점원장 열람 설정', label: '소속 디자이너 월간 · 비교 그래프 노출' },
    { key: 'directorShowProfit', group: '지점원장 열람 설정', label: '지점 영업이익 수치 공개' },
    { key: 'directorShowBranchTab', group: '지점원장 열람 설정', label: '3대 지점 비교 분석 탭 열람 허용' },
    { key: 'directorAllowCrmInput', group: '지점원장 열람 설정', label: '소속 디자이너 CRM 대리 입력 허용' },
    { key: 'designerShowKpi', group: '디자이너 열람 설정', label: '본인 KPI 달성 카드 노출' },
    { key: 'designerShowTrend', group: '디자이너 열람 설정', label: '본인 월간 성과 그래프 노출' },
    { key: 'designerShowHistory', group: '디자이너 열람 설정', label: '본인 CRM 입력 이력 표 노출' },
    { key: 'designerShowCoaching', group: '디자이너 열람 설정', label: '본인 1:1 코칭 노트 탭 노출' },
    { key: 'colRevenue', group: '세부 지표 컬럼 노출 제어', label: '① 개인매출 수치 표시' },
    { key: 'colTotalCust', group: '세부 지표 컬럼 노출 제어', label: '② 총 고객수 표시' },
    { key: 'colNewCust', group: '세부 지표 컬럼 노출 제어', label: '③ 신규 고객수 표시' },
    { key: 'colRevisitRate', group: '세부 지표 컬럼 노출 제어', label: '④ 재방문 고객 비율 표시' },
    { key: 'colUnitPrice', group: '세부 지표 컬럼 노출 제어', label: '⑤ 객단가 및 범위 표시' },
    { key: 'colKpiScore', group: '세부 지표 컬럼 노출 제어', label: 'KPI 환산 점수 표시' }
  ];

  const groups = ['지점원장 열람 설정', '디자이너 열람 설정', '세부 지표 컬럼 노출 제어'];
  document.getElementById('visibilityModalBody').innerHTML = groups.map(function(g) {
    const subItems = items.filter(function(i) { return i.group === g; }).map(function(i) {
      return '<label class="toggle-row" style="cursor:pointer;">' +
        '<span style="font-size:13px; font-weight:500;">' + i.label + '</span>' +
        '<input type="checkbox" id="vis_chk_' + i.key + '" ' + (v[i.key] ? 'checked' : '') + ' />' +
      '</label>';
    }).join('');
    return '<div><strong style="font-size:14px; display:block; margin-bottom:8px;">' + g + '</strong>' +
      '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:8px;">' + subItems + '</div></div>';
  }).join('');

  document.getElementById('visibilityModal').classList.remove('hidden');
}

function closeVisibilityModal() {
  document.getElementById('visibilityModal').classList.add('hidden');
}

function saveVisibilitySettings() {
  if (!isTopAdminLogged()) return;
  Object.keys(appState.visibility).forEach(function(k) {
    const el = document.getElementById('vis_chk_' + k);
    if (el) appState.visibility[k] = el.checked;
  });
  saveStateEverywhere(true);
  closeVisibilityModal();
  renderWorkspaceAll();
  showToast('직급별 열람 데이터 설정이 적용되었습니다.', 'success');
}

function openQuickMemberModal() {
  if (!isTopAdminLogged()) return;
  const def = getDefaultDesignerTargetForMonth(selectedPeriodMonth);
  document.getElementById('quickRegName').value = '';
  document.getElementById('quickRegPassword').value = '';
  const revEl = document.getElementById('quickRegTargetRev');
  const upEl = document.getElementById('quickRegTargetUnitPrice');
  const rangeEl = document.getElementById('quickRegUnitPriceRange');
  if (revEl) revEl.value = def.targetRevenue || 1800;
  if (upEl) upEl.value = def.targetUnitPrice || 100000;
  if (rangeEl) rangeEl.value = def.unitPriceRange || '80,000원 ~ 150,000원';
  document.getElementById('quickMemberModal').classList.remove('hidden');
}

function closeQuickMemberModal() {
  document.getElementById('quickMemberModal').classList.add('hidden');
}

function handleQuickMemberRegister(e) {
  e.preventDefault();
  if (!isTopAdminLogged()) return;
  const name = document.getElementById('quickRegName').value.trim();
  const password = document.getElementById('quickRegPassword').value;
  const branch = document.getElementById('quickRegBranch').value;
  const role = document.getElementById('quickRegRole').value;

  if (name === '대표원장' || name === '영화 대표원장' || name === '관리자' || getStaffMembersOnly().some(function(m) { return m.name === name; })) {
    showToast('동일한 이름의 디자이너가 이미 등록되어 있습니다.', 'error');
    return;
  }

  const def = getDefaultDesignerTargetForMonth(selectedPeriodMonth);
  const customRev = Math.max(1, Number((document.getElementById('quickRegTargetRev') || {}).value) || def.targetRevenue || 1800);
  const customUp = Math.max(1, Number((document.getElementById('quickRegTargetUnitPrice') || {}).value) || def.targetUnitPrice || 100000);
  const customRange = String(((document.getElementById('quickRegUnitPriceRange') || {}).value || def.unitPriceRange || '80,000원 ~ 150,000원')).trim();

  const mem = {
    id: 'mem_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    name: name,
    password: password,
    branch: branch,
    role: role,
    approved: true,
    createdAt: getLocalDateParts().ymd
  };
  const initTarget = Object.assign({}, def, {
    targetRevenue: customRev,
    targetUnitPrice: customUp,
    unitPriceRange: customRange
  });
  appState.members.push(mem);
  appState.memberTargets[mem.id] = Object.assign({}, initTarget);
  const curBucket = ensureMonthlyTargetBucket(selectedPeriodMonth);
  curBucket.memberTargets[mem.id] = Object.assign({}, initTarget);

  saveStateEverywhere(true);
  closeQuickMemberModal();
  renderWorkspaceAll();
  showToast(branch + ' ' + name + ' (' + (role === 'director' ? '지점원장' : '디자이너') + ') 등록 및 개별 목표 설정 완료!', 'success');
}

/* =========================================================================
   10. CSV 내보내기
   ========================================================================= */
function exportPermittedCsv() {
  const rows = [['기준월', '지점', '이름', '개인매출(만원)', '재방문고객수(명)', '신규고객수(명)', '총고객수(재방문+신규)', '재방문율(%)', '객단가(원)', 'KPI점수', '메모']];
  let targetRecs = [];

  if (activeView.role === 'ceo' || activeView.role === 'admin') {
    targetRecs = appState.crmRecords;
  } else if (activeView.role === 'director') {
    const bIds = new Set(appState.members.filter(function(m) { return m.branch === activeView.branch; }).map(function(m) { return m.id; }));
    targetRecs = appState.crmRecords.filter(function(r) { return bIds.has(r.memberId); });
  } else {
    targetRecs = appState.crmRecords.filter(function(r) { return r.memberId === activeView.memberId; });
  }

  targetRecs.forEach(function(r) {
    const recYm = r.date ? r.date.slice(0, 7) : selectedPeriodMonth;
    const revisitVal = Math.max(0, Number(r.revisitCust) || 0);
    const newVal = Math.max(0, Number(r.newCust) || 0);
    const totalVal = (revisitVal + newVal) > 0 ? (revisitVal + newVal) : Math.max(0, Number(r.totalCust) || 0);
    const target = getMemberTarget(r.memberId, recYm);
    const effUp = computeRecordEffectiveUnitPrice(r, target);
    const kpi = computeDesignerKpiFromMetrics({
      revenue: r.revenue,
      totalCust: totalVal,
      newCust: newVal,
      revisitCust: revisitVal,
      unitPrice: effUp
    }, target);

    rows.push([
      recYm,
      r.branch,
      r.memberName,
      r.revenue,
      revisitVal,
      newVal,
      totalVal,
      Number(kpi.revisitRate.toFixed(1)),
      effUp,
      Number(kpi.totalScore.toFixed(1)),
      String(r.memo || '').replace(/,/g, ' ')
    ]);
  });

  const csvContent = '\uFEFF' + rows.map(function(row) { return row.join(','); }).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'YUROSO_HAIR_KPI_CRM_' + getLocalDateParts().ymd + '.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('CSV 파일 다운로드가 시작되었습니다.', 'success');
}

/* =========================================================================
   11. 핸드폰 어플(PWA) 다운로드 · 설치 프롬프트 · 서비스워커 제어
   ========================================================================= */
let deferredPwaPrompt = null;
const PWA_DISMISS_KEY = 'yuroso_pwa_banner_dismiss_v1';

function isRunningStandaloneApp() {
  try {
    return Boolean(
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
    );
  } catch (e) {
    return false;
  }
}

function detectMobileOsType() {
  const ua = (navigator.userAgent || navigator.vendor || '').toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /android/.test(ua);
  const isInApp = /kakaotalk|instagram|naver|fban|fbav|line\//.test(ua);
  return { isIos: isIos, isAndroid: isAndroid, isInApp: isInApp };
}

function registerPwaServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function() {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function() {});
    });
  }
}

function updatePwaInstallUiState() {
  const standalone = isRunningStandaloneApp();
  const banner = document.getElementById('pwaFloatingBanner');
  const statusLabel = document.getElementById('pwaInstallStatusLabel');
  const directBtn = document.getElementById('modalDirectInstallBtn');
  const shareInput = document.getElementById('pwaShareUrlInput');
  const osInfo = detectMobileOsType();

  if (shareInput) {
    shareInput.value = window.location.origin + '/';
  }

  const inAppNotice = document.getElementById('androidInAppNotice');
  if (inAppNotice) {
    inAppNotice.classList.toggle('hidden', !(osInfo.isAndroid && osInfo.isInApp));
  }

  if (standalone) {
    if (banner) banner.classList.add('hidden');
    if (statusLabel) statusLabel.textContent = '✅ 현재 핸드폰 어플(전체화면 모드)로 실행 중입니다';
    if (directBtn) {
      directBtn.textContent = '✅ 설치 완료됨';
      directBtn.disabled = true;
    }
    return;
  }

  if (deferredPwaPrompt) {
    if (statusLabel) statusLabel.textContent = '⚡ 지금 버튼 한 번으로 스마트폰에 즉시 설치할 수 있습니다';
    if (directBtn) {
      directBtn.textContent = '⚡ 즉시 앱 설치하기';
      directBtn.disabled = false;
    }
  } else if (osInfo.isIos) {
    if (statusLabel) statusLabel.textContent = '🍎 아이폰·아이패드: Safari 하단 [공유 📤] → [홈 화면에 추가]';
    if (directBtn) {
      directBtn.textContent = '🍎 아이폰 설치 방법 보기';
      directBtn.disabled = false;
    }
  } else {
    if (statusLabel) statusLabel.textContent = '✨ 주소창 없는 전체화면 앱 · 자동 로그인 유지 지원';
    if (directBtn) {
      directBtn.textContent = '📲 홈 화면에 앱 설치';
      directBtn.disabled = false;
    }
  }

  const dismissed = safeStorage.getItem(PWA_DISMISS_KEY) === '1';
  if (banner) {
    banner.classList.toggle('hidden', dismissed);
  }
}

window.addEventListener('beforeinstallprompt', function(e) {
  e.preventDefault();
  deferredPwaPrompt = e;
  updatePwaInstallUiState();
});

window.addEventListener('appinstalled', function() {
  deferredPwaPrompt = null;
  const banner = document.getElementById('pwaFloatingBanner');
  if (banner) banner.classList.add('hidden');
  closeAppInstallModal();
  showToast('유로소 헤어 모바일 앱이 핸드폰에 설치되었습니다!', 'success');
});

function dismissPwaBanner() {
  safeStorage.setItem(PWA_DISMISS_KEY, '1');
  const banner = document.getElementById('pwaFloatingBanner');
  if (banner) banner.classList.add('hidden');
}

function switchInstallOsTab(tab) {
  document.getElementById('osTabBtnAndroid').classList.toggle('active', tab === 'android');
  document.getElementById('osTabBtnIos').classList.toggle('active', tab === 'ios');
  document.getElementById('osTabBtnShare').classList.toggle('active', tab === 'share');

  document.getElementById('osGuidePanelAndroid').classList.toggle('hidden', tab !== 'android');
  document.getElementById('osGuidePanelIos').classList.toggle('hidden', tab !== 'ios');
  document.getElementById('osGuidePanelShare').classList.toggle('hidden', tab !== 'share');
}

function openAppInstallModal() {
  const osInfo = detectMobileOsType();
  if (osInfo.isIos) {
    switchInstallOsTab('ios');
  } else {
    switchInstallOsTab('android');
  }
  updatePwaInstallUiState();
  document.getElementById('appInstallModal').classList.remove('hidden');
}

function closeAppInstallModal() {
  document.getElementById('appInstallModal').classList.add('hidden');
}

async function triggerMobileAppInstall() {
  const osInfo = detectMobileOsType();
  if (osInfo.isAndroid && osInfo.isInApp) {
    openAppInstallModal();
    return;
  }
  if (deferredPwaPrompt) {
    await runDeferredInstallPrompt();
    return;
  }
  openAppInstallModal();
}

async function runDeferredInstallPrompt() {
  const osInfo = detectMobileOsType();
  if (deferredPwaPrompt) {
    try {
      deferredPwaPrompt.prompt();
      const choice = await deferredPwaPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        deferredPwaPrompt = null;
        closeAppInstallModal();
      }
    } catch (err) {
      openAppInstallModal();
    }
    return;
  }
  if (osInfo.isIos) {
    switchInstallOsTab('ios');
    showToast('아래 안내에 따라 Safari 하단 [공유 📤] → [홈 화면에 추가]를 눌러주세요.', 'info');
  } else if (osInfo.isAndroid && osInfo.isInApp) {
    openInExternalChrome();
  } else {
    switchInstallOsTab('android');
    showToast('브라우저 우측 상단 메뉴(⋮)에서 [앱 설치] 또는 [홈 화면에 추가]를 선택해 주세요.', 'info');
  }
}

function openInExternalChrome() {
  const targetUrl = window.location.href.replace(/^https?:\/\//i, '');
  window.location.href = 'intent://' + targetUrl + '#Intent;scheme=https;package=com.android.chrome;end';
}

function copyAppInstallLink() {
  const url = window.location.origin + '/';
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(function() {
      showToast('모바일 앱 설치 주소가 복사되었습니다. 단톡방에 붙여넣기 하세요!', 'success');
    }).catch(function() {
      fallbackCopyText(url, '모바일 앱 설치 주소가 복사되었습니다.');
    });
  } else {
    fallbackCopyText(url, '모바일 앱 설치 주소가 복사되었습니다.');
  }
}

function shareAppInstallLink() {
  const url = window.location.origin + '/';
  if (navigator.share) {
    navigator.share({
      title: '유로소 헤어 통합 KPI & CRM 앱',
      text: '유로소 헤어 공식 디자이너 어플을 핸드폰에 설치하세요.',
      url: url
    }).catch(function() {});
  } else {
    copyAppInstallLink();
  }
}

function applyUrlShortcutTabIfNeeded() {
  try {
    const params = new URLSearchParams(window.location.search);
    const targetTab = params.get('tab');
    if (targetTab === 'crm' || targetTab === 'dashboard' || targetTab === 'coaching') {
      if (loggedInSession) {
        switchMainTab(targetTab);
      }
    }
  } catch (e) {}
}

/* =========================================================================
   12. 앱 부트스트랩 및 전역 이벤트 바인딩
   ========================================================================= */
registerPwaServiceWorker();

window.addEventListener('DOMContentLoaded', function() {
  const confirmBtn = document.getElementById('confirmModalActionBtn');
  if (confirmBtn) {
    confirmBtn.addEventListener('click', function() {
      const fn = pendingConfirmFn;
      closeConfirmModal();
      if (typeof fn === 'function') fn();
    });
  }

  /* ESC 키로 열린 모달 닫기 지원 */
  window.addEventListener('keydown', function(ev) {
    if (ev.key !== 'Escape') return;
    const modalIds = ['confirmModal', 'aiKeyConfigModal', 'targetModal', 'visibilityModal', 'quickMemberModal', 'dbModal', 'appInstallModal'];
    for (let i = 0; i < modalIds.length; i++) {
      const el = document.getElementById(modalIds[i]);
      if (el && !el.classList.contains('hidden')) {
        if (modalIds[i] === 'aiKeyConfigModal' && typeof closeAiKeyModal === 'function') {
          closeAiKeyModal();
        } else {
          el.classList.add('hidden');
        }
        if (modalIds[i] === 'confirmModal') pendingConfirmFn = null;
        break;
      }
    }
  });

  updateLoginMemberCount();
  updatePwaInstallUiState();

  const sessionKeys = [STORAGE_SESSION_KEY, 'yuroso_clean_session_v6'];
  for (let i = 0; i < sessionKeys.length; i++) {
    try {
      const rawSession = safeStorage.getItem(sessionKeys[i]);
      if (rawSession && rawSession.trim().startsWith('{')) {
        const parsedSession = JSON.parse(rawSession);
        if (parsedSession && parsedSession.role) {
          if (parsedSession.role === 'ceo' || parsedSession.role === 'admin' || parsedSession.role === 'creator') {
            if (parsedSession.role === 'creator') parsedSession.role = 'admin';
            parsedSession.name = parsedSession.role === 'admin' ? '관리자' : '영화 대표원장';
            establishSession(parsedSession, true);
            break;
          } else {
            const found = appState.members.find(function(m) {
              return m.id === parsedSession.memberId && m.approved !== false;
            });
            if (found) {
              establishSession({
                role: found.role,
                name: found.name,
                branch: found.branch,
                memberId: found.id
              }, true);
              break;
            }
          }
        }
      }
    } catch (e) {}
  }

  applyUrlShortcutTabIfNeeded();
  pullFromSupabaseRest(false);
  startSafePolling();
});
