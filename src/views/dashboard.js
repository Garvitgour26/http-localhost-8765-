import { store } from '../store.js';
import { computeAnalytics } from '../analytics.js';
import { firebaseSync } from '../firebase.js';
import { renderDonutChart, renderPlannedVsActualChart, renderMonthlyHoursChart } from '../components/charts.js';
import { icon } from '../components/icons.js';
import { esc, statusBadgeClass, formatDateReadable, showToast } from '../utils.js';

export function renderDashboard(container, { navigate }) {
  const state = store.getState();
  const rootState = store.getRootState();
  const a = computeAnalytics(state);
  const isEmpty = a.totalChapters === 0 && a.planTargetsCount === 0 && a.monthlyHours === 0;
  const p = state.profile;
  const groupCode = (p.groupCode || '').trim().toUpperCase();
  const groupObj = groupCode ? rootState.studyGroups?.[groupCode] : null;
  const groupMembers = groupObj ? Object.values(groupObj.members || {}) : [];

  const examCountdown = (() => {
    if (!p.examStartDate) return null;
    const diff = Math.ceil((new Date(p.examStartDate) - new Date(a.today)) / 86400000);
    return diff >= 0 ? `${diff} days left` : 'Exams started';
  })();

  container.innerHTML = `
    <div class="stack-lg">
      ${isEmpty ? `
        <div class="card" style="background:linear-gradient(135deg,#f0fdf4,#ffffff);border-color:#bbf7d0;">
          <div class="between">
            <div>
              <span class="badge badge-green">RBSE Class ${esc(p.className)} · ${esc(p.stream || 'Arts')} · ${esc(p.medium)} Medium · ${esc(p.session)}</span>
              <h2 style="margin:10px 0 4px;font-size:20px;">Welcome to Your Study Command Center</h2>
              <p class="muted" style="font-size:13.5px;max-width:680px;">
                Your dashboard starts completely clean with zero sample progress. Use <strong>Stream & Auto-Fetch</strong> to verify official RBSE syllabi, enter chapters in <strong>Syllabus</strong>, or generate a <strong>7/15/30-Day Study Plan</strong>.
              </p>
            </div>
            <div class="row">
              <button class="btn btn-primary" data-nav="onboarding">${icon('sparkles', 16)} Stream & Auto-Fetch</button>
              <button class="btn btn-secondary" data-nav="syllabus">${icon('plus', 16)} Enter Syllabus</button>
              <button class="btn btn-ghost" data-nav="planner">${icon('upload', 16)} Study Plan</button>
            </div>
          </div>
        </div>
      ` : ''}

      <!-- Personalized Profile Summary Bar -->
      <div class="card" style="padding:14px 18px;">
        <div class="between">
          <div class="row" style="gap:14px;">
            <span class="badge badge-green">Stream: ${esc(p.stream || 'Arts')}</span>
            <span class="muted"><strong>Subjects (${state.subjects.length}):</strong> ${esc(state.subjects.map((s) => s.name).join(', '))}</span>
            <span class="muted"><strong>Books:</strong> ${a.totalBooksCount}</span>
          </div>
          <span class="muted">Actual Progress Updated: ${new Date(a.lastUpdatedAt).toLocaleString('en-IN')}</span>
        </div>
      </div>

      <!-- KPI Summary (6 Live Metrics) -->
      <div class="grid-kpi">
        <div class="kpi-card kpi-accent">
          <div class="kpi-label">Overall Syllabus Completion</div>
          <div class="kpi-value">${a.overallCompletionPct}%</div>
          <div class="kpi-hint">${a.completedChapters} done · ${a.remainingChapters} pending (${a.topicCompletionPct}% topics)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Daily Target Completion</div>
          <div class="kpi-value">${a.dailyTargetCompletionPct}%</div>
          <div class="kpi-hint">${a.combinedDailyDone} / ${a.combinedDailyTotal} targets today</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">30/15/7-Day Plan Progress</div>
          <div class="kpi-value">${a.planPct}%</div>
          <div class="kpi-hint">${a.planCompleted} done · ${a.planPending} pending targets</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Revision Completion (R1–R4)</div>
          <div class="kpi-value">${a.revisionCompletionPct}%</div>
          <div class="kpi-hint">${a.revisedChaptersCount} chapters revised</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Study Hours (Today / Week)</div>
          <div class="kpi-value">${a.todayActualHours}h <span style="font-size:15px;font-weight:600;color:var(--text-muted)">/ ${a.todayPlannedHours}h</span></div>
          <div class="kpi-hint">${a.weeklyHours}h this wk (prev: ${a.prevWeekHours}h)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Study Streak & Goal</div>
          <div class="kpi-value">${a.streak}d <span style="font-size:14px;color:var(--green-700)">${icon('flame', 18)}</span></div>
          <div class="kpi-hint">${examCountdown || `Goal ${p.targetPercentage || 85}%+`}</div>
        </div>
      </div>

      <!-- Charts Row -->
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Subject-wise & Book-wise Progress</h3>
              <p class="card-sub">Calculated strictly from chapters explicitly marked Completed</p>
            </div>
            <button class="btn btn-ghost btn-sm" data-nav="progress">Book Tracker</button>
          </div>
          <div class="stack-md">
            ${a.subjectStats.map((s) => `
              <div>
                <div class="between" style="margin-bottom:5px;">
                  <span style="font-weight:600;font-size:13px;">${esc(s.subject.name)} <span class="muted">(${s.books.length} book${s.books.length === 1 ? '' : 's'})</span></span>
                  <span class="muted">${s.completed}/${s.total} chapters (${s.pct}%)</span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${s.pct}%;background:${esc(s.subject.color || '#16a34a')}"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Preparation Snapshot</h3>
              <p class="card-sub">Syllabus, Plans, Revisions (R1–R4) & Tests</p>
            </div>
            <button class="btn btn-ghost btn-sm" data-nav="revisions">Revisions & Tests</button>
          </div>
          <div class="row" style="justify-content:space-around;padding:6px 0;">
            ${renderDonutChart(a.overallCompletionPct, 'Syllabus', `${a.completedChapters}/${a.totalChapters} Chapters`)}
            ${renderDonutChart(a.planPct, 'Study Plan', `${a.planCompleted}/${a.planTargetsCount} Targets`)}
            <div class="stack-sm" style="min-width:160px;">
              <div class="between"><span class="muted">R1 Done</span><strong>${a.revCounts.r1}</strong></div>
              <div class="between"><span class="muted">R2 Done</span><strong>${a.revCounts.r2}</strong></div>
              <div class="between"><span class="muted">R3 Done</span><strong>${a.revCounts.r3}</strong></div>
              <div class="between"><span class="muted">R4 Done</span><strong>${a.revCounts.r4}</strong></div>
              <div class="between"><span class="muted">Avg Test Score</span><strong>${a.avgTestScore !== null ? `${a.avgTestScore}%` : '—'}</strong></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Friends Group Live Progress Comparison -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Friends Group Live Progress Comparison</h3>
            <p class="card-sub">
              ${groupCode
                ? `Group Code: <strong>${esc(groupCode)}</strong> · Live auto-calculated progress (${groupMembers.length} member${groupMembers.length === 1 ? '' : 's'})`
                : 'Create or join a Study Group Code to compare real-time syllabus progress with friends.'}
            </p>
          </div>
          <form id="dash-group-form" class="row" style="gap:6px;">
            <input id="dash-group-input" class="input" style="width:170px;padding:6px 10px;" placeholder="Group Code (e.g. RBSE27)" value="${esc(groupCode)}" />
            <button type="submit" class="btn btn-secondary btn-sm">${groupCode ? 'Update / Sync' : 'Join / Create Group'}</button>
            <button type="button" class="btn btn-ghost btn-sm" data-nav="onboarding">+ Add Friend Profile</button>
          </form>
        </div>

        ${renderFriendsGroupTable(groupCode, groupMembers, state.subjects)}
      </div>

      <!-- Study Hours Graphs -->
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Weekly Planned vs Actual Study Hours</h3>
              <p class="card-sub">Last 7 days comparison (${a.weeklyHours}h vs ${a.prevWeekHours}h prev week)</p>
            </div>
            <button class="btn btn-ghost btn-sm" data-nav="routine">Open Routine</button>
          </div>
          ${renderPlannedVsActualChart(a.weeklySeries)}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Monthly Study Performance</h3>
              <p class="card-sub">Daily actual hours over the last 30 days (${a.monthlyHours}h total)</p>
            </div>
          </div>
          ${renderMonthlyHoursChart(a.monthlySeries)}
        </div>
      </div>

      <!-- Today's Targets & Saved AI Insights -->
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Today's Study Targets (${formatDateReadable(a.today)})</h3>
              <p class="card-sub">From your active study plan</p>
            </div>
            <button class="btn btn-ghost btn-sm" data-nav="planner">Study Planner</button>
          </div>
          ${a.todayPlanTargets.length === 0 ? `
            <div class="empty-mini">
              No study plan targets scheduled for today.
              <div class="mt-1"><button class="btn btn-secondary btn-sm" data-nav="planner">Set Up Study Plan</button></div>
            </div>
          ` : `
            <div class="stack-sm">
              ${a.todayPlanTargets.map((t) => `
                <label class="between" style="padding:9px 12px;border:1px solid var(--border);border-radius:9px;cursor:pointer;background:${t.completed ? 'var(--green-50)' : '#fff'}">
                  <span class="row">
                    <input type="checkbox" class="dash-toggle-target" data-plan-id="${esc(a.activePlan.id)}" data-target-id="${esc(t.id)}" ${t.completed ? 'checked' : ''} />
                    <span>
                      <strong style="${t.completed ? 'text-decoration:line-through;color:var(--text-muted)' : ''}">${esc(t.subjectName)}</strong>
                      <span style="color:var(--text-secondary)"> — ${esc(t.title)}</span>
                    </span>
                  </span>
                  <span class="badge ${t.completed ? 'badge-green' : 'badge-gray'}">${t.completed ? 'Done' : 'Pending'}</span>
                </label>
              `).join('')}
            </div>
          `}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Saved AI Insights & Weak Areas</h3>
              <p class="card-sub">AI estimates saved by you (distinct from actual progress)</p>
            </div>
            <button class="btn btn-ghost btn-sm" data-nav="assistant">${icon('sparkles', 14)} AI Prompt</button>
          </div>
          ${(state.savedAIResults || []).length > 0 ? `
            <div class="stack-sm">
              ${state.savedAIResults.slice(0, 3).map((sr) => `
                <div style="padding:10px 12px;border:1px solid var(--border);border-radius:9px;background:var(--bg-canvas);">
                  <div class="between">
                    <strong style="font-size:12.5px;">"${esc(sr.prompt.slice(0, 58))}${sr.prompt.length > 58 ? '…' : ''}"</strong>
                    <span class="badge badge-blue">AI Insight</span>
                  </div>
                  <div class="muted mt-1">${esc((sr.importantFindings?.[0] || sr.analysis || '').slice(0, 120))}…</div>
                </div>
              `).join('')}
            </div>
          ` : a.chaptersNeedingRevision.length > 0 ? `
            <div class="stack-sm">
              ${a.chaptersNeedingRevision.slice(0, 5).map((item) => {
                const subj = state.subjects.find((s) => s.id === item.chapter.subjectId);
                return `
                  <div class="between" style="padding:8px 12px;border:1px solid var(--border);border-radius:9px;">
                    <div>
                      <div style="font-weight:600;font-size:13px;">${esc(subj?.name || '')} · Ch ${esc(item.chapter.chapterNumber)}: ${esc(item.chapter.chapterName)}</div>
                      <div class="muted">${esc(item.reasons.join(' · '))}</div>
                    </div>
                    <span class="badge ${statusBadgeClass(item.chapter.status)}">${esc(item.chapter.status)}</span>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `<div class="empty-mini">Run a Custom AI Prompt and click "Save Result to Dashboard" to pin insights here.</div>`}
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });

  container.querySelector('#dash-group-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = container.querySelector('#dash-group-input').value.trim().toUpperCase();
    if (!code) return showToast('Enter a group code', 'error');
    store.joinStudyGroup(code);
    if (firebaseSync.user) firebaseSync.subscribeGroup(code);
    showToast(`Joined Study Group ${code}`);
  });

  container.querySelectorAll('.dash-toggle-target').forEach((cb) => {
    cb.addEventListener('change', () => {
      const { planId, targetId } = cb.dataset;
      store.update((draft) => {
        const plan = draft.studyPlans.find((p) => p.id === planId);
        const target = plan?.targets.find((t) => t.id === targetId);
        if (target) {
          target.completed = cb.checked;
          target.completedAt = cb.checked ? new Date().toISOString() : null;
        }
      });
    });
  });
}

