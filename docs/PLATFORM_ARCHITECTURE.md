# DISHA PYQ — Two-Repository Platform Architecture

Updated: **2026-12-27**

This document explains how the two DISHA PYQ repositories, Cloudflare Pages projects, DNS records, and external services work together.

---

## 1. Repository Ownership

| Surface | Repository | Cloudflare Pages Project | Live URL |
|---|---|---|---|
| **Main SEO Website & Exam Guides** | [`jagdishpaliyaljat-dev/dishapyq-website`](https://github.com/jagdishpaliyaljat-dev/dishapyq-website) | `dishapyq-website` | `https://dishapyq.online` (`www` → 301 apex) |
| **Complete Web App / PWA** | **`jagdishpaliyaljat-dev/Disha-Android-App`** *(this repo)* | `dishapyq` (`dishapyq.pages.dev`) | `https://app.dishapyq.online` |
| **Android Native App** | **`jagdishpaliyaljat-dev/Disha-Android-App`** *(this repo)* | Google Play Store | `com.rajexam.prep` |
| **Curriculum & Media CDN** | Synced via `scripts/sync_r2_curriculum.mjs` | Cloudflare R2 | `https://cdn.dishapyq.online` |

---

## 2. Cloudflare DNS & SEO Rules (`dishapyq.online` zone)

| Record | Type | Target | Proxy | Notes |
|---|---|---|---|---|
| `@` (`dishapyq.online`) | `CNAME` | `dishapyq-website.pages.dev` | Proxied | Public SEO website |
| `www.dishapyq.online` | `CNAME` | `dishapyq-website.pages.dev` | Proxied | `301` redirect to `https://dishapyq.online/` |
| `app.dishapyq.online` | `CNAME` | `dishapyq.pages.dev` | Proxied | Full Web App / PWA |
| `cdn.dishapyq.online` | `CNAME` | `public.r2.dev` | Proxied | R2 object storage CDN |

- **SSL/TLS Mode:** `Full`
- **Always Use HTTPS:** `ON`
- **Response Header Transform Rule (`http_response_headers_transform`):**
  - Expression: `(http.host eq "app.dishapyq.online")`
  - Header: `X-Robots-Tag: noindex, nofollow`
  - Purpose: Ensures Google indexes only `dishapyq.online` (`dishapyq-website`) and avoids duplicate content with the Web App.

---

## 3. Where to Make Changes (किसे कहाँ बदलें)

- **New Exam Guide article (`/news/*`), homepage copy, comparison page, or legal page:**  
  Edit **`dishapyq-website`** repo and push to `main` (auto-deploys via `.github/workflows/deploy.yml`).
- **PYQ Vault, Mock Tests, OMR engine, Disha AI Tutor, Auth, Cashfree checkout, Admin CRM, or Android APK/AAB:**  
  Edit **`Disha-Android-App`** repo.

---

## 4. Integration Checklist for `app.dishapyq.online`

- [ ] **Environment Variable:** Set `VITE_APP_URL=https://app.dishapyq.online` when building/deploying the web app for `app.dishapyq.online`.
- [ ] **Supabase Auth → URL Configuration:** Ensure `https://app.dishapyq.online/**` is included in **Redirect URLs**.
- [ ] **Cashfree Dashboard:** Whitelist `https://app.dishapyq.online` in Allowed Domains / Return URLs.
- [ ] **Android App Links:** Verify `/.well-known/assetlinks.json` is served with `com.rajexam.prep` SHA-256 fingerprint on `app.dishapyq.online`.
- [ ] **Avoid editing `dishapyq.online` routes for app features:** `dishapyq-website/_redirects` already forwards `/pyq-vault`, `/live-tests`, `/test-series`, `/topics`, `/exam/*`, `/ai-notes`, `/admin`, `/profile`, `/login`, and `/checkout` via `301` to `https://app.dishapyq.online/...`.
