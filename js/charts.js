/* =========================================================================
   YUROSO HAIR SALON | High-DPI HTML5 Canvas Chart Engine (js/charts.js)
   ========================================================================= */

let chartResizeRafId = null;

function prepareCanvas(canvas) {
  if (!canvas) return null;
  const rect = canvas.parentElement ? canvas.parentElement.getBoundingClientRect() : { width: 420, height: 260 };
  const width = Math.max(260, Math.floor(rect.width || 420));
  const height = Math.max(220, Math.floor(rect.height || 260));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { ctx: ctx, width: width, height: height };
}

function drawEmptyChartMessage(canvasId, message) {
  const canvas = document.getElementById(canvasId);
  const prep = prepareCanvas(canvas);
  if (!prep) return;
  const ctx = prep.ctx;
  ctx.fillStyle = '#FAF7F2';
  ctx.fillRect(10, 10, prep.width - 20, prep.height - 20);
  ctx.strokeStyle = '#E5DCCB';
  ctx.strokeRect(10, 10, prep.width - 20, prep.height - 20);
  ctx.fillStyle = '#75645B';
  ctx.font = '500 13px "Noto Sans KR", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(message, prep.width / 2, prep.height / 2);
}

/* 월간 성과 그래프 눈금 계산: 기본 0~40 (10단위: 0, 10, 20, 30, 40) 고정, 실적이 40 초과 시에만 깔끔한 단위로 자동 확장 */
function computeMonthlyAxisScale(maxDataVal) {
  const m = Math.max(0, Number(maxDataVal) || 0);
  if (m <= 40) {
    return { axisMax: 40, step: 10, ticks: [0, 10, 20, 30, 40] };
  }
  if (m <= 100) {
    const top10 = Math.ceil(m / 10) * 10;
    const ticks10 = [];
    for (let v = 0; v <= top10; v += 10) {
      ticks10.push(v);
    }
    return { axisMax: top10, step: 10, ticks: ticks10 };
  }
  const rawStep = m / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  let niceMult = 10;
  if (norm <= 1) niceMult = 1;
  else if (norm <= 2) niceMult = 2;
  else if (norm <= 2.5) niceMult = 2.5;
  else if (norm <= 5) niceMult = 5;
  const step = niceMult * mag;
  const count = Math.max(4, Math.ceil(m / step));
  const axisMax = step * count;
  const ticks = [];
  for (let i = 0; i <= count; i++) {
    ticks.push(Math.round(step * i));
  }
  return { axisMax: axisMax, step: step, ticks: ticks };
}

function formatBarTopValue(v, suffix) {
  const num = Number(v) || 0;
  if (num <= 0) return '0';
  if (suffix === '만') {
    return formatManwonChartCompact(num, true);
  }
  const disp = num >= 1000
    ? formatNumber(Math.round(num))
    : (Number.isInteger(num) ? String(num) : num.toFixed(1));
  return disp + (suffix || '');
}

function formatChartAxisTick(val, isManwon, axisMax) {
  const num = Number(val) || 0;
  if (num === 0) return '0';
  if (!isManwon) return formatNumber(Math.round(num));
  return formatManwonChartCompact(num, axisMax >= 10000);
}

function drawBarValueLabel(ctx, text, x, y, isZero) {
  ctx.save();
  ctx.font = (isZero ? '600 10px' : '700 11.5px') + ' "Inter", "Noto Sans KR", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.lineWidth = isZero ? 3 : 4;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = isZero ? '#8C7B70' : '#1E1714';
  ctx.fillText(text, x, y);
  ctx.restore();
}

