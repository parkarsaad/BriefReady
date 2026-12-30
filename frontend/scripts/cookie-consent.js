/* ==========================================================================
   BriefReady — Cookie & Storage Consent Banner + Preferences Modal
   ========================================================================== */

(function (global) {
  'use strict';

  const CONSENT_KEY = 'briefready_cookie_consent_v1';

  function readConsent() {
    try {
      const raw = global.localStorage.getItem(CONSENT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (err) {
      return null;
    }
  }

  function saveConsent(preferences) {
    const payload = {
      essential: true,
      preferences: Boolean(preferences),
      updatedAt: new Date().toISOString()
    };
    try {
      global.localStorage.setItem(CONSENT_KEY, JSON.stringify(payload));
    } catch (err) { /* ignore */ }
    return payload;
  }

  function buildUI() {
    if (document.getElementById('cookie-consent-banner')) return;

    const banner = document.createElement('aside');
    banner.id = 'cookie-consent-banner';
    banner.className = 'cookie-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Cookie and storage consent');
    banner.hidden = true;
    banner.innerHTML =
      '<div class="cookie-banner-inner">' +
        '<div class="cookie-banner-copy">' +
          '<strong class="title-md">Cookies &amp; Database Storage</strong>' +
          '<p class="body-md">BriefReady uses essential cookies and browser storage for Firebase Anonymous Auth and saving your workspace drafts. See our <a href="privacy.html" class="cookie-link">Privacy &amp; Cookie Policy</a> and <a href="terms.html" class="cookie-link">Terms</a>.</p>' +
        '</div>' +
        '<div class="cookie-banner-actions">' +
          '<button type="button" id="cookie-manage-btn" class="btn btn-ghost btn-sm">Manage Preferences</button>' +
          '<button type="button" id="cookie-essential-btn" class="btn btn-secondary btn-sm">Essential Only</button>' +
          '<button type="button" id="cookie-accept-btn" class="btn btn-primary btn-sm">Accept All</button>' +
        '</div>' +
      '</div>';

    const modal = document.createElement('div');
    modal.id = 'cookie-modal-backdrop';
    modal.className = 'cookie-modal-backdrop';
    modal.hidden = true;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'cookie-modal-title');
    modal.innerHTML =
      '<div class="paper-card cookie-modal">' +
        '<div class="cookie-modal-header">' +
          '<h2 id="cookie-modal-title" class="title-lg">Cookie &amp; Storage Preferences</h2>' +
          '<button type="button" id="cookie-modal-close" class="btn btn-ghost btn-icon" aria-label="Close cookie preferences">&times;</button>' +
        '</div>' +
        '<p class="body-md" style="margin-bottom: 14px;">Choose which storage categories BriefReady can use on this device.</p>' +
        '<div class="cookie-pref-list">' +
          '<div class="cookie-pref-item">' +
            '<div>' +
              '<strong class="label-lg">Essential Session &amp; Database Sync</strong>' +
              '<p class="body-md">Required for Firebase Anonymous Auth, active project state, and saving briefs.</p>' +
            '</div>' +
            '<span class="status-pill status-pill--confirmed">Always On</span>' +
          '</div>' +
          '<label class="cookie-pref-item" for="cookie-pref-ui">' +
            '<div>' +
              '<strong class="label-lg">UI &amp; Mode Preferences</strong>' +
              '<p class="body-md">Remembers your selected analysis mode and workspace preferences.</p>' +
            '</div>' +
            '<input type="checkbox" id="cookie-pref-ui" name="cookie-pref-ui" checked>' +
          '</label>' +
        '</div>' +
        '<div class="cookie-modal-actions">' +
          '<button type="button" id="cookie-save-prefs-btn" class="btn btn-primary btn-sm">Save Preferences</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(banner);
    document.body.appendChild(modal);

    const prefCheckbox = document.getElementById('cookie-pref-ui');

    function closeBanner() {
      banner.hidden = true;
    }

    function openModal() {
      const current = readConsent();
      prefCheckbox.checked = current ? Boolean(current.preferences) : true;
      modal.hidden = false;
    }

    function closeModal() {
      modal.hidden = true;
    }

    document.getElementById('cookie-accept-btn').addEventListener('click', function () {
      saveConsent(true);
      closeBanner();
    });

    document.getElementById('cookie-essential-btn').addEventListener('click', function () {
      saveConsent(false);
      closeBanner();
    });

    document.getElementById('cookie-manage-btn').addEventListener('click', openModal);
    document.getElementById('cookie-modal-close').addEventListener('click', closeModal);

    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });

    document.getElementById('cookie-save-prefs-btn').addEventListener('click', function () {
      saveConsent(prefCheckbox.checked);
      closeModal();
      closeBanner();
      if (global.BriefReady && global.BriefReady.UI && typeof global.BriefReady.UI.showToast === 'function') {
        global.BriefReady.UI.showToast('Cookie preferences saved', 'confirmed');
      }
    });

    document.querySelectorAll('[data-open-cookie-settings]').forEach(function (btn) {
      btn.addEventListener('click', openModal);
    });

    if (!readConsent()) {
      banner.hidden = false;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildUI);
  } else {
    buildUI();
  }
})(window);
