/* =========================================================================
   YUROSO HAIR SALON | Deterministic KPI & CRM Calculation Engine (js/kpi-engine.js)
   ========================================================================= */

function resolveTargetMonthKey(explicitYm) {
  if (explicitYm && typeof explicitYm === 'string' && explicitYm.indexOf('-') > 0) {
    return explicitYm.slice(0, 7);
  }
  if (selectedPeriodMonth && selectedPeriodMonth.indexOf('-') > 0) {
    return selectedPeriodMonth.slice(0, 7);
  }
  return getLocalDateParts().ym;
}

function ensureMonthlyTargetBucket(ymKey) {
  const monthKey = resolveTargetMonthKey(ymKey);
  if (!appState.monthlyTargets || typeof appState.monthlyTargets !== 'object') {
    appState.monthlyTargets = {};
  }
  if (!appState.monthlyTargets[monthKey]) {
    appState.monthlyTargets[monthKey] = {
      branchTargets: {},
      directorTargets: {},
      defaultDesignerTarget: null,
      memberTargets: {}
    };
  }
  if (!appState.monthlyTargets[monthKey].branchTargets) appState.monthlyTargets[monthKey].branchTargets = {};
  if (!appState.monthlyTargets[monthKey].directorTargets) appState.monthlyTargets[monthKey].directorTargets = {};
  if (!appState.monthlyTargets[monthKey].memberTargets) appState.monthlyTargets[monthKey].memberTargets = {};
  return appState.monthlyTargets[monthKey];
}

function getDefaultDesignerTargetForMonth(ym) {
  const monthKey = resolveTargetMonthKey(ym);
  const baseDef = appState.defaultDesignerTarget || {};
  const monthObj = (appState.monthlyTargets && appState.monthlyTargets[monthKey] && appState.monthlyTargets[monthKey].defaultDesignerTarget)
    ? appState.monthlyTargets[monthKey].defaultDesignerTarget
    : {};
  const pickVal = function(key, fallback) {
    if (monthObj[key] !== undefined && monthObj[key] !== null && monthObj[key] !== '') return monthObj[key];
    if (baseDef[key] !== undefined && baseDef[key] !== null && baseDef[key] !== '') return baseDef[key];
    return fallback;
  };
  return {
    targetRevenue: Number(pickVal('targetRevenue', 1800)) || 1800,
    targetRevisitRate: Number(pickVal('targetRevisitRate', 72)) || 72,
    targetNewCustomers: Number(pickVal('targetNewCustomers', 40)) || 40,
    presetUnitPrice: Math.max(0, Number(pickVal('presetUnitPrice', 0)) || 0),
    targetUnitPrice: Number(pickVal('targetUnitPrice', 100000)) || 100000,
    unitPriceRange: String(pickVal('unitPriceRange', '80,000원 ~ 150,000원')).trim()
  };
}

function getBranchTarget(branchName, ym) {
  const monthKey = resolveTargetMonthKey(ym);
  const baseBt = (appState.branchTargets && appState.branchTargets[branchName]) ? appState.branchTargets[branchName] : {};
  const monthBt = (appState.monthlyTargets && appState.monthlyTargets[monthKey] && appState.monthlyTargets[monthKey].branchTargets && appState.monthlyTargets[monthKey].branchTargets[branchName])
    ? appState.monthlyTargets[monthKey].branchTargets[branchName]
    : {};
  const pickVal = function(key, fallback) {
    if (monthBt[key] !== undefined && monthBt[key] !== null && monthBt[key] !== '') return monthBt[key];
    if (baseBt[key] !== undefined && baseBt[key] !== null && baseBt[key] !== '') return baseBt[key];
    return fallback;
  };
  return {
    targetRevenue: Number(pickVal('targetRevenue', 10000)) || 10000,
    prevRevenue: Math.max(0, Number(pickVal('prevRevenue', 0)) || 0),
    targetProfit: Number(pickVal('targetProfit', 2500)) || 2500,
    actualProfit: Math.max(0, Number(pickVal('actualProfit', 0)) || 0)
  };
}