/* 월별 / 연별 단위 전용 막대 + 추세선 + 목표 기준선 복합 차트 */
function drawMonthlyComboChart(canvasId, labels, values, barLabel, barColor, targetVal, targetLabel, suffix) {
  const unitSuffix = suffix || '';
  const isManwon = unitSuffix === '만';
  const canvas = document.getElementById(canvasId);
  const prep = prepareCanvas(canvas);
  if (!prep) return;
  const ctx = prep.ctx;
  const width = prep.width;
  const height = prep.height;

  const padTop = 52;
  const padBottom = 42;
  const padLeft = isManwon ? 62 : 58;
  const padRight = 20;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const targetValue = Number(targetVal) || 0;
  let maxData = 0;
  values.forEach(function(v) {
    const nv = Math.max(0, Number(v) || 0);
    if (nv > maxData) maxData = nv;
  });

  /* 실적이 있을 때는 목표 기준선도 눈금 범위 안에 함께 보이도록 스케일 산출 */
  const scaleRef = maxData > 0 ? Math.max(maxData, targetValue) : 0;
  const scale = computeMonthlyAxisScale(scaleRef);
  const maxVal = scale.axisMax;

  /* 상단 범례 */
  ctx.font = '600 11.5px "Noto Sans KR", sans-serif';
  ctx.fillStyle = barColor;
  ctx.fillRect(padLeft, 9, 12, 12);
  ctx.fillStyle = '#2C221E';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(barLabel, padLeft + 17, 19);

  const leg2X = padLeft + ctx.measureText(barLabel).width + 38;
  ctx.strokeStyle = '#6B7F6E';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(leg2X, 15);
  ctx.lineTo(leg2X + 18, 15);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#526455';
  ctx.fillText(targetLabel, leg2X + 23, 19);

  /* 눈금선 */
  ctx.font = '500 11px "Inter", "Noto Sans KR", sans-serif';
  scale.ticks.forEach(function(tickVal) {
    const ratio = maxVal > 0 ? (tickVal / maxVal) : 0;
    const y = padTop + plotH - ratio * plotH;
    ctx.strokeStyle = tickVal === 0 ? '#D6C8B4' : '#ECE5D8';
    ctx.lineWidth = tickVal === 0 ? 1.3 : 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(width - padRight, y);
    ctx.stroke();

    ctx.fillStyle = '#6E5D53';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatChartAxisTick(tickVal, isManwon, maxVal), padLeft - 8, y);
  });

  /* 좌측 세로 기준선 */
  ctx.strokeStyle = '#E2D7C5';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padLeft, padTop);
  ctx.lineTo(padLeft, padTop + plotH);
  ctx.stroke();

  /* 목표 기준선 (점선) */
  if (targetValue > 0 && targetValue <= maxVal) {
    const ty = padTop + plotH - (targetValue / maxVal) * plotH;
    ctx.strokeStyle = '#6B7F6E';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(padLeft, ty);
    ctx.lineTo(width - padRight, ty);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /* 막대 렌더링 */
  const groupW = plotW / labels.length;
  const barW = Math.min(38, Math.max(6, groupW * (labels.length > 15 ? 0.62 : 0.54)));
  const labelStep = (labels.length > 15 && width < 680) ? (width < 460 ? 5 : 2) : 1;
  const pts = [];
  const barMeta = [];

  labels.forEach(function(lbl, idx) {
    const v = Math.max(0, Number(values[idx]) || 0);
    const clampedV = Math.min(maxVal, v);
    const barH = v > 0 ? Math.max(4, (clampedV / maxVal) * plotH) : 2;
    const centerX = padLeft + idx * groupW + groupW / 2;
    const x = centerX - barW / 2;
    const y = padTop + plotH - barH;

    ctx.fillStyle = v > 0 ? barColor : '#EFE9DD';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, barW, barH, [5, 5, 0, 0]);
    } else {
      ctx.rect(x, y, barW, barH);
    }
    ctx.fill();

    barMeta.push({ centerX: centerX, y: y, v: v });
    if (v > 0) {
      pts.push({ x: centerX, y: y, v: v });
    }

    if (idx % labelStep === 0 || idx === labels.length - 1) {
      ctx.fillStyle = '#2C221E';
      ctx.font = (labels.length > 15 ? '500 10.5px' : '500 11.5px') + ' "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(lbl, centerX, padTop + plotH + 22);
    }
  });

  /* 실적이 있는 지점 간 연결선 */
  if (pts.length >= 2) {
    ctx.strokeStyle = '#2C221E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach(function(p, i) {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();

    pts.forEach(function(p) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2C221E';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }

  /* 막대 그래프 위 수치 표시 */
  barMeta.forEach(function(bm) {
    if (bm.v > 0) {
      const txt = formatBarTopValue(bm.v, unitSuffix);
      const labelY = Math.max(26, bm.y - (pts.length >= 2 ? 7 : 4));
      drawBarValueLabel(ctx, txt, bm.centerX, labelY, false);
    } else if (labels.length <= 12 || groupW >= 20) {
      drawBarValueLabel(ctx, '0', bm.centerX, bm.y - 3, true);
    }
  });
}

function drawGroupedBarChart(canvasId, labels, datasets, unitSuffix) {
  const suffix = unitSuffix || '';
  const isManwon = suffix === '만';
  const canvas = document.getElementById(canvasId);
  const prep = prepareCanvas(canvas);
  if (!prep) return;
  const ctx = prep.ctx;
  const width = prep.width;
  const height = prep.height;

  if (!labels.length || !datasets.length) {
    drawEmptyChartMessage(canvasId, '표시할 데이터가 없습니다. 회원가입 및 CRM 입력 후 자동 생성됩니다.');
    return;
  }

  const isIndivMonthly = canvasId === 'indivMonthlyCanvas';
  const padTop = isIndivMonthly ? 50 : 38;
  const padBottom = 42;
  const padLeft = isManwon ? 62 : 56;
  const padRight = 18;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  let maxData = 0;
  datasets.forEach(function(ds) {
    ds.values.forEach(function(v) {
      const nv = Math.max(0, Number(v) || 0);
      if (nv > maxData) maxData = nv;
    });
  });

  let maxVal = 40;
  let tickValues = [0, 10, 20, 30, 40];
  if (isIndivMonthly) {
    const scale = computeMonthlyAxisScale(maxData);
    maxVal = scale.axisMax;
    tickValues = scale.ticks;
  } else {
    maxVal = maxData > 0 ? maxData * 1.18 : 100;
    tickValues = [0, 0.25, 0.5, 0.75, 1].map(function(r) { return Math.round(maxVal * r); });
  }

  ctx.font = '600 11.5px "Noto Sans KR", sans-serif';
  ctx.textBaseline = 'alphabetic';
  let legendX = padLeft;
  datasets.forEach(function(ds) {
    ctx.fillStyle = ds.color;
    ctx.fillRect(legendX, 8, 12, 12);
    ctx.fillStyle = '#2C221E';
    ctx.textAlign = 'left';
    ctx.fillText(ds.label, legendX + 16, 18);
    legendX += ctx.measureText(ds.label).width + 30;
  });

  ctx.font = '500 11px "Inter", "Noto Sans KR", sans-serif';
  tickValues.forEach(function(val, i) {
    const ratio = maxVal > 0 ? (val / maxVal) : (i / Math.max(1, tickValues.length - 1));
    const y = padTop + plotH - ratio * plotH;
    ctx.strokeStyle = val === 0 ? '#D6C8B4' : '#ECE5D8';
    ctx.lineWidth = val === 0 ? 1.3 : 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(width - padRight, y);
    ctx.stroke();

    ctx.fillStyle = '#6E5D53';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatChartAxisTick(val, isManwon, maxVal), padLeft - 8, y);
  });

  const groupW = plotW / labels.length;
  const barCount = datasets.length;
  const barW = Math.min(34, Math.max(4, (groupW * 0.68) / barCount));
  const gapPx = labels.length > 15 ? 1 : 3;
  const totalBarsW = barW * barCount + (barCount - 1) * gapPx;
  const labelStep = (labels.length > 15 && width < 680) ? (width < 460 ? 5 : 2) : 1;
  const pendingLabels = [];

  labels.forEach(function(lbl, idx) {
    const startX = padLeft + idx * groupW + (groupW - totalBarsW) / 2;
    datasets.forEach(function(ds, dIdx) {
      const v = Math.max(0, Number(ds.values[idx]) || 0);
      const clampedV = Math.min(maxVal, v);
      const barH = v > 0 ? Math.max(4, (clampedV / maxVal) * plotH) : 2;
      const x = startX + dIdx * (barW + gapPx);
      const y = padTop + plotH - barH;

      ctx.fillStyle = ds.color;
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, y, barW, barH, [4, 4, 0, 0]);
      } else {
        ctx.rect(x, y, barW, barH);
      }
      ctx.fill();

      if (v > 0) {
        const showUnit = (labels.length <= 8 || isManwon) ? suffix : '';
        pendingLabels.push({
          txt: formatBarTopValue(v, showUnit),
          cx: x + barW / 2,
          y: Math.max(26, y - 3),
          isZero: false
        });
      } else if (isIndivMonthly && labels.length <= 12 && barW >= 14) {
        pendingLabels.push({
          txt: '0',
          cx: x + barW / 2,
          y: y - 2,
          isZero: true
        });
      }
    });

    if (idx % labelStep === 0 || idx === labels.length - 1) {
      ctx.fillStyle = '#2C221E';
      ctx.font = (labels.length > 15 ? '500 10.5px' : '500 11.5px') + ' "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const shortLbl = lbl.length > 9 ? (lbl.slice(0, 8) + '…') : lbl;
      ctx.fillText(shortLbl, padLeft + idx * groupW + groupW / 2, padTop + plotH + 22);
    }
  });

  pendingLabels.forEach(function(pl) {
    drawBarValueLabel(ctx, pl.txt, pl.cx, pl.y, pl.isZero);
  });
}

