import { store, STREAM_SUBJECT_CATALOG, uid } from '../store.js';
import { fetchOfficialSubjectSyllabusAI } from '../ai.js';
import { icon } from '../components/icons.js';
import { esc, showToast } from '../utils.js';

let draftMode = 'current'; // 'current' | 'new'
let draftProfile = null;
let selectedSubjectsSet = null;
let customSubjectInput = '';
let fetchProgressLog = [];
let isFetching = false;

function initDraftFromCurrent(state) {
  draftProfile = {
    studentName: state.profile.studentName || '',
    session: state.profile.session || '2026–2027',
    className: state.profile.className || '12th',
    board: state.profile.board || 'RBSE (Rajasthan Board)',
    medium: state.profile.medium || 'English',
    stream: state.profile.stream || 'Arts',
    groupCode: state.profile.groupCode || '',
  };
  selectedSubjectsSet = new Set((state.subjects || []).map((s) => s.name));
}

export function renderOnboarding(container, { navigate }) {
  const state = store.getState();
  if (!draftProfile) initDraftFromCurrent(state);

  const catalog = STREAM_SUBJECT_CATALOG[draftProfile.stream] || STREAM_SUBJECT_CATALOG.Arts;
  const allOptions = [...catalog];
  for (const name of selectedSubjectsSet) {
    if (!allOptions.some((o) => o.name.toLowerCase() === name.toLowerCase())) {
      allOptions.push({ name, color: '#16a34a', dailyTargetHours: 1.0, hasPractical: false });
    }
  }

  container.innerHTML = `
    <div class="stack-lg">
      <div class="card">
        <div class="between mb-2">
          <div>
            <h2 class="card-title" style="font-size:18px;">Student Stream Setup & Automatic RBSE Syllabus Detection</h2>
            <p class="card-sub">Select Class, Board, Medium, Stream & Subjects. We automatically verify official RBSE & NCERT syllabi without inventing fake chapters.</p>
          </div>
          <div class="row">
            <button id="ob-mode-current" class="btn btn-sm ${draftMode === 'current' ? 'btn-primary' : 'btn-ghost'}">Configure Current Student</button>
            <button id="ob-mode-new" class="btn btn-sm ${draftMode === 'new' ? 'btn-primary' : 'btn-ghost'}">${icon('plus', 14)} Register New Student</button>
          </div>
        </div>

        <form id="ob-form" class="stack-lg">
          <div class="form-grid">
            <div class="form-group">
              <label class="form-label">Student Name</label>
              <input id="ob-name" class="input" placeholder="e.g. Garvit" value="${esc(draftProfile.studentName)}" required />
            </div>
            <div class="form-group">
              <label class="form-label">Academic Session</label>
              <select id="ob-session" class="select">
                ${['2026–2027', '2025–2026', '2027–2028'].map((s) => `<option value="${s}" ${draftProfile.session === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Class</label>
              <select id="ob-class" class="select">
                <option value="12th" ${draftProfile.className === '12th' ? 'selected' : ''}>12th</option>
                <option value="11th" ${draftProfile.className === '11th' ? 'selected' : ''}>11th</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Education Board</label>
              <select id="ob-board" class="select">
                <option value="RBSE (Rajasthan Board)" selected>RBSE (Rajasthan Board)</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Medium</label>
              <select id="ob-medium" class="select">
                <option value="English" ${draftProfile.medium === 'English' ? 'selected' : ''}>English</option>
                <option value="Hindi" ${draftProfile.medium === 'Hindi' ? 'selected' : ''}>Hindi</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Stream</label>
              <select id="ob-stream" class="select">
                ${['Arts', 'Science', 'Commerce'].map((st) => `<option value="${st}" ${draftProfile.stream === st ? 'selected' : ''}>${st}</option>`).join('')}
              </select>
            </div>
            <div class="form-group full">
              <label class="form-label">Friends Study Group Code (optional — share live progress with friends)</label>
              <input id="ob-group" class="input" placeholder="e.g. RBSE2027-SQUAD" value="${esc(draftProfile.groupCode)}" />
            </div>
          </div>

          <!-- Subject Selection -->
          <div>
            <div class="between mb-2">
              <div>
                <h3 class="card-title">Select Your ${esc(draftProfile.stream)} Subjects</h3>
                <p class="card-sub">Selected: ${selectedSubjectsSet.size} subject(s)</p>
              </div>
              <div class="row">
                <input id="ob-custom-subj" class="input" style="width:200px;" placeholder="Add custom subject..." value="${esc(customSubjectInput)}" />
                <button type="button" id="ob-add-custom-btn" class="btn btn-secondary btn-sm">+ Add</button>
              </div>
            </div>

            <div class="row" style="gap:10px;">
              ${allOptions.map((opt) => {
                const checked = selectedSubjectsSet.has(opt.name);
                return `
                  <label style="display:flex;align-items:center;gap:8px;padding:9px 14px;border:1.5px solid ${checked ? 'var(--green-600)' : 'var(--border)'};border-radius:10px;background:${checked ? 'var(--green-50)' : '#fff'};cursor:pointer;font-weight:600;">
                    <input type="checkbox" class="ob-subj-cb" value="${esc(opt.name)}" ${checked ? 'checked' : ''} />
                    <span>${esc(opt.name)}</span>
                  </label>
                `;
              }).join('')}
            </div>
          </div>

          <div class="between" style="padding:14px;background:var(--bg-subtle);border-radius:12px;">
            <div style="max-width:640px;">
              <strong>Official RBSE & NCERT Syllabus Verification</strong>
              <p class="muted" style="margin:3px 0 0;">
                Prioritizes <strong>rajeduboard.rajasthan.gov.in</strong> and <strong>ncert.nic.in</strong>.
                ${state.settings?.geminiApiKey?.trim()
                  ? 'Gemini Google Search Grounding is active and will fetch verified chapters, book names, practicals, and exam patterns.'
                  : 'No Gemini API key set yet: subjects will be linked to official RBSE/NCERT portals and marked "Verification Pending" until verified via AI or official PDF upload.'}
              </p>
            </div>
            <button type="submit" class="btn btn-primary" ${isFetching ? 'disabled' : ''}>
              ${icon('sparkles', 16)} ${isFetching ? 'Fetching Official Syllabus...' : 'Save Profile & Fetch Official Syllabus'}
            </button>
          </div>
        </form>

        ${fetchProgressLog.length ? `
          <div class="card mt-3" style="background:var(--bg-canvas);">
            <h4 style="margin:0 0 8px;">Syllabus Detection & Verification Log</h4>
            <div class="stack-sm">
              ${fetchProgressLog.map((line) => `<div style="font-size:12.5px;">${line}</div>`).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    </div>
  `;

  container.querySelector('#ob-mode-current').addEventListener('click', () => {
    draftMode = 'current';
    initDraftFromCurrent(store.getState());
    fetchProgressLog = [];
    renderOnboarding(container, { navigate });
  });

  container.querySelector('#ob-mode-new').addEventListener('click', () => {
    draftMode = 'new';
    draftProfile = {
      studentName: '',
      session: '2026–2027',
      className: '12th',
      board: 'RBSE (Rajasthan Board)',
      medium: 'English',
      stream: 'Arts',
      groupCode: state.profile.groupCode || '',
    };
    selectedSubjectsSet = new Set(['Geography', 'Political Science', 'Drawing', 'English', 'Hindi']);
    fetchProgressLog = [];
    renderOnboarding(container, { navigate });
  });

  // Persist form field edits while switching stream
  const syncFields = () => {
    draftProfile.studentName = container.querySelector('#ob-name').value;
    draftProfile.session = container.querySelector('#ob-session').value;
    draftProfile.className = container.querySelector('#ob-class').value;
    draftProfile.medium = container.querySelector('#ob-medium').value;
    draftProfile.groupCode = container.querySelector('#ob-group').value;
  };

  container.querySelector('#ob-stream').addEventListener('change', (e) => {
    syncFields();
    draftProfile.stream = e.target.value;
    const defaults = (STREAM_SUBJECT_CATALOG[draftProfile.stream] || []).slice(0, 5).map((s) => s.name);
    selectedSubjectsSet = new Set(defaults);
    renderOnboarding(container, { navigate });
  });

  container.querySelectorAll('.ob-subj-cb').forEach((cb) => {
    cb.addEventListener('change', () => {
      syncFields();
      if (cb.checked) selectedSubjectsSet.add(cb.value);
      else selectedSubjectsSet.delete(cb.value);
      renderOnboarding(container, { navigate });
    });
  });

  container.querySelector('#ob-add-custom-btn').addEventListener('click', () => {
    syncFields();
    const val = container.querySelector('#ob-custom-subj').value.trim();
    if (!val) return;
    selectedSubjectsSet.add(val);
    customSubjectInput = '';
    renderOnboarding(container, { navigate });
  });

  container.querySelector('#ob-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    syncFields();
    if (selectedSubjectsSet.size === 0) {
      showToast('Select at least one subject', 'error');
      return;
    }

    const chosenNames = Array.from(selectedSubjectsSet);
    const streamCatalog = STREAM_SUBJECT_CATALOG[draftProfile.stream] || [];

    const builtSubjects = chosenNames.map((name, idx) => {
      const existingSubj = draftMode === 'current'
        ? store.getState().subjects.find((s) => s.name.toLowerCase() === name.toLowerCase())
        : null;
      const cat = streamCatalog.find((c) => c.name.toLowerCase() === name.toLowerCase());
      return existingSubj || {
        id: uid(`subj_${idx}`),
        name,
        color: cat?.color || '#16a34a',
        dailyTargetHours: cat?.dailyTargetHours || 1,
        hasPractical: Boolean(cat?.hasPractical),
      };
    });

    if (draftMode === 'new') {
      store.registerStudent({
        studentName: draftProfile.studentName.trim(),
        className: draftProfile.className,
        board: draftProfile.board,
        medium: draftProfile.medium,
        stream: draftProfile.stream,
        session: draftProfile.session,
        subjects: builtSubjects,
        groupCode: draftProfile.groupCode.trim().toUpperCase(),
      });
    }

    store.update((draft) => {
      draft.profile.studentName = draftProfile.studentName.trim();
      draft.profile.session = draftProfile.session;
      draft.profile.className = draftProfile.className;
      draft.profile.board = draftProfile.board;
      draft.profile.medium = draftProfile.medium;
      draft.profile.stream = draftProfile.stream;
      draft.profile.groupCode = draftProfile.groupCode.trim().toUpperCase();
      draft.profile.onboardingComplete = true;
      draft.subjects = builtSubjects;
    });

    isFetching = true;
    fetchProgressLog = [`Checking official RBSE & NCERT portals for ${builtSubjects.length} subject(s)...`];
    renderOnboarding(container, { navigate });

    // Query local official portal check first (real URLs)
    let rbsePortalUrl = 'https://rajeduboard.rajasthan.gov.in/';
    let ncertPortalUrl = 'https://ncert.nic.in/syllabus.php';
    try {
      const q = new URLSearchParams({
        class: draftProfile.className,
        medium: draftProfile.medium,
        stream: draftProfile.stream,
        subjects: chosenNames.join(','),
      });
      const resp = await fetch(`/api/official-syllabus?${q.toString()}`);
      if (resp.ok) {
        const portalData = await resp.json();
        rbsePortalUrl = portalData.rbsePortalUrl || rbsePortalUrl;
        ncertPortalUrl = portalData.ncertPortalUrl || ncertPortalUrl;
        fetchProgressLog.push(`✓ Connected to official portals (rajeduboard.rajasthan.gov.in & ncert.nic.in).`);
      }
    } catch {
      fetchProgressLog.push(`Note: Direct portal check unavailable offline; keeping official portal links.`);
    }

    const activeState = store.getState();
    const hasGemini = Boolean(activeState.settings?.geminiApiKey?.trim());

    for (const subj of builtSubjects) {
      if (!hasGemini) {
        store.update((draft) => {
          draft.subjectMeta[subj.id] = {
            ...(draft.subjectMeta[subj.id] || {}),
            verificationStatus: 'Verification Pending',
            officialSourceUrl: rbsePortalUrl,
            ncertReferenceUrl: ncertPortalUrl,
            lastVerifiedAt: new Date().toISOString(),
            examPattern: '',
            practicalSyllabus: subj.hasPractical ? 'Practical component applicable (verify RBSE PDF)' : '',
            deletedChapters: [],
            versionHistory: draft.subjectMeta[subj.id]?.versionHistory || [],
          };
        });
        fetchProgressLog.push(`• <strong>${esc(subj.name)}</strong>: Saved as <em>Verification Pending</em> (add Gemini API key or upload official RBSE PDF in Syllabus).`);
        continue;
      }

      fetchProgressLog.push(`• Searching official RBSE & NCERT syllabus for <strong>${esc(subj.name)}</strong>...`);
      renderOnboarding(container, { navigate });

      try {
        const result = await fetchOfficialSubjectSyllabusAI(activeState, {
          subjectName: subj.name,
          className: draftProfile.className,
          medium: draftProfile.medium,
          stream: draftProfile.stream,
          session: draftProfile.session,
        });

        const addedCount = applyFetchedSyllabusToSubject(subj.id, result);
        fetchProgressLog.push(
          `✓ <strong>${esc(subj.name)}</strong>: ${esc(result.verificationStatus)} (${addedCount} chapter(s) synced) — <a href="${esc(result.officialSourceUrl)}" target="_blank">Source</a>`
        );
      } catch (err) {
        store.update((draft) => {
          draft.subjectMeta[subj.id] = {
            ...(draft.subjectMeta[subj.id] || {}),
            verificationStatus: 'Verification Pending',
            officialSourceUrl: rbsePortalUrl,
            ncertReferenceUrl: ncertPortalUrl,
            lastVerifiedAt: new Date().toISOString(),
          };
        });
        fetchProgressLog.push(`! <strong>${esc(subj.name)}</strong>: ${esc(err.message)} (Marked Verification Pending)`);
      }
    }

    isFetching = false;
    showToast('Student profile & subject syllabus check complete!');
    renderOnboarding(container, { navigate });
  });
}

export function applyFetchedSyllabusToSubject(subjectId, result) {
  const now = new Date().toISOString();
  let totalImported = 0;

  store.update((draft) => {
    const prevChapters = draft.chapters.filter((c) => c.subjectId === subjectId);
    const prevKeySet = new Set(prevChapters.map((c) => `${c.bookName}::${c.chapterNumber}::${c.chapterName}`.toLowerCase()));

    const incomingChapters = [];
    for (const book of result.books || []) {
      const bookName = (book.bookName || 'Main Textbook').trim();
      for (const ch of book.chapters || []) {
        if (!ch.chapterName) continue;
        incomingChapters.push({
          bookName,
          chapterNumber: String(ch.chapterNumber || incomingChapters.length + 1),
          chapterName: String(ch.chapterName).trim(),
          totalTopics: Number(ch.totalTopics || 5),
          importantQuestions: String(ch.importantTopics || '').trim(),
        });
      }
    }

    const incomingKeySet = new Set(
      incomingChapters.map((c) => `${c.bookName}::${c.chapterNumber}::${c.chapterName}`.toLowerCase())
    );

    const added = incomingChapters.filter(
      (c) => !prevKeySet.has(`${c.bookName}::${c.chapterNumber}::${c.chapterName}`.toLowerCase())
    );
    const removed = prevChapters.filter(
      (c) => !incomingKeySet.has(`${c.bookName}::${c.chapterNumber}::${c.chapterName}`.toLowerCase())
    );

    // Add newly discovered official chapters without wiping existing student completion status!
    for (const item of added) {
      draft.chapters.push({
        id: uid('ch'),
        subjectId,
        bookName: item.bookName,
        chapterNumber: item.chapterNumber,
        chapterName: item.chapterName,
        totalTopics: item.totalTopics,
        completedTopics: 0,
        importantQuestions: item.importantQuestions,
        status: 'Not Started',
        needsPractice: false,
        revisions: {
          r1: { done: false, date: null },
          r2: { done: false, date: null },
          r3: { done: false, date: null },
          r4: { done: false, date: null },
        },
        notes: '',
        lastStudiedAt: null,
        createdAt: now,
        updatedAt: now,
      });
      totalImported++;
    }

    const prevMeta = draft.subjectMeta[subjectId] || {};
    const history = Array.isArray(prevMeta.versionHistory) ? [...prevMeta.versionHistory] : [];
    if (added.length > 0 || removed.length > 0 || incomingChapters.length > 0) {
      history.unshift({
        id: uid('ver'),
        checkedAt: now,
        status: result.verificationStatus,
        sourceUrl: result.officialSourceUrl,
        totalChapters: incomingChapters.length || prevChapters.length,
        addedCount: added.length,
        removedCount: removed.length,
        deletedChapters: result.deletedChapters || [],
        summary: `Added ${added.length}, Removed ${removed.length} compared to previous snapshot.`,
      });
    }

    draft.subjectMeta[subjectId] = {
      verificationStatus: incomingChapters.length > 0 ? (result.verificationStatus || 'Verified') : (result.verificationStatus || 'Verification Pending'),
      officialSourceUrl: result.officialSourceUrl || 'https://rajeduboard.rajasthan.gov.in/',
      ncertReferenceUrl: result.ncertReferenceUrl || 'https://ncert.nic.in/',
      lastVerifiedAt: now,
      examPattern: result.examPattern || prevMeta.examPattern || '',
      practicalSyllabus: result.practicalSyllabus || prevMeta.practicalSyllabus || '',
      deletedChapters: result.deletedChapters || prevMeta.deletedChapters || [],
      versionHistory: history.slice(0, 15),
    };
  });

  return totalImported;
}
