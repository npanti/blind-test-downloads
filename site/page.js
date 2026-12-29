const root = document.documentElement;
const all = q => document.querySelectorAll(q);

// The language: the one picked here before, or else the browser's.
let sizes = {};
function speak(lang) {
  root.lang = lang;
  document.title = root.dataset[lang];
  for (const b of all("[data-lang]")) b.setAttribute("aria-pressed", b.dataset.lang === lang);
  for (const a of all(".dl[data-os]")) {
    const n = sizes[a.dataset.os];
    a.querySelector("small").textContent = n ? `zip, ${Math.round(n / 1e6)} ${lang === "fr" ? "Mo" : "MB"}` : "";
  }
}
let saved;
try { saved = localStorage.getItem("lang"); } catch {}
speak(saved === "fr" || saved === "en" ? saved : /^fr/i.test(navigator.language) ? "fr" : "en");
for (const b of all("[data-lang]")) b.onclick = () => {
  speak(b.dataset.lang);
  try { localStorage.setItem("lang", b.dataset.lang); } catch {}
};

// The rest is for the download page only.
if (document.querySelector(".dl[data-os]")) {
// The visitor's own system comes first. An iPad says it is a Mac, but has touch.
const ua = navigator.userAgent;
const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
if (/Android|iPhone|iPad|iPod/.test(ua) || touchMac) document.querySelector(".onphone").hidden = false;
else {
  const os = /Windows/.test(ua) ? "windows" : /Macintosh/.test(ua) ? "mac" : "";
  for (const e of all(`[data-os="${os}"]`)) e.classList.add("mine");
}
document.getElementById("share").onclick = async () => {
  const url = location.origin + location.pathname;
  try {
    if (navigator.share) return await navigator.share({ title: "Blind Test", url });
    await navigator.clipboard.writeText(url);
    document.getElementById("copied").hidden = false;
  } catch {}
};

// The newest version: latest.json has a signature on its first line and the
// files on its second. Without it, the buttons keep their link to GitHub.
fetch("latest.json", { cache: "no-cache" }).then(r => r.ok ? r.text() : Promise.reject(r.status)).then(text => {
  const { files } = JSON.parse(text.split("\n")[1]);
  for (const a of all(".dl[data-os]")) {
    const f = files[a.dataset.os];
    if (!f || !/^\d+\/[\w.-]+\.zip$/.test(f.path)) continue;
    a.href = f.path;
    a.download = "";
    sizes[a.dataset.os] = f.size;
  }
  speak(root.lang);
}).catch(e => console.warn("latest.json", e));
}