function getDirectorTarget(branchName, ym) {
  const monthKey = resolveTargetMonthKey(ym);
  const baseDt = (appState.directorTargets && appState.directorTargets[branchName]) ? appState.directorTargets[branchName] : {};
  const monthDt = (appState.monthlyTargets && appState.monthlyTargets[monthKey] && appState.monthlyTargets[monthKey].directorTargets && appState.monthlyTargets[monthKey].directorTargets[branchName])
    ? appState.monthlyTargets[monthKey].directorTargets[branchName]
    : {};
  const pickVal = function(key, fallback) {
    if (monthDt[key] !== undefined && monthDt[key] !== null && monthDt[key] !== '') return monthDt[key];
    if (baseDt[key] !== undefined && baseDt[key] !== null && baseDt[key] !== '') return baseDt[key];
    return fallback;
  };
  return {
    targetRevenue: Number(pickVal('targetRevenue', 10000)) || 10000,
    targetAvgGrowth: Number(pickVal('targetAvgGrowth', 12)) || 12,
    targetRevisitRate: Number(pickVal('targetRevisitRate', 72)) || 72,
    retentionScore: Math.min(100, Math.max(0, Number(pickVal('retentionScore', 90)) || 90)),
    targetUnitPrice: Number(pickVal('targetUnitPrice', 100000)) || 100000,
    unitPriceRange: String(pickVal('unitPriceRange', '80,000원 ~ 150,000원')).trim()
  };
}

function getMemberTarget(memberId, ym) {
  const monthKey = resolveTargetMonthKey(ym);
  const def = getDefaultDesignerTargetForMonth(monthKey);
  const memberObj = memberId ? appState.members.find(function(m) { return m.id === memberId; }) : null;
  const dirFallback = (memberObj && memberObj.role === 'director' && memberObj.branch)
    ? getDirectorTarget(memberObj.branch, monthKey)
    : null;

  const baseCustom = (memberId && appState.memberTargets && appState.memberTargets[memberId]) ? appState.memberTargets[memberId] : {};
  const monthCustom = (memberId && appState.monthlyTargets && appState.monthlyTargets[monthKey] && appState.monthlyTargets[monthKey].memberTargets && appState.monthlyTargets[monthKey].memberTargets[memberId])
    ? appState.monthlyTargets[monthKey].memberTargets[memberId]
    : {};

  const pick = function(key, fallback) {
    if (monthCustom[key] !== undefined && monthCustom[key] !== null && monthCustom[key] !== '') return monthCustom[key];
    if (baseCustom[key] !== undefined && baseCustom[key] !== null && baseCustom[key] !== '') return baseCustom[key];
    if (dirFallback && (key === 'targetUnitPrice' || key === 'unitPriceRange') && dirFallback[key] !== undefined && dirFallback[key] !== '') {
      return dirFallback[key];
    }
    return fallback;
  };

  return {
    targetRevenue: Number(pick('targetRevenue', def.targetRevenue)) || 1800,
    targetRevisitRate: Number(pick('targetRevisitRate', def.targetRevisitRate)) || 72,
    targetNewCustomers: Number(pick('targetNewCustomers', def.targetNewCustomers)) || 40,
    presetUnitPrice: Math.max(0, Number(pick('presetUnitPrice', def.presetUnitPrice)) || 0),
    targetUnitPrice: Number(pick('targetUnitPrice', def.targetUnitPrice)) || 100000,
    unitPriceRange: String(pick('unitPriceRange', def.unitPriceRange || '')).trim()
  };
}

/* 단일 CRM 레코드의 실효 객단가 계산 (수동 입력값 > 지정 객단가 > 매출÷총고객 자동계산) */
function computeRecordEffectiveUnitPrice(rec, targetObj) {
  if (!rec) return 0;
  const savedUp = Math.max(0, Math.round(Number(rec.unitPrice) || 0));
  if (rec.isManualUnitPrice && savedUp > 0) {
    return savedUp;
  }
  const presetUp = targetObj ? Math.max(0, Math.round(Number(targetObj.presetUnitPrice) || 0)) : 0;
  if (presetUp > 0) {
    return presetUp;
  }
  const rev = Math.max(0, Number(rec.revenue) || 0);
  const nc = Math.max(0, Math.round(Number(rec.newCust) || 0));
  const rc = Math.max(0, Math.round(Number(rec.revisitCust) || 0));
  const tc = (rc + nc) > 0 ? (rc + nc) : Math.max(0, Math.round(Number(rec.totalCust) || 0));
  if (tc > 0 && rev > 0) {
    return Math.round((rev * 10000) / tc);
  }
  return savedUp;
}

