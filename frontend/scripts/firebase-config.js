/* ==========================================================================
   BriefReady — Firebase Web Configuration
   Public client web identifiers (access control enforced by firestore.rules).
   ========================================================================== */

(function (global) {
  'use strict';

  global.BR = global.BR || {};

  global.BR.FirebaseConfig = {
    enabled: true,
    apiKey: 'your - api key',
    authDomain: 'your domain',
    projectId: 'project id ',
    storageBucket: 'storage',
    messagingSenderId: '1234567890xyz',
    appId: 'your app id '
  };
})(window);
