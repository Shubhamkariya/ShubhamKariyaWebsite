// ===== Edit your links here =====
const LINKS = {
  instagram: "https://www.instagram.com/shubham.in.prod/",
  youtube: "", // add your channel URL here to show the YouTube link
};

// ===== Fallback reels (used immediately while /api/reels loads, or before IG_ACCESS_TOKEN is set) =====
const FALLBACK_REELS = [
  { slug: "no-btech",     ig: "DggzsSTzeGi", title: "No B.Tech. No IIT. 3-year BSc → Google",       tag: "career" },
  { slug: "freshers",     ig: "DgePS7ZzkDW", title: "Why 90% of freshers get rejected in 2026",      tag: "career" },
  { slug: "ai-ladder",    ig: "DgbkQLwzAA9", title: "The 3-level AI skill ladder in IT",             tag: "ai" },
  { slug: "ranking",      ig: "DgZD05Oz8EV", title: "Atos vs Deloitte vs Google: my honest ranking", tag: "career" },
  { slug: "crack-google", ig: "DgWfvKazS80", title: "Deloitte → Google: my exact 6-month plan",      tag: "career" },
  { slug: "ai-resume",    ig: "DgJjTS9TgEp", title: "Your AI resume is getting rejected",            tag: "career" },
  { slug: "chatbots",     ig: "DgHApYcTTyC", title: "Your AI chatbot doesn't “think”",               tag: "ai" },
  { slug: "reel-studio",  ig: "DgEfdEJTRer", title: "I asked Claude to build me a reel studio",      tag: "ai", noPreview: true },
  { slug: "ai-edit",      ig: "DgCVyGMzvjq", title: "Day 2: my editor is AI",                        tag: "ai" },
  { slug: "day1",         ig: "Df_1BNSzQGR", title: "Day 1 of my tech channel 🚀",                   tag: "life" },
];
const LOCAL_BY_IG = Object.fromEntries(FALLBACK_REELS.map(r => [r.ig, r]));
const TAG_LABEL = { ai: "AI", career: "Career", life: "Tech life" };

// Apply links
document.querySelectorAll("[data-link]").forEach(a => {
  const url = LINKS[a.dataset.link];
  if (url) a.href = url; else a.remove();
});
document.getElementById("yr").textContent = new Date().getFullYear();

// Render reels
const grid = document.getElementById("reelGrid");
const canHover = matchMedia("(hover:hover)").matches;
let activeFilter = "all";
let currentReels = FALLBACK_REELS;

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function applyFilter() {
  grid.querySelectorAll(".reel").forEach(r => r.classList.toggle("hide", activeFilter !== "all" && r.dataset.tag !== activeFilter));
}

function renderReels(list, revealNow = false) {
  currentReels = list;
  grid.innerHTML = list.map(r => {
    const cover = r.slug ? `/assets/reels/${r.slug}.jpg` : r.cover;
    const preview = r.slug && !r.noPreview ? `<video muted loop playsinline preload="none" src="/assets/reels/${r.slug}.mp4"></video>` : "";
    const safeTitle = escapeHtml(r.title);
    return `
      <article class="reel ${revealNow ? "reveal in" : "reveal"}" data-tag="${r.tag}" data-ig="${r.ig}" tabindex="0" aria-label="${safeTitle}">
        <img src="${escapeHtml(cover)}" alt="" loading="lazy" width="540" height="960">
        ${preview}
        <span class="play">▶</span>
        <div class="reel-meta"><span class="reel-tag">${TAG_LABEL[r.tag] || "Reel"}</span><p class="reel-title">${safeTitle}</p></div>
      </article>`;
  }).join("");

  grid.querySelectorAll(".reel").forEach(card => {
    const v = card.querySelector("video");
    if (canHover && v) {
      card.addEventListener("mouseenter", () => { v.play().then(() => card.classList.add("playing")).catch(() => {}); });
      card.addEventListener("mouseleave", () => { card.classList.remove("playing"); v.pause(); v.currentTime = 0; });
    }
    const open = () => {
      const reel = currentReels.find(r => r.ig === card.dataset.ig);
      if (reel) openModal(reel);
    };
    card.addEventListener("click", open);
    card.addEventListener("keydown", e => { if (e.key === "Enter") open(); });
  });

  applyFilter();
  if (!revealNow) grid.querySelectorAll(".reel.reveal").forEach(el => io.observe(el));
}

