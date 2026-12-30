/* ==========================================================================
   BriefReady — Project Storage (LocalStorage Persistence)
   Handles saving, loading, deleting, and syncing projects across pages
   ========================================================================== */

(function (global) {
  'use strict';

  const BR = (global.BriefReady = global.BriefReady || {});

  const STORAGE_KEYS = {
    PROJECTS: 'briefready_projects_v2',
    ACTIVE: 'briefready_active_project_v2'
  };

  // Clear any legacy v1 demo cache (including earlier bakery sample)
  try {
    global.localStorage.removeItem('briefready_projects_v1');
    global.localStorage.removeItem('briefready_active_project_v1');
    global.sessionStorage.removeItem('briefready_message');
    global.sessionStorage.removeItem('briefready_answers');
  } catch (err) {}

  function safeParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function safeSet(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  function safeGet(key, fallback) {
    try {
      return safeParse(global.localStorage.getItem(key), fallback);
    } catch (err) {
      return fallback;
    }
  }

  function generateId(prefix) {
    const rand = Math.random().toString(36).slice(2, 8);
    return (prefix || 'proj') + '_' + Date.now().toString(36) + '_' + rand;
  }

  function getProjects() {
    const list = safeGet(STORAGE_KEYS.PROJECTS, []);
    return Array.isArray(list) ? list : [];
  }

  function getProjectById(id) {
    return getProjects().find(function (p) { return p.id === id; }) || null;
  }

  function getCloud() {
    return global.BR && global.BR.Cloud ? global.BR.Cloud : null;
  }

  function saveProject(project) {
    if (!project) return null;
    const now = new Date().toISOString();
    const copy = JSON.parse(JSON.stringify(project));
    if (!copy.id) copy.id = generateId('proj');
    if (!copy.createdAt) copy.createdAt = now;
    copy.updatedAt = now;
    copy.saved = true;

    const list = getProjects();
    const idx = list.findIndex(function (p) { return p.id === copy.id; });
    if (idx >= 0) {
      const existing = list[idx];
      if ((!Array.isArray(copy.replies) || copy.replies.length === 0) && existing && Array.isArray(existing.replies) && existing.replies.length > 0) {
        copy.replies = JSON.parse(JSON.stringify(existing.replies));
      }
      list[idx] = copy;
    } else {
      list.unshift(copy);
    }

    safeSet(STORAGE_KEYS.PROJECTS, list);
    safeSet(STORAGE_KEYS.ACTIVE, copy);

    const cloud = getCloud();
    if (cloud && typeof cloud.saveProject === 'function') {
      Promise.resolve(cloud.saveProject(copy)).catch(function () {});
    }

    return copy;
  }

  function deleteProject(id) {
    const list = getProjects().filter(function (p) { return p.id !== id; });
    safeSet(STORAGE_KEYS.PROJECTS, list);

    const active = getActiveProject();
    if (active && active.id === id) {
      if (list.length > 0) {
        safeSet(STORAGE_KEYS.ACTIVE, list[0]);
      } else {
        clearActiveProject();
      }
    }

    const cloud = getCloud();
    if (cloud && typeof cloud.deleteProject === 'function') {
      Promise.resolve(cloud.deleteProject(id)).catch(function () {});
    }

    return list;
  }

  function getActiveProject() {
    return safeGet(STORAGE_KEYS.ACTIVE, null);
  }

  function setActiveProject(project) {
    if (!project) return null;
    const copy = JSON.parse(JSON.stringify(project));
    copy.updatedAt = new Date().toISOString();
    safeSet(STORAGE_KEYS.ACTIVE, copy);

    // If this project already exists in saved list, keep saved copy in sync
    const list = getProjects();
    const idx = list.findIndex(function (p) { return p.id === copy.id; });
    if (idx >= 0) {
      copy.saved = true;
      list[idx] = copy;
      safeSet(STORAGE_KEYS.PROJECTS, list);
    }
    return copy;
  }

  function clearActiveProject() {
    try {
      global.localStorage.removeItem(STORAGE_KEYS.ACTIVE);
    } catch (err) {}
  }

  function formatShortDate(iso) {
    if (!iso) return 'Just now';
    try {
      const date = new Date(iso);
      return date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (err) {
      return 'Recently';
    }
  }

  function syncFromCloud() {
    const cloud = getCloud();
    if (cloud && typeof cloud.fetchProjects === 'function') {
      return Promise.resolve(cloud.fetchProjects()).catch(function () { return []; });
    }
    return Promise.resolve([]);
  }

  function recordReply(projectId, replyObj) {
    if (!projectId || !replyObj) return Promise.resolve(null);
    const list = getProjects();
    const idx = list.findIndex(function (p) { return p.id === projectId; });
    const entry = JSON.parse(JSON.stringify(replyObj));
    if (!entry.createdAt) entry.createdAt = new Date().toISOString();

    if (idx >= 0) {
      const proj = list[idx];
      proj.replies = Array.isArray(proj.replies) ? proj.replies : [];
      proj.replies.push(entry);
      proj.updatedAt = entry.createdAt;
      safeSet(STORAGE_KEYS.PROJECTS, list);
    }

    const active = getActiveProject();
    if (active && active.id === projectId) {
      active.replies = Array.isArray(active.replies) ? active.replies : [];
      active.replies.push(entry);
      active.updatedAt = entry.createdAt;
      safeSet(STORAGE_KEYS.ACTIVE, active);
    }

    const cloud = getCloud();
    if (cloud && typeof cloud.recordReply === 'function') {
      return Promise.resolve(cloud.recordReply(projectId, entry)).catch(function () { return null; });
    }
    return Promise.resolve(null);
  }

  function getSyncStatus() {
    const cloud = getCloud();
    if (cloud && typeof cloud.getStatus === 'function') {
      return cloud.getStatus();
    }
    return { mode: 'local_only', uid: null, lastError: null };
  }

  function mergeCloudProjects(cloudProjects, deletedIds) {
    if (!Array.isArray(cloudProjects)) return;
    const deletedSet = new Set(Array.isArray(deletedIds) ? deletedIds : []);
    const localList = getProjects().filter(function (p) { return p && p.id && !deletedSet.has(p.id); });
    const byId = {};

    localList.forEach(function (p) {
      byId[p.id] = p;
    });

    cloudProjects.forEach(function (cp) {
      if (!cp || !cp.id || deletedSet.has(cp.id)) return;
      const existing = byId[cp.id];
      if (!existing) {
        byId[cp.id] = cp;
        return;
      }

      const localTime = Date.parse(existing.updatedAt || existing.createdAt || 0) || 0;
      const cloudTime = Date.parse(cp.updatedAt || cp.createdAt || 0) || 0;
      const merged = cloudTime >= localTime ? JSON.parse(JSON.stringify(cp)) : JSON.parse(JSON.stringify(existing));

      if (cp._cloudSnapshotMissing && existing.analysis) {
        merged.analysis = existing.analysis;
        merged.checklist = existing.checklist;
        merged.questions = existing.questions;
        merged.brief = existing.brief;
      }

      const localReplies = Array.isArray(existing.replies) ? existing.replies : [];
      const cloudReplies = Array.isArray(cp.replies) ? cp.replies : [];
      if (localReplies.length > 0 && cloudReplies.length === 0) {
        merged.replies = localReplies;
      }

      byId[cp.id] = merged;
    });

    const mergedList = Object.keys(byId).map(function (k) { return byId[k]; });
    mergedList.sort(function (a, b) {
      const ta = Date.parse(a.updatedAt || a.createdAt || 0) || 0;
      const tb = Date.parse(b.updatedAt || b.createdAt || 0) || 0;
      return tb - ta;
    });

    safeSet(STORAGE_KEYS.PROJECTS, mergedList);

    const active = getActiveProject();
    if (active && active.id) {
      if (deletedSet.has(active.id)) {
        if (mergedList.length > 0) {
          safeSet(STORAGE_KEYS.ACTIVE, mergedList[0]);
        } else {
          clearActiveProject();
        }
      } else if (byId[active.id]) {
        const activeTime = Date.parse(active.updatedAt || active.createdAt || 0) || 0;
        const mergedTime = Date.parse(byId[active.id].updatedAt || byId[active.id].createdAt || 0) || 0;
        if (mergedTime > activeTime) {
          safeSet(STORAGE_KEYS.ACTIVE, byId[active.id]);
        }
      }
    }
  }

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('briefready:cloud-synced', function (e) {
      const detail = e && e.detail ? e.detail : {};
      mergeCloudProjects(detail.projects, detail.deletedIds);
    });
  }

  BR.Storage = {
    generateId: generateId,
    getProjects: getProjects,
    getProjectById: getProjectById,
    saveProject: saveProject,
    deleteProject: deleteProject,
    getActiveProject: getActiveProject,
    setActiveProject: setActiveProject,
    clearActiveProject: clearActiveProject,
    formatShortDate: formatShortDate,
    syncFromCloud: syncFromCloud,
    recordReply: recordReply,
    getSyncStatus: getSyncStatus
  };
})(window);
