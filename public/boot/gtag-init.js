window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
gtag('js', new Date());
gtag('config', 'G-4FG18C4EE5', { send_page_view: false, anonymize_ip: true });
(function() {
  var loaded = false;
  function loadGA() {
    if (loaded) return;
    loaded = true;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=G-4FG18C4EE5';
    document.head.appendChild(s);
  }
  window.addEventListener('load', function() {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(loadGA, { timeout: 2500 });
    } else {
      setTimeout(loadGA, 1500);
    }
  }, { once: true });
})();
