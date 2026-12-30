/* ==========================================================================
   BriefReady — Interactive Website Guided Tour Engine
   - On-demand activation only (click "Take a Tour").
   - Renders zero visible UI while inactive.
   - Multi-page continuation strictly during an active tour session.
   - Cleans up all DOM nodes, styles, timers, and listeners on Exit/Finish.
   ========================================================================== */

(function (global) {
  'use strict';

  const BR = (global.BriefReady = global.BriefReady || {});

  function getConfig() {
    return BR.TourConfig || null;
  }

  function getCurrentPageKey() {
    return (document.body && document.body.getAttribute('data-page')) || '';
  }

  function prefersReducedMotion() {
    return Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function safeSessionGet(key) {
    try {
      return global.sessionStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function safeSessionSet(key, value) {
    try {
      global.sessionStorage.setItem(key, value);
    } catch (err) { /* ignore */ }
  }

  function safeSessionRemove(key) {
    try {
      global.sessionStorage.removeItem(key);
    } catch (err) { /* ignore */ }
  }

  function isElementVisible(el) {
    if (!el) return false;
    if (el.hidden) return false;
    const style = global.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  const Tour = {
    active: false,
    paused: false,
    completing: false,
    stepIndex: 0,
    spotlightEl: null,
    panelEl: null,
    currentTarget: null,
    typingTimer: null,
    repositionRaf: null,
    scrollSettleTimer: null,
    teardownTimer: null,
    boundResize: null,
    boundScroll: null,
    boundKeydown: null,
    boundPopstate: null,

    readSession() {
      const cfg = getConfig();
      if (!cfg) return null;
      const raw = safeSessionGet(cfg.storageKey);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.active === true && typeof parsed.stepIndex === 'number') {
          return parsed;
        }
      } catch (err) { /* ignore */ }
      return null;
    },

    writeSession() {
      const cfg = getConfig();
      if (!cfg) return;
      safeSessionSet(cfg.storageKey, JSON.stringify({
        active: true,
        paused: this.paused,
        stepIndex: this.stepIndex
      }));
    },

    clearSession() {
      const cfg = getConfig();
      if (!cfg) return;
      safeSessionRemove(cfg.storageKey);
    },

    start(startIndex) {
      const cfg = getConfig();
      if (!cfg || !cfg.steps || !cfg.steps.length) return;

      // Determine starting step: explicit index, or first step matching current page
      let idx = typeof startIndex === 'number' ? startIndex : -1;
      if (idx < 0) {
        const currentPage = getCurrentPageKey();
        idx = cfg.steps.findIndex(function (s) { return s.page === currentPage; });
        if (idx < 0) idx = 0;
      }

      if (this.teardownTimer) {
        clearTimeout(this.teardownTimer);
        this.teardownTimer = null;
      }

      this.active = true;
      this.paused = false;
      this.completing = false;
      this.stepIndex = Math.max(0, Math.min(cfg.steps.length - 1, idx));
      this.writeSession();

      this.ensureUi();
      this.bindListeners();
      this.showStep(this.stepIndex, 1);
    },

    resumeFromSession() {
      const saved = this.readSession();
      if (!saved) return;

      const cfg = getConfig();
      if (!cfg || !cfg.steps || !cfg.steps.length) return;

      this.active = true;
      this.paused = Boolean(saved.paused);
      this.completing = false;
      this.stepIndex = Math.max(0, Math.min(cfg.steps.length - 1, saved.stepIndex));

      this.ensureUi();
      this.bindListeners();
      this.showStep(this.stepIndex, 1);
    },

    ensureUi() {
      if (!this.spotlightEl) {
        const spot = document.createElement('div');
        spot.className = 'gt-spotlight';
        spot.setAttribute('aria-hidden', 'true');
        document.body.appendChild(spot);
        this.spotlightEl = spot;
      }

      if (!this.panelEl) {
        const panel = document.createElement('aside');
        panel.className = 'gt-panel';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'false');
        panel.setAttribute('aria-label', 'Website guided tour');
        document.body.appendChild(panel);
        this.panelEl = panel;
      }
    },

    bindListeners() {
      if (this.boundResize) return;
      const self = this;

      this.boundResize = function () {
        self.scheduleReposition();
      };
      this.boundScroll = function () {
        self.scheduleReposition();
      };
      this.boundKeydown = function (e) {
        if (!self.active) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          self.exit();
        } else if (self.completing) {
          if (e.key === 'Enter') self.exit();
        } else if (e.key === 'ArrowRight') {
          const tag = (e.target && e.target.tagName) || '';
          if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
            self.next();
          }
        } else if (e.key === 'ArrowLeft') {
          const tag = (e.target && e.target.tagName) || '';
          if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
            self.prev();
          }
        }
      };
      this.boundPopstate = function () {
        if (self.active) self.scheduleReposition();
      };

      global.addEventListener('resize', this.boundResize);
      global.addEventListener('scroll', this.boundScroll, { passive: true });
      global.addEventListener('keydown', this.boundKeydown);
      global.addEventListener('popstate', this.boundPopstate);
    },

    unbindListeners() {
      if (this.boundResize) {
        global.removeEventListener('resize', this.boundResize);
        this.boundResize = null;
      }
      if (this.boundScroll) {
        global.removeEventListener('scroll', this.boundScroll);
        this.boundScroll = null;
      }
      if (this.boundKeydown) {
        global.removeEventListener('keydown', this.boundKeydown);
        this.boundKeydown = null;
      }
      if (this.boundPopstate) {
        global.removeEventListener('popstate', this.boundPopstate);
        this.boundPopstate = null;
      }
    },

    clearTimers() {
      if (this.typingTimer) {
        clearInterval(this.typingTimer);
        this.typingTimer = null;
      }
      if (this.repositionRaf) {
        cancelAnimationFrame(this.repositionRaf);
        this.repositionRaf = null;
      }
      if (this.scrollSettleTimer) {
        clearTimeout(this.scrollSettleTimer);
        this.scrollSettleTimer = null;
      }
    },

    clearTargetClass() {
      if (this.currentTarget) {
        this.currentTarget.classList.remove('gt-active-target');
        this.currentTarget = null;
      }
    },

    navigateToStepPage(step, idx) {
      this.stepIndex = idx;
      this.writeSession();
      // Keep tour clean during page change without leaving stale listeners
      this.clearTimers();
      global.location.href = step.url;
    },

    showStep(idx, direction) {
      const cfg = getConfig();
      if (!cfg) return;
      const steps = cfg.steps;
      const dir = direction === -1 ? -1 : 1;

      if (idx < 0) {
        idx = 0;
      }
      if (idx >= steps.length) {
        this.showCompletion();
        return;
      }

      const step = steps[idx];
      const currentPage = getCurrentPageKey();

      // If this step lives on another page, navigate there seamlessly
      if (step.page !== currentPage) {
        this.navigateToStepPage(step, idx);
        return;
      }

      // Locate real DOM element; skip gracefully if missing/hidden
      const target = document.querySelector(step.selector);
      if (!target || !isElementVisible(target)) {
        const nextIdx = idx + dir;
        if (nextIdx >= 0 && nextIdx < steps.length) {
          this.showStep(nextIdx, dir);
        } else if (dir === 1) {
          this.showCompletion();
        } else {
          this.exit();
        }
        return;
      }

      this.completing = false;
      this.stepIndex = idx;
      this.writeSession();

      this.clearTimers();
      this.clearTargetClass();
      this.currentTarget = target;
      target.classList.add('gt-active-target');

      // Scroll smoothly toward the real element
      const reduced = prefersReducedMotion();
      target.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'center',
        inline: 'nearest'
      });

      // Render panel content
      this.renderStepPanel(step, idx, steps.length);

      // Show spotlight & position immediately, then re-sync after scroll settles
      this.spotlightEl.classList.remove('is-dim-only');
      this.spotlightEl.classList.toggle('is-paused', this.paused);
      this.spotlightEl.classList.add('is-visible');

      this.panelEl.classList.remove('is-centered', 'is-exiting');
      this.positionElements();
      requestAnimationFrame(() => {
        if (this.panelEl) this.panelEl.classList.add('is-visible');
        this.positionElements();
      });
      this.scrollSettleTimer = setTimeout(() => {
        this.positionElements();
      }, 380);
    },

    renderStepPanel(step, idx, total) {
      if (!this.panelEl) return;
      const isLast = idx === total - 1;
      const pct = Math.round(((idx + 1) / total) * 100);
      const escape = this.escapeHtml;

      this.panelEl.innerHTML =
        '<div class="gt-head">' +
          '<div class="gt-meta">' +
            '<span class="gt-step-label">Step ' + (idx + 1) + ' of ' + total + '</span>' +
            '<span class="gt-page-chip">' + escape(step.pageLabel) + '</span>' +
            (this.paused ? '<span class="gt-paused-pill">Paused</span>' : '') +
          '</div>' +
          '<button type="button" class="gt-exit-icon" data-gt-action="exit" aria-label="Exit tour">&times;</button>' +
        '</div>' +
        '<div class="gt-progress-track" aria-hidden="true">' +
          '<div class="gt-progress-fill" style="width: ' + pct + '%;"></div>' +
        '</div>' +
        '<h3 class="gt-title">' + escape(step.title) + '</h3>' +
        '<p class="gt-summary" id="gt-typing-target"></p>' +
        '<div class="gt-details">' +
          '<div class="gt-detail-row">' +
            '<span class="gt-detail-label">Why it’s useful</span>' +
            '<span class="gt-detail-text">' + escape(step.purpose) + '</span>' +
          '</div>' +
          '<div class="gt-detail-row">' +
            '<span class="gt-detail-label">How to use it</span>' +
            '<span class="gt-detail-text">' + escape(step.howToUse) + '</span>' +
          '</div>' +
        '</div>' +
        '<p class="gt-hint">Press Esc anytime to exit. Highlighted elements stay interactive.</p>' +
        '<div class="gt-controls">' +
          '<div class="gt-controls-primary">' +
            '<button type="button" class="gt-btn gt-btn--secondary" data-gt-action="prev"' + (idx === 0 ? ' disabled' : '') + '>Previous</button>' +
            '<div class="gt-controls-right">' +
              '<button type="button" class="gt-btn gt-btn--ghost" data-gt-action="skip">Skip</button>' +
              '<button type="button" class="gt-btn gt-btn--primary" data-gt-action="' + (isLast ? 'finish' : 'next') + '">' +
                (isLast ? 'Finish' : 'Next') +
              '</button>' +
            '</div>' +
          '</div>' +
          '<div class="gt-controls-secondary">' +
            '<button type="button" class="gt-btn gt-btn--ghost" data-gt-action="toggle-pause">' +
              (this.paused ? 'Resume' : 'Pause') +
            '</button>' +
            '<button type="button" class="gt-btn gt-btn--ghost gt-btn--danger" data-gt-action="exit">Exit Tour</button>' +
          '</div>' +
        '</div>';

      this.bindPanelActions();
      this.animateSummaryText(step.summary);
    },

    animateSummaryText(fullText) {
      const targetEl = this.panelEl && this.panelEl.querySelector('#gt-typing-target');
      if (!targetEl) return;

      if (this.typingTimer) {
        clearInterval(this.typingTimer);
        this.typingTimer = null;
      }

      if (prefersReducedMotion() || this.paused) {
        targetEl.textContent = fullText;
        return;
      }

      const words = fullText.split(' ');
      let cursor = 0;
      targetEl.textContent = '';

      const caret = document.createElement('span');
      caret.className = 'gt-cursor';
      caret.setAttribute('aria-hidden', 'true');
      targetEl.appendChild(caret);

      this.typingTimer = setInterval(() => {
        if (!this.active || this.paused) {
          clearInterval(this.typingTimer);
          this.typingTimer = null;
          targetEl.textContent = fullText;
          return;
        }
        if (cursor < words.length) {
          const textNode = document.createTextNode((cursor === 0 ? '' : ' ') + words[cursor]);
          targetEl.insertBefore(textNode, caret);
          cursor += 1;
        } else {
          clearInterval(this.typingTimer);
          this.typingTimer = null;
          if (caret.parentNode) caret.parentNode.removeChild(caret);
        }
      }, 42);
    },

    showCompletion() {
      const cfg = getConfig();
      if (!cfg) return;
      const done = cfg.completion || {
        title: 'You’re all set!',
        message: 'You’ve explored the important features of this website.',
        buttonLabel: 'Start Exploring'
      };

      this.completing = true;
      this.paused = false;
      this.clearTimers();
      this.clearTargetClass();
      this.clearSession();

      if (this.spotlightEl) {
        this.spotlightEl.classList.remove('is-paused');
        this.spotlightEl.classList.add('is-dim-only', 'is-visible');
      }

      if (this.panelEl) {
        this.panelEl.classList.remove('is-exiting');
        this.panelEl.classList.add('is-centered', 'is-visible');
        this.panelEl.innerHTML =
          '<div class="gt-head">' +
            '<span class="gt-step-label" style="background:#ECFDF5;color:#059669;border-color:rgba(5,150,105,0.2);">Tour Complete</span>' +
            '<button type="button" class="gt-exit-icon" data-gt-action="exit" aria-label="Close">&times;</button>' +
          '</div>' +
          '<div class="gt-progress-track" aria-hidden="true">' +
            '<div class="gt-progress-fill" style="width: 100%; background: #059669;"></div>' +
          '</div>' +
          '<div class="gt-complete-wrap">' +
            '<span class="gt-complete-badge" aria-hidden="true">' +
              '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
                '<polyline points="20 6 9 17 4 12"></polyline>' +
              '</svg>' +
            '</span>' +
            '<h3 class="gt-title">' + this.escapeHtml(done.title) + '</h3>' +
            '<p class="gt-summary" style="min-height:0;">' + this.escapeHtml(done.message) + '</p>' +
            '<div class="gt-complete-actions">' +
              '<button type="button" class="gt-btn gt-btn--primary" data-gt-action="exit">' +
                this.escapeHtml(done.buttonLabel) +
              '</button>' +
            '</div>' +
          '</div>';

        this.bindPanelActions();
      }
    },

    bindPanelActions() {
      if (!this.panelEl) return;
      const self = this;
      this.panelEl.querySelectorAll('[data-gt-action]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const action = btn.getAttribute('data-gt-action');
          if (action === 'next' || action === 'skip') {
            self.next();
          } else if (action === 'prev') {
            self.prev();
          } else if (action === 'toggle-pause') {
            self.togglePause();
          } else if (action === 'finish') {
            self.showCompletion();
          } else if (action === 'exit') {
            self.exit();
          }
        });
      });
    },

    next() {
      const cfg = getConfig();
      if (!cfg) return;
      if (this.stepIndex < cfg.steps.length - 1) {
        this.paused = false;
        this.showStep(this.stepIndex + 1, 1);
      } else {
        this.showCompletion();
      }
    },

    prev() {
      if (this.stepIndex > 0) {
        this.paused = false;
        this.showStep(this.stepIndex - 1, -1);
      }
    },

    togglePause() {
      this.paused = !this.paused;
      this.writeSession();
      const cfg = getConfig();
      if (cfg && cfg.steps[this.stepIndex]) {
        this.renderStepPanel(cfg.steps[this.stepIndex], this.stepIndex, cfg.steps.length);
        if (this.spotlightEl) {
          this.spotlightEl.classList.toggle('is-paused', this.paused);
        }
        this.positionElements();
      }
    },

    scheduleReposition() {
      if (!this.active || this.completing || this.repositionRaf) return;
      this.repositionRaf = requestAnimationFrame(() => {
        this.repositionRaf = null;
        this.positionElements();
      });
    },

    positionElements() {
      if (!this.active || this.completing || !this.currentTarget || !this.spotlightEl || !this.panelEl) {
        return;
      }

      const rect = this.currentTarget.getBoundingClientRect();
      const pad = 8;
      const vw = global.innerWidth;
      const vh = global.innerHeight;

      this.spotlightEl.style.top = Math.max(4, rect.top - pad) + 'px';
      this.spotlightEl.style.left = Math.max(4, rect.left - pad) + 'px';
      this.spotlightEl.style.width = Math.min(vw - 8, rect.width + pad * 2) + 'px';
      this.spotlightEl.style.height = Math.min(vh - 8, rect.height + pad * 2) + 'px';

      const cfg = getConfig();
      const step = cfg && cfg.steps[this.stepIndex];
      const preferred = (step && step.placement) || 'bottom';

      const panelRect = this.panelEl.getBoundingClientRect();
      const pw = panelRect.width || Math.min(390, vw - 24);
      const ph = panelRect.height || 260;
      const gap = 16;

      let top = 16;
      let left = 16;

      if (vw < 720) {
        // Mobile / small tablet: anchor neatly at bottom (or top if target is at bottom)
        left = Math.max(10, (vw - pw) / 2);
        if (rect.top > vh * 0.52) {
          top = 14;
        } else {
          top = Math.max(14, vh - ph - 14);
        }
      } else {
        const spaceBelow = vh - rect.bottom - gap;
        const spaceAbove = rect.top - gap;
        const spaceRight = vw - rect.right - gap;
        const spaceLeft = rect.left - gap;

        if (preferred === 'right' && spaceRight >= pw) {
          left = rect.right + gap;
          top = rect.top;
        } else if (preferred === 'left' && spaceLeft >= pw) {
          left = rect.left - pw - gap;
          top = rect.top;
        } else if (preferred === 'top' && spaceAbove >= ph) {
          top = rect.top - ph - gap;
          left = rect.left + (rect.width - pw) / 2;
        } else if (spaceBelow >= ph) {
          top = rect.bottom + gap;
          left = rect.left + (rect.width - pw) / 2;
        } else if (spaceAbove >= ph) {
          top = rect.top - ph - gap;
          left = rect.left + (rect.width - pw) / 2;
        } else if (spaceRight >= pw) {
          left = rect.right + gap;
          top = rect.top;
        } else if (spaceLeft >= pw) {
          left = rect.left - pw - gap;
          top = rect.top;
        } else {
          top = vh - ph - 16;
          left = (vw - pw) / 2;
        }
      }

      left = Math.max(12, Math.min(left, vw - pw - 12));
      top = Math.max(12, Math.min(top, vh - ph - 12));

      this.panelEl.style.top = top + 'px';
      this.panelEl.style.left = left + 'px';
    },

    exit() {
      this.active = false;
      this.paused = false;
      this.completing = false;
      this.clearSession();
      this.clearTimers();
      this.clearTargetClass();
      this.unbindListeners();

      const spot = this.spotlightEl;
      const panel = this.panelEl;
      this.spotlightEl = null;
      this.panelEl = null;

      if (spot) spot.classList.remove('is-visible');
      if (panel) {
        panel.classList.remove('is-visible');
        panel.classList.add('is-exiting');
      }

      const removeNodes = function () {
        if (spot && spot.parentNode) spot.parentNode.removeChild(spot);
        if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
      };

      if (prefersReducedMotion()) {
        removeNodes();
      } else {
        this.teardownTimer = setTimeout(() => {
          removeNodes();
          this.teardownTimer = null;
        }, 230);
      }
    },

    escapeHtml(str) {
      return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }
  };

  function init() {
    // Bind explicit "Take a Tour" triggers only
    document.querySelectorAll('[data-take-tour]').forEach(function (btn) {
      if (btn.getAttribute('data-gt-bound') === '1') return;
      btn.setAttribute('data-gt-bound', '1');
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        Tour.start();
      });
    });

    // Only continue if a user already started a tour and navigated between pages
    if (Tour.readSession()) {
      setTimeout(function () {
        Tour.resumeFromSession();
      }, 180);
    }
  }

  BR.GuidedTour = {
    start: function (idx) { Tour.start(idx); },
    exit: function () { Tour.exit(); }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