function computeDesignerKpiFromMetrics(metrics, targetObj) {
  const revenue = Math.max(0, Number(metrics.revenue) || 0);
  const totalCust = Math.max(0, Number(metrics.totalCust) || 0);
  const newCust = Math.max(0, Number(metrics.newCust) || 0);
  const revisitCust = Math.max(0, Number(metrics.revisitCust) || 0);
  const unitPrice = Math.max(0, Number(metrics.unitPrice) || 0);

  const revisitRate = totalCust > 0 ? Math.min(100, (revisitCust / totalCust) * 100) : 0;

  const tRev = Math.max(1, Number(targetObj.targetRevenue) || 1800);
  const tRevRate = Math.max(1, Number(targetObj.targetRevisitRate) || 72);
  const tUnit = Math.max(1, Number(targetObj.targetUnitPrice) || 100000);
  const tNew = Math.max(1, Number(targetObj.targetNewCustomers) || 40);

  const scoreRev = Math.min(40, (revenue / tRev) * 40);
  const scoreRevRate = Math.min(30, (revisitRate / tRevRate) * 30);
  const scoreUnit = Math.min(20, (unitPrice / tUnit) * 20);
  const scoreNew = Math.min(10, (newCust / tNew) * 10);

  return {
    revisitRate: revisitRate,
    scoreRev: scoreRev,
    scoreRevRate: scoreRevRate,
    scoreUnit: scoreUnit,
    scoreNew: scoreNew,
    totalScore: scoreRev + scoreRevRate + scoreUnit + scoreNew
  };
}

/* 목표치 · 지정 객단가 · 목표 객단가 변경 시 기존 저장된 CRM 기록의 객단가 및 KPI 점수를 즉시 동기화 */
function syncCrmRecordsForTargetChanges(ymFilterSet, memberIdsFilterSet, presetUpdatedMemberIdsSet) {
  appState.crmRecords.forEach(function(r) {
    if (!r || !r.memberId) return;
    const recYm = (r.date && r.date.length >= 7) ? r.date.slice(0, 7) : resolveTargetMonthKey();
    if (ymFilterSet && ymFilterSet.size > 0 && !ymFilterSet.has(recYm)) return;
    if (memberIdsFilterSet && memberIdsFilterSet.size > 0 && !memberIdsFilterSet.has(r.memberId)) return;

    const target = getMemberTarget(r.memberId, recYm);
    if (presetUpdatedMemberIdsSet && (presetUpdatedMemberIdsSet.has(r.memberId) || presetUpdatedMemberIdsSet.has('*'))) {
      /* 관리자가 지정 객단가를 새로 지정하거나 해제(0)한 경우 새 지정 객단가 정책을 즉시 반영 */
      r.isManualUnitPrice = false;
    }

    const nc = Math.max(0, Math.round(Number(r.newCust) || 0));
    const rc = Math.max(0, Math.round(Number(r.revisitCust) || 0));
    const tc = (rc + nc) > 0 ? (rc + nc) : Math.max(0, Math.round(Number(r.totalCust) || 0));
    r.totalCust = tc;
    r.unitPrice = computeRecordEffectiveUnitPrice(r, target);

    const kpi = computeDesignerKpiFromMetrics({
      revenue: r.revenue,
      totalCust: tc,
      newCust: nc,
      revisitCust: rc,
      unitPrice: r.unitPrice
    }, target);

    r.revisitRate = Number(kpi.revisitRate.toFixed(1));
    r.kpiScore = Number(kpi.totalScore.toFixed(1));
  });
  invalidateKpiCache();
}

function getFilteredRecordsByPeriod(records) {
  if (!records.length) return [];
  const localParts = getLocalDateParts();
  const targetMonth = (selectedPeriodMonth && selectedPeriodMonth.indexOf('-') > 0) ? selectedPeriodMonth : localParts.ym;
  const targetYear = selectedPeriodYear || targetMonth.slice(0, 4) || localParts.year;

  if (currentPeriod === 'yearly') {
    return records.filter(function(r) { return r.date && r.date.indexOf(targetYear) === 0; });
  }
  return records.filter(function(r) { return r.date && r.date.indexOf(targetMonth) === 0; });
}

