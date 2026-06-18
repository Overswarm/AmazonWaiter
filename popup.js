function formatRemaining(ms) {
  if (ms <= 0) return "ready";
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function send(msg) {
  return new Promise((resolve) => chrome.runtime.sendMessage(msg, resolve));
}

async function render() {
  const res = await send({ type: "getAll" });
  const list = document.getElementById("list");
  list.innerHTML = "";
  const items = res?.items || {};
  const waitMs = res?.waitMs || 24 * 60 * 60 * 1000;
  const entries = Object.entries(items).sort((a, b) => a[1] - b[1]);
  if (entries.length === 0) {
    const e = document.createElement("div");
    e.className = "empty";
    e.textContent = "No tracked items yet. Add things to your Amazon cart.";
    list.appendChild(e);
    return;
  }
  const now = Date.now();
  for (const [asin, ts] of entries) {
    const remaining = Math.max(0, waitMs - (now - ts));
    const row = document.createElement("div");
    row.className = "item";
    const left = document.createElement("span");
    left.className = "asin";
    left.textContent = asin;
    const right = document.createElement("span");
    right.className = "remaining" + (remaining === 0 ? " ready" : "");
    right.textContent = formatRemaining(remaining);
    row.appendChild(left);
    row.appendChild(right);
    list.appendChild(row);
  }
}

document.getElementById("reset").addEventListener("click", async () => {
  if (!confirm("Clear all tracked items? Their 24h timers will restart next time you add them.")) {
    return;
  }
  await send({ type: "reset" });
  render();
});

render();
setInterval(render, 1000);
