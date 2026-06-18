# Amazon Waiter

A Chrome extension that forces a 24-hour cooldown between adding an item to your Amazon cart and being allowed to actually buy it. The goal is to short-circuit impulse spending without locking you out of browsing or building carts.

## What it does

- **Blocks "Buy Now" on product pages.** Buy Now skips the cart entirely, so there's no way to enforce a wait — the extension disables it outright and tells you to add to cart instead.
- **Records the timestamp** the first time it sees a given ASIN added to your cart. Each item's clock starts from its own first-add time.
- **Gates checkout buttons** — "Proceed to checkout", "Place your order", and the various single-page-checkout submit buttons — until *every* item in the current cart has been there for at least 24 hours.
- **Shows a sticky banner** on cart/checkout pages with the longest remaining wait, plus a per-row tag on each line item in the cart.
- **Popup** lists every tracked ASIN with a live countdown.

If you remove an item from the cart, it's pruned from storage; re-adding restarts its 24-hour timer.

## Install (developer mode)

1. Open `chrome://extensions`
2. Toggle **Developer mode** (top right)
3. Click **Load unpacked** and pick this folder
4. Visit `amazon.com` and use the cart normally

The extension uses MV3 and only requests `storage` plus host access to Amazon domains.

## Files

- `manifest.json` — MV3 manifest, host permissions for the main Amazon TLDs
- `background.js` — service worker; holds the `{ asin: addedAt }` map in `chrome.storage.local`, answers `recordAdd` / `syncCart` / `readyState` / `getAll` / `reset` messages
- `content.js` — runs on Amazon pages; intercepts Add-to-Cart and Buy-Now clicks, syncs the visible cart, gates checkout buttons, renders the banner and per-item tags
- `overlay.css` — styling for the disabled-button outline, banner, and item tags
- `popup.html` / `popup.css` / `popup.js` — the toolbar popup

## Known limits

- Amazon changes its DOM regularly. The selectors here cover the current desktop and "aw" mobile-web flows but may need updates if Amazon ships a redesign.
- ASIN detection on PDPs uses the page's `#ASIN` input and the URL; bundled/variant pages with multiple ASINs only track the primary one.
- Subscribe & Save, digital goods, and gift cards may use checkout buttons not covered by the default selector list. Add new selectors to `CHECKOUT_SELECTORS` in `content.js` if you find one.
- The extension cannot stop you from completing a purchase by disabling the extension itself — it's a speed bump, not a vault.
