/* Opnect dashboard workspace loader permanently disabled.
   Dashboard pages now navigate directly to their own HTML pages.
   This guard also neutralizes any older cached page that still references
   this script, preventing a second dashboard or iframe workspace from loading. */
(function () {
  'use strict';
  // Intentionally no navigation interception, iframe creation, or page replacement.
})();