// Filters
document.querySelectorAll(".chip").forEach(chip => chip.addEventListener("click", () => {
  document.querySelectorAll(".chip").forEach(c => c.classList.toggle("active", c === chip));
  activeFilter = chip.dataset.filter;
  applyFilter();
}));

// Modal: plays the real reel via Instagram's official embed
const modal = document.getElementById("reelModal");
const frameBox = document.getElementById("modalFrame");
const modalLink = document.getElementById("modalLink");
function openModal(r) {
  frameBox.innerHTML = `<iframe src="https://www.instagram.com/reel/${encodeURIComponent(r.ig)}/embed/" allowtransparency="true" allow="autoplay; encrypted-media" loading="lazy" title="${escapeHtml(r.title)}"></iframe>`;
  modalLink.href = r.permalink || `https://www.instagram.com/reel/${encodeURIComponent(r.ig)}/`;
  modal.showModal();
}
modal.querySelector(".modal-close").addEventListener("click", () => modal.close());
modal.addEventListener("click", e => { if (e.target === modal) modal.close(); });
modal.addEventListener("close", () => { frameBox.innerHTML = ""; });

// Photo lightbox
const lb = document.createElement("dialog");
lb.className = "lightbox";
lb.innerHTML = '<img alt=""><p></p>';
document.body.appendChild(lb);
document.querySelectorAll(".gallery figure").forEach(fig => fig.addEventListener("click", () => {
  const img = fig.querySelector("img");
  lb.querySelector("img").src = img.src;
  lb.querySelector("img").alt = img.alt;
  lb.querySelector("p").textContent = fig.querySelector("figcaption").textContent;
  lb.showModal();
}));
lb.addEventListener("click", () => lb.close());

// Reveal on scroll
document.querySelectorAll(".gallery figure, .pillar, .offer, .about-img, .about-copy, .contact-copy, .form, .section-head").forEach(el => el.classList.add("reveal"));
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .12 });
document.querySelectorAll(".reveal").forEach(el => io.observe(el));

// Initial render + live Instagram sync from /api/reels
renderReels(FALLBACK_REELS);

fetch("/api/reels")
  .then(r => (r.ok ? r.json() : null))
  .then(data => {
    if (!data || !Array.isArray(data.reels) || data.reels.length === 0) return;
    const merged = data.reels.map(r => {
      const local = LOCAL_BY_IG[r.ig];
      return local ? { ...r, slug: local.slug, noPreview: local.noPreview, title: local.title, tag: local.tag } : r;
    });
    const countEl = document.getElementById("reelCount");
    if (countEl) countEl.textContent = String(merged.length);
    renderReels(merged, true);
  })
  .catch(() => {});

// Live visitor count (counts once per browser session)
(() => {
  const statEl = document.getElementById("visitStat");
  const countEl = document.getElementById("visitCount");
  if (!statEl || !countEl) return;
  let alreadyCounted = false;
  try { alreadyCounted = sessionStorage.getItem("sk_visited") === "1"; } catch {}
  fetch("/api/visits", { method: alreadyCounted ? "GET" : "POST" })
    .then(r => (r.ok ? r.json() : null))
    .then(data => {
      if (!data || typeof data.visits !== "number") return;
      if (!alreadyCounted) { try { sessionStorage.setItem("sk_visited", "1"); } catch {} }
      countEl.textContent = data.visits.toLocaleString("en-IN");
      statEl.classList.remove("hidden");
    })
    .catch(() => {});
})();
