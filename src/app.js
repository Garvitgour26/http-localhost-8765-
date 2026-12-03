import { store } from './store.js';
import { firebaseSync } from './firebase.js';
import { computeAnalytics } from './analytics.js';
import { buildNotifications, requestDesktopNotifications } from './notifications.js';
import { icon } from './components/icons.js';
import { esc, formatSecondsHMS, showToast } from './utils.js';

import { renderDashboard } from './views/dashboard.js';
import { renderOnboarding } from './views/onboarding.js';
import { renderSyllabus } from './views/syllabus.js';
import { renderPlanner } from './views/planner.js';
import { renderRoutine, studyTimer, getTimerSeconds } from './views/routine.js';
import { renderProgress } from './views/progress.js';
import { renderRevisions } from './views/revisions.js';
import { renderUpdates, runDirectOfficialCheck, runAISearchCheck } from './views/updates.js';
import { renderAssistant } from './views/assistant.js';
import { renderSettings, downloadBackup } from './views/settings.js';

const ROUTES = [
  { id: 'dashboard', label: 'Dashboard', subtitle: 'Live Progress, Friends Group & Analytics', icon: 'dashboard', render: renderDashboard },
  { id: 'onboarding', label: 'Stream & Syllabus Setup', subtitle: 'Class, Stream, Subjects & Official Auto-Fetch', icon: 'sparkles', render: renderOnboarding },
  { id: 'syllabus', label: 'Syllabus Manager', subtitle: 'Official Verification & Chapter Tracking', icon: 'syllabus', render: renderSyllabus },
  { id: 'planner', label: '7 / 15 / 30-Day Plan', subtitle: 'AI File Upload, Auto-Distribute & Calendar', icon: 'planner', render: renderPlanner },
  { id: 'routine', label: 'Daily Routine', subtitle: 'Study Hours, Timer & Targets', icon: 'routine', render: renderRoutine },
  { id: 'progress', label: 'Book Progress', subtitle: 'Subject & Book Chapter Tracker', icon: 'progress', render: renderProgress },
  { id: 'revisions', label: 'Revisions & Tests', subtitle: 'R1–R4 Tracking & Practice Tests', icon: 'revisions', render: renderRevisions },
  { id: 'updates', label: 'RBSE & NCERT Updates', subtitle: 'Verified Official Announcements', icon: 'updates', render: renderUpdates },
  { id: 'assistant', label: 'AI Prompt & Assistant', subtitle: 'Custom AI Prompt Dashboard & Tutor', icon: 'assistant', render: renderAssistant },
  { id: 'settings', label: 'Profile & Settings', subtitle: 'Students, Subjects, Firebase & Backup', icon: 'settings', render: renderSettings },
];

let currentRoute = 'dashboard';

function navigate(routeId) {
  if (!ROUTES.some((r) => r.id === routeId)) routeId = 'dashboard';
  currentRoute = routeId;
  window.location.hash = routeId;
  closeMobileSidebar();
  renderApp();
}

function closeMobileSidebar() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-backdrop')?.classList.add('hidden');
}

