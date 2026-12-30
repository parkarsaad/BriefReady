/* ==========================================================================
   BriefReady — Guided Tour Step Configuration (Data Only)
   Every selector maps to a real, existing element on the website.
   Explanations answer: What is this? Why is it useful? How can I use it?
   ========================================================================== */

(function (global) {
  'use strict';

  const TOUR_STEPS = [
    /* ---------- HOME (index.html) ---------- */
    {
      page: 'landing',
      url: 'index.html',
      pageLabel: 'Home',
      selector: '.site-header .nav-toggle-bar',
      title: 'Main Navigation',
      summary: 'Use this bar to jump between sections on the home page or switch straight to the Team page.',
      purpose: 'Helps you move quickly through the overview without scrolling endlessly.',
      howToUse: 'Click Overview, How It Works, Features, Benefits, or Team to jump right there.',
      placement: 'bottom'
    },
    {
      page: 'landing',
      url: 'index.html',
      pageLabel: 'Home',
      selector: '#overview .hero-actions',
      title: 'Start a Brief or Try a Sample',
      summary: 'These two buttons take you directly into the working app—either blank or pre-loaded with a realistic client message.',
      purpose: 'Lets you test BriefReady immediately without creating an account.',
      howToUse: 'Click "Create Your Brief" to paste your own message, or "Try Sample Request" to explore with an example.',
      placement: 'bottom'
    },
    {
      page: 'landing',
      url: 'index.html',
      pageLabel: 'Home',
      selector: '.wavora-landscape-panel',
      title: 'Ambiguity Radar Preview',
      summary: 'A visual preview of how BriefReady scores unclear language and routes requests to the right analysis level.',
      purpose: 'Shows why vague words like "modern" or "ASAP" raise project risk before you quote.',
      howToUse: 'Click any of the four steps underneath to preview What, Why, and When at each stage.',
      placement: 'right'
    },
    {
      page: 'landing',
      url: 'index.html',
      pageLabel: 'Home',
      selector: '#how-it-works .grid-3',
      title: 'How It Works in Three Steps',
      summary: 'An overview of the core workflow: paste the raw message, review flagged gaps, and export a clear brief.',
      purpose: 'Gives you the full picture of what happens from first message to final sign-off.',
      howToUse: 'Scan these three steps anytime you want a quick reminder of the process.',
      placement: 'top'
    },
    {
      page: 'landing',
      url: 'index.html',
      pageLabel: 'Home',
      selector: '#features .bento-showcase',
      title: 'Core Tools Overview',
      summary: 'Highlights the main tools inside BriefReady: Evidence Trace, Ambiguity Meter, Vague Word Lens, and Close the Gap.',
      purpose: 'Explains how BriefReady keeps requirements honest and tied to the client’s own words.',
      howToUse: 'Review each card here, then continue the tour to see these tools in the Workspace.',
      placement: 'top'
    },
    {
      page: 'landing',
      url: 'index.html',
      pageLabel: 'Home',
      selector: '#faq .faq-list',
      title: 'Common Questions',
      summary: 'Short answers about analysis modes, privacy, saving projects, and exporting your brief.',
      purpose: 'Clears up common questions before you start working on a real client request.',
      howToUse: 'Click any question row to expand or collapse the answer.',
      placement: 'top'
    },

    /* ---------- WORKSPACE (workspace.html) ---------- */
    {
      page: 'workspace',
      url: 'workspace.html',
      pageLabel: 'Workspace',
      selector: '#workspace-nav-toggle',
      title: 'Workspace Section Switcher',
      summary: 'Move between Request, Analysis, Questions, and the Editable Brief inside one focused toolbar.',
      purpose: 'Keeps every stage of reviewing a client request one click away.',
      howToUse: 'Click Request to edit the message, Analysis or Questions after running a check, or Brief to edit and export.',
      placement: 'bottom'
    },
    {
      page: 'workspace',
      url: 'workspace.html',
      pageLabel: 'Workspace',
      selector: '#composer-section',
      title: 'Client Project Request',
      summary: 'This is your main input area where you paste an email, chat thread, or call summary from a client.',
      purpose: 'Keeps the client’s original wording intact so every confirmed requirement can be traced to a real quote.',
      howToUse: 'Type or paste a message here, or pick E-Commerce Store, Booking Portal, or Website Redesign to load an example.',
      placement: 'top'
    },
    {
      page: 'workspace',
      url: 'workspace.html',
      pageLabel: 'Workspace',
      selector: '#analysis-mode-select',
      title: 'Analysis Mode & Analyse Button',
      summary: 'Choose Auto (Ambiguity Meter) or manually pick Mode 1, Mode 2, or Mode 3 before analysing.',
      purpose: 'Scores unclear terms from 0 to 100 and selects the matching analysis engine. Note: AI modes depend on the backend being running.',
      howToUse: 'Leave it on Auto for most messages, then click "Analyse Request" to inspect confirmed, unclear, and missing details.',
      placement: 'top'
    },
    {
      page: 'workspace',
      url: 'workspace.html',
      pageLabel: 'Workspace',
      selector: '.workspace-sidebar',
      title: 'Recent Projects & Status Guide',
      summary: 'Displays your saved projects on top and explains the Confirmed, Unclear, and Missing labels below.',
      purpose: 'Makes it easy to resume earlier projects and understand how each requirement is classified.',
      howToUse: 'Click "New" to start fresh, or click any saved project to reload it. Saving to cloud sync uses an anonymous Firebase session when configured.',
      placement: 'right'
    },

    /* ---------- EDITABLE BRIEF (brief.html) ---------- */
    {
      page: 'brief',
      url: 'brief.html',
      pageLabel: 'Brief Editor',
      selector: '.brief-subheader-actions',
      title: 'Save, Copy & Export PDF',
      summary: 'The action bar for saving your edits, copying the brief text, or printing and saving it as a PDF.',
      purpose: 'Lets you share a clean, honest brief with your client without reformatting anything.',
      howToUse: 'Click Save to store changes, Copy Brief for email/chat, or Print / Save as PDF to export.',
      placement: 'bottom'
    },

    /* ---------- TEAM (team.html) ---------- */
    {
      page: 'team',
      url: 'team.html',
      pageLabel: 'Team',
      selector: '#team-nav-toggle',
      title: 'Team Page Sections',
      summary: 'Quick links to explore Our Story, Team, How We Work, and our core Principles.',
      purpose: 'Shows who built BriefReady and the evidence-first principles behind the product.',
      howToUse: 'Click any section label to scroll directly to it.',
      placement: 'bottom'
    },

    /* ---------- SHARED FOOTER ---------- */
    {
      page: 'team',
      url: 'team.html',
      pageLabel: 'Team',
      selector: '.site-footer',
      title: 'Site Footer & Policies',
      summary: 'Quick links to every page plus Terms, Privacy, and Cookie Settings.',
      purpose: 'Keeps navigation and storage preferences accessible from the bottom of any page.',
      howToUse: 'Click any link to jump to that page, or click Cookie Settings to adjust storage preferences.',
      placement: 'top'
    }
  ];

  global.BriefReady = global.BriefReady || {};
  global.BriefReady.TourConfig = {
    storageKey: 'briefready_guided_tour_v2',
    steps: TOUR_STEPS,
    completion: {
      title: 'You’re all set!',
      message: 'You’ve explored the important sections of BriefReady. You can now navigate, review client requests, and build clear project briefs with confidence.',
      buttonLabel: 'Start Exploring'
    }
  };
})(window);
