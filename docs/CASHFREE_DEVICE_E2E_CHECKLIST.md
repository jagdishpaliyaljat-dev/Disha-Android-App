# Cashfree Android Real-Device E2E Checklist

> **स्थिति:** DishaPYQ अभी पब्लिकली **100% Free (₹0)** मोड में है। जब भी Admin से `monetization_config.vip_enabled = true` करना हो या नया Play Store release भेजना हो, तब वास्तविक Android डिवाइस पर यह चेकलिस्ट पूरी करें।

## 1. Prerequisites
- नवीनतम CI debug/release APK इंस्टॉल (`com.rajexam.prep`, वर्ज़न `>= 1.0.178`)
- Test Supabase यूज़र अकाउंट (गैर-Admin स्टूडेंट)
- Cashfree Sandbox credentials Supabase Edge Function secrets में सेट
- डिवाइस पर कम से कम एक UPI ऐप (PhonePe / Google Pay / Paytm) उपलब्ध
- Smoke test चलाएँ (वैकल्पिक):
  ```bash
  maestro test e2e/maestro/disha-smoke.yaml
  ```

## 2. Happy Path Tests
- [ ] **Plan Display:** `vip_enabled = true` होने पर `/pricing` और `PremiumUpgradeModal` दोनों पर लाइव `subscription_plans` सही कीमत (`₹1`, `₹10`, `₹29`, `₹59`, `₹149`, `₹249`) दिखाते हैं।
- [ ] **₹1 Trial / ₹10 Monthly Checkout:** Buy दबाने पर `create-cashfree-order` ऑर्डर बनाता है और Cashfree native/UPI शीट खुलती है।
- [ ] **UPI App Switch & Return:** PhonePe/GPay पर स्विच करके भुगतान पूरा करें → ऐप पर लौटते ही `verify-cashfree-order` स्वतः चलता है और VIP सक्रिय हो जाता है।
- [ ] **Webhook Activation:** `cashfree-webhook` लॉग्स में HMAC verified `200` दिखता है और `user_subscriptions` + `profiles.is_premium = true` अपडेट होता है।
- [ ] **100% Discount Coupon:** ₹0 final amount होने पर Cashfree checkout खुले बिना सही ऑर्डर/एक्टिवेशन होता है।
- [ ] **Ad-Free VIP:** सक्रिय VIP यूज़र को कोई AdMob banner / interstitial / rewarded gate नहीं दिखता।

## 3. Failure & Edge-Case Tests
- [ ] **User Cancels Payment:** UPI स्क्रीन से वापस आने पर गलत VIP एक्टिवेशन नहीं होता; `Try Again` काम करता है।
- [ ] **App Killed Mid-Checkout:** भुगतान के दौरान ऐप बंद करके दोबारा खोलने पर `Restore` / `cashfree-reconcile` स्टेटस सही सिंक करता है।
- [ ] **Expired Subscription:** `expires_at` बीत जाने के बाद `isUserActivePremium()` `false` देता है और `/pricing` व पेवॉल सही दिखते हैं।
- [ ] **Refund Revocation:** रिफ़ंड webhook के बाद VIP एक्सेस रद्द होता है।
- [ ] **Rate Limit (`429`):** बार-बार तेज़ ऑर्डर/लॉगिन अनुरोधों पर `429` लौटाता है (`public.check_rate_limit`)।

## 4. Sign-Off Table

| Date | Build (`versionName` / `versionCode`) | Android Version / Device | Tested By | Result | Notes |
|---|---|---|---|---|---|
| ____-__-__ | `1.0.178` (`162`) | Android __ / ______ | ______ | ☐ PASS / ☐ FAIL | |