function renderSidebar(state, a) {
  const profileEl = document.getElementById('sidebar-profile-card');
  const p = state.profile;
  const students = store.listStudents();

  profileEl.innerHTML = `
    <div class="between">
      <div class="sp-name">${esc(p.studentName || 'Class 12 Student')}</div>
      <span class="badge badge-green" style="font-size:10px;">${esc(p.stream || 'Arts')}</span>
    </div>
    <div class="sp-meta">Class ${esc(p.className)} · ${esc(p.board)}</div>
    <div class="sp-meta">${esc(p.medium)} Medium · ${esc(p.session)}</div>
    ${students.length > 1 ? `
      <select id="sidebar-student-switcher" class="select mt-1" style="padding:4px 8px;font-size:11.5px;">
        ${students.map((s) => `<option value="${esc(s.id)}" ${s.id === state.id ? 'selected' : ''}>${esc(s.profile.studentName || 'Student')} (${esc(s.profile.stream || 'Arts')})</option>`).join('')}
      </select>
    ` : ''}
  `;

  profileEl.querySelector('#sidebar-student-switcher')?.addEventListener('change', (e) => {
    store.switchStudent(e.target.value);
    showToast('Switched student account');
  });

  const navEl = document.getElementById('sidebar-nav');
  const unreadUpdates = (state.updates?.items || []).filter((u) => !u.read).length;

  navEl.innerHTML = ROUTES.map((r) => {
    let badge = '';
    if (r.id === 'syllabus' && a.totalChapters > 0) badge = `${a.overallCompletionPct}%`;
    if (r.id === 'planner' && a.todayPlanTargets.length > 0) badge = `${a.todayPlanTargets.filter((t) => !t.completed).length}`;
    if (r.id === 'updates' && unreadUpdates > 0) badge = `${unreadUpdates}`;

    return `
      <button class="nav-item ${currentRoute === r.id ? 'active' : ''}" data-route="${r.id}">
        <span class="nav-item-left">${icon(r.icon, 17)} <span>${esc(r.label)}</span></span>
        ${badge ? `<span class="nav-pill">${esc(badge)}</span>` : ''}
      </button>
    `;
  }).join('');

  navEl.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });
}

function renderNotifications(state) {
  const all = buildNotifications(state);
  const active = all.filter((n) => !n.dismissed);
  const badge = document.getElementById('notif-badge');
  const list = document.getElementById('notif-list');

  if (active.length > 0) {
    badge.textContent = String(active.length);
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }

  if (active.length === 0) {
    list.innerHTML = '<div class="empty-mini">All caught up! No pending alerts right now.</div>';
    return;
  }

  list.innerHTML = active.map((n) => `
    <div class="notif-item" data-route="${esc(n.route)}">
      <div class="between">
        <span class="notif-item-title">${esc(n.title)}</span>
        <span class="badge ${n.priority === 'high' ? 'badge-red' : n.priority === 'medium' ? 'badge-amber' : 'badge-gray'}">${esc(n.priority)}</span>
      </div>
      <div class="notif-item-body">${esc(n.body)}</div>
    </div>
  `).join('');

  list.querySelectorAll('.notif-item').forEach((el) => {
    el.addEventListener('click', () => {
      document.getElementById('notif-popover').classList.add('hidden');
      navigate(el.dataset.route);
    });
  });
}

function renderApp() {
  const state = store.getState();
  const a = computeAnalytics(state);
  const routeObj = ROUTES.find((r) => r.id === currentRoute) || ROUTES[0];

  document.getElementById('page-title').textContent = routeObj.label;
  document.getElementById('page-subtitle').textContent = routeObj.subtitle;

  renderSidebar(state, a);
  renderNotifications(state);

  const main = document.getElementById('main-content');
  routeObj.render(main, { navigate });
}

function updateTimerDisplays() {
  const secs = getTimerSeconds();
  const formatted = formatSecondsHMS(secs);
  const miniPill = document.getElementById('mini-timer-pill');
  const miniDisp = document.getElementById('mini-timer-display');
  const routineDisp = document.getElementById('routine-timer-display');

  if (miniPill && miniDisp) {
    if (studyTimer.running || secs > 0) {
      miniPill.classList.remove('hidden');
      miniDisp.textContent = formatted;
    } else {
      miniPill.classList.add('hidden');
    }
  }
  if (routineDisp) {
    routineDisp.textContent = formatted;
  }
}

