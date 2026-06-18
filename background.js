const WAIT_MS = 24 * 60 * 60 * 1000;

async function getItems() {
  const { items = {} } = await chrome.storage.local.get("items");
  return items;
}

async function setItems(items) {
  await chrome.storage.local.set({ items });
}

async function recordAdd(asin) {
  if (!asin) return;
  const items = await getItems();
  if (!items[asin]) {
    items[asin] = Date.now();
    await setItems(items);
  }
}

async function pruneTo(asinList) {
  const items = await getItems();
  const allowed = new Set(asinList);
  let changed = false;
  for (const asin of Object.keys(items)) {
    if (!allowed.has(asin)) {
      delete items[asin];
      changed = true;
    }
  }
  if (changed) await setItems(items);
  return items;
}

async function readyState(asinList) {
  const items = await getItems();
  const now = Date.now();
  const details = asinList.map((asin) => {
    const addedAt = items[asin] || now;
    const elapsed = now - addedAt;
    const remaining = Math.max(0, WAIT_MS - elapsed);
    return { asin, addedAt, remaining };
  });
  const ready = details.every((d) => d.remaining === 0);
  const maxRemaining = details.reduce((m, d) => Math.max(m, d.remaining), 0);
  return { ready, maxRemaining, details };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      switch (msg?.type) {
        case "recordAdd":
          await recordAdd(msg.asin);
          sendResponse({ ok: true });
          break;
        case "syncCart": {
          const items = await pruneTo(msg.asins || []);
          const now = Date.now();
          for (const asin of msg.asins || []) {
            if (!items[asin]) items[asin] = now;
          }
          await setItems(items);
          sendResponse({ ok: true, items });
          break;
        }
        case "readyState":
          sendResponse(await readyState(msg.asins || []));
          break;
        case "getAll": {
          const items = await getItems();
          sendResponse({ items, waitMs: WAIT_MS });
          break;
        }
        case "reset":
          await setItems({});
          sendResponse({ ok: true });
          break;
        default:
          sendResponse({ ok: false, error: "unknown message" });
      }
    } catch (e) {
      sendResponse({ ok: false, error: String(e) });
    }
  })();
  return true;
});
