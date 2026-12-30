/* ==========================================================================
   BriefReady — Section 9 Firestore Schema Mapper
   Maps local project objects into normalized Projects, Items (8 weighted
   fields totaling 17), Replies, and Evidence documents.
   ========================================================================== */

(function (global) {
  'use strict';

  global.BR = global.BR || {};

  const FIELD_DEFS = [
    { key: 'deliverables', label: 'Deliverables', weight: 3 },
    { key: 'deadline', label: 'Deadline', weight: 3 },
    { key: 'definition_of_done', label: 'Definition of done', weight: 3 },
    { key: 'features', label: 'Features', weight: 2 },
    { key: 'content_owner', label: 'Content owner', weight: 2 },
    { key: 'budget', label: 'Budget', weight: 2 },
    { key: 'design', label: 'Design', weight: 1 },
    { key: 'hosting', label: 'Hosting', weight: 1 }
  ];

  const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

  function utf8Bytes(str) {
    const s = String(str == null ? '' : str);
    if (encoder) {
      return encoder.encode(s).length;
    }
    // Fallback for environments without TextEncoder
    let bytes = 0;
    for (const ch of s) {
      const cp = ch.codePointAt(0);
      if (cp <= 0x7f) bytes += 1;
      else if (cp <= 0x7ff) bytes += 2;
      else if (cp <= 0xffff) bytes += 3;
      else bytes += 4;
    }
    return bytes;
  }

  function truncateUtf8(str, maxBytes) {
    const s = String(str == null ? '' : str);
    if (!maxBytes || maxBytes <= 0) return '';
    if (utf8Bytes(s) <= maxBytes) return s;

    let out = '';
    let used = 0;
    for (const ch of s) {
      const chBytes = utf8Bytes(ch);
      if (used + chBytes > maxBytes) break;
      out += ch;
      used += chBytes;
    }
    return out;
  }

  function sanitizeDocId(raw) {
    let cleaned = String(raw == null ? '' : raw)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/^_+/, '')
      .replace(/_+$/, '');
    if (cleaned.length > 120) {
      cleaned = cleaned.slice(0, 120).replace(/_+$/, '');
    }
    return cleaned || 'doc';
  }

  function stripUndefined(value) {
    if (value === undefined) return null;
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) {
      return value.map(function (item) {
        return item === undefined ? null : stripUndefined(item);
      });
    }
    const out = {};
    Object.keys(value).forEach(function (k) {
      const v = value[k];
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    });
    return out;
  }

  function stableHash(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function normalizeIso(iso, fallbackIso) {
    if (typeof iso === 'string' && iso.trim()) {
      const parsed = Date.parse(iso);
      if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
    }
    return fallbackIso;
  }

  function mapItemToFieldKeys(item) {
    const id = String(item.id || '').toLowerCase();
    const cat = String(item.category || '').toLowerCase();
    const title = String(item.title || '').toLowerCase();

    // Lumped hosting + definition of done item in request-analyzer.js
    if (id === 'miss-hosting' || (title.includes('hosting') && title.includes('definition of done'))) {
      return ['hosting', 'definition_of_done'];
    }

    if (id === 'detail-hosting' || cat === 'technical & hosting' || title.includes('hosting') || title.includes('domain')) {
      return ['hosting'];
    }

    if (title.includes('definition of done') || title.includes('sign-off') || cat === 'definition_of_done') {
      return ['definition_of_done'];
    }

    if (
      id === 'miss-timeline' ||
      id === 'detail-date' ||
      id === 'vague-asap' ||
      id === 'vague-next-month' ||
      cat === 'dates' ||
      cat === 'timeline'
    ) {
      return ['deadline'];
    }

    if (
      id === 'miss-budget' ||
      id === 'detail-budget' ||
      id === 'vague-budget' ||
      cat === 'budget'
    ) {
      return ['budget'];
    }

    if (
      id === 'miss-visual' ||
      id === 'detail-brand' ||
      id === 'vague-modern' ||
      id === 'vague-minimal' ||
      cat === 'design & ux' ||
      cat === 'design'
    ) {
      return ['design'];
    }

    if (
      id === 'miss-copy' ||
      id === 'detail-client-photos' ||
      id === 'detail-client-copy' ||
      cat === 'responsibilities' ||
      cat === 'content_owner'
    ) {
      return ['content_owner'];
    }

    if (
      id.indexOf('feat-') === 0 ||
      id === 'vague-simple' ||
      id === 'detail-payment-provider' ||
      id === 'miss-payment-provider' ||
      cat === 'features'
    ) {
      return ['features'];
    }

    if (
      id.indexOf('type-') === 0 ||
      id === 'detail-pages' ||
      id === 'miss-pages' ||
      id === 'vague-open-ended' ||
      cat === 'deliverables'
    ) {
      return ['deliverables'];
    }

    if (cat === 'constraints') {
      if (title.includes('budget')) return ['budget'];
      if (title.includes('design') || title.includes('visual') || title.includes('brand')) return ['design'];
      if (title.includes('mobile') || title.includes('seo') || title.includes('payment')) return ['features'];
    }

    return ['deliverables'];
  }

  function normalizeVerificationStatus(rawStatus, downgraded) {
    if (downgraded === true) return 'needs_review';
    const s = String(rawStatus || '').toLowerCase();
    if (s === 'verified' || s === 'verified_exact' || s === 'verified_fuzzy') return 'verified';
    if (s === 'needs_review' || s === 'downgraded_not_found') return 'needs_review';
    if (s === 'unverified' || s === 'not_applicable') return 'unverified';
    return 'verified';
  }

  function mapProjectToSection9(project, ownerUid) {
    const src = project && typeof project === 'object' ? project : {};
    const nowIso = new Date().toISOString();
    const projectId = sanitizeDocId(src.id || ('proj_' + Date.now().toString(36)));
    const createdAt = normalizeIso(src.createdAt, nowIso);
    const updatedAt = normalizeIso(src.updatedAt, createdAt);

    const rawTitle = String(src.title || '').trim() || 'Untitled Project';
    const title = truncateUtf8(rawTitle, 200);
    const originalRequest = truncateUtf8(String(src.originalRequest || ''), 50000);

    const analysis = src.analysis && typeof src.analysis === 'object' ? src.analysis : {};
    const confirmedList = Array.isArray(analysis.confirmed) ? analysis.confirmed : [];
    const unclearList = Array.isArray(analysis.unclear) ? analysis.unclear : [];
    const missingList = Array.isArray(analysis.missing) ? analysis.missing : [];
    const evidenceCards = Array.isArray(src.evidenceCards) ? src.evidenceCards : [];

    // Bucket items into the 8 weighted requirement fields
    const fieldBuckets = {};
    FIELD_DEFS.forEach(function (def) {
      fieldBuckets[def.key] = [];
    });

    const normalizedEntries = [];

    confirmedList.forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      normalizedEntries.push({
        raw: item,
        id: String(item.id || 'conf'),
        status: 'Confirmed',
        title: item.title || '',
        value: item.description || item.quote || item.title || null,
        quote: item.quote || null,
        start: typeof item.start === 'number' ? item.start : null,
        end: typeof item.end === 'number' ? item.end : null,
        sourceType: item.sourceType || 'extracted',
        verificationStatus: 'verified',
        downgraded: false,
        edited: item.sourceType === 'client_answer'
      });
    });

    unclearList.forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      normalizedEntries.push({
        raw: item,
        id: String(item.id || 'unc'),
        status: 'Unclear',
        title: item.title || '',
        value: item.whyUnclear || item.quote || item.title || null,
        quote: item.quote || item.term || null,
        start: typeof item.start === 'number' ? item.start : null,
        end: typeof item.end === 'number' ? item.end : null,
        sourceType: 'extracted',
        verificationStatus: 'needs_review',
        downgraded: false,
        edited: false
      });
    });

    missingList.forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      normalizedEntries.push({
        raw: item,
        id: String(item.id || 'miss'),
        status: 'Missing',
        title: item.title || '',
        value: null,
        quote: null,
        start: null,
        end: null,
        sourceType: 'missing',
        verificationStatus: 'unverified',
        downgraded: false,
        edited: false
      });
    });

    // Optional future backend evidenceCards[]
    evidenceCards.forEach(function (card) {
      if (!card || typeof card !== 'object') return;
      const stLower = String(card.status || '').toLowerCase();
      const status = stLower === 'confirmed' ? 'Confirmed' : stLower === 'unclear' ? 'Unclear' : 'Missing';
      normalizedEntries.push({
        raw: card,
        id: String(card.id || 'card'),
        status: status,
        title: card.title || '',
        value: status === 'Missing' ? null : (card.briefText || card.evidenceQuote || card.title || null),
        quote: card.evidenceQuote || null,
        start: typeof card.start === 'number' ? card.start : null,
        end: typeof card.end === 'number' ? card.end : null,
        sourceType: card.sourceType || 'original_request',
        verificationStatus: normalizeVerificationStatus(card.verificationStatus, card.downgraded),
        downgraded: Boolean(card.downgraded),
        edited: false
      });
    });

    normalizedEntries.forEach(function (entry) {
      const keys = mapItemToFieldKeys(entry.raw);
      keys.forEach(function (k) {
        if (fieldBuckets[k]) {
          fieldBuckets[k].push(entry);
        }
      });
    });

    // Rollup into the exact 8 weighted Item docs (total weight = 17)
    let weightedUnresolved = 0;
    const itemDocs = FIELD_DEFS.map(function (def) {
      const hits = fieldBuckets[def.key];
      let status = 'Missing';
      let value = null;
      let edited = false;

      if (hits.length > 0) {
        const hasUnclear = hits.some(function (h) { return h.status === 'Unclear'; });
        const hasConfirmed = hits.some(function (h) { return h.status === 'Confirmed'; });
        if (hasUnclear) {
          status = 'Unclear';
        } else if (hasConfirmed) {
          status = 'Confirmed';
        } else {
          status = 'Missing';
        }

        const chosen = hits.filter(function (h) { return h.status === status && h.value; });
        if (chosen.length > 0) {
          value = truncateUtf8(chosen.map(function (h) { return h.value; }).join(' | '), 2000);
        }
        edited = hits.some(function (h) { return Boolean(h.edited); });
      }

      if (status === 'Unclear') {
        weightedUnresolved += 0.5 * def.weight;
      } else if (status === 'Missing') {
        weightedUnresolved += 1 * def.weight;
      }

      return stripUndefined({
        id: def.key,
        projectId: projectId,
        fieldKey: def.key,
        label: def.label,
        weight: Number(def.weight),
        status: status,
        value: value,
        edited: Boolean(edited),
        updatedAt: updatedAt
      });
    });

    const rawScore = (weightedUnresolved / 17) * 100;
    const ambiguityScore = Number.isFinite(rawScore)
      ? Math.max(0, Math.min(100, Math.round(rawScore)))
      : 100;

    // Build ReplyDocs and EvidenceDocs
    const replyMap = {};
    const evidenceMap = {};

    function addReplyAndEvidence(itemId, replyTextRaw, explicitReplyId, replyCreatedAt) {
      const trimmedReply = String(replyTextRaw == null ? '' : replyTextRaw).trim();
      if (!trimmedReply) return;
      const safeItemId = sanitizeDocId(itemId || 'item');
      const replyText = truncateUtf8(trimmedReply, 20000);
      const rawReplyId = explicitReplyId || ('rep_' + safeItemId + '_' + stableHash(safeItemId + ':' + trimmedReply.toLowerCase()));
      const replyId = sanitizeDocId(rawReplyId);

      if (!replyMap[replyId]) {
        replyMap[replyId] = stripUndefined({
          id: replyId,
          projectId: projectId,
          itemId: safeItemId,
          replyText: replyText,
          createdAt: normalizeIso(replyCreatedAt, updatedAt)
        });
      }

      const evSourceType = 'client_reply';
      const evId = sanitizeDocId('ev_' + safeItemId + '_' + evSourceType);
      evidenceMap[evId] = stripUndefined({
        id: evId,
        projectId: projectId,
        itemId: safeItemId,
        quote: truncateUtf8(replyText, 2000),
        start: null,
        end: null,
        sourceType: evSourceType,
        verificationStatus: 'verified',
        downgraded: false
      });
    }

    // 1. Original request / backend evidence (skip missing items with no quote and no client answer)
    normalizedEntries.forEach(function (entry) {
      if (entry.sourceType === 'client_answer') {
        addReplyAndEvidence(entry.id, entry.quote || entry.value, null, updatedAt);
        return;
      }

      if (entry.status === 'Missing' && !entry.quote) {
        return;
      }

      const safeItemId = sanitizeDocId(entry.id || 'item');
      const evSourceType = 'original_request';
      const evId = sanitizeDocId('ev_' + safeItemId + '_' + evSourceType);
      const quoteStr = entry.quote ? truncateUtf8(String(entry.quote), 2000) : null;
      if (!quoteStr) return;

      evidenceMap[evId] = stripUndefined({
        id: evId,
        projectId: projectId,
        itemId: safeItemId,
        quote: quoteStr,
        start: entry.start,
        end: entry.end,
        sourceType: evSourceType,
        verificationStatus: entry.verificationStatus,
        downgraded: Boolean(entry.downgraded)
      });
    });

    // 2. Explicit project.replies[]
    const explicitReplies = Array.isArray(src.replies) ? src.replies : [];
    explicitReplies.forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      addReplyAndEvidence(
        r.itemId || r.fieldKey || 'general',
        r.replyText || r.text || r.answer || '',
        r.id || r.replyId || null,
        r.createdAt
      );
    });

    const replyDocs = Object.keys(replyMap).map(function (k) { return replyMap[k]; });
    const evidenceDocs = Object.keys(evidenceMap).map(function (k) { return evidenceMap[k]; });

    // Build clientSnapshot (omit if > 900,000 UTF-8 bytes)
    const snapshotObj = stripUndefined({
      analysis: src.analysis || { confirmed: [], unclear: [], missing: [], needsReview: [], spans: [] },
      checklist: Array.isArray(src.checklist) ? src.checklist : [],
      questions: Array.isArray(src.questions) ? src.questions : [],
      brief: src.brief || null,
      replies: explicitReplies,
      ambiguity: src.ambiguity || null,
      partByPart: Array.isArray(src.partByPart) ? src.partByPart : [],
      engine: src.engine || null
    });

    const snapshotBytes = utf8Bytes(JSON.stringify(snapshotObj));
    const snapshotTruncated = snapshotBytes > 900000;

    const projectDoc = stripUndefined({
      id: projectId,
      ownerUid: ownerUid || null,
      title: title,
      originalRequest: originalRequest,
      ambiguityScore: ambiguityScore,
      createdAt: createdAt,
      updatedAt: updatedAt,
      snapshotTruncated: snapshotTruncated
    });

    if (!snapshotTruncated) {
      projectDoc.clientSnapshot = snapshotObj;
    }

    return {
      projectDoc: projectDoc,
      itemDocs: itemDocs,
      replyDocs: replyDocs,
      evidenceDocs: evidenceDocs
    };
  }

  global.BR.FirebaseMapper = {
    FIELD_DEFS: FIELD_DEFS,
    utf8Bytes: utf8Bytes,
    truncateUtf8: truncateUtf8,
    sanitizeDocId: sanitizeDocId,
    mapProjectToSection9: mapProjectToSection9
  };
})(window);
