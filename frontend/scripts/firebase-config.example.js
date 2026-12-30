/* ==========================================================================
   BriefReady — Firebase Web Configuration (Example Template)
   Copy to firebase-config.js and replace placeholders to enable Cloud Sync.
   ========================================================================== */

(function (global) {
  'use strict';

  global.BR = global.BR || {};

  global.BR.FirebaseConfig = {
    enabled: false,
    apiKey: 'YOUR_API_KEY',
    authDomain: 'YOUR_PROJECT.firebaseapp.com',
    projectId: 'YOUR_PROJECT_ID',
    storageBucket: 'YOUR_PROJECT.firebasestorage.app',
    messagingSenderId: 'YOUR_SENDER_ID',
    appId: 'YOUR_APP_ID'
  };
})(window);