function aggregateMemberMetricsFromList(member, recList, explicitYm, overrideTarget) {
  const ymKey = resolveTargetMonthKey(explicitYm || (recList && recList[0] && recList[0].date ? recList[0].date.slice(0, 7) : selectedPeriodMonth));
  const target = overrideTarget || getMemberTarget(member.id, ymKey);
  let revenue = 0;
  let totalCust = 0;
  let newCust = 0;
  let revisitCust = 0;
  let weightedUnitSum = 0;
  let weightDenom = 0;

  recList.forEach(function(r) {
    const rev = Number(r.revenue) || 0;
    const nc = Math.max(0, Number(r.newCust) || 0);
    const rc = Math.max(0, Number(r.revisitCust) || 0);
    const tc = (rc + nc) > 0 ? (rc + nc) : Math.max(0, Number(r.totalCust) || 0);
    const recTarget = overrideTarget ? getMemberTarget(member.id, r.date ? r.date.slice(0, 7) : ymKey) : target;
    const up = computeRecordEffectiveUnitPrice(r, recTarget);
    const w = tc > 0 ? tc : 1;

    revenue += rev;
    totalCust += tc;
    newCust += nc;
    revisitCust += rc;
    weightedUnitSum += up * w;
    weightDenom += w;
  });

  const unitPrice = (recList.length > 0 && weightDenom > 0)
    ? Math.round(weightedUnitSum / weightDenom)
    : 0;

  const kpi = recList.length > 0
    ? computeDesignerKpiFromMetrics({
        revenue: revenue,
        totalCust: totalCust,
        newCust: newCust,
        revisitCust: revisitCust,
        unitPrice: unitPrice
      }, target)
    : {
        revisitRate: 0,
        scoreRev: 0,
        scoreRevRate: 0,
        scoreUnit: 0,
        scoreNew: 0,
        totalScore: 0
      };

  return Object.assign({
    member: member,
    target: target,
    recordCount: recList.length,
    revenue: revenue,
    totalCust: totalCust,
    newCust: newCust,
    revisitCust: revisitCust,
    unitPrice: unitPrice
  }, kpi);
}

function getMemberMonthlySeries(member, yearStr) {
  const y = String(yearStr || selectedPeriodYear || new Date().getFullYear());
  const cacheKey = 'mSeries:' + member.id + ':' + y;
  if (kpiMemoCache.has(cacheKey)) return kpiMemoCache.get(cacheKey);

  const months = [];
  for (let m = 1; m <= 12; m++) {
    const ym = y + '-' + String(m).padStart(2, '0');
    const monthTarget = getMemberTarget(member.id, ym);
    const monthRecs = appState.crmRecords.filter(function(r) {
      return r.memberId === member.id && r.date && r.date.indexOf(ym) === 0;
    });
    const stat = aggregateMemberMetricsFromList(member, monthRecs, ym, monthTarget);
    if (monthRecs.length === 0) {
      stat.unitPrice = 0;
      stat.totalScore = 0;
    }
    months.push({
      monthIndex: m,
      monthLabel: m + '월',
      ym: ym,
      hasData: monthRecs.length > 0,
      recordCount: monthRecs.length,
      revenue: Number(stat.revenue.toFixed(1)),
      totalCust: stat.totalCust,
      newCust: stat.newCust,
      revisitCust: stat.revisitCust,
      revisitRate: Number(stat.revisitRate.toFixed(1)),
      unitPrice: stat.unitPrice,
      scoreRev: Number(stat.scoreRev.toFixed(2)),
      scoreRevRate: Number(stat.scoreRevRate.toFixed(2)),
      scoreUnit: Number(stat.scoreUnit.toFixed(2)),
      scoreNew: Number(stat.scoreNew.toFixed(2)),
      kpiScore: Number(stat.totalScore.toFixed(1)),
      target: monthTarget
    });
  }
  kpiMemoCache.set(cacheKey, months);
  return months;
}

