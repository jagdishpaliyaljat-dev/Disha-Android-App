(function() {
  try {
    var params = new URLSearchParams(window.location.search);
    var isAutoPay = params.get("autopay") === "1" || !!params.get("subscription_id");
    var sessionId = params.get("subs_session_id") ||
      params.get("payment_session_id") ||
      params.get("session_id");
    var subscriptionId = params.get("subscription_id") || "";
    var mode = (params.get("mode") || "production").toLowerCase();

    function fail(title, msg) {
      var spinnerEl = document.querySelector(".spinner");
      if (spinnerEl) spinnerEl.style.display = "none";
      var titleEl = document.getElementById("checkout-title");
      var subtitleEl = document.getElementById("checkout-subtitle");
      var noteEl = document.getElementById("checkout-note");
      if (titleEl) {
        titleEl.style.color = "#f87171";
        titleEl.textContent = title;
      }
      if (subtitleEl) subtitleEl.textContent = msg;
      if (noteEl) noteEl.style.display = "none";
    }

    if (!sessionId || (isAutoPay && !subscriptionId)) {
      fail("त्रुटि: अमान्य पेमेंट सेशन", "पेमेंट सेशन आईडी नहीं मिली। कृपया ऐप से दोबारा प्रयास करें।");
      return;
    }

    if (isAutoPay) {
      var title = document.getElementById("checkout-title");
      var subtitle = document.getElementById("checkout-subtitle");
      if (title) title.textContent = "UPI AutoPay मैंडेट शुरू किया जा रहा है...";
      if (subtitle) subtitle.textContent =
        "₹1 ट्रायल और 7 दिन बाद मासिक रिन्यूअल के लिए UPI मैंडेट सत्यापित करें।";
    }

    function submitDirectCheckoutForm() {
      var actionUrl = mode === "sandbox"
        ? "https://sandbox.cashfree.com/pg/view/sessions/checkout"
        : "https://api.cashfree.com/pg/view/sessions/checkout";
      var form = document.createElement("form");
      form.method = "POST";
      form.action = actionUrl;
      var input = document.createElement("input");
      input.type = "hidden";
      input.name = "payment_session_id";
      input.value = sessionId;
      form.appendChild(input);
      document.body.appendChild(form);
      form.submit();
    }

    function launchCheckout() {
      if (!window.Cashfree) {
        return false;
      }
      try {
        var cashfree = window.Cashfree({ mode: mode });
        if (isAutoPay && typeof cashfree.subscriptionsCheckout === "function") {
          cashfree.subscriptionsCheckout({
            subsSessionId: sessionId,
            redirectTarget: "_self"
          });
          return true;
        }
        if (!isAutoPay && typeof cashfree.checkout === "function") {
          cashfree.checkout({
            paymentSessionId: sessionId,
            redirectTarget: "_self"
          });
          return true;
        }
      } catch (sdkErr) {
        console.error("Cashfree checkout error:", sdkErr);
        if (!isAutoPay) {
          submitDirectCheckoutForm();
          return true;
        }
        fail("Payment Gateway Error", "Please tap the button below to retry.");
        var fb = document.getElementById("fallback-action");
        if (fb) fb.style.display = "block";
        return true;
      }
      return false;
    }

    // Launch checkout as soon as SDK loads, without polling delay
    var cfScript = document.getElementById("cashfree-script");
    if (cfScript) {
      cfScript.addEventListener("load", function() {
        launchCheckout();
      });
    }

    // Check immediately or poll briefly (2.5s), then fast-fallback to official Cashfree POST checkout
    if (!launchCheckout()) {
      var checkCount = 0;
      var interval = setInterval(function() {
        checkCount++;
        if (launchCheckout() || checkCount > 50) {
          clearInterval(interval);
          if (!window.Cashfree && checkCount > 50) {
            if (!isAutoPay) {
              submitDirectCheckoutForm();
              return;
            }
            fail("Slow Network", "Cashfree gateway is taking longer to load. Please tap Retry below.");
            var fb = document.getElementById("fallback-action");
            if (fb) fb.style.display = "block";
          }
        }
      }, 50);
    }

    var retryBtn = document.getElementById("retry-btn");
    if (retryBtn) {
      retryBtn.addEventListener("click", function() {
        if (!launchCheckout() && !isAutoPay) {
          submitDirectCheckoutForm();
        }
      });
    }
    setTimeout(function() {
      if (document.visibilityState === "hidden") return;
      var fb = document.getElementById("fallback-action");
      if (fb) fb.style.display = "block";
    }, 4000);
  } catch (err) {
    console.error("Checkout init error:", err);
  }
})();
