/* Theory Cards product state: onboarding, free plan, and Pro.
   Pure helpers. No DOM, no network, no timers.
   Stored separately from baby-steps-theory-cards-v1. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.TheoryCardsProduct = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_KEY = "baby-steps-theory-cards-product-v1";
  const FREE_SESSIONS_PER_DAY = 1;
  const FREE_DECODES_PER_MONTH = 3;
  const PRICE_MONTHLY = "$4.99";
  const PRICE_YEARLY = "$39";
  const LEVELS = ["beginner", "returning", "intermediate"];
  const GOALS = ["songs", "chords", "reading"];

  function emptyProduct() {
    return {
      version: 1,
      profile: null,
      plan: "free",
      planSource: "",
      stripeSessionId: "",
      usage: {
        sessionDate: "",
        sessionCategory: "",
        decodes: {}
      }
    };
  }

  function monthKey(isoDate) {
    const value = String(isoDate || "");
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.slice(0, 7) : "";
  }

  function isPro(product) {
    return Boolean(product && product.plan === "pro");
  }

  function normalizeProduct(raw) {
    const base = emptyProduct();
    if (!raw || typeof raw !== "object") return base;
    const level = raw.profile && LEVELS.includes(raw.profile.level) ? raw.profile.level : "";
    const goal = raw.profile && GOALS.includes(raw.profile.goal) ? raw.profile.goal : "";
    const decodes = {};
    const source = raw.usage && raw.usage.decodes;
    if (source && typeof source === "object") {
      Object.entries(source).forEach(([month, ids]) => {
        if (!/^\d{4}-\d{2}$/.test(month) || !Array.isArray(ids)) return;
        const clean = [];
        ids.forEach((id) => {
          if (typeof id === "string" && id && !clean.includes(id)) clean.push(id);
        });
        if (clean.length) decodes[month] = clean.slice(0, 40);
      });
    }
    const plan = raw.plan === "pro" ? "pro" : "free";
    return {
      version: 1,
      profile: level && goal ? { level, goal } : null,
      plan,
      planSource: plan === "pro" && (raw.planSource === "dev" || raw.planSource === "stripe") ? raw.planSource : "",
      stripeSessionId: typeof raw.stripeSessionId === "string" ? raw.stripeSessionId.slice(0, 120) : "",
      usage: {
        sessionDate: typeof raw.usage?.sessionDate === "string" ? raw.usage.sessionDate : "",
        sessionCategory: typeof raw.usage?.sessionCategory === "string" ? raw.usage.sessionCategory : "",
        decodes
      }
    };
  }

  function canOpenSession(product, today, category, hasTodaySession) {
    if (isPro(product)) return { ok: true, resume: Boolean(hasTodaySession) };
    const usage = product && product.usage ? product.usage : {};
    if (usage.sessionDate === today) {
      if (usage.sessionCategory === category) return { ok: true, resume: Boolean(hasTodaySession) };
      return { ok: false, resume: false };
    }
    return { ok: true, resume: Boolean(hasTodaySession) };
  }

  function claimSession(product, today, category) {
    const next = normalizeProduct(product);
    if (isPro(next)) return next;
    if (next.usage.sessionDate === today) return next;
    next.usage.sessionDate = today;
    next.usage.sessionCategory = category || "all";
    return next;
  }

  function canExtendSession(product) {
    return isPro(product);
  }

  function canOpenDecode(product, month, songId) {
    if (!songId) return { ok: false, already: false, remaining: 0 };
    if (isPro(product)) return { ok: true, already: false, remaining: FREE_DECODES_PER_MONTH };
    const list = product && product.usage && product.usage.decodes && product.usage.decodes[month];
    const ids = Array.isArray(list) ? list : [];
    if (ids.includes(songId)) {
      return { ok: true, already: true, remaining: Math.max(0, FREE_DECODES_PER_MONTH - ids.length) };
    }
    const remaining = Math.max(0, FREE_DECODES_PER_MONTH - ids.length);
    return { ok: remaining > 0, already: false, remaining };
  }

  function recordDecode(product, month, songId) {
    const next = normalizeProduct(product);
    if (!month || !songId || isPro(next)) return next;
    const list = Array.isArray(next.usage.decodes[month]) ? next.usage.decodes[month].slice() : [];
    if (!list.includes(songId)) list.push(songId);
    next.usage.decodes[month] = list;
    return next;
  }

  function unlockDev(product) {
    const next = normalizeProduct(product);
    next.plan = "pro";
    next.planSource = "dev";
    return next;
  }

  function unlockStripe(product, sessionId) {
    const next = normalizeProduct(product);
    next.plan = "pro";
    next.planSource = "stripe";
    next.stripeSessionId = String(sessionId || "").slice(0, 120);
    return next;
  }

  function lockFree(product) {
    const next = normalizeProduct(product);
    next.plan = "free";
    next.planSource = "";
    next.stripeSessionId = "";
    return next;
  }

  function normalizeEmail(value) {
    const email = String(value || "").trim().toLowerCase();
    if (!email || email.length > 200) return "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "";
    return email;
  }

  function checkoutConfigured(secret, monthly, yearly) {
    const key = String(secret || "").trim();
    const month = String(monthly || "").trim();
    const year = String(yearly || "").trim();
    if (!key && !month && !year) return { ok: false, reason: "missing" };
    if (!key || !month || !year) return { ok: false, reason: "incomplete" };
    if (key.startsWith("sk_live_") || key.startsWith("rk_live_")) return { ok: false, reason: "live-key-refused" };
    if (!key.startsWith("sk_test_")) return { ok: false, reason: "not-test-key" };
    if (key.includes("your_") || key.endsWith("...")) return { ok: false, reason: "placeholder" };
    if (!month.startsWith("price_") || !year.startsWith("price_")) return { ok: false, reason: "price" };
    return { ok: true, reason: "test" };
  }

  return {
    STORAGE_KEY,
    FREE_SESSIONS_PER_DAY,
    FREE_DECODES_PER_MONTH,
    PRICE_MONTHLY,
    PRICE_YEARLY,
    LEVELS,
    GOALS,
    emptyProduct,
    monthKey,
    isPro,
    normalizeProduct,
    canOpenSession,
    claimSession,
    canExtendSession,
    canOpenDecode,
    recordDecode,
    unlockDev,
    unlockStripe,
    lockFree,
    normalizeEmail,
    checkoutConfigured
  };
});