/* 월별 등록된 목표치에 따른 점수로 연간 통계를 산출하는 핵심 함수 */
function aggregateMemberMetricsForYear(member, yearStr) {
  const y = String(yearStr || selectedPeriodYear || new Date().getFullYear());
  const cacheKey = 'mYear:' + member.id + ':' + y;
  if (kpiMemoCache.has(cacheKey)) return kpiMemoCache.get(cacheKey);

  const monthlySeries = getMemberMonthlySeries(member, y);
  const activeMonths = monthlySeries.filter(function(d) { return d.hasData; });

  const sumTargetRevenue = monthlySeries.reduce(function(s, d) { return s + (Number(d.target.targetRevenue) || 0); }, 0);
  const sumTargetNewCust = monthlySeries.reduce(function(s, d) { return s + (Number(d.target.targetNewCustomers) || 0); }, 0);
  const avgTargetRevisitRate = monthlySeries.reduce(function(s, d) { return s + (Number(d.target.targetRevisitRate) || 0); }, 0) / 12;
  const avgTargetUnitPrice = Math.round(monthlySeries.reduce(function(s, d) { return s + (Number(d.target.targetUnitPrice) || 0); }, 0) / 12);
  const latestTarget = getMemberTarget(member.id, selectedPeriodMonth);

  const annualTarget = {
    targetRevenue: sumTargetRevenue,
    targetRevisitRate: Number(avgTargetRevisitRate.toFixed(1)),
    targetNewCustomers: sumTargetNewCust,
    presetUnitPrice: latestTarget.presetUnitPrice,
    targetUnitPrice: avgTargetUnitPrice,
    unitPriceRange: latestTarget.unitPriceRange
  };

  const yearRecs = appState.crmRecords.filter(function(r) {
    return r.memberId === member.id && r.date && r.date.indexOf(y) === 0;
  });
  const rawTotals = aggregateMemberMetricsFromList(member, yearRecs, y + '-12', annualTarget);

  let scoreRev = 0;
  let scoreRevRate = 0;
  let scoreUnit = 0;
  let scoreNew = 0;
  let totalScore = 0;

  if (activeMonths.length > 0) {
    scoreRev = activeMonths.reduce(function(s, d) { return s + d.scoreRev; }, 0) / activeMonths.length;
    scoreRevRate = activeMonths.reduce(function(s, d) { return s + d.scoreRevRate; }, 0) / activeMonths.length;
    scoreUnit = activeMonths.reduce(function(s, d) { return s + d.scoreUnit; }, 0) / activeMonths.length;
    scoreNew = activeMonths.reduce(function(s, d) { return s + d.scoreNew; }, 0) / activeMonths.length;
    totalScore = scoreRev + scoreRevRate + scoreUnit + scoreNew;
  }

  const res = {
    member: member,
    target: annualTarget,
    recordCount: yearRecs.length,
    activeMonthCount: activeMonths.length,
    monthlySeries: monthlySeries,
    revenue: rawTotals.revenue,
    totalCust: rawTotals.totalCust,
    newCust: rawTotals.newCust,
    revisitCust: rawTotals.revisitCust,
    unitPrice: rawTotals.unitPrice,
    revisitRate: rawTotals.revisitRate,
    scoreRev: scoreRev,
    scoreRevRate: scoreRevRate,
    scoreUnit: scoreUnit,
    scoreNew: scoreNew,
    totalScore: totalScore
  };
  kpiMemoCache.set(cacheKey, res);
  return res;
}

function aggregateMemberMetrics(member, explicitYm) {
  if (!explicitYm && currentPeriod === 'yearly') {
    const y = selectedPeriodYear || (selectedPeriodMonth ? selectedPeriodMonth.slice(0, 4) : String(new Date().getFullYear()));
    return aggregateMemberMetricsForYear(member, y);
  }
  const ymKey = resolveTargetMonthKey(explicitYm || selectedPeriodMonth);
  const cacheKey = 'mMonth:' + member.id + ':' + ymKey;
  if (kpiMemoCache.has(cacheKey)) return kpiMemoCache.get(cacheKey);

  const monthRecs = appState.crmRecords.filter(function(r) {
    return r.memberId === member.id && r.date && r.date.indexOf(ymKey) === 0;
  });
  const res = aggregateMemberMetricsFromList(member, monthRecs, ymKey);
  kpiMemoCache.set(cacheKey, res);
  return res;
}

