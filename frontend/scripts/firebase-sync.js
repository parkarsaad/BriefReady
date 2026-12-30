/* ==========================================================================
   BriefReady — Cloud Firestore + Anonymous Auth Sync Module
   Loaded as <script type="module">. Uses Firebase Modular JS SDK v13.5.1.
   ========================================================================== */

import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  orderBy,
  writeBatch
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

window.BR = window.BR || {};

const status = {
  mode: 'local_only',
  uid: null,
  lastError: null
};

let app = null;
let auth = null;
let db = null;
let initPromise = null;

const queues = new Map();
const deletedIds = new Set();

function recordError(err) {
  const code = err && err.code ? String(err.code) : 'error';
  const msg = err && err.message ? String(err.message) : String(err || 'Unknown error');
  console.error('[BriefReady Cloud]', code, msg);
  status.lastError = err?.code || err?.message || msg;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    status.mode = 'offline';
  }
}

function getMapper() {
  return window.BR && window.BR.FirebaseMapper ? window.BR.FirebaseMapper : null;
}

function sanitizeId(raw) {
  const mapper = getMapper();
  if (mapper && typeof mapper.sanitizeDocId === 'function') {
    return mapper.sanitizeDocId(raw);
  }
  return String(raw || 'doc').replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^_+|_+$/g, '').slice(0, 120) || 'doc';
}

function isConfigValid(cfg) {
  if (!cfg || cfg.enabled !== true) return false;
  if (!cfg.apiKey || !cfg.projectId) return false;
  const values = [cfg.apiKey, cfg.authDomain, cfg.projectId, cfg.storageBucket, cfg.messagingSenderId, cfg.appId];
  for (const v of values) {
    if (typeof v === 'string' && v.startsWith('YOUR_')) return false;
  }
  return true;
}

function enqueueProjectOp(safeProjectId, taskFn) {
  const prev = queues.get(safeProjectId) || Promise.resolve();
  const next = prev.then(taskFn, taskFn);
  queues.set(safeProjectId, next);
  next.finally(() => {
    if (queues.get(safeProjectId) === next) {
      queues.delete(safeProjectId);
    }
  });
  return next;
}

async function commitChunked(ops) {
  if (!db || !ops || ops.length === 0) return;
  const CHUNK_SIZE = 450;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      if (op.type === 'set') {
        batch.set(op.ref, op.data);
      } else if (op.type === 'delete') {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

async function initInternal() {
  try {
    const cfg = window.BR && window.BR.FirebaseConfig;
    if (!isConfigValid(cfg)) {
      status.mode = 'local_only';
      status.uid = null;
      status.lastError = null;
      return status;
    }

    const firebaseConfig = {
      apiKey: cfg.apiKey,
      authDomain: cfg.authDomain,
      projectId: cfg.projectId,
      storageBucket: cfg.storageBucket,
      messagingSenderId: cfg.messagingSenderId,
      appId: cfg.appId
    };

    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);

    await auth.authStateReady();
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }

    status.uid = auth.currentUser ? auth.currentUser.uid : null;
    status.mode = status.uid ? 'cloud' : 'error';
    status.lastError = null;

    if (status.mode === 'cloud') {
      // Hydrate saved cloud briefs once on initial boot
      fetchProjectsInternal().catch((err) => recordError(err));
    }
  } catch (err) {
    status.mode = 'error';
    recordError(err);
  }
  return status;
}

export function init() {
  if (!initPromise) {
    initPromise = initInternal();
  }
  return initPromise;
}

async function fetchProjectsInternal() {
  if (status.mode !== 'cloud' || !db || !status.uid) return [];
  try {
    const projectsCol = collection(db, 'users', status.uid, 'projects');
    const q = query(projectsCol, orderBy('updatedAt', 'desc'));
    const snap = await getDocs(q);
    const projects = [];

    snap.forEach((docSnap) => {
      const id = docSnap.id;
      if (deletedIds.has(id)) return;
      const d = docSnap.data() || {};
      const snapshotTruncated = d.snapshotTruncated === true || !d.clientSnapshot;
      const cs = d.clientSnapshot && typeof d.clientSnapshot === 'object' ? d.clientSnapshot : {};

      const reconstructed = {
        id: id,
        title: d.title || 'Untitled Project',
        originalRequest: d.originalRequest || '',
        createdAt: d.createdAt || d.updatedAt || new Date().toISOString(),
        updatedAt: d.updatedAt || d.createdAt || new Date().toISOString(),
        saved: true,
        analysis: cs.analysis || { confirmed: [], unclear: [], missing: [], needsReview: [], spans: [] },
        checklist: Array.isArray(cs.checklist) ? cs.checklist : [],
        questions: Array.isArray(cs.questions) ? cs.questions : [],
        brief: cs.brief || null,
        replies: Array.isArray(cs.replies) ? cs.replies : [],
        ambiguity: cs.ambiguity || null,
        partByPart: Array.isArray(cs.partByPart) ? cs.partByPart : [],
        engine: cs.engine || null
      };

      if (snapshotTruncated) {
        reconstructed._cloudSnapshotMissing = true;
      }

      projects.push(reconstructed);
    });

    window.dispatchEvent(
      new CustomEvent('briefready:cloud-synced', {
        detail: {
          projects,
          deletedIds: Array.from(deletedIds)
        }
      })
    );

    return projects;
  } catch (err) {
    recordError(err);
    return [];
  }
}

export async function fetchProjects() {
  await init();
  if (status.mode !== 'cloud') return [];
  return fetchProjectsInternal();
}

