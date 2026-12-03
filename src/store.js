// Persistent Multi-Student Store backed by IndexedDB + localStorage + BroadcastChannel + optional Firebase Real-Time Sync

const DB_NAME = 'RBSEClass12PlannerDB';
const DB_VERSION = 1;
const STORE_NAME = 'appState';
const STATE_KEY = 'main';
const LS_BACKUP_KEY = 'rbse_planner_state_v2';
const LS_LEGACY_KEY = 'rbse_planner_state_v1';

export const CHAPTER_STATUSES = [
  'Not Started',
  'Currently Studying',
  'Completed',
  'Needs Revision',
  'Difficult Chapter',
];

export const TEST_TYPES = [
  'Chapter-wise Test',
  'Subject-wise Mock Test',
  'MCQ Practice',
  'Short-Answer Practice',
  'Long-Answer Practice',
  'PYQ Practice',
];

export const STREAM_SUBJECT_CATALOG = {
  Arts: [
    { name: 'Geography', color: '#15803d', dailyTargetHours: 1.5, hasPractical: true },
    { name: 'Political Science', color: '#0d9488', dailyTargetHours: 1.5, hasPractical: false },
    { name: 'Drawing', color: '#65a30d', dailyTargetHours: 1.0, hasPractical: true },
    { name: 'English', color: '#059669', dailyTargetHours: 1.0, hasPractical: false },
    { name: 'Hindi', color: '#16a34a', dailyTargetHours: 1.0, hasPractical: false },
    { name: 'History', color: '#0f766e', dailyTargetHours: 1.5, hasPractical: false },
    { name: 'Economics', color: '#047857', dailyTargetHours: 1.5, hasPractical: false },
    { name: 'Sociology', color: '#15803d', dailyTargetHours: 1.0, hasPractical: false },
    { name: 'Public Administration', color: '#0d9488', dailyTargetHours: 1.0, hasPractical: false },
    { name: 'Home Science', color: '#65a30d', dailyTargetHours: 1.0, hasPractical: true },
    { name: 'Sanskrit Literature', color: '#16a34a', dailyTargetHours: 1.0, hasPractical: false },
    { name: 'Hindi Literature', color: '#22c55e', dailyTargetHours: 1.0, hasPractical: false },
    { name: 'English Literature', color: '#10b981', dailyTargetHours: 1.0, hasPractical: false },
    { name: 'Computer Science', color: '#059669', dailyTargetHours: 1.0, hasPractical: true },
  ],
  Science: [
    { name: 'Physics', color: '#15803d', dailyTargetHours: 1.5, hasPractical: true },
    { name: 'Chemistry', color: '#0d9488', dailyTargetHours: 1.5, hasPractical: true },
    { name: 'Mathematics', color: '#047857', dailyTargetHours: 1.5, hasPractical: false },
    { name: 'Biology', color: '#16a34a', dailyTargetHours: 1.5, hasPractical: true },
    { name: 'English', color: '#059669', dailyTargetHours: 1.0, hasPractical: false },
    { name: 'Hindi', color: '#65a30d', dailyTargetHours: 1.0, hasPractical: false },
    { name: 'Computer Science', color: '#0f766e', dailyTargetHours: 1.0, hasPractical: true },
    { name: 'Informatics Practices', color: '#10b981', dailyTargetHours: 1.0, hasPractical: true },
  ],
  Commerce: [
    { name: 'Accountancy', color: '#15803d', dailyTargetHours: 1.5, hasPractical: false },
    { name: 'Business Studies', color: '#0d9488', dailyTargetHours: 1.5, hasPractical: false },
    { name: 'Economics', color: '#047857', dailyTargetHours: 1.5, hasPractical: false },
    { name: 'English', color: '#059669', dailyTargetHours: 1.0, hasPractical: false },
    { name: 'Hindi', color: '#16a34a', dailyTargetHours: 1.0, hasPractical: false },
    { name: 'Mathematics', color: '#0f766e', dailyTargetHours: 1.5, hasPractical: false },
    { name: 'Informatics Practices', color: '#10b981', dailyTargetHours: 1.0, hasPractical: true },
  ],
};

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function createDefaultSubjects() {
  return [
    { id: 'subj_geography', name: 'Geography', color: '#15803d', dailyTargetHours: 1.5, hasPractical: true },
    { id: 'subj_polsci', name: 'Political Science', color: '#0d9488', dailyTargetHours: 1.5, hasPractical: false },
    { id: 'subj_drawing', name: 'Drawing', color: '#65a30d', dailyTargetHours: 1.0, hasPractical: true },
    { id: 'subj_english', name: 'English', color: '#059669', dailyTargetHours: 1.0, hasPractical: false },
    { id: 'subj_hindi', name: 'Hindi', color: '#16a34a', dailyTargetHours: 1.0, hasPractical: false },
  ];
}