function aggregateBranchMetricsForMonth(branchName, ymKey) {
  const monthKey = resolveTargetMonthKey(ymKey);
  const cacheKey = 'bMonth:' + branchName + ':' + monthKey;
  if (kpiMemoCache.has(cacheKey)) return kpiMemoCache.get(cacheKey);

  const branchMembers = appState.members.filter(function(m) {
    return !m.isSystemCeo && m.role !== 'ceo' && m.branch === branchName;
  });
  const director = branchMembers.find(function(m) { return m.role === 'director'; }) || null;
  const designers = branchMembers.filter(function(m) { return m.role === 'designer'; });

  const memberSummaries = branchMembers.map(function(m) { return aggregateMemberMetrics(m, monthKey); });
  const totalRevenue = memberSummaries.reduce(function(s, x) { return s + x.revenue; }, 0);
  const totalCust = memberSummaries.reduce(function(s, x) { return s + x.totalCust; }, 0);
  const totalRevisit = memberSummaries.reduce(function(s, x) { return s + x.revisitCust; }, 0);
  const hasData = memberSummaries.some(function(x) { return x.recordCount > 0; });
  const avgRevisitRate = totalCust > 0 ? (totalRevisit / totalCust) * 100 : 0;
  const activeMemberSummaries = memberSummaries.filter(function(x) { return x.unitPrice > 0; });
  const avgUnitPrice = activeMemberSummaries.length > 0
    ? Math.round(activeMemberSummaries.reduce(function(s, x) { return s + x.unitPrice; }, 0) / activeMemberSummaries.length)
    : 0;

  const bTarget = getBranchTarget(branchName, monthKey);
  const dTarget = getDirectorTarget(branchName, monthKey);

  const tBranchRev = Math.max(1, Number(dTarget.targetRevenue || bTarget.targetRevenue) || 10000);
  const scoreBranchRev = Math.min(35, (totalRevenue / tBranchRev) * 35);

  const prevPerDesigner = branchMembers.length > 0 ? (Number(bTarget.prevRevenue || 0) / branchMembers.length) : 0;
  const currPerDesigner = branchMembers.length > 0 ? (totalRevenue / branchMembers.length) : 0;
  const growthPct = (prevPerDesigner > 0 && totalRevenue > 0)
    ? ((currPerDesigner - prevPerDesigner) / prevPerDesigner) * 100
    : (totalRevenue > 0 ? Number(dTarget.targetAvgGrowth || 12) : 0);
  const tGrowth = Math.max(1, Number(dTarget.targetAvgGrowth) || 12);
  const scoreAvgGrowth = totalRevenue > 0 ? Math.min(30, Math.max(0, (growthPct / tGrowth) * 30)) : 0;

  const tRevRate = Math.max(1, Number(dTarget.targetRevisitRate) || 72);
  const scoreRevisit = Math.min(20, (avgRevisitRate / tRevRate) * 20);

  const retentionBase = (branchMembers.length > 0 && hasData) ? Number(dTarget.retentionScore || 90) : 0;
  const scoreRetention = Math.min(15, (retentionBase / 100) * 15);

  const directorKpiScore = hasData ? (scoreBranchRev + scoreAvgGrowth + scoreRevisit + scoreRetention) : 0;
  const actualProfit = Number(bTarget.actualProfit) > 0
    ? Number(bTarget.actualProfit)
    : Math.round(totalRevenue * 0.25);

  const res = {
    branchName: branchName,
    ym: monthKey,
    hasData: hasData,
    director: director,
    designers: designers,
    branchMembers: branchMembers,
    memberSummaries: memberSummaries,
    totalRevenue: totalRevenue,
    targetRevenue: Number(bTarget.targetRevenue) || 10000,
    prevRevenue: Number(bTarget.prevRevenue) || 0,
    actualProfit: actualProfit,
    targetProfit: Number(bTarget.targetProfit) || 2500,
    directorTarget: dTarget,
    avgRevisitRate: avgRevisitRate,
    avgUnitPrice: avgUnitPrice,
    growthPct: growthPct,
    scoreBranchRev: hasData ? scoreBranchRev : 0,
    scoreAvgGrowth: hasData ? scoreAvgGrowth : 0,
    scoreRevisit: hasData ? scoreRevisit : 0,
    scoreRetention: hasData ? scoreRetention : 0,
    directorKpiScore: directorKpiScore
  };
  kpiMemoCache.set(cacheKey, res);
  return res;
}

