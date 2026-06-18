(() => {
  const WAIT_MS = 24 * 60 * 60 * 1000;

  function send(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => resolve(res));
      } catch {
        resolve(null);
      }
    });
  }

  function getPdpAsin() {
    const el = document.querySelector("input#ASIN, input[name='ASIN'], input[name='ASIN.0']");
    if (el && el.value) return el.value.trim();
    const dp = location.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/i);
    if (dp) return dp[1].toUpperCase();
    const data = document.querySelector("[data-asin]");
    if (data && data.getAttribute("data-asin")) {
      const v = data.getAttribute("data-asin").trim();
      if (v) return v;
    }
    return null;
  }

  function getCartAsins() {
    const nodes = document.querySelectorAll("[data-asin]");
    const set = new Set();
    nodes.forEach((n) => {
      const a = (n.getAttribute("data-asin") || "").trim();
      if (a && /^[A-Z0-9]{10}$/i.test(a)) set.add(a.toUpperCase());
    });
    return [...set];
  }

  function formatRemaining(ms) {
    if (ms <= 0) return "ready";
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  }

  function buildBanner(text) {
    const b = document.createElement("div");
    b.className = "amzn-waiter-banner";
    b.textContent = text;
    return b;
  }

  function disableButton(btn, label) {
    if (!btn || btn.dataset.amznWaiter === "1") return;
    btn.dataset.amznWaiter = "1";
    btn.dataset.amznWaiterOrigPointer = btn.style.pointerEvents || "";
    btn.classList.add("amzn-waiter-disabled");
    btn.setAttribute("aria-disabled", "true");
    btn.setAttribute("title", label);
    btn.addEventListener(
      "click",
      (e) => {
        if (btn.dataset.amznWaiterReady === "1") return;
        e.preventDefault();
        e.stopImmediatePropagation();
        alert(`Amazon Waiter: ${label}`);
      },
      true,
    );
  }

  function isBuyNowButton(el) {
    if (!el) return false;
    const id = (el.id || "").toLowerCase();
    const name = (el.getAttribute && el.getAttribute("name") || "").toLowerCase();
    return (
      id === "buy-now-button" ||
      id === "one-click-button" ||
      name === "submit.buy-now" ||
      name === "submit.buynow" ||
      name === "submit.one-click"
    );
  }

  function isAddToCartButton(el) {
    if (!el) return false;
    const id = (el.id || "").toLowerCase();
    const name = (el.getAttribute && el.getAttribute("name") || "").toLowerCase();
    return (
      id === "add-to-cart-button" ||
      id === "add-to-cart-button-ubb" ||
      name === "submit.add-to-cart" ||
      name === "submit.addtocart"
    );
  }

  function handleAddToCartClick(e) {
    const target = e.target.closest("button, input, a");
    if (!target) return;
    if (isBuyNowButton(target)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      alert(
        "Amazon Waiter: Buy Now is disabled because it skips the 24-hour cart wait. Use Add to Cart instead.",
      );
      return;
    }
    if (isAddToCartButton(target)) {
      const asin = getPdpAsin();
      if (asin) send({ type: "recordAdd", asin });
    }
  }

  function blockBuyNowOnPdp() {
    const sel = "#buy-now-button, input[name='submit.buy-now'], input[name='submit.buynow'], #one-click-button";
    document.querySelectorAll(sel).forEach((btn) => {
      disableButton(btn, "Buy Now is disabled. Add to cart and wait 24 hours.");
    });
  }

  const CHECKOUT_SELECTORS = [
    "input[name='proceedToRetailCheckout']",
    "input[name='proceedToCheckout']",
    "#sc-buy-box-ptc-button",
    "a[href*='/gp/buy/spc/handlers/display.html']",
    "input[name='placeYourOrder1']",
    "#placeYourOrder",
    "#submitOrderButtonId",
    "#bottomSubmitOrderButtonId",
    "input[name='placeYourOrder']",
    "span#submitOrderButtonId input",
  ];

  function findCheckoutButtons() {
    const buttons = new Set();
    CHECKOUT_SELECTORS.forEach((s) => {
      document.querySelectorAll(s).forEach((el) => buttons.add(el));
    });
    return [...buttons];
  }

  function setButtonReady(btn, ready, msg) {
    if (!btn) return;
    btn.dataset.amznWaiterReady = ready ? "1" : "0";
    if (ready) {
      btn.classList.remove("amzn-waiter-disabled");
      btn.removeAttribute("aria-disabled");
      btn.removeAttribute("title");
    } else {
      btn.classList.add("amzn-waiter-disabled");
      btn.setAttribute("aria-disabled", "true");
      btn.setAttribute("title", msg);
    }
  }

  function ensureClickGuard(btn) {
    if (btn.dataset.amznWaiterGuard === "1") return;
    btn.dataset.amznWaiterGuard = "1";
    btn.addEventListener(
      "click",
      (e) => {
        if (btn.dataset.amznWaiterReady === "1") return;
        e.preventDefault();
        e.stopImmediatePropagation();
        alert(
          btn.getAttribute("title") ||
            "Amazon Waiter: This purchase is blocked until 24 hours have passed.",
        );
      },
      true,
    );
  }

  function ensureBanner(text) {
    let banner = document.getElementById("amzn-waiter-banner");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "amzn-waiter-banner";
      banner.className = "amzn-waiter-banner";
      document.body.prepend(banner);
    }
    banner.textContent = text;
    banner.style.display = text ? "" : "none";
  }

  async function refreshCheckoutGating() {
    const asins = getCartAsins();
    if (asins.length === 0) {
      const buttons = findCheckoutButtons();
      buttons.forEach((b) => setButtonReady(b, true, ""));
      ensureBanner("");
      return;
    }
    const res = await send({ type: "syncCart", asins });
    const ready = await send({ type: "readyState", asins });
    if (!ready) return;

    const buttons = findCheckoutButtons();
    const msg = ready.ready
      ? ""
      : `Amazon Waiter: blocked. Longest wait remaining: ${formatRemaining(ready.maxRemaining)}.`;
    buttons.forEach((b) => {
      ensureClickGuard(b);
      setButtonReady(b, ready.ready, msg);
    });

    ensureBanner(
      ready.ready
        ? `Amazon Waiter: all ${asins.length} item(s) have waited 24h. Checkout unlocked.`
        : `Amazon Waiter: checkout locked. ${asins.length} item(s); longest remaining ${formatRemaining(
            ready.maxRemaining,
          )}.`,
    );

    annotateCartRows(ready.details);
  }

  function annotateCartRows(details) {
    const byAsin = new Map(details.map((d) => [d.asin, d]));
    document.querySelectorAll("[data-asin]").forEach((row) => {
      const asin = (row.getAttribute("data-asin") || "").toUpperCase();
      if (!asin || !byAsin.has(asin)) return;
      const d = byAsin.get(asin);
      let tag = row.querySelector(":scope > .amzn-waiter-tag");
      if (!tag) {
        tag = document.createElement("div");
        tag.className = "amzn-waiter-tag";
        row.prepend(tag);
      }
      tag.textContent =
        d.remaining === 0
          ? "Waiter: ready to buy"
          : `Waiter: ${formatRemaining(d.remaining)} remaining`;
      tag.dataset.ready = d.remaining === 0 ? "1" : "0";
    });
  }

  function init() {
    document.addEventListener("click", handleAddToCartClick, true);
    blockBuyNowOnPdp();
    refreshCheckoutGating();

    const mo = new MutationObserver(() => {
      blockBuyNowOnPdp();
      refreshCheckoutGating();
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });

    setInterval(refreshCheckoutGating, 30 * 1000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