async function bootstrap() {
  const initialHash = window.location.hash.replace('#', '');
  if (ROUTES.some((r) => r.id === initialHash)) {
    currentRoute = initialHash;
  }

  await store.init();
  store.subscribe(() => renderApp());

  firebaseSync.setCallbacks({
    onStatusChange: ({ status, message }) => {
      const pill = document.getElementById('sync-status-pill');
      const txt = document.getElementById('sync-status-text');
      if (txt) txt.textContent = message;
      if (pill) {
        pill.className = `sync-pill ${status === 'error' ? 'error' : status === 'signed-out' ? 'warn' : ''}`;
      }
      if (status === 'synced') {
        const gCode = store.getState().profile?.groupCode;
        if (gCode) firebaseSync.subscribeGroup(gCode);
      }
    },
    onRemoteState: (remote) => {
      const localUpdated = new Date(store.getRootState().updatedAt || 0).getTime();
      const remoteUpdated = new Date(remote.updatedAt || 0).getTime();
      if (remoteUpdated > localUpdated) {
        store.replaceAll(remote, { syncCloud: false });
        showToast('Synced latest progress from Firebase cloud');
      }
    },
    onGroupUpdate: (groupCode, members) => {
      store.updateRoot((root) => {
        if (!root.studyGroups[groupCode]) {
          root.studyGroups[groupCode] = { code: groupCode, name: `Study Group ${groupCode}`, updatedAt: new Date().toISOString(), members: {} };
        }
        root.studyGroups[groupCode].members = { ...root.studyGroups[groupCode].members, ...members };
        root.studyGroups[groupCode].updatedAt = new Date().toISOString();
      }, { syncCloud: false });
    },
  });

  store.setCloudSyncHandler((rootState) => firebaseSync.pushToCloud(rootState));
  store.setGroupSyncHandler((groupCode, snap) => firebaseSync.publishGroupMemberProgress(groupCode, snap));

  const cfg = store.getState().settings?.firebaseConfig;
  if (cfg) {
    firebaseSync.init(cfg);
  }

  document.getElementById('open-sidebar-btn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebar-backdrop').classList.remove('hidden');
  });
  document.getElementById('close-sidebar-btn').addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileSidebar);

  document.getElementById('quick-backup-btn').addEventListener('click', downloadBackup);
  document.getElementById('mini-timer-pill').addEventListener('click', () => navigate('routine'));

  const notifBtn = document.getElementById('notif-toggle-btn');
  const notifPop = document.getElementById('notif-popover');
  notifBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    notifPop.classList.toggle('hidden');
  });
  document.addEventListener('click', (e) => {
    if (!notifPop.contains(e.target) && e.target !== notifBtn) {
      notifPop.classList.add('hidden');
    }
  });

  document.getElementById('mark-notifs-read-btn').addEventListener('click', () => {
    const activeIds = buildNotifications(store.getState()).map((n) => n.id);
    store.update((draft) => {
      draft.dismissedNotificationIds = [...new Set([...(draft.dismissedNotificationIds || []), ...activeIds])];
    });
  });

  document.getElementById('enable-browser-notif-btn').addEventListener('click', async () => {
    try {
      const ok = await requestDesktopNotifications();
      store.update((draft) => { draft.settings.browserNotifications = ok; });
      showToast(ok ? 'Desktop reminders enabled' : 'Desktop reminders blocked by browser');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  window.addEventListener('hashchange', () => {
    const next = window.location.hash.replace('#', '');
    if (ROUTES.some((r) => r.id === next) && next !== currentRoute) {
      currentRoute = next;
      renderApp();
    }
  });

  renderApp();
  setInterval(updateTimerDisplays, 1000);

  const st = store.getState();
  if (st.updates?.autoCheckEnabled && st.updates?.lastCheckedAt) {
    const elapsedHrs = (Date.now() - new Date(st.updates.lastCheckedAt).getTime()) / 3600000;
    if (elapsedHrs >= 24) {
      if (st.settings?.geminiApiKey?.trim()) {
        runAISearchCheck(st);
      } else {
        runDirectOfficialCheck(st);
      }
    }
  }
}

bootstrap();
