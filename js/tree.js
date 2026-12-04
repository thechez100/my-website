// Draws the Tree of Knowledge from window.TREE (see js/tree-data.js).
(function () {
  const data = window.TREE;
  const svg = document.getElementById("tree");
  const panel = document.getElementById("tree-panel");
  if (!data || !svg) return;

  const NS = "http://www.w3.org/2000/svg";
  const W = 920, H = 660;
  svg.setAttribute("viewBox", `-110 0 ${W + 220} ${H}`);

  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const rad = (d) => (d * Math.PI) / 180;

  const gBranches = el("g", {}, svg);
  const gNodes = el("g", {}, svg);

  const root = { x: W / 2, y: H - 30 };
  const fork = { x: W / 2, y: H - 170 };
  const branches = data.branches;
  const n = branches.length;
  const spread = n === 1 ? 0 : 168; // degrees covered by topics
  const start = 90 + spread / 2;

  const all = []; // {node, paths:[...], parentIdx}

  // trunk
  const trunk = el("path", {
    class: "branch lit-root",
    d: `M${root.x},${root.y} C${root.x - 6},${root.y - 60} ${fork.x + 6},${fork.y + 60} ${fork.x},${fork.y}`,
    "stroke-width": 18,
  }, gBranches);

  const rootNode = addNode(root.x, root.y, 16, "var(--trunk)", data.root.label, "root", "start", 0, {
    kind: "Root", title: data.root.title || data.root.label, summary: data.root.summary,
  });
  rootNode.paths = [trunk];

  branches.forEach((b, i) => {
    const ang = n === 1 ? 90 : start - (spread / (n - 1)) * i;
    const R = 215 + (i % 2) * 70;
    const t = { x: fork.x + Math.cos(rad(ang)) * R, y: fork.y - Math.sin(rad(ang)) * R };
    const bp = el("path", {
      class: "branch",
      d: `M${fork.x},${fork.y} Q${fork.x + Math.cos(rad(ang)) * R * 0.25},${fork.y - R * 0.55} ${t.x},${t.y}`,
      "stroke-width": 9,
    }, gBranches);
    const anchor = Math.abs(t.x - W / 2) < 40 ? "middle" : t.x < W / 2 ? "end" : "start";
    const topic = addNode(t.x, t.y, 12, b.color, b.label, "topic", anchor, anchor === "middle" ? -20 : 0, {
      kind: "Branch", title: b.label, summary: b.summary,
      list: (b.leaves || []).map((l) => l.label),
    });
    topic.paths = [trunk, bp];
    topic.group = b.id;

    const leaves = b.leaves || [];
    const m = leaves.length;
    leaves.forEach((leaf, j) => {
      const fan = m === 1 ? 0 : 70;
      const la = ang + (m === 1 ? 0 : fan / 2 - (fan / (m - 1)) * j);
      const LR = 120;
      const p = { x: t.x + Math.cos(rad(la)) * LR, y: t.y - Math.sin(rad(la)) * LR };
      p.x = Math.max(14, Math.min(W - 14, p.x));
      p.y = Math.max(16, p.y);
      const lp = el("path", {
        class: "branch",
        d: `M${t.x},${t.y} Q${(t.x + p.x) / 2},${Math.min(t.y, p.y) - 8} ${p.x},${p.y}`,
        "stroke-width": 3.5,
      }, gBranches);
      const lanchor = p.x < W / 2 - 20 ? "end" : p.x > W / 2 + 20 ? "start" : "middle";
      const node = addNode(p.x, p.y, 8, b.color, leaf.label, "leaf", lanchor, lanchor === "middle" ? -14 : 0, {
        kind: b.label + (leaf.status ? " · " + leaf.status : ""), title: leaf.label,
        summary: leaf.summary, href: leaf.href, tags: leaf.tags,
      }, leaf.status);
      node.paths = [trunk, bp, lp];
      node.group = b.id;
      node.parent = topic;
    });
  });

  function addNode(x, y, r, color, label, type, anchor, dy, info, status) {
    const g = el("g", { class: `node ${type}`, tabindex: 0, role: "button", "aria-label": label }, gNodes);
    el("circle", {
      cx: x, cy: y, r, fill: status === "seed" ? "var(--surface)" : color,
      stroke: status === "seed" ? color : undefined,
    }, g);
    if (status === "seed") g.querySelector("circle").setAttribute("style", `stroke:${color};stroke-width:2.5;stroke-dasharray:3 3`);
    const gap = r + 7;
    const tx = anchor === "end" ? x - gap : anchor === "start" ? x + gap : x;
    const ty = anchor === "middle" ? y + (dy < 0 ? dy - 2 : dy) : y + 4;
    const text = el("text", { x: tx, y: ty, "text-anchor": anchor }, g);
    text.textContent = label;
    const rec = { g, info, paths: [] };
    all.push(rec);
    g.addEventListener("click", () => select(rec));
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(rec); }
    });
    g.addEventListener("mouseenter", () => highlight(rec));
    g.addEventListener("mouseleave", () => highlight(current));
    g.addEventListener("focus", () => highlight(rec));
    return rec;
  }

  let current = null;
  function highlight(rec) {
    svg.classList.toggle("dim", !!rec && rec.g.classList.contains("node") && !rec.g.classList.contains("root"));
    svg.querySelectorAll(".lit").forEach((e) => e.classList.remove("lit"));
    if (!rec) return;
    rec.g.classList.add("lit");
    rec.paths.forEach((p) => p.classList.add("lit"));
    if (rec.parent) rec.parent.g.classList.add("lit");
    if (rec.g.classList.contains("topic")) {
      all.filter((a) => a.parent === rec).forEach((a) => {
        a.g.classList.add("lit");
        a.paths.forEach((p) => p.classList.add("lit"));
      });
    }
    rootNode.g.classList.add("lit");
  }

  function select(rec) {
    all.forEach((a) => a.g.classList.remove("active"));
    rec.g.classList.add("active");
    current = rec;
    highlight(rec);
    renderPanel(rec.info);
  }

  function esc(s) {
    return String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }
  function renderPanel(info) {
    if (!panel) return;
    let html = `<div class="kind">${esc(info.kind)}</div><h3>${esc(info.title)}</h3><p>${esc(info.summary)}</p>`;
    if (info.list && info.list.length) html += `<ul>${info.list.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`;
    if (info.tags && info.tags.length) html += `<div class="chips" style="margin:0 0 16px">${info.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join("")}</div>`;
    if (info.href) {
      const ext = /^https?:/.test(info.href);
      html += `<a class="btn" href="${esc(info.href)}"${ext ? ' target="_blank" rel="noopener"' : ""}>Open ${ext ? "↗" : "→"}</a>`;
    } else if (info.kind !== "Root" && info.kind !== "Branch") {
      html += `<p style="margin:0"><em>No page yet. This leaf is still growing.</em></p>`;
    }
    panel.innerHTML = html;
  }

  renderPanel(rootNode.info);
})();