export function createStudentWorkspace({
  id = uid('stu'),
  studentName = 'Class 12 Student',
  className = '12th',
  board = 'RBSE (Rajasthan Board)',
  medium = 'English',
  stream = 'Arts',
  session = '2026–2027',
  subjects = createDefaultSubjects(),
  groupCode = '',
} = {}) {
  return {
    id,
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
    profile: {
      studentName,
      className,
      board,
      medium,
      stream,
      session,
      targetPercentage: 85,
      examStartDate: '',
      groupCode,
      onboardingComplete: false,
    },
    subjects,
    subjectMeta: {},
    chapters: [],
    studyPlans: [],
    activePlanId: null,
    dailyLogs: {},
    tests: [],
    updates: {
      lastCheckedAt: null,
      autoCheckEnabled: true,
      items: [],
      checkHistory: [],
    },
    assistantHistory: [],
    savedPrompts: [],
    savedAIResults: [],
    dismissedNotificationIds: [],
    settings: {
      defaultDailyHours: 6,
      geminiApiKey: '',
      geminiModel: 'gemini-2.5-flash',
      firebaseConfig: null,
      browserNotifications: false,
    },
  };
}

export function createInitialRootState() {
  const firstStudent = createStudentWorkspace({ id: 'stu_default', studentName: '' });
  return {
    rootVersion: 2,
    updatedAt: new Date().toISOString(),
    activeStudentId: firstStudent.id,
    students: {
      [firstStudent.id]: firstStudent,
    },
    studyGroups: {}, // { [groupCode]: { code, name, updatedAt, members: { [studentId]: { studentId, studentName, stream, className, overallPct, subjectPcts: { [name]: pct }, updatedAt } } } }
  };
}

function normalizeStudent(raw, fallbackId = 'stu_default') {
  const base = createStudentWorkspace({ id: raw?.id || fallbackId });
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    id: raw.id || fallbackId,
    profile: { ...base.profile, ...(raw.profile || {}) },
    subjects: Array.isArray(raw.subjects) ? raw.subjects : base.subjects,
    subjectMeta: raw.subjectMeta && typeof raw.subjectMeta === 'object' ? raw.subjectMeta : {},
    chapters: Array.isArray(raw.chapters) ? raw.chapters : [],
    studyPlans: Array.isArray(raw.studyPlans) ? raw.studyPlans : [],
    dailyLogs: raw.dailyLogs && typeof raw.dailyLogs === 'object' ? raw.dailyLogs : {},
    tests: Array.isArray(raw.tests) ? raw.tests : [],
    updates: { ...base.updates, ...(raw.updates || {}) },
    assistantHistory: Array.isArray(raw.assistantHistory) ? raw.assistantHistory : [],
    savedPrompts: Array.isArray(raw.savedPrompts) ? raw.savedPrompts : [],
    savedAIResults: Array.isArray(raw.savedAIResults) ? raw.savedAIResults : [],
    dismissedNotificationIds: Array.isArray(raw.dismissedNotificationIds) ? raw.dismissedNotificationIds : [],
    settings: { ...base.settings, ...(raw.settings || {}) },
  };
}

