import { store, uid } from '../store.js';
import { firebaseSync } from '../firebase.js';
import { openModal } from '../components/modal.js';
import { icon } from '../components/icons.js';
import { esc, showToast } from '../utils.js';

export function renderSettings(container, { navigate } = {}) {
  const state = store.getState();
  const allStudents = store.listStudents();
  const fbCfg = state.settings.firebaseConfig;

  container.innerHTML = `
    <div class="stack-lg">
      <!-- 0. Multi-Student Accounts & Stream Switcher -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title" style="font-size:17px;">Registered Student Accounts (Isolated Workspaces)</h2>
            <p class="card-sub">Each student has independent subjects, syllabus, 7/15/30-day plans, AI prompts, and progress.</p>
          </div>
          <button id="settings-new-student-btn" class="btn btn-primary btn-sm">${icon('plus', 15)} Register / Setup Student</button>
        </div>

        <div class="row" style="gap:10px;">
          ${allStudents.map((stu) => {
            const isActive = stu.id === state.id;
            return `
              <div style="padding:10px 14px;border:1.5px solid ${isActive ? 'var(--green-600)' : 'var(--border)'};border-radius:10px;background:${isActive ? 'var(--green-50)' : '#fff'};min-width:210px;">
                <div class="between">
                  <strong>${esc(stu.profile.studentName || 'Class 12 Student')}</strong>
                  <div class="row" style="gap:4px;">
                    ${isActive
                      ? '<span class="badge badge-green">Active</span>'
                      : `<button class="btn btn-ghost btn-sm switch-student-btn" data-id="${esc(stu.id)}">Switch</button>
                         <button class="btn btn-danger btn-sm del-student-btn" data-id="${esc(stu.id)}" title="Delete profile">${icon('trash', 12)}</button>`}
                  </div>
                </div>
                <div class="muted mt-1">Class ${esc(stu.profile.className)} · ${esc(stu.profile.stream || 'Arts')} · ${esc(stu.profile.medium)}</div>
                ${stu.profile.groupCode ? `<div class="muted" style="font-size:11px;">Group: ${esc(stu.profile.groupCode)}</div>` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- 1. Student Profile -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title" style="font-size:17px;">Student Profile & Academic Info</h2>
            <p class="card-sub">${esc(state.profile.board)} · Class ${esc(state.profile.className)} ${esc(state.profile.stream || 'Arts')} · ${esc(state.profile.medium)} Medium</p>
          </div>
          ${navigate ? `<button id="settings-run-wizard-btn" class="btn btn-secondary btn-sm">${icon('sparkles', 14)} Stream & Auto-Fetch Wizard</button>` : ''}
        </div>
        <form id="profile-form" class="form-grid">
          <div class="form-group">
            <label class="form-label">Student Name</label>
            <input name="studentName" class="input" placeholder="Enter your name" value="${esc(state.profile.studentName || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Class</label>
            <select name="className" class="select">
              <option value="12th" ${state.profile.className === '12th' ? 'selected' : ''}>12th</option>
              <option value="11th" ${state.profile.className === '11th' ? 'selected' : ''}>11th</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Board</label>
            <input name="board" class="input" value="${esc(state.profile.board || 'RBSE (Rajasthan Board)')}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Medium</label>
            <select name="medium" class="select">
              <option value="English" ${state.profile.medium === 'English' ? 'selected' : ''}>English</option>
              <option value="Hindi" ${state.profile.medium === 'Hindi' ? 'selected' : ''}>Hindi</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Stream</label>
            <select name="stream" class="select">
              ${['Arts', 'Science', 'Commerce'].map((st) => `<option value="${st}" ${(state.profile.stream || 'Arts') === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Academic Session</label>
            <input name="session" class="input" value="${esc(state.profile.session || '2026–2027')}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Friends Group Code (for live group comparison)</label>
            <input name="groupCode" class="input" placeholder="e.g. RBSE2027" value="${esc(state.profile.groupCode || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Board Exam Target (%)</label>
            <input name="targetPercentage" type="number" min="50" max="100" class="input" value="${Number(state.profile.targetPercentage || 85)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Default Daily Study Hours</label>
            <input name="defaultDailyHours" type="number" step="0.5" min="1" max="16" class="input" value="${Number(state.settings.defaultDailyHours || 6)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Board Exam Start Date (optional countdown)</label>
            <input name="examStartDate" type="date" class="input" value="${esc(state.profile.examStartDate || '')}" />
          </div>
          <div class="form-group full" style="align-items:flex-end;">
            <button type="submit" class="btn btn-primary">Save Profile</button>
          </div>
        </form>
      </div>

      <!-- 2. Subjects Management -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Subjects Management</h3>
            <p class="card-sub">Add, edit, or remove subjects anytime</p>
          </div>
          <button id="add-subject-btn" class="btn btn-primary btn-sm">${icon('plus', 15)} Add Subject</button>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Subject Name</th>
                <th>Daily Target</th>
                <th>Practical</th>
                <th>Color</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${state.subjects.map((s) => `
                <tr>
                  <td><strong>${esc(s.name)}</strong></td>
                  <td>${Number(s.dailyTargetHours || 1)} ${Number(s.dailyTargetHours || 1) === 1 ? 'hr' : 'hrs'}/day</td>
                  <td>${s.hasPractical ? '<span class="badge badge-green">Yes</span>' : '<span class="badge badge-gray">No</span>'}</td>
                  <td><span style="display:inline-block;width:18px;height:18px;border-radius:6px;background:${esc(s.color || '#16a34a')}"></span></td>
                  <td>
                    <div class="row" style="gap:6px;">
                      <button class="btn btn-ghost btn-sm edit-subj-btn" data-id="${esc(s.id)}">${icon('edit', 14)} Edit</button>
                      <button class="btn btn-danger btn-sm del-subj-btn" data-id="${esc(s.id)}">${icon('trash', 14)} Remove</button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- 3. Gemini AI & Google Search Grounding -->
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Gemini AI Integration</h3>
              <p class="card-sub">Powers Custom AI Prompt, Official Syllabus Search, Study Plan OCR & Tutor</p>
            </div>
          </div>
          <form id="ai-config-form" class="stack-md">
            <div class="form-group">
              <label class="form-label">Gemini API Key</label>
              <input name="geminiApiKey" type="password" class="input" placeholder="AIza..." value="${esc(state.settings.geminiApiKey || '')}" />
              <span class="muted">Stored securely in your local browser storage / synced profile.</span>
            </div>
            <div class="form-group">
              <label class="form-label">Gemini Model</label>
              <select name="geminiModel" class="select">
                ${['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'].map((m) => `
                  <option value="${m}" ${state.settings.geminiModel === m ? 'selected' : ''}>${m}</option>
                `).join('')}
              </select>
            </div>
            <button type="submit" class="btn btn-primary">Save AI Settings</button>
          </form>
        </div>

        <!-- 4. Firebase Auth & Firestore Real-Time Sync -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Firebase Real-Time Cloud Sync</h3>
              <p class="card-sub">Status: <strong>${esc(firebaseSync.statusMessage)}</strong></p>
            </div>
          </div>
          <form id="firebase-config-form" class="stack-md">
            <div class="form-group">
              <label class="form-label">Firebase Web Config JSON</label>
              <textarea name="firebaseJson" class="textarea" style="min-height:92px;font-family:monospace;font-size:12px;" placeholder='{"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}'>${fbCfg ? esc(JSON.stringify(fbCfg, null, 2)) : ''}</textarea>
            </div>
            <div class="row">
              <button type="submit" class="btn btn-secondary btn-sm">Save & Connect Firebase</button>
              ${fbCfg ? `<button type="button" id="fb-google-btn" class="btn btn-primary btn-sm">Sign in with Google</button>` : ''}
              ${firebaseSync.user ? `<button type="button" id="fb-signout-btn" class="btn btn-ghost btn-sm">Sign Out</button>` : ''}
            </div>
          </form>

          ${fbCfg && !firebaseSync.user ? `
            <form id="fb-email-form" class="row mt-2">
              <input name="email" type="email" class="input" style="flex:1;min-width:140px;" placeholder="Email" required />
              <input name="password" type="password" class="input" style="flex:1;min-width:120px;" placeholder="Password" required />
              <button type="submit" name="action" value="signin" class="btn btn-ghost btn-sm">Sign In</button>
              <button type="submit" name="action" value="signup" class="btn btn-secondary btn-sm">Sign Up</button>
            </form>
          ` : ''}

          ${firebaseSync.user ? `
            <div class="row mt-2">
              <button id="fb-push-btn" class="btn btn-secondary btn-sm">Push Local → Cloud</button>
              <button id="fb-pull-btn" class="btn btn-ghost btn-sm">Pull Cloud → Local</button>
            </div>
          ` : ''}
        </div>
      </div>

      <!-- 5. Backup Export / Import / Reset -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Data Backup, Export & Reset</h3>
            <p class="card-sub">All student workspaces, syllabus chapters, plans, logs, revisions, tests & notes are auto-saved permanently in IndexedDB.</p>
          </div>
        </div>
        <div class="row">
          <button id="export-json-btn" class="btn btn-primary btn-sm">${icon('download', 15)} Export Full Backup (.json)</button>
          <button id="import-json-btn" class="btn btn-secondary btn-sm">${icon('upload', 15)} Restore from Backup (.json)</button>
          <input id="import-json-input" type="file" accept=".json" class="hidden" />
          <button id="reset-data-btn" class="btn btn-danger btn-sm">${icon('trash', 15)} Reset Current Student Progress</button>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#settings-new-student-btn')?.addEventListener('click', () => navigate?.('onboarding'));
  container.querySelector('#settings-run-wizard-btn')?.addEventListener('click', () => navigate?.('onboarding'));

  container.querySelectorAll('.switch-student-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.switchStudent(btn.dataset.id);
      showToast('Switched student workspace');
    });
  });

  container.querySelectorAll('.del-student-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.deleteStudent(btn.dataset.id);
      showToast('Student profile removed');
    });
  });

  // Save profile
  container.querySelector('#profile-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const groupCode = String(fd.get('groupCode') || '').trim().toUpperCase();
    store.update((draft) => {
      draft.profile.studentName = String(fd.get('studentName') || '').trim();
      draft.profile.className = String(fd.get('className') || '12th').trim();
      draft.profile.board = String(fd.get('board') || 'RBSE (Rajasthan Board)').trim();
      draft.profile.medium = String(fd.get('medium') || 'English').trim();
      draft.profile.stream = String(fd.get('stream') || 'Arts').trim();
      draft.profile.session = String(fd.get('session') || '2026–2027').trim();
      draft.profile.groupCode = groupCode;
      draft.profile.targetPercentage = Number(fd.get('targetPercentage') || 85);
      draft.profile.examStartDate = String(fd.get('examStartDate') || '');
      draft.settings.defaultDailyHours = Number(fd.get('defaultDailyHours') || 6);
    });
    if (groupCode && firebaseSync.user) firebaseSync.subscribeGroup(groupCode);
    showToast('Student profile saved');
  });

  // Subjects CRUD
  container.querySelector('#add-subject-btn').addEventListener('click', () => openSubjectModal(null));
  container.querySelectorAll('.edit-subj-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = state.subjects.find((x) => x.id === btn.dataset.id);
      if (s) openSubjectModal(s);
    });
  });
  container.querySelectorAll('.del-subj-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = state.subjects.find((x) => x.id === btn.dataset.id);
      if (!s) return;
      openModal({
        title: `Remove "${s.name}"?`,
        width: '420px',
        bodyHtml: `<p>Removing this subject will hide it from your active subjects list. Chapters linked to it will remain in storage unless deleted.</p>`,
        footerHtml: `
          <button class="btn btn-ghost" data-close="1">Cancel</button>
          <button id="confirm-del-subj" class="btn btn-danger">Remove Subject</button>
        `,
        onMount(root, close) {
          root.querySelector('#confirm-del-subj').addEventListener('click', () => {
            store.update((draft) => {
              draft.subjects = draft.subjects.filter((x) => x.id !== s.id);
            });
            showToast(`Removed ${s.name}`);
            close();
          });
        },
      });
    });
  });

  // AI Settings
  container.querySelector('#ai-config-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    store.update((draft) => {
      draft.settings.geminiApiKey = String(fd.get('geminiApiKey') || '').trim();
      draft.settings.geminiModel = String(fd.get('geminiModel') || 'gemini-2.5-flash');
    });
    showToast('Gemini AI settings saved');
  });

  // Firebase config & auth
  container.querySelector('#firebase-config-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = String(new FormData(e.target).get('firebaseJson') || '').trim();
    if (!raw) {
      store.update((draft) => { draft.settings.firebaseConfig = null; });
      await firebaseSync.init(null);
      showToast('Firebase config cleared');
      return;
    }
    try {
      const cfg = JSON.parse(raw);
      store.update((draft) => { draft.settings.firebaseConfig = cfg; });
      await firebaseSync.init(cfg);
      showToast('Firebase connected');
      renderSettings(container, { navigate });
    } catch (err) {
      showToast(`Invalid Firebase JSON: ${err.message}`, 'error');
    }
  });

  container.querySelector('#fb-google-btn')?.addEventListener('click', async () => {
    try {
      await firebaseSync.signInWithGoogle();
      showToast('Signed in with Google');
      renderSettings(container, { navigate });
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  container.querySelector('#fb-email-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const email = String(fd.get('email'));
    const pass = String(fd.get('password'));
    const action = e.submitter?.value || 'signin';
    try {
      if (action === 'signup') {
        await firebaseSync.signUpWithEmail(email, pass);
        showToast('Account created & signed in');
      } else {
        await firebaseSync.signInWithEmail(email, pass);
        showToast('Signed in');
      }
      renderSettings(container, { navigate });
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  container.querySelector('#fb-signout-btn')?.addEventListener('click', async () => {
    await firebaseSync.signOut();
    showToast('Signed out');
    renderSettings(container, { navigate });
  });

  container.querySelector('#fb-push-btn')?.addEventListener('click', async () => {
    await firebaseSync.pushToCloud(store.getRootState());
    showToast('All local data pushed to Firestore');
  });

  container.querySelector('#fb-pull-btn')?.addEventListener('click', async () => {
    const remote = await firebaseSync.pullFromCloud();
    if (remote) showToast('Loaded latest data from Firestore');
    else showToast('No cloud backup found yet for this account', 'error');
  });

  // Backup Export / Import / Reset
  container.querySelector('#export-json-btn').addEventListener('click', downloadBackup);

  const importInput = container.querySelector('#import-json-input');
  container.querySelector('#import-json-btn').addEventListener('click', () => importInput.click());
  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      store.importJSON(txt);
      showToast('Backup restored successfully!');
    } catch (err) {
      showToast(`Restore failed: ${err.message}`, 'error');
    }
    importInput.value = '';
  });

  container.querySelector('#reset-data-btn').addEventListener('click', () => {
    openModal({
      title: 'Reset Current Student Progress?',
      width: '440px',
      bodyHtml: '<p>This will clear entered chapters, study plans, daily logs, revisions, and tests for the active student back to an empty 0% dashboard.</p>',
      footerHtml: `
        <button class="btn btn-ghost" data-close="1">Cancel</button>
        <button id="confirm-reset-all" class="btn btn-danger">Reset Everything</button>
      `,
      onMount(root, close) {
        root.querySelector('#confirm-reset-all').addEventListener('click', () => {
          store.resetAll({ keepConfig: true });
          showToast('Dashboard reset to empty state');
          close();
        });
      },
    });
  });
}

export function downloadBackup() {
  const json = store.exportJSON();
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rbse-planner-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Backup JSON downloaded');
}

function openSubjectModal(existing) {
  const isEdit = Boolean(existing);
  openModal({
    title: isEdit ? `Edit Subject: ${existing.name}` : 'Add New Subject',
    width: '460px',
    bodyHtml: `
      <form id="subject-form" class="form-grid">
        <div class="form-group full">
          <label class="form-label">Subject Name</label>
          <input name="name" class="input" placeholder="e.g. History / Economics" value="${esc(existing?.name || '')}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Daily Target Hours</label>
          <input name="dailyTargetHours" type="number" step="0.5" min="0.5" max="10" class="input" value="${Number(existing?.dailyTargetHours || 1)}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Theme Color</label>
          <input name="color" type="color" class="input" style="height:40px;padding:4px;" value="${esc(existing?.color || '#16a34a')}" />
        </div>
        <div class="form-group full">
          <label class="row" style="cursor:pointer;">
            <input type="checkbox" name="hasPractical" ${existing?.hasPractical ? 'checked' : ''} />
            <span>Includes RBSE Practical Examination</span>
          </label>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-ghost" data-close="1">Cancel</button>
      <button type="submit" form="subject-form" class="btn btn-primary">${isEdit ? 'Save Subject' : 'Add Subject'}</button>
    `,
    onMount(root, close) {
      root.querySelector('#subject-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const name = String(fd.get('name') || '').trim();
        const dailyTargetHours = Number(fd.get('dailyTargetHours') || 1);
        const color = String(fd.get('color') || '#16a34a');
        const hasPractical = fd.get('hasPractical') === 'on';

        store.update((draft) => {
          if (isEdit) {
            const s = draft.subjects.find((x) => x.id === existing.id);
            if (s) {
              s.name = name;
              s.dailyTargetHours = dailyTargetHours;
              s.color = color;
              s.hasPractical = hasPractical;
            }
          } else {
            draft.subjects.push({
              id: uid('subj'),
              name,
              dailyTargetHours,
              color,
              hasPractical,
            });
          }
        });
        showToast(isEdit ? 'Subject updated' : 'Subject added');
        close();
      });
    },
  });
}
