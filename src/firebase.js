// Firebase Modular SDK v10 integration:
// - Google & Email/Password Authentication
// - Real-time Firestore user workspace sync (onSnapshot)
// - Real-time Friends Study Group progress sync (onSnapshot)

const FB_VERSION = '10.14.1';

class FirebaseSyncService {
  constructor() {
    this.app = null;
    this.auth = null;
    this.db = null;
    this.user = null;
    this.sdk = null;
    this.status = 'local'; // 'local' | 'connecting' | 'signed-out' | 'synced' | 'error'
    this.statusMessage = 'Local Storage Active';
    this.onStatusChange = null;
    this.onRemoteState = null;
    this.onGroupUpdate = null;
    this.unsubUserSnap = null;
    this.unsubGroupSnap = null;
    this.subscribedGroupCode = null;
  }

  setCallbacks({ onStatusChange, onRemoteState, onGroupUpdate }) {
    this.onStatusChange = onStatusChange;
    this.onRemoteState = onRemoteState;
    this.onGroupUpdate = onGroupUpdate;
  }

  setStatus(status, message) {
    this.status = status;
    this.statusMessage = message;
    if (this.onStatusChange) {
      this.onStatusChange({ status, message, user: this.user });
    }
  }

  async loadSDK() {
    if (this.sdk) return this.sdk;
    const [appMod, authMod, fsMod] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-firestore.js`),
    ]);
    this.sdk = { appMod, authMod, fsMod };
    return this.sdk;
  }

  async init(config) {
    if (!config || !config.apiKey || !config.projectId) {
      this.cleanupListeners();
      this.setStatus('local', 'Local Storage Active');
      return false;
    }
    try {
      this.setStatus('connecting', 'Connecting Firebase...');
      const { appMod, authMod, fsMod } = await this.loadSDK();
      const existing = appMod.getApps().find((a) => a.name === 'rbsePlanner');
      this.app = existing || appMod.initializeApp(config, 'rbsePlanner');
      this.auth = authMod.getAuth(this.app);
      this.db = fsMod.getFirestore(this.app);

      authMod.onAuthStateChanged(this.auth, async (user) => {
        this.user = user || null;
        if (user) {
          this.setStatus('synced', `Live Cloud: ${user.email || user.displayName || 'Connected'}`);
          this.subscribeUserDoc();
        } else {
          this.cleanupListeners();
          this.setStatus('signed-out', 'Firebase Ready (Sign in to sync)');
        }
      });
      return true;
    } catch (err) {
      console.error('Firebase init error:', err);
      this.setStatus('error', `Firebase Error: ${err.message}`);
      return false;
    }
  }

  cleanupListeners() {
    if (this.unsubUserSnap) {
      this.unsubUserSnap();
      this.unsubUserSnap = null;
    }
    if (this.unsubGroupSnap) {
      this.unsubGroupSnap();
      this.unsubGroupSnap = null;
    }
    this.subscribedGroupCode = null;
  }

  subscribeUserDoc() {
    if (!this.db || !this.user || !this.sdk) return;
    if (this.unsubUserSnap) this.unsubUserSnap();
    const { fsMod } = this.sdk;
    const ref = fsMod.doc(this.db, 'users', this.user.uid, 'plannerData', 'main');
    this.unsubUserSnap = fsMod.onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data?.payload && this.onRemoteState) {
          try {
            const remote = JSON.parse(data.payload);
            this.onRemoteState(remote);
          } catch {
            // Ignore malformed cloud payload
          }
        }
      },
      (err) => {
        console.warn('Firestore user listener warning:', err);
      }
    );
  }

  subscribeGroup(groupCode) {
    const code = String(groupCode || '').trim().toUpperCase();
    if (!code || !this.db || !this.user || !this.sdk) return;
    if (this.subscribedGroupCode === code && this.unsubGroupSnap) return;
    if (this.unsubGroupSnap) this.unsubGroupSnap();

    const { fsMod } = this.sdk;
    const colRef = fsMod.collection(this.db, 'studyGroups', code, 'members');
    this.subscribedGroupCode = code;
    this.unsubGroupSnap = fsMod.onSnapshot(
      colRef,
      (snap) => {
        const members = {};
        snap.forEach((docSnap) => {
          members[docSnap.id] = docSnap.data();
        });
        if (this.onGroupUpdate) {
          this.onGroupUpdate(code, members);
        }
      },
      (err) => {
        console.warn('Group listener warning:', err);
      }
    );
  }

  async publishGroupMemberProgress(groupCode, snapshot) {
    const code = String(groupCode || '').trim().toUpperCase();
    if (!code || !this.db || !this.user || !this.sdk) return;
    try {
      const { fsMod } = this.sdk;
      const docId = `${this.user.uid}_${snapshot.studentId}`;
      const ref = fsMod.doc(this.db, 'studyGroups', code, 'members', docId);
      await fsMod.setDoc(ref, { ...snapshot, uid: this.user.uid }, { merge: true });
    } catch (err) {
      console.warn('Group member publish failed:', err);
    }
  }

  async signInWithGoogle() {
    if (!this.auth || !this.sdk) throw new Error('Configure Firebase first in Settings.');
    const { authMod } = this.sdk;
    const provider = new authMod.GoogleAuthProvider();
    const cred = await authMod.signInWithPopup(this.auth, provider);
    return cred.user;
  }

  async signInWithEmail(email, password) {
    if (!this.auth || !this.sdk) throw new Error('Configure Firebase first in Settings.');
    const { authMod } = this.sdk;
    const cred = await authMod.signInWithEmailAndPassword(this.auth, email, password);
    return cred.user;
  }

  async signUpWithEmail(email, password) {
    if (!this.auth || !this.sdk) throw new Error('Configure Firebase first in Settings.');
    const { authMod } = this.sdk;
    const cred = await authMod.createUserWithEmailAndPassword(this.auth, email, password);
    return cred.user;
  }

  async signOut() {
    if (!this.auth || !this.sdk) return;
    this.cleanupListeners();
    await this.sdk.authMod.signOut(this.auth);
    this.user = null;
    this.setStatus('signed-out', 'Signed out (Local active)');
  }

  async pushToCloud(rootState) {
    if (!this.db || !this.user || !this.sdk) return;
    try {
      const { fsMod } = this.sdk;
      const ref = fsMod.doc(this.db, 'users', this.user.uid, 'plannerData', 'main');
      await fsMod.setDoc(ref, {
        payload: JSON.stringify(rootState),
        updatedAt: rootState.updatedAt || new Date().toISOString(),
      });
      this.setStatus('synced', `Live Synced · ${this.user.email || 'Cloud'}`);
    } catch (err) {
      console.error('Firestore push failed:', err);
      this.setStatus('error', `Sync failed: ${err.message}`);
    }
  }

  async pullFromCloud() {
    if (!this.db || !this.user || !this.sdk) return null;
    try {
      const { fsMod } = this.sdk;
      const ref = fsMod.doc(this.db, 'users', this.user.uid, 'plannerData', 'main');
      const snap = await fsMod.getDoc(ref);
      if (!snap.exists()) return null;
      const data = snap.data();
      if (data?.payload) {
        const remote = JSON.parse(data.payload);
        if (this.onRemoteState) {
          this.onRemoteState(remote);
        }
        return remote;
      }
      return null;
    } catch (err) {
      console.error('Firestore pull failed:', err);
      this.setStatus('error', `Cloud load failed: ${err.message}`);
      return null;
    }
  }
}

export const firebaseSync = new FirebaseSyncService();