function renderFriendsGroupTable(groupCode, members, subjects) {
  if (!groupCode) {
    return '<div class="empty-mini">Enter any Study Group Code (e.g. <code>RBSE2027</code>) above to start comparing real-time progress across friends.</div>';
  }
  if (!members.length) {
    return '<div class="empty-mini">Group created. Register friend profiles on this device or connect Firebase with the same Group Code to compare live progress!</div>';
  }

  // Collect union of subjects across group members (preserving active student's subjects first)
  const colNames = [...subjects.map((s) => s.name)];
  for (const m of members) {
    for (const sName of Object.keys(m.subjectPcts || {})) {
      if (!colNames.includes(sName)) colNames.push(sName);
    }
  }
  const displayCols = colNames.slice(0, 6);
  const sorted = [...members].sort((a, b) => (b.overallPct || 0) - (a.overallPct || 0));

  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Student</th>
            ${displayCols.map((c) => `<th>${esc(c)}</th>`).join('')}
            <th>Overall</th>
            <th>Updated</th>
          </tr>
        </thead>
        <tbody>
          ${sorted.map((m) => `
            <tr>
              <td>
                <strong>${esc(m.studentName || 'Student')}</strong>
                <div class="muted" style="font-size:11px;">Class ${esc(m.className || '12th')} · ${esc(m.stream || 'Arts')}</div>
              </td>
              ${displayCols.map((c) => {
                const pct = m.subjectPcts?.[c];
                return `<td>${pct !== undefined ? `<strong>${pct}%</strong>` : '<span class="muted">—</span>'}</td>`;
              }).join('')}
              <td><span class="badge badge-green">${m.overallPct ?? 0}%</span></td>
              <td class="muted" style="font-size:11px;">${m.updatedAt ? new Date(m.updatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}
