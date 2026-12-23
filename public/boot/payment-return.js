(function () {
  var params = new URLSearchParams(window.location.search);
  var orderId = params.get("order_id") || "";
  var subscriptionId = params.get("subscription_id") || "";
  var autopay = params.get("autopay") || "";
  var isApp = params.get("platform") === "app";

  var q = new URLSearchParams();
  if (orderId) q.set("order_id", orderId);
  if (subscriptionId) q.set("subscription_id", subscriptionId);
  if (autopay) q.set("autopay", autopay);
  var qs = q.toString();

  var customSchemeUrl = "disha2020://payment-callback" + (qs ? "?" + qs : "");
  var webUrl = "/" + (qs ? "?" + qs : "");

  var appBtn = document.getElementById("open-app-btn");
  var webBtn = document.getElementById("open-web-btn");
  if (appBtn) {
    appBtn.setAttribute("href", customSchemeUrl);
    if (!isApp) appBtn.style.display = "none";
  }
  if (webBtn) webBtn.setAttribute("href", webUrl);

  var isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
  if (isApp && isMobile) {
    try {
      window.location.replace(customSchemeUrl);
    } catch (e) {}
  } else {
    window.location.replace(webUrl);
  }
})();
