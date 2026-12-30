/* Calls the backend and adds its findings to the browser analysis.
   Browser results are always kept; AI can only add. */
(function (global) {
  'use strict';
  const BR = (global.BriefReady = global.BriefReady || {});
  const KEY = 'briefready_ai_enabled';
  const TOPICS = [/\bbudget\b/i, /\b(deadline|timeline|launch date)\b/i, /\b(hosting|domain)\b/i,
    /\bpayment (gateway|provider|processor)\b/i, /\b(page count|sitemap|number of (product )?pages)\b/i,
    /\b(design direction|brand (guidelines|assets))\b/i, /\b(written copy|content (ownership|responsibilit))/i];

  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const available = () => /^https?:$/.test(global.location.protocol);

  function isEnabled() {
    try { return available() && global.localStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }
  function setEnabled(on) {
    try { global.localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* storage blocked */ }
  }

  function isDuplicate(card, status, quote, analysis) {
    const all = analysis.confirmed.concat(analysis.unclear, analysis.missing);
    const title = norm(card.title);
    if (all.some((i) => norm(i.title) === title)) return true;
    if (TOPICS.some((t) => t.test(card.title) && all.some((i) => t.test(i.title)))) return true;
    /* Same quote is a repeat only within the same status: a follow-up
       question may rightly quote words that are already confirmed. */
    return Boolean(quote) && analysis[status].some((i) => norm(i.quote) === norm(quote));
  }

  function merge(project, result) {
    const a = project.analysis;
    const text = project.originalRequest;
    let added = 0;
    (result.evidenceCards || []).forEach(function (card, n) {
      if (card.sourceType === 'local_js' || !card.title) return;
      let quote = String(card.evidenceQuote || '').trim();
      let start = quote ? text.toLowerCase().indexOf(quote.toLowerCase()) : -1;
      if (start < 0) quote = '';
      else quote = text.slice(start, start + quote.length);
      /* No verified quote means it cannot be shown as confirmed or unclear */
      const status = quote && (card.status === 'confirmed' || card.status === 'unclear') ? card.status : 'missing';
      if (isDuplicate(card, status, quote, a)) return;

      const id = 'ai-' + n;
      const why = String(card.whyUnclearOrMissing || '').replace(/\s*\[Downgraded:[^\]]*\]/, '').trim()
        || 'Needs client confirmation.';
      const item = { id: id, category: card.category || 'Scope', title: card.title + ' (AI)',
        priority: card.priority || 'Medium', question: card.question || 'Could you confirm: ' + card.title + '?' };
      if (status === 'confirmed') {
        Object.assign(item, { description: card.briefText || card.title, quote: quote, start: start,
          end: start + quote.length, sourceType: 'ai',
          deliverable: card.isDeliverable ? card.deliverableName || card.title : null });
      } else if (status === 'unclear') {
        Object.assign(item, { quote: quote, term: quote, whyUnclear: why, start: start, end: start + quote.length });
      } else {
        item.explanation = why;
      }
      a[status].push(item);
      added++;

      const end = start + quote.length;
      if (status !== 'missing' && !a.spans.some((s) => start < s.end && end > s.start)) {
        a.spans.push({ start: start, end: end, quote: quote, status: status, itemId: id, term: quote });
      }
    });

    if (added) {
      project.checklist = BR.Analyzer.buildChecklistFromAnalysis(a);
      project.questions = BR.Questions.generateFromAnalysis(a);
      project.brief = BR.Analyzer.buildBriefFromAnalysis(project);
    }
    return added;
  }

  /* Always resolves with a note for the user; never throws */
  async function enhance(project, signal, mode) {
    const selectedMode = mode || 'auto';
    if (selectedMode === 'mode1') {
      if (!available()) return 'Mode 1 · Local JS analysis only (offline).';
      try {
        const ambRes = await global.fetch('/api/ambiguity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: signal,
          body: JSON.stringify({ originalRequest: project.originalRequest })
        });
        if (ambRes.ok) {
          project.ambiguity = await ambRes.json();
        }
      } catch (e) { /* optional ambiguity check */ }
      project.engine = 'mode1_local_js';
      project.partByPart = [];
      return 'Mode 1 · Local JS analysis only.';
    }

    const endpoint = selectedMode === 'mode2'
      ? '/api/analyze/standard'
      : selectedMode === 'mode3'
        ? '/api/analyze/deep'
        : '/api/analyze';

    try {
      const res = await global.fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: signal,
        body: JSON.stringify({
          originalRequest: project.originalRequest,
          customTitle: project.title,
          localAnalysis: project.analysis
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'server error ' + res.status);

      if (data.ambiguity) {
        project.ambiguity = data.ambiguity;
      }
      if (Array.isArray(data.partByPart)) {
        project.partByPart = data.partByPart;
      } else {
        project.partByPart = [];
      }
      if (data.engine) {
        project.engine = data.engine;
      }

      if (data.runLocally) {
        return 'Mode 1 · Local JS: the request is clear enough that AI was not needed.';
      }
      const added = merge(project, data);
      const engineName = data.engine === 'mode3_deep_analyzer'
        ? 'Mode 3 · Deep Analyzer'
        : data.engine === 'mode2_local_js_gemini'
          ? 'Mode 2 · Standard (Local + Gemini)'
          : 'AI analysis';
      return engineName + ': ' + added + ' finding(s) added. Check AI suggestions before sending.';
    } catch (err) {
      const why = err.name === 'AbortError' ? 'it was skipped or timed out' : String(err.message).slice(0, 160);
      return 'Showing Local JS analysis only. Backend did not run: ' + why;
    }
  }

  BR.AI = { available: available, isEnabled: isEnabled, setEnabled: setEnabled, enhance: enhance, merge: merge };
})(window);