export async function saveProject(project) {
  await init();
  if (status.mode !== 'cloud' || !project || !db || !status.uid) return null;

  const mapper = getMapper();
  if (!mapper || typeof mapper.mapProjectToSection9 !== 'function') {
    recordError(new Error('FirebaseMapper is not loaded.'));
    return null;
  }

  const safeProjectId = sanitizeId(project.id);
  deletedIds.delete(safeProjectId);

  return enqueueProjectOp(safeProjectId, async () => {
    try {
      const mapped = mapper.mapProjectToSection9(project, status.uid);
      const { projectDoc, itemDocs, replyDocs, evidenceDocs } = mapped;
      const projRef = doc(db, 'users', status.uid, 'projects', projectDoc.id);

      // Replies are append-only in firestore.rules: skip any replyId that already exists
      const existingReplyIds = new Set();
      if (replyDocs.length > 0) {
        const repliesCol = collection(db, 'users', status.uid, 'projects', projectDoc.id, 'replies');
        const existingSnap = await getDocs(repliesCol);
        existingSnap.forEach((d) => existingReplyIds.add(d.id));
      }

      const ops = [{ type: 'set', ref: projRef, data: projectDoc }];

      itemDocs.forEach((itemDoc) => {
        const itemRef = doc(db, 'users', status.uid, 'projects', projectDoc.id, 'items', itemDoc.fieldKey);
        ops.push({ type: 'set', ref: itemRef, data: itemDoc });
      });

      evidenceDocs.forEach((evDoc) => {
        const evRef = doc(db, 'users', status.uid, 'projects', projectDoc.id, 'evidence', evDoc.id);
        ops.push({ type: 'set', ref: evRef, data: evDoc });
      });

      replyDocs.forEach((repDoc) => {
        if (!existingReplyIds.has(repDoc.id)) {
          const repRef = doc(db, 'users', status.uid, 'projects', projectDoc.id, 'replies', repDoc.id);
          ops.push({ type: 'set', ref: repRef, data: repDoc });
        }
      });

      await commitChunked(ops);
      status.lastError = null;
      return projectDoc;
    } catch (err) {
      recordError(err);
      return null;
    }
  });
}

export async function deleteProject(projectId) {
  await init();
  if (status.mode !== 'cloud' || !projectId || !db || !status.uid) return false;

  const safeProjectId = sanitizeId(projectId);
  deletedIds.add(safeProjectId);

  return enqueueProjectOp(safeProjectId, async () => {
    try {
      const projRef = doc(db, 'users', status.uid, 'projects', safeProjectId);
      const subNames = ['items', 'replies', 'evidence'];
      const ops = [];

      for (const sub of subNames) {
        const subCol = collection(db, 'users', status.uid, 'projects', safeProjectId, sub);
        const snap = await getDocs(subCol);
        snap.forEach((d) => {
          ops.push({ type: 'delete', ref: d.ref });
        });
      }

      ops.push({ type: 'delete', ref: projRef });
      await commitChunked(ops);
      status.lastError = null;
      return true;
    } catch (err) {
      recordError(err);
      return false;
    }
  });
}

export async function recordReply(projectId, replyObj) {
  await init();
  if (status.mode !== 'cloud' || !projectId || !replyObj || !db || !status.uid) return null;

  const mapper = getMapper();
  const safeProjectId = sanitizeId(projectId);
  const rawText = String(replyObj.replyText || replyObj.text || replyObj.answer || '').trim();
  if (!rawText) return null;

  const replyText = mapper ? mapper.truncateUtf8(rawText, 20000) : rawText.slice(0, 20000);
  const safeItemId = sanitizeId(replyObj.itemId || replyObj.fieldKey || 'general');
  const rawReplyId = replyObj.id || replyObj.replyId || ('rep_' + safeItemId + '_' + Date.now().toString(36));
  const safeReplyId = sanitizeId(rawReplyId);
  const createdAt = typeof replyObj.createdAt === 'string' && replyObj.createdAt ? replyObj.createdAt : new Date().toISOString();

  return enqueueProjectOp(safeProjectId, async () => {
    try {
      const replyRef = doc(db, 'users', status.uid, 'projects', safeProjectId, 'replies', safeReplyId);
      const existing = await getDoc(replyRef);
      if (existing.exists()) {
        return existing.data();
      }

      const replyDoc = {
        id: safeReplyId,
        projectId: safeProjectId,
        itemId: safeItemId,
        replyText: replyText,
        createdAt: createdAt
      };

      const evId = sanitizeId('ev_' + safeItemId + '_client_reply');
      const evRef = doc(db, 'users', status.uid, 'projects', safeProjectId, 'evidence', evId);
      const evDoc = {
        id: evId,
        projectId: safeProjectId,
        itemId: safeItemId,
        quote: mapper ? mapper.truncateUtf8(replyText, 2000) : replyText.slice(0, 2000),
        start: null,
        end: null,
        sourceType: 'client_reply',
        verificationStatus: 'verified',
        downgraded: false
      };

      await commitChunked([
        { type: 'set', ref: replyRef, data: replyDoc },
        { type: 'set', ref: evRef, data: evDoc }
      ]);

      status.lastError = null;
      return replyDoc;
    } catch (err) {
      recordError(err);
      return null;
    }
  });
}

export function getStatus() {
  return {
    mode: status.mode,
    uid: status.uid,
    lastError: status.lastError
  };
}

window.BR.Cloud = {
  init,
  saveProject,
  deleteProject,
  fetchProjects,
  recordReply,
  getStatus
};

init();