function aggregateBranchMetrics(branchName, explicitYm) {
  if (!explicitYm && currentPeriod === 'yearly') {
    const y = String(selectedPeriodYear || (selectedPeriodMonth ? selectedPeriodMonth.slice(0, 4) : new Date().getFullYear()));
    const cacheKey = 'bYear:' + branchName + ':' + y;
    if (kpiMemoCache.has(cacheKey)) return kpiMemoCache.get(cacheKey);

    const monthStats = [];
    for (let m = 1; m <= 12; m++) {
      const ym = y + '-' + String(m).padStart(2, '0');
      monthStats.push(aggregateBranchMetricsForMonth(branchName, ym));
    }
    const activeMonths = monthStats.filter(function(ms) { return ms.hasData; });
    const branchMembers = appState.members.filter(function(m) {
      return !m.isSystemCeo && m.role !== 'ceo' && m.branch === branchName;
    });
    const director = branchMembers.find(function(m) { return m.role === 'director'; }) || null;
    const designers = branchMembers.filter(function(m) { return m.role === 'designer'; });
    const memberSummaries = branchMembers.map(function(m) { return aggregateMemberMetricsForYear(m, y); });

    const totalRevenue = monthStats.reduce(function(s, x) { return s + x.totalRevenue; }, 0);
    const targetRevenue = monthStats.reduce(function(s, x) { return s + x.targetRevenue; }, 0);
    const prevRevenue = monthStats.reduce(function(s, x) { return s + x.prevRevenue; }, 0);
    const actualProfit = monthStats.reduce(function(s, x) { return s + x.actualProfit; }, 0);
    const targetProfit = monthStats.reduce(function(s, x) { return s + x.targetProfit; }, 0);

    const scoreBranchRev = activeMonths.length > 0
      ? activeMonths.reduce(function(s, x) { return s + x.scoreBranchRev; }, 0) / activeMonths.length
      : 0;
    const scoreAvgGrowth = activeMonths.length > 0
      ? activeMonths.reduce(function(s, x) { return s + x.scoreAvgGrowth; }, 0) / activeMonths.length
      : 0;
    const scoreRevisit = activeMonths.length > 0
      ? activeMonths.reduce(function(s, x) { return s + x.scoreRevisit; }, 0) / activeMonths.length
      : 0;
    const scoreRetention = activeMonths.length > 0
      ? activeMonths.reduce(function(s, x) { return s + x.scoreRetention; }, 0) / activeMonths.length
      : 0;
    const directorKpiScore = scoreBranchRev + scoreAvgGrowth + scoreRevisit + scoreRetention;

    const avgRevisitRate = activeMonths.length > 0
      ? activeMonths.reduce(function(s, x) { return s + x.avgRevisitRate; }, 0) / activeMonths.length
      : 0;
    const avgUnitPrice = activeMonths.length > 0
      ? Math.round(activeMonths.reduce(function(s, x) { return s + x.avgUnitPrice; }, 0) / activeMonths.length)
      : 0;
    const growthPct = activeMonths.length > 0
      ? activeMonths.reduce(function(s, x) { return s + x.growthPct; }, 0) / activeMonths.length
      : 0;

    const res = {
      branchName: branchName,
      director: director,
      designers: designers,
      branchMembers: branchMembers,
      memberSummaries: memberSummaries,
      monthlyBranchSeries: monthStats,
      activeMonthCount: activeMonths.length,
      totalRevenue: totalRevenue,
      targetRevenue: targetRevenue,
      prevRevenue: prevRevenue,
      actualProfit: actualProfit,
      targetProfit: targetProfit,
      directorTarget: getDirectorTarget(branchName, selectedPeriodMonth),
      avgRevisitRate: avgRevisitRate,
      avgUnitPrice: avgUnitPrice,
      growthPct: growthPct,
      scoreBranchRev: scoreBranchRev,
      scoreAvgGrowth: scoreAvgGrowth,
      scoreRevisit: scoreRevisit,
      scoreRetention: scoreRetention,
      directorKpiScore: directorKpiScore
    };
    kpiMemoCache.set(cacheKey, res);
    return res;
  }
  return aggregateBranchMetricsForMonth(branchName, explicitYm || selectedPeriodMonth);
}

function aggregateCeoMetricsForMonth(ymKey) {
  const monthKey = resolveTargetMonthKey(ymKey);
  const cacheKey = 'ceoMonth:' + monthKey;
  if (kpiMemoCache.has(cacheKey)) return kpiMemoCache.get(cacheKey);

  const branchStats = BRANCHES.map(function(b) { return aggregateBranchMetricsForMonth(b, monthKey); });
  const ceoMem = appState.members.find(function(m) { return m.id === CEO_MEMBER_ID || m.role === 'ceo'; });
  const ceoSelfStat = ceoMem ? aggregateMemberMetrics(ceoMem, monthKey) : { revenue: 0, recordCount: 0 };
  const totalRevenue = branchStats.reduce(function(s, b) { return s + b.totalRevenue; }, 0) + (ceoSelfStat.revenue || 0);
  const totalTargetRev = branchStats.reduce(function(s, b) { return s + b.targetRevenue; }, 0);
  const totalPrevRev = branchStats.reduce(function(s, b) { return s + b.prevRevenue; }, 0);
  const totalProfit = branchStats.reduce(function(s, b) { return s + b.actualProfit; }, 0);
  const totalTargetProfit = branchStats.reduce(function(s, b) { return s + b.targetProfit; }, 0);
  const hasData = totalRevenue > 0 || branchStats.some(function(b) { return b.hasData; }) || (ceoSelfStat.recordCount > 0);

  const revGrowthPct = (totalPrevRev > 0 && totalRevenue > 0)
    ? ((totalRevenue - totalPrevRev) / totalPrevRev) * 100
    : 0;
  const scoreRevGrowth = totalRevenue > 0
    ? Math.min(30, Math.max(0, (totalRevenue / Math.max(1, totalTargetRev)) * 30))
    : 0;
  const scoreProfit = (hasData && totalTargetProfit > 0)
    ? Math.min(30, (totalProfit / totalTargetProfit) * 30)
    : 0;
  const targetAchRate = totalTargetRev > 0 ? (totalRevenue / totalTargetRev) * 100 : 0;
  const scoreBranchAch = Math.min(20, (targetAchRate / 100) * 20);

  const allMemberSummaries = appState.members.map(function(m) { return aggregateMemberMetrics(m, monthKey); });
  const activeMembers = allMemberSummaries.filter(function(m) { return m.recordCount > 0; });
  const avgTalentScore = activeMembers.length > 0
    ? activeMembers.reduce(function(s, m) { return s + m.totalScore; }, 0) / activeMembers.length
    : 0;
  const scoreTalent = Math.min(20, (avgTalentScore / 100) * 20);

  const res = {
    ym: monthKey,
    hasData: hasData,
    branchStats: branchStats,
    totalRevenue: totalRevenue,
    totalTargetRev: totalTargetRev,
    revGrowthPct: revGrowthPct,
    totalProfit: totalProfit,
    totalTargetProfit: totalTargetProfit,
    targetAchRate: targetAchRate,
    avgTalentScore: avgTalentScore,
    scoreRevGrowth: scoreRevGrowth,
    scoreProfit: scoreProfit,
    scoreBranchAch: scoreBranchAch,
    scoreTalent: scoreTalent,
    totalKpiScore: hasData ? (scoreRevGrowth + scoreProfit + scoreBranchAch + scoreTalent) : 0
  };
  kpiMemoCache.set(cacheKey, res);
  return res;
}