function drawLineTrendChart(canvasId, labels, seriesList, isManwon) {
  const canvas = document.getElementById(canvasId);
  const prep = prepareCanvas(canvas);
  if (!prep) return;
  const ctx = prep.ctx;
  const width = prep.width;
  const height = prep.height;

  if (!labels.length || !seriesList.length) {
    drawEmptyChartMessage(canvasId, 'CRM 데이터를 입력하면 기간별 추이 그래프가 표시됩니다.');
    return;
  }

  const padTop = 34;
  const padBottom = 38;
  const padLeft = isManwon ? 62 : 54;
  const padRight = 20;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  let maxVal = 0;
  seriesList.forEach(function(s) {
    s.values.forEach(function(v) { if (v > maxVal) maxVal = v; });
  });
  maxVal = maxVal > 0 ? maxVal * 1.2 : 100;

  ctx.font = '600 11.5px "Noto Sans KR", sans-serif';
  let legendX = padLeft;
  seriesList.forEach(function(s) {
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(legendX + 5, 14, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2C221E';
    ctx.textAlign = 'left';
    ctx.fillText(s.label, legendX + 14, 18);
    legendX += ctx.measureText(s.label).width + 28;
  });

  for (let i = 0; i <= 4; i++) {
    const ratio = i / 4;
    const y = padTop + plotH - ratio * plotH;
    ctx.strokeStyle = '#ECE5D8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(width - padRight, y);
    ctx.stroke();

    ctx.fillStyle = '#75645B';
    ctx.font = '400 11px "Inter", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatChartAxisTick(maxVal * ratio, Boolean(isManwon), maxVal), padLeft - 8, y + 4);
  }

  const getX = function(i) {
    return labels.length === 1 ? (padLeft + plotW / 2) : (padLeft + (i / (labels.length - 1)) * plotW);
  };

  labels.forEach(function(lbl, i) {
    ctx.fillStyle = '#2C221E';
    ctx.font = '500 11px "Inter", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lbl, getX(i), padTop + plotH + 22);
  });

  seriesList.forEach(function(s) {
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    s.values.forEach(function(v, i) {
      const x = getX(i);
      const y = padTop + plotH - (Math.max(0, v) / maxVal) * plotH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    s.values.forEach(function(v, i) {
      const x = getX(i);
      const y = padTop + plotH - (Math.max(0, v) / maxVal) * plotH;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    });
  });
}

function getBucketKey(dateStr) {
  if (!dateStr) return '기타';
  if (currentPeriod === 'monthly') return dateStr.slice(0, 7);
  return dateStr.slice(0, 4);
}

function computeBucketMetric(recs, metric, targetObj) {
  if (!recs.length) return 0;
  let rev = 0;
  let tc = 0;
  let nc = 0;
  let rc = 0;
  let weightedUnitSum = 0;
  let weightDenom = 0;

  recs.forEach(function(r) {
    const rRev = Number(r.revenue) || 0;
    const rNc = Math.max(0, Number(r.newCust) || 0);
    const rRc = Math.max(0, Number(r.revisitCust) || 0);
    const rTc = (rRc + rNc) > 0 ? (rRc + rNc) : Math.max(0, Number(r.totalCust) || 0);
    const recYm = (r.date && r.date.length >= 7) ? r.date.slice(0, 7) : selectedPeriodMonth;
    const memberTarget = r.memberId ? getMemberTarget(r.memberId, recYm) : (targetObj || appState.defaultDesignerTarget);
    const rUp = computeRecordEffectiveUnitPrice(r, memberTarget);
    const w = rTc > 0 ? rTc : 1;

    rev += rRev;
    tc += rTc;
    nc += rNc;
    rc += rRc;
    weightedUnitSum += rUp * w;
    weightDenom += w;
  });

  const up = weightDenom > 0 ? Math.round(weightedUnitSum / weightDenom) : 0;
  if (metric === 'revenue') return Number(rev.toFixed(1));
  if (metric === 'revisitRate') return tc > 0 ? Number(((rc / tc) * 100).toFixed(1)) : 0;
  if (metric === 'unitPrice') return up;

  const kpi = computeDesignerKpiFromMetrics(
    { revenue: rev, totalCust: tc, newCust: nc, revisitCust: rc, unitPrice: up },
    targetObj || appState.defaultDesignerTarget
  );
  return Number(kpi.totalScore.toFixed(1));
}

function getMonthlyBucketKeysForYear(yearStr) {
  const y = yearStr || (selectedPeriodMonth ? selectedPeriodMonth.slice(0, 4) : String(new Date().getFullYear()));
  const list = [];
  for (let m = 1; m <= 12; m++) {
    list.push(y + '-' + String(m).padStart(2, '0'));
  }
  return list;
}

function setIndivGraphUnit(unit) {
  indivGraphUnit = unit === 'year' ? 'year' : 'month';
  const btnMonth = document.getElementById('indivUnitBtnMonth');
  const btnYear = document.getElementById('indivUnitBtnYear');
  if (btnMonth) btnMonth.classList.toggle('active', indivGraphUnit === 'month');
  if (btnYear) btnYear.classList.toggle('active', indivGraphUnit === 'year');

  document.getElementById('indivCalendarMonthWrap').classList.toggle('hidden', indivGraphUnit !== 'month');
  document.getElementById('indivYearSelect').classList.toggle('hidden', indivGraphUnit === 'month');

  const badgeLabels = {
    month: '월별 성과',
    year: '연별 성과 (1~12월)'
  };
  document.getElementById('indivUnitBadge').textContent = badgeLabels[indivGraphUnit] || '월별 성과';

  const targetPeriod = indivGraphUnit === 'year' ? 'yearly' : 'monthly';
  if (currentPeriod !== targetPeriod) {
    currentPeriod = targetPeriod;
    invalidateKpiCache();
    const pBtnMonthly = document.getElementById('periodBtnMonthly');
    const pBtnYearly = document.getElementById('periodBtnYearly');
    if (pBtnMonthly) pBtnMonthly.classList.toggle('active', currentPeriod === 'monthly');
    if (pBtnYearly) pBtnYearly.classList.toggle('active', currentPeriod === 'yearly');
    syncGlobalPeriodPickerUi();
    renderWorkspaceAll();
    return;
  }

  renderIndividualMonthlySection();
}

function shiftIndivCalendarMonth(delta) {
  const calInput = document.getElementById('indivCalendarMonthInput');
  if (!calInput) return;
  const curVal = calInput.value || selectedPeriodMonth || getLocalDateParts().ym;
  const parts = curVal.split('-');
  let y = parseInt(parts[0], 10) || new Date().getFullYear();
  let m = (parseInt(parts[1], 10) || (new Date().getMonth() + 1)) + delta;
  if (m < 1) {
    m = 12;
    y -= 1;
  } else if (m > 12) {
    m = 1;
    y += 1;
  }
  const nextYm = String(y) + '-' + String(m).padStart(2, '0');
  calInput.value = nextYm;
  selectedPeriodMonth = nextYm;
  selectedPeriodYear = String(y);
  invalidateKpiCache();
  const crmDateEl = document.getElementById('crmDateInput');
  if (crmDateEl && typeof isEditingCrmRecord === 'function' && !isEditingCrmRecord()) {
    crmDateEl.value = selectedPeriodMonth;
  }
  syncGlobalPeriodPickerUi();
  renderWorkspaceAll();
}

function onIndivCalendarMonthInputChange(val) {
  if (!val || val.indexOf('-') < 0) return;
  selectedPeriodMonth = val.slice(0, 7);
  selectedPeriodYear = val.slice(0, 4);
  invalidateKpiCache();
  const crmDateEl = document.getElementById('crmDateInput');
  if (crmDateEl && typeof isEditingCrmRecord === 'function' && !isEditingCrmRecord()) {
    crmDateEl.value = selectedPeriodMonth;
  }
  syncGlobalPeriodPickerUi();
  renderWorkspaceAll();
}

function populateIndividualMonthlySelectors() {
  const yearSel = document.getElementById('indivYearSelect');
  const calInput = document.getElementById('indivCalendarMonthInput');
  const memSel = document.getElementById('indivMemberSelect');
  if (!yearSel || !memSel) return;

  const localParts = getLocalDateParts();
  const curYear = Number(localParts.year);
  const defaultYm = localParts.ym;
  if (!selectedPeriodMonth) {
    selectedPeriodMonth = defaultYm;
  }
  if (calInput) {
    calInput.value = selectedPeriodMonth;
  }

  const yearsSet = new Set([String(curYear), String(curYear - 1)]);
  appState.crmRecords.forEach(function(r) {
    if (r.date && r.date.length >= 4) yearsSet.add(r.date.slice(0, 4));
  });
  const years = Array.from(yearsSet).sort().reverse();
  const prevYear = yearSel.value || selectedPeriodYear;
  yearSel.innerHTML = years.map(function(y) {
    return '<option value="' + y + '">' + y + '년</option>';
  }).join('');
  yearSel.value = years.indexOf(prevYear) >= 0 ? prevYear : String(curYear);

  let allowedMembers = [];
  if (activeView.role === 'ceo' || activeView.role === 'admin') {
    allowedMembers = appState.members.slice();
  } else if (activeView.role === 'director') {
    allowedMembers = appState.members.filter(function(m) { return !m.isSystemCeo && m.role !== 'ceo' && m.branch === activeView.branch; });
  } else {
    allowedMembers = appState.members.filter(function(m) { return m.id === activeView.memberId; });
  }

  const prevMem = memSel.value;
  if (allowedMembers.length === 0) {
    memSel.innerHTML = '<option value="">등록된 디자이너 없음</option>';
    memSel.disabled = true;
  } else {
    memSel.innerHTML = allowedMembers.map(function(m) {
      return '<option value="' + escapeHtml(m.id) + '">' + escapeHtml(formatMemberOptionText(m)) + '</option>';
    }).join('');
    if (activeView.role === 'designer') {
      memSel.value = activeView.memberId;
      memSel.disabled = true;
    } else {
      memSel.disabled = false;
      if (prevMem && allowedMembers.some(function(m) { return m.id === prevMem; })) {
        memSel.value = prevMem;
      } else {
        memSel.value = allowedMembers[0].id;
      }
    }
  }
}

function renderIndividualMonthlySection() {
  const section = document.getElementById('individualMonthlyChartSection');
  if (!section) return;

  const topAdmin = isTopAdminLogged();
  if (activeView.role === 'designer' && !appState.visibility.designerShowTrend && !topAdmin) {
    section.classList.add('hidden');
    return;
  }
  if (activeView.role === 'director' && !appState.visibility.directorShowCharts && !topAdmin) {
    section.classList.add('hidden');
    return;
  }
  section.classList.remove('hidden');

  const btnMonth = document.getElementById('indivUnitBtnMonth');
  const btnYear = document.getElementById('indivUnitBtnYear');
  if (btnMonth) btnMonth.classList.toggle('active', indivGraphUnit === 'month');
  if (btnYear) btnYear.classList.toggle('active', indivGraphUnit === 'year');

  document.getElementById('indivCalendarMonthWrap').classList.toggle('hidden', indivGraphUnit !== 'month');
  document.getElementById('indivYearSelect').classList.toggle('hidden', indivGraphUnit === 'month');

  const badgeLabels = {
    month: '월별 성과',
    year: '연별 성과 (1~12월)'
  };
  document.getElementById('indivUnitBadge').textContent = badgeLabels[indivGraphUnit] || '월별 성과';

  const calYm = (document.getElementById('indivCalendarMonthInput').value || selectedPeriodMonth || getLocalDateParts().ym).slice(0, 7);
  const yearStr = indivGraphUnit === 'month'
    ? calYm.slice(0, 4)
    : (document.getElementById('indivYearSelect').value || selectedPeriodYear || calYm.slice(0, 4));
  const memId = document.getElementById('indivMemberSelect').value;
  const metric = document.getElementById('indivMetricSelect').value || 'revenue';
  const stripEl = document.getElementById('indivMonthlyStrip');

  const member = appState.members.find(function(m) { return m.id === memId; }) || null;
  if (!member) {
    document.getElementById('indivMonthlyTitle').textContent = '📈 월간 · 연간 성과 그래프';
    drawEmptyChartMessage('indivMonthlyCanvas', '회원가입 및 CRM 월간 지표 입력 시 월별 · 연별 성과 그래프가 표시됩니다.');
    stripEl.className = 'month-strip';
    stripEl.innerHTML = MONTHS_KO.map(function(ml) {
      return '<div class="month-cell"><div style="font-size:11px; color:var(--espresso-muted);">' + ml + '</div><div style="font-size:12.5px; font-weight:700; margin-top:2px;">-</div></div>';
    }).join('');
    return;
  }

  const dispHeadingName = (member.role === 'ceo' || member.isSystemCeo)
    ? member.name
    : (member.name + ' ' + formatMemberRoleLabel(member));

  const monthlyData = getMemberMonthlySeries(member, yearStr);
  const sumAnnualTargetRev = monthlyData.reduce(function(s, d) { return s + (Number(d.target.targetRevenue) || 0); }, 0);
  const avgMonthlyTargetRev = Math.round(sumAnnualTargetRev / 12);
  const avgMonthlyTargetRate = Number((monthlyData.reduce(function(s, d) { return s + (Number(d.target.targetRevisitRate) || 0); }, 0) / 12).toFixed(1));
  const avgMonthlyTargetUnit = Math.round(monthlyData.reduce(function(s, d) { return s + (Number(d.target.targetUnitPrice) || 0); }, 0) / 12);

  const selectedMonthObj = monthlyData.find(function(d) { return d.ym === calYm; }) || monthlyData[0];
  const curMonthTarget = getMemberTarget(member.id, calYm);
  const monthLabelKo = formatSelectedMonthLabel(calYm);

  if (indivGraphUnit === 'month') {
    document.getElementById('indivMonthlyTitle').textContent =
      '📈 월별 성과 그래프 — ' + dispHeadingName + ' (' + monthLabelKo + ' 기준 · 1월~12월 월별 추이)';
  } else {
    document.getElementById('indivMonthlyTitle').textContent =
      '📈 연별 성과 그래프 — ' + dispHeadingName + ' (' + yearStr + '년 1월~12월 · 월별 목표치 기준 연간 통계)';
  }

  if (metric === 'customers') {
    drawGroupedBarChart(
      'indivMonthlyCanvas',
      MONTHS_KO,
      [
        { label: '총 고객수(재방문+신규)', color: '#2C221E', values: monthlyData.map(function(d) { return d.totalCust; }) },
        { label: '재방문 고객수(명)', color: '#6B7F6E', values: monthlyData.map(function(d) { return d.revisitCust; }) },
        { label: '신규 고객수(명)', color: '#B08968', values: monthlyData.map(function(d) { return d.newCust; }) }
      ],
      '명'
    );
  } else {
    let barLabel = '월별 매출';
    let targetVal = indivGraphUnit === 'month' ? curMonthTarget.targetRevenue : avgMonthlyTargetRev;
    let targetLabel = indivGraphUnit === 'month'
      ? (monthLabelKo + ' 목표 ' + formatManwon(curMonthTarget.targetRevenue, 0))
      : ('월평균 목표 ' + formatManwon(avgMonthlyTargetRev, 0) + ' (연 ' + formatManwon(sumAnnualTargetRev, 0) + ')');
    let suffix = '만';
    let barColor = '#B08968';
    let values = monthlyData.map(function(d) { return d.revenue; });

    if (metric === 'kpi') {
      barLabel = '월별 목표 대비 KPI 점수';
      targetVal = 90;
      targetLabel = '우수 기준 90점';
      suffix = '점';
      barColor = '#2C221E';
      values = monthlyData.map(function(d) { return d.kpiScore; });
    } else if (metric === 'revisitRate') {
      barLabel = '월별 재방문 비율(%)';
      targetVal = indivGraphUnit === 'month' ? curMonthTarget.targetRevisitRate : avgMonthlyTargetRate;
      targetLabel = indivGraphUnit === 'month'
        ? (monthLabelKo + ' 목표 ' + curMonthTarget.targetRevisitRate + '%')
        : ('연평균 목표 ' + avgMonthlyTargetRate + '%');
      suffix = '%';
      barColor = '#6B7F6E';
      values = monthlyData.map(function(d) { return d.revisitRate; });
    } else if (metric === 'unitPrice') {
      barLabel = '월별 객단가(원)';
      targetVal = indivGraphUnit === 'month' ? curMonthTarget.targetUnitPrice : avgMonthlyTargetUnit;
      targetLabel = indivGraphUnit === 'month'
        ? (monthLabelKo + ' 목표 ' + formatNumber(curMonthTarget.targetUnitPrice) + '원' + (curMonthTarget.unitPriceRange ? (' (' + curMonthTarget.unitPriceRange) + ')' : ''))
        : ('연평균 목표 ' + formatNumber(avgMonthlyTargetUnit) + '원');
      suffix = '';
      barColor = '#8E6A4B';
      values = monthlyData.map(function(d) { return d.unitPrice; });
    }

    drawMonthlyComboChart('indivMonthlyCanvas', MONTHS_KO, values, barLabel, barColor, targetVal, targetLabel, suffix);
  }

  const cellsHtml = monthlyData.map(function(d) {
    let valText = '-';
    if (d.hasData) {
      if (metric === 'revenue') valText = formatManwonChartCompact(d.revenue, true);
      else if (metric === 'kpi') valText = d.kpiScore.toFixed(1) + '점';
      else if (metric === 'revisitRate') valText = d.revisitRate.toFixed(1) + '%';
      else if (metric === 'unitPrice') valText = formatNumber(Math.round(d.unitPrice / 1000)) + '천원';
      else valText = d.totalCust + '명';
    }
    const isSelectedYm = d.ym === calYm;
    const cellClasses = 'month-cell' + (d.hasData ? ' has-data' : '') + (isSelectedYm ? ' active-month' : '');
    return '<div class="' + cellClasses + '" title="클릭하여 ' + d.monthLabel + ' 매출·KPI 점수 확인" onclick="onGlobalPeriodMonthChange(\'' + d.ym + '\')">' +
      '<div class="mc-month">' + (isSelectedYm ? ('● ' + d.monthLabel) : d.monthLabel) + '</div>' +
      '<div class="mc-val">' + valText + '</div>' +
      '<div class="mc-target">목표 ' + formatManwonChartCompact(d.target.targetRevenue, true) + '</div>' +
      '<div class="mc-score">' + (d.hasData ? (d.kpiScore.toFixed(1) + '점') : '0.0점') + '</div>' +
    '</div>';
  }).join('');

  if (indivGraphUnit === 'month') {
    const ms = selectedMonthObj;
    stripEl.className = '';
    stripEl.innerHTML =
      '<div class="cal-summary-bar">' +
        '<strong>📅 ' + monthLabelKo + ' 월간 성과 요약 (해당 월 목표치 기준)</strong>' +
        '<div style="display:flex; flex-wrap:wrap; gap:12px;">' +
          '<span>매출: <strong>' + formatManwon(ms.revenue, 1) + '</strong> / 월목표 ' + formatManwon(curMonthTarget.targetRevenue, 0) + '</span>' +
          '<span>총고객: <strong>' + formatNumber(ms.totalCust) + '명</strong> (재방문 ' + formatNumber(ms.revisitCust) + '명 + 신규 ' + formatNumber(ms.newCust) + '명 / 신규목표 ' + curMonthTarget.targetNewCustomers + '명)</span>' +
          '<span>재방문율: <strong>' + ms.revisitRate.toFixed(1) + '%</strong> / 목표 ' + curMonthTarget.targetRevisitRate + '%</span>' +
          '<span>객단가: <strong>' + formatNumber(ms.unitPrice) + '원</strong> / 목표 ' + formatNumber(curMonthTarget.targetUnitPrice) + '원' + (curMonthTarget.unitPriceRange ? (' (' + escapeHtml(curMonthTarget.unitPriceRange) + ')') : '') + '</span>' +
          '<span>월간 KPI 점수: <strong style="color:var(--champagne-dark);">' + ms.kpiScore.toFixed(1) + '점 / 100점</strong></span>' +
        '</div>' +
      '</div>' +
      '<div class="month-strip">' + cellsHtml + '</div>';
    return;
  }

  const yearRecs = appState.crmRecords.filter(function(r) {
    return r.memberId === member.id && r.date && r.date.indexOf(yearStr) === 0;
  });
  const yearTotalRev = monthlyData.reduce(function(s, d) { return s + d.revenue; }, 0);
  const yearTotalCust = monthlyData.reduce(function(s, d) { return s + d.totalCust; }, 0);
  const yearRevisitCust = monthlyData.reduce(function(s, d) { return s + d.revisitCust; }, 0);
  const yearNewCust = monthlyData.reduce(function(s, d) { return s + d.newCust; }, 0);
  const yearRevisitRate = yearTotalCust > 0 ? (yearRevisitCust / yearTotalCust) * 100 : 0;
  const activeMonths = monthlyData.filter(function(d) { return d.hasData; });
  const yearAvgKpi = activeMonths.length > 0
    ? activeMonths.reduce(function(s, d) { return s + d.kpiScore; }, 0) / activeMonths.length
    : 0;
  const yearAchRate = sumAnnualTargetRev > 0 ? (yearTotalRev / sumAnnualTargetRev) * 100 : 0;

  stripEl.className = '';
  stripEl.innerHTML =
    '<div class="cal-summary-bar">' +
      '<strong>🗓️ ' + yearStr + '년 월별 목표치 기준 연간 통계 (' + activeMonths.length + '개월 실적 / 총 ' + yearRecs.length + '건)</strong>' +
      '<div style="display:flex; flex-wrap:wrap; gap:12px;">' +
        '<span>연간 누적 매출: <strong>' + formatManwon(yearTotalRev, 1) + '</strong> / 12개월 목표합계 ' + formatManwon(sumAnnualTargetRev, 0) + ' (' + yearAchRate.toFixed(1) + '%)</span>' +
        '<span>연간 총 고객: <strong>' + formatNumber(yearTotalCust) + '명</strong> (재방문 ' + formatNumber(yearRevisitCust) + '명 + 신규 ' + formatNumber(yearNewCust) + '명 · 재방문율 ' + yearRevisitRate.toFixed(1) + '%)</span>' +
        '<span>월별 목표 기준 연간 KPI 점수: <strong style="color:var(--champagne-dark);">' + yearAvgKpi.toFixed(1) + '점 / 100점</strong></span>' +
      '</div>' +
    '</div>' +
    '<div class="month-strip">' + cellsHtml + '</div>';
}

function selectMemberMonthlyChart(memberId) {
  const memSel = document.getElementById('indivMemberSelect');
  if (memSel) {
    memSel.value = memberId;
    renderIndividualMonthlySection();
    const sec = document.getElementById('individualMonthlyChartSection');
    if (sec && sec.scrollIntoView) {
      sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}

/* 현재 활성화된 탭의 가시 차트만 렌더링하여 불필요한 중복 드로잉 방지 */
function renderAllCharts() {
  if (currentTab === 'dashboard') {
    renderIndividualMonthlySection();

    const viewRole = activeView.role;
    if (viewRole === 'designer') {
      return;
    }

    const chartsGrid = document.getElementById('dashboardChartsGrid');
    if (chartsGrid && chartsGrid.classList.contains('hidden')) {
      return;
    }

    const metric = document.getElementById('chartMetricSelect').value || 'revenue';
    const isRevMetric = metric === 'revenue';
    const activeYearStr = selectedPeriodYear || (selectedPeriodMonth ? selectedPeriodMonth.slice(0, 4) : String(new Date().getFullYear()));
    const monthKeys12 = getMonthlyBucketKeysForYear(activeYearStr);

    if (viewRole === 'ceo' || viewRole === 'admin') {
      const allBuckets = currentPeriod === 'monthly'
        ? monthKeys12
        : Array.from(new Set(appState.crmRecords.map(function(r) { return getBucketKey(r.date); }))).sort().slice(-6);
      const labels = currentPeriod === 'monthly'
        ? MONTHS_KO
        : (allBuckets.length ? allBuckets : ['현재 기간']);
      const colors = ['#2C221E', '#B08968', '#6B7F6E'];

      const series = BRANCHES.map(function(b, idx) {
        const bMemIds = new Set(appState.members.filter(function(m) { return m.branch === b; }).map(function(m) { return m.id; }));
        const vals = allBuckets.length
          ? allBuckets.map(function(bk) {
              const recs = appState.crmRecords.filter(function(r) { return bMemIds.has(r.memberId) && getBucketKey(r.date) === bk; });
              return computeBucketMetric(recs, metric, getDefaultDesignerTargetForMonth(bk.length >= 7 ? bk.slice(0, 7) : selectedPeriodMonth));
            })
          : [0];
        return { label: b, color: colors[idx], values: vals };
      });
      drawLineTrendChart('trendChartCanvas', labels, series, isRevMetric);

      if (appState.members.length > 0) {
        const mLabels = appState.members.map(function(m) { return m.name; });
        const mScores = appState.members.map(function(m) { return Number(aggregateMemberMetrics(m).totalScore.toFixed(1)); });
        drawGroupedBarChart('compareChartCanvas', mLabels, [
          { label: '개인 KPI 점수', color: '#B08968', values: mScores }
        ], '점');
      } else {
        const bStats = BRANCHES.map(function(b) { return aggregateBranchMetrics(b); });
        drawGroupedBarChart('compareChartCanvas', BRANCHES, [
          { label: '지점 KPI 점수', color: '#6B7F6E', values: bStats.map(function(x) { return Number(x.directorKpiScore.toFixed(1)); }) }
        ], '점');
      }

    } else if (viewRole === 'director') {
      const branchMembers = appState.members.filter(function(m) { return !m.isSystemCeo && m.role !== 'ceo' && m.branch === activeView.branch; });
      const bMemIds = new Set(branchMembers.map(function(m) { return m.id; }));
      const branchRecs = appState.crmRecords.filter(function(r) { return bMemIds.has(r.memberId); });
      const buckets = currentPeriod === 'monthly'
        ? monthKeys12
        : Array.from(new Set(branchRecs.map(function(r) { return getBucketKey(r.date); }))).sort().slice(-6);
      const labels = currentPeriod === 'monthly'
        ? MONTHS_KO
        : (buckets.length ? buckets : ['현재 기간']);

      drawLineTrendChart(
        'trendChartCanvas',
        labels,
        [{
          label: activeView.branch,
          color: '#2C221E',
          values: buckets.length
            ? buckets.map(function(bk) {
                const ym = bk.length >= 7 ? bk.slice(0, 7) : selectedPeriodMonth;
                return computeBucketMetric(branchRecs.filter(function(r) { return getBucketKey(r.date) === bk; }), metric, getDefaultDesignerTargetForMonth(ym));
              })
            : [0]
        }],
        isRevMetric
      );

      drawGroupedBarChart(
        'compareChartCanvas',
        branchMembers.map(function(m) { return m.name; }),
        [{
          label: 'KPI 점수',
          color: '#B08968',
          values: branchMembers.map(function(m) { return Number(aggregateMemberMetrics(m).totalScore.toFixed(1)); })
        }],
        '점'
      );
    }
    return;
  }

  if (currentTab === 'branches') {
    const bStats = BRANCHES.map(function(b) { return aggregateBranchMetrics(b); });
    drawGroupedBarChart('branchRevChartCanvas', BRANCHES, [
      { label: '목표 매출', color: '#E5DCCB', values: bStats.map(function(b) { return b.targetRevenue; }) },
      { label: '실적 매출', color: '#2C221E', values: bStats.map(function(b) { return Number(b.totalRevenue.toFixed(1)); }) }
    ], '만');
    drawGroupedBarChart('branchKpiChartCanvas', BRANCHES, [
      { label: '지점원장 KPI 점수', color: '#6B7F6E', values: bStats.map(function(b) { return Number(b.directorKpiScore.toFixed(1)); }) }
    ], '점');
  }
}

window.addEventListener('resize', function() {
  if (!loggedInSession) return;
  if (chartResizeRafId) cancelAnimationFrame(chartResizeRafId);
  chartResizeRafId = requestAnimationFrame(function() {
    chartResizeRafId = null;
    renderAllCharts();
  });
});