export function normalizeRootState(raw) {
  if (!raw || typeof raw !== 'object') return createInitialRootState();

  // Migrate v1 single-student format seamlessly
  if (!raw.students && Array.isArray(raw.subjects)) {
    const migrated = normalizeStudent(raw, 'stu_default');
    return {
      rootVersion: 2,
      updatedAt: migrated.updatedAt || new Date().toISOString(),
      activeStudentId: migrated.id,
      students: { [migrated.id]: migrated },
      studyGroups: {},
    };
  }

  const base = createInitialRootState();
  const students = {};
  for (const [sid, sdata] of Object.entries(raw.students || {})) {
    students[sid] = normalizeStudent(sdata, sid);
  }
  const ids = Object.keys(students);
  if (!ids.length) return base;

  const activeId = students[raw.activeStudentId] ? raw.activeStudentId : ids[0];
  return {
    rootVersion: 2,
    updatedAt: raw.updatedAt || new Date().toISOString(),
    activeStudentId: activeId,
    students,
    studyGroups: raw.studyGroups && typeof raw.studyGroups === 'object' ? raw.studyGroups : {},
  };
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key, val) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).put(val, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function computeStudentProgressSnapshot(student) {
  const chapters = student.chapters || [];
  const total = chapters.length;
  const completed = chapters.filter((c) => c.status === 'Completed').length;
  const overallPct = total ? Math.round((completed / total) * 100) : 0;

  const subjectPcts = {};
  for (const s of student.subjects || []) {
    const sc = chapters.filter((c) => c.subjectId === s.id);
    const sDone = sc.filter((c) => c.status === 'Completed').length;
    subjectPcts[s.name] = sc.length ? Math.round((sDone / sc.length) * 100) : 0;
  }

  return {
    studentId: student.id,
    studentName: student.profile?.studentName || 'Student',
    className: student.profile?.className || '12th',
    stream: student.profile?.stream || 'Arts',
    overallPct,
    completedChapters: completed,
    totalChapters: total,
    subjectPcts,
    updatedAt: new Date().toISOString(),
  };
}

class Store {
  constructor() {
    this.rootState = createInitialRootState();
    this.listeners = new Set();
    this.cloudSyncHandler = null;
    this.groupSyncHandler = null;
    this.saveTimer = null;
    this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('rbse_planner_sync') : null;

    if (this.channel) {
      this.channel.onmessage = (ev) => {
        if (ev?.data?.type === 'root_updated' && ev.data.payload) {
          const incoming = normalizeRootState(ev.data.payload);
          this.rootState = incoming;
          this.emit();
        }
      };
    }

    window.addEventListener('storage', (ev) => {
      if (ev.key === LS_BACKUP_KEY && ev.newValue) {
        try {
          const parsed = JSON.parse(ev.newValue);
          this.rootState = normalizeRootState(parsed);
          this.emit();
        } catch {
          // Ignore malformed external update
        }
      }
    });
  }

  async init() {
    let loaded = null;
    try {
      loaded = await idbGet(STATE_KEY);
    } catch {
      // Fallback below
    }
    if (!loaded) {
      try {
        const ls = localStorage.getItem(LS_BACKUP_KEY) || localStorage.getItem(LS_LEGACY_KEY);
        if (ls) loaded = JSON.parse(ls);
      } catch {
        // Ignore parse error
      }
    }
    if (loaded) {
      this.rootState = normalizeRootState(loaded);
    }
    this.emit();
    return this.getState();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const active = this.getState();
    for (const fn of this.listeners) {
      try {
        fn(active, this.rootState);
      } catch (err) {
        console.error('Store listener error:', err);
      }
    }
  }

  setCloudSyncHandler(handler) {
    this.cloudSyncHandler = handler;
  }

  setGroupSyncHandler(handler) {
    this.groupSyncHandler = handler;
  }

  /**
   * Returns ONLY the currently active student's isolated workspace.
   */
  getState() {
    const id = this.rootState.activeStudentId;
    return this.rootState.students[id] || Object.values(this.rootState.students)[0];
  }

  getRootState() {
    return this.rootState;
  }

  listStudents() {
    return Object.values(this.rootState.students);
  }

  /**
   * Mutate ONLY the active student's isolated workspace, and auto-publish authorized group progress summary.
   */
  update(mutator, { syncCloud = true } = {}) {
    const draftRoot = structuredClone(this.rootState);
    const activeId = draftRoot.activeStudentId;
    const student = draftRoot.students[activeId];
    if (!student) return;

    mutator(student, draftRoot);
    const now = new Date().toISOString();
    student.updatedAt = now;
    draftRoot.updatedAt = now;

    // Auto-update authorized Friends Group summary if student belongs to a group
    const groupCode = (student.profile?.groupCode || '').trim().toUpperCase();
    if (groupCode) {
      if (!draftRoot.studyGroups[groupCode]) {
        draftRoot.studyGroups[groupCode] = {
          code: groupCode,
          name: `Study Group ${groupCode}`,
          updatedAt: now,
          members: {},
        };
      }
      const snap = computeStudentProgressSnapshot(student);
      draftRoot.studyGroups[groupCode].members[student.id] = snap;
      draftRoot.studyGroups[groupCode].updatedAt = now;

      if (syncCloud && this.groupSyncHandler) {
        this.groupSyncHandler(groupCode, snap);
      }
    }

    this.commitRoot(draftRoot, { syncCloud });
  }

  updateRoot(mutator, { syncCloud = true } = {}) {
    const draftRoot = structuredClone(this.rootState);
    mutator(draftRoot);
    draftRoot.updatedAt = new Date().toISOString();
    this.commitRoot(draftRoot, { syncCloud });
  }

  registerStudent(profileInit) {
    const activeSettings = structuredClone(this.getState().settings || {});
    const newStudent = createStudentWorkspace({
      ...profileInit,
      id: uid('stu'),
    });
    // Inherit local API/Firebase config for convenience on the same device if not provided
    newStudent.settings = {
      ...newStudent.settings,
      geminiApiKey: activeSettings.geminiApiKey || '',
      geminiModel: activeSettings.geminiModel || 'gemini-2.5-flash',
      firebaseConfig: activeSettings.firebaseConfig || null,
    };

    this.updateRoot((root) => {
      root.students[newStudent.id] = newStudent;
      root.activeStudentId = newStudent.id;
      const gCode = (newStudent.profile.groupCode || '').trim().toUpperCase();
      if (gCode) {
        if (!root.studyGroups[gCode]) {
          root.studyGroups[gCode] = { code: gCode, name: `Study Group ${gCode}`, updatedAt: new Date().toISOString(), members: {} };
        }
        root.studyGroups[gCode].members[newStudent.id] = computeStudentProgressSnapshot(newStudent);
      }
    });
    return newStudent;
  }

  switchStudent(studentId) {
    if (!this.rootState.students[studentId]) return;
    this.updateRoot((root) => {
      root.activeStudentId = studentId;
    }, { syncCloud: false });
  }

  deleteStudent(studentId) {
    const ids = Object.keys(this.rootState.students);
    if (ids.length <= 1 || !this.rootState.students[studentId]) return;
    this.updateRoot((root) => {
      delete root.students[studentId];
      for (const group of Object.values(root.studyGroups || {})) {
        if (group.members && group.members[studentId]) {
          delete group.members[studentId];
        }
      }
      if (root.activeStudentId === studentId) {
        root.activeStudentId = Object.keys(root.students)[0];
      }
    });
  }

  joinStudyGroup(groupCode, groupName = '') {
    const code = String(groupCode || '').trim().toUpperCase();
    if (!code) return;
    this.update((student, root) => {
      student.profile.groupCode = code;
      if (!root.studyGroups[code]) {
        root.studyGroups[code] = {
          code,
          name: groupName || `Study Group ${code}`,
          updatedAt: new Date().toISOString(),
          members: {},
        };
      } else if (groupName) {
        root.studyGroups[code].name = groupName;
      }
      root.studyGroups[code].members[student.id] = computeStudentProgressSnapshot(student);
    });
  }

  commitRoot(newRoot, { syncCloud = true } = {}) {
    this.rootState = normalizeRootState(newRoot);
    this.emit();
    this.persistLocal(this.rootState);
    if (this.channel) {
      try {
        this.channel.postMessage({ type: 'root_updated', payload: this.rootState });
      } catch {
        // Ignore broadcast error
      }
    }
    if (syncCloud && this.cloudSyncHandler) {
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => {
        this.cloudSyncHandler(this.rootState);
      }, 700);
    }
  }

  replaceAll(newState, { syncCloud = true } = {}) {
    this.commitRoot(newState, { syncCloud });
  }

  async persistLocal(rootState) {
    try {
      localStorage.setItem(LS_BACKUP_KEY, JSON.stringify(rootState));
    } catch (e) {
      console.warn('localStorage write failed:', e);
    }
    try {
      await idbSet(STATE_KEY, rootState);
    } catch (e) {
      console.warn('IndexedDB write failed:', e);
    }
  }

  getDailyLog(dateStr = todayISO()) {
    const active = this.getState();
    const existing = active.dailyLogs[dateStr];
    if (existing) return existing;
    const subjectTargets = {};
    for (const s of active.subjects) {
      subjectTargets[s.id] = Number(s.dailyTargetHours || 1);
    }
    return {
      date: dateStr,
      plannedHours: Number(active.settings.defaultDailyHours || 6),
      subjectTargets,
      goals: [],
      sessions: [],
      notes: '',
    };
  }

  exportJSON() {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'RBSE-Class12-Study-Planner',
      version: 2,
      data: this.rootState,
    };
    return JSON.stringify(payload, null, 2);
  }

  importJSON(jsonText) {
    const parsed = JSON.parse(jsonText);
    const candidate = parsed?.data && parsed?.app === 'RBSE-Class12-Study-Planner' ? parsed.data : parsed;
    if (!candidate || typeof candidate !== 'object') {
      throw new Error('Invalid backup file format.');
    }
    this.replaceAll(candidate);
    return this.getState();
  }

  resetAll({ keepConfig = true } = {}) {
    const cur = this.getState();
    const fresh = createStudentWorkspace({
      id: cur.id,
      studentName: keepConfig ? cur.profile.studentName : '',
      className: keepConfig ? cur.profile.className : '12th',
      board: keepConfig ? cur.profile.board : 'RBSE (Rajasthan Board)',
      medium: keepConfig ? cur.profile.medium : 'English',
      stream: keepConfig ? cur.profile.stream : 'Arts',
      session: keepConfig ? cur.profile.session : '2026–2027',
      subjects: keepConfig ? cur.subjects : createDefaultSubjects(),
      groupCode: keepConfig ? cur.profile.groupCode : '',
    });
    if (keepConfig) {
      fresh.settings = { ...cur.settings };
      fresh.profile.onboardingComplete = cur.profile.onboardingComplete;
    }
    this.updateRoot((root) => {
      root.students[cur.id] = fresh;
      const gCode = (fresh.profile.groupCode || '').trim().toUpperCase();
      if (gCode && root.studyGroups[gCode]) {
        root.studyGroups[gCode].members[cur.id] = computeStudentProgressSnapshot(fresh);
      }
    });
  }
}

export const store = new Store();