function aggregateCeoMetrics() {
  if (currentPeriod === 'yearly') {
    const y = String(selectedPeriodYear || (selectedPeriodMonth ? selectedPeriodMonth.slice(0, 4) : new Date().getFullYear()));
    const cacheKey = 'ceoYear:' + y;
    if (kpiMemoCache.has(cacheKey)) return kpiMemoCache.get(cacheKey);

    const monthStats = [];
    for (let m = 1; m <= 12; m++) {
      const ym = y + '-' + String(m).padStart(2, '0');
      monthStats.push(aggregateCeoMetricsForMonth(ym));
    }
    const activeMonths = monthStats.filter(function(ms) { return ms.hasData; });
    const branchStats = BRANCHES.map(function(b) { return aggregateBranchMetrics(b); });

    const totalRevenue = monthStats.reduce(function(s, x) { return s + x.totalRevenue; }, 0);
    const totalTargetRev = monthStats.reduce(function(s, x) { return s + x.totalTargetRev; }, 0);
    const totalProfit = monthStats.reduce(function(s, x) { return s + x.totalProfit; }, 0);
    const totalTargetProfit = monthStats.reduce(function(s, x) { return s + x.totalTargetProfit; }, 0);
    const targetAchRate = totalTargetRev > 0 ? (totalRevenue / totalTargetRev) * 100 : 0;

    const scoreRevGrowth = activeMonths.length > 0
      ? activeMonths.reduce(function(s, x) { return s + x.scoreRevGrowth; }, 0) / activeMonths.length
      : 0;
    const scoreProfit = activeMonths.length > 0
      ? activeMonths.reduce(function(s, x) { return s + x.scoreProfit; }, 0) / activeMonths.length
      : 0;
    const scoreBranchAch = activeMonths.length > 0
      ? activeMonths.reduce(function(s, x) { return s + x.scoreBranchAch; }, 0) / activeMonths.length
      : 0;
    const scoreTalent = activeMonths.length > 0
      ? activeMonths.reduce(function(s, x) { return s + x.scoreTalent; }, 0) / activeMonths.length
      : 0;
    const avgTalentScore = activeMonths.length > 0
      ? activeMonths.reduce(function(s, x) { return s + x.avgTalentScore; }, 0) / activeMonths.length
      : 0;
    const revGrowthPct = activeMonths.length > 0
      ? activeMonths.reduce(function(s, x) { return s + x.revGrowthPct; }, 0) / activeMonths.length
      : 0;

    const res = {
      branchStats: branchStats,
      monthlyCeoSeries: monthStats,
      activeMonthCount: activeMonths.length,
      totalRevenue: totalRevenue,
      totalTargetRev: totalTargetRev,
      revGrowthPct: revGrowthPct,
      totalProfit: totalProfit,
      totalTargetProfit: totalTargetProfit,
      targetAchRate: targetAchRate,
      avgTalentScore: avgTalentScore,
      scoreRevGrowth: scoreRevGrowth,
      scoreProfit: scoreProfit,
      scoreBranchAch: scoreBranchAch,
      scoreTalent: scoreTalent,
      totalKpiScore: scoreRevGrowth + scoreProfit + scoreBranchAch + scoreTalent
    };
    kpiMemoCache.set(cacheKey, res);
    return res;
  }
  return aggregateCeoMetricsForMonth(selectedPeriodMonth);
}
