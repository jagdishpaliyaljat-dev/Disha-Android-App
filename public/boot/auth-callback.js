(function() {
  var hash = window.location.hash || '';
  var search = window.location.search || '';
  var combined = hash ? (search ? hash + '&' + search.substring(1) : hash) : search;
  var primaryDeepLink = 'com.rajexam.prep://auth-callback' + combined;
  var intentDeepLink = 'intent://auth-callback' + combined + '#Intent;scheme=com.rajexam.prep;package=com.rajexam.prep;end';
  var fallbackDeepLink = 'disha2020://auth-callback' + combined;

  var params = new URLSearchParams(search || (hash.charAt(0) === '#' ? '?' + hash.substring(1) : ''));
  var errDesc = params.get('error_description') || params.get('error');
  if (errDesc) {
    var titleEl = document.getElementById('title');
    var subEl = document.getElementById('subtitle');
    var spinEl = document.getElementById('spinner');
    if (titleEl) titleEl.textContent = 'Sign-In Incomplete';
    if (subEl) subEl.textContent = 'Returning to the Disha PYQ app...';
    if (spinEl) spinEl.style.display = 'none';
  }

  var isAndroid = /Android/i.test(navigator.userAgent || '');
  var btn = document.getElementById('deepLinkBtn');
  if (btn) {
    btn.href = primaryDeepLink;
    btn.onclick = function(e) {
      e.preventDefault();
      try {
        window.location.href = primaryDeepLink;
      } catch (_) {}
      setTimeout(function() {
        try {
          window.location.href = isAndroid ? intentDeepLink : fallbackDeepLink;
        } catch (_) {}
      }, 400);
      setTimeout(function() {
        try {
          window.location.href = fallbackDeepLink;
        } catch (_) {}
      }, 1000);
    };
  }

  // Automatically trigger app launch
  try {
    window.location.replace(primaryDeepLink);
  } catch (e) {
    try {
      window.location.href = primaryDeepLink;
    } catch (_) {}
  }

  // Android intent:// fallback (reliable in Chrome Custom Tabs)
  setTimeout(function() {
    try {
      window.location.href = isAndroid ? intentDeepLink : fallbackDeepLink;
    } catch (_) {}
  }, 450);

  // Secondary custom scheme fallback
  setTimeout(function() {
    try {
      window.location.href = fallbackDeepLink;
    } catch (_) {}
  }, 1100);
})();
