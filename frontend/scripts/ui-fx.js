/* ==========================================================================
   BriefReady — Flagship Motion & Interactive Spotlight Engine
   Cursor-tracked card spotlights, scroll progress, hero preview pulse
   ========================================================================== */

(function (global) {
  'use strict';

  const reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function initScrollProgress() {
    if (document.getElementById('br-scroll-progress')) return;
    const bar = document.createElement('div');
    bar.id = 'br-scroll-progress';
    bar.className = 'scroll-progress-bar';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);

    let ticking = false;
    function update() {
      ticking = false;
      const doc = document.documentElement;
      const max = doc.scrollHeight - global.innerHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, (global.scrollY / max) * 100)) : 0;
      bar.style.width = pct.toFixed(2) + '%';
    }

    global.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    }, { passive: true });
    update();
  }

  const CARD_SELECTORS = '.paper-card, .feature-card, .benefit-card, .bento-card, .status-card, .part-clause-card, .wavora-landscape-panel, .wavora-deck-card, .faq-item, .project-item, .member-card, .workflow-card, .stack-item, .hero-doc-card, .cta-banner';
  const NO_TILT_SELECTORS = '#composer-section, .review-left-pane .paper-card, .workspace-sidebar .paper-card, .brief-layout .paper-card, .legal-doc';

  function bindInteractiveCard(el) {
    if (!el || el.dataset.fxBound === '1') return;
    el.dataset.fxBound = '1';
    el.classList.add('spotlight-surface');

    const allowTilt = !(el.matches && el.matches(NO_TILT_SELECTORS));
    let rafId = null;

    el.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const relX = x / rect.width - 0.5;
      const relY = y / rect.height - 0.5;

      const rotY = (relX * 5).toFixed(2);
      const rotX = (-relY * 5).toFixed(2);
      const moveX = (relX * 5).toFixed(2);
      const moveY = (relY * 5 - 3).toFixed(2);

      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(function () {
        el.style.setProperty('--mx', x.toFixed(1) + 'px');
        el.style.setProperty('--my', y.toFixed(1) + 'px');
        if (allowTilt) {
          el.style.transform =
            'perspective(950px) translate3d(' + moveX + 'px, ' + moveY + 'px, 0) rotateX(' + rotX + 'deg) rotateY(' + rotY + 'deg)';
        }
      });
    }, { passive: true });

    el.addEventListener('pointerleave', function () {
      if (rafId) cancelAnimationFrame(rafId);
      if (allowTilt) {
        el.style.transform = '';
      }
    });
  }

  function initSpotlightSurfaces() {
    if (reduced) return;
    document.querySelectorAll(CARD_SELECTORS).forEach(bindInteractiveCard);

    if ('MutationObserver' in global) {
      const mo = new MutationObserver(function (mutations) {
        mutations.forEach(function (m) {
          m.addedNodes.forEach(function (node) {
            if (node.nodeType !== 1) return;
            if (node.matches && node.matches(CARD_SELECTORS)) {
              bindInteractiveCard(node);
            }
            if (node.querySelectorAll) {
              node.querySelectorAll(CARD_SELECTORS).forEach(bindInteractiveCard);
            }
          });
        });
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }
  }

  function initRevealFallback() {
    const els = document.querySelectorAll('.reveal');
    if (els.length === 0) return;
    if (reduced || !('IntersectionObserver' in global)) {
      els.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    els.forEach(function (el) { io.observe(el); });
  }

  function initHeroShowcase() {
    const heroCard = document.getElementById('hero-visual');
    const pScope = document.getElementById('hv-phrase-scope');
    const pModern = document.getElementById('hv-phrase-modern');
    const cConf = document.getElementById('hv-card-confirmed');
    const cUnc = document.getElementById('hv-card-unclear');
    if (!heroCard || !pScope || !pModern || !cConf || !cUnc) return;

    let activeState = 'confirmed';
    let paused = false;

    function setHeroFocus(mode) {
      activeState = mode;
      cConf.classList.toggle('hero-card--active', mode === 'confirmed');
      cUnc.classList.toggle('hero-card--active', mode === 'unclear');
      pScope.classList.toggle('is-traced', mode === 'confirmed');
      pModern.classList.toggle('is-traced', mode === 'unclear');
    }

    pScope.addEventListener('mouseenter', function () { paused = true; setHeroFocus('confirmed'); });
    cConf.addEventListener('mouseenter', function () { paused = true; setHeroFocus('confirmed'); });
    pModern.addEventListener('mouseenter', function () { paused = true; setHeroFocus('unclear'); });
    cUnc.addEventListener('mouseenter', function () { paused = true; setHeroFocus('unclear'); });

    heroCard.addEventListener('mouseleave', function () { paused = false; });

    setHeroFocus('confirmed');
    if (!reduced) {
      setInterval(function () {
        if (!paused) {
          setHeroFocus(activeState === 'confirmed' ? 'unclear' : 'confirmed');
        }
      }, 3600);
    }
  }

  function initWavoraDeck() {
    const tabs = document.querySelectorAll('[data-deck-tab]');
    const titleEl = document.getElementById('wavora-deck-title');
    const copyEl = document.getElementById('wavora-deck-copy');
    const pScope = document.getElementById('hv-phrase-scope');
    const pModern = document.getElementById('hv-phrase-modern');
    if (tabs.length === 0 || !titleEl || !copyEl) return;

    const states = {
      confirmed: {
        title: 'E-commerce storefront & checkout',
        copy: 'Linked directly to verbatim client phrases: "e-commerce website", "product pages", "online payment".'
      },
      unclear: {
        title: 'Subjective words flagged for clarity',
        copy: '"Modern" and "ASAP" have no concrete benchmarks—ready client questions generated automatically.'
      },
      missing: {
        title: 'Unstated decisions kept visible',
        copy: 'Budget, hosting/domain, payment gateway, and content ownership stay tagged "To be confirmed".'
      }
    };

    function activate(key) {
      const data = states[key] || states.confirmed;
      tabs.forEach(function (t) {
        const match = t.getAttribute('data-deck-tab') === key;
        t.classList.toggle('is-active', match);
        t.setAttribute('aria-selected', match ? 'true' : 'false');
      });
      titleEl.textContent = data.title;
      copyEl.textContent = data.copy;
      if (pScope) pScope.classList.toggle('is-traced', key === 'confirmed');
      if (pModern) pModern.classList.toggle('is-traced', key === 'unclear');
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        activate(tab.getAttribute('data-deck-tab'));
      });
    });
  }

  function initLiveHeroStream() {
    const msgEl = document.getElementById('hero-stream-msg');
    const labelEl = document.getElementById('hero-stream-label');
    const countsEl = document.getElementById('hero-stream-counts');
    const scoreEl = document.getElementById('hero-live-score');
    const routeEl = document.getElementById('hero-live-route');
    if (!msgEl || !labelEl || !countsEl || reduced) return;

    const samples = [
      {
        label: 'Live · E-Commerce Request',
        counts: '3 · 2 · 4',
        score: '87 / 100',
        route: 'Auto-routed to Deep Analyzer',
        html: '"Build an <mark class="phrase-mark phrase-mark--confirmed">e-commerce website</mark> with <mark class="phrase-mark phrase-mark--confirmed">product pages</mark> and <mark class="phrase-mark phrase-mark--confirmed">online payment</mark>. Make it <mark class="phrase-mark phrase-mark--unclear">modern</mark> and finish <mark class="phrase-mark phrase-mark--unclear">ASAP</mark>."<span class="live-cursor" aria-hidden="true"></span>'
      },
      {
        label: 'Live · Booking Portal Request',
        counts: '4 · 2 · 3',
        score: '62 / 100',
        route: 'Auto-routed to Mode 2 Standard',
        html: '"We want a <mark class="phrase-mark phrase-mark--unclear">simple</mark> <mark class="phrase-mark phrase-mark--confirmed">appointment booking app</mark> by <mark class="phrase-mark phrase-mark--unclear">next month</mark> with <mark class="phrase-mark phrase-mark--confirmed">email reminders</mark>."<span class="live-cursor" aria-hidden="true"></span>'
      },
      {
        label: 'Live · Website Redesign Request',
        counts: '4 · 3 · 5',
        score: '74 / 100',
        route: 'Auto-routed to Deep Analyzer',
        html: '"We need a <mark class="phrase-mark phrase-mark--confirmed">website redesign</mark> with a <mark class="phrase-mark phrase-mark--confirmed">contact form</mark> and <mark class="phrase-mark phrase-mark--confirmed">pricing page</mark>. Make it <mark class="phrase-mark phrase-mark--unclear">sleek</mark> and <mark class="phrase-mark phrase-mark--unclear">user-friendly</mark>."<span class="live-cursor" aria-hidden="true"></span>'
      }
    ];

    let idx = 0;
    setInterval(function () {
      idx = (idx + 1) % samples.length;
      const item = samples[idx];
      msgEl.classList.remove('message-swap-in');
      void msgEl.offsetWidth;
      msgEl.innerHTML = item.html;
      msgEl.classList.add('message-swap-in');
      labelEl.textContent = item.label;
      countsEl.textContent = item.counts;
      if (scoreEl) scoreEl.textContent = item.score;
      if (routeEl) routeEl.textContent = item.route;
    }, 5200);
  }

  function initWhatWhyWhenGuide() {
    const timeline = document.getElementById('hero-www-timeline');
    const whatEl = document.getElementById('www-what-text');
    const whyEl = document.getElementById('www-why-text');
    const whenEl = document.getElementById('www-when-text');
    const boxEl = document.getElementById('hero-www-box');

    if (timeline && whatEl && whyEl && whenEl && boxEl) {
      const steps = [
        {
          what: 'Paste the raw client email or chat message',
          why: 'Separates verified facts from vague assumptions',
          when: 'Right when a new client inquiry arrives'
        },
        {
          what: 'Run Auto (Ambiguity Meter) to score 0–100',
          why: 'Flags subjective words like "modern" and missing anchors',
          when: 'Before estimating hours or pricing'
        },
        {
          what: 'Copy prioritised questions & record replies',
          why: 'Turns every Unclear or Missing item into Confirmed scope',
          when: 'Before sending your final project quote'
        },
        {
          what: 'Click Save Project & open Editable Brief',
          why: 'Syncs to Firebase database with PDF-ready deliverables',
          when: 'At kickoff and client sign-off'
        }
      ];

      const stepBtns = timeline.querySelectorAll('[data-www-step]');
      let cur = 0;
      let paused = false;

      function setStep(i) {
        cur = i % steps.length;
        const s = steps[cur];
        stepBtns.forEach(function (btn, idx) {
          btn.classList.toggle('is-active-step', idx === cur);
        });
        boxEl.classList.remove('message-swap-in');
        void boxEl.offsetWidth;
        whatEl.textContent = s.what;
        whyEl.textContent = s.why;
        whenEl.textContent = s.when;
        boxEl.classList.add('message-swap-in');
      }

      stepBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          paused = true;
          setStep(Number(btn.getAttribute('data-www-step') || 0));
        });
      });

      if (!reduced) {
        setInterval(function () {
          if (!paused) setStep((cur + 1) % steps.length);
        }, 3800);
      }
    }
  }

  function boot() {
    initScrollProgress();
    initSpotlightSurfaces();
    initRevealFallback();
    initHeroShowcase();
    initWavoraDeck();
    initLiveHeroStream();
    initWhatWhyWhenGuide();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
