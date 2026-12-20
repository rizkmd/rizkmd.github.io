const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

const state = {
  size: localStorage.getItem("yasin-font-size") || "medium",
  theme: localStorage.getItem("yasin-theme") || "light"
};

function setTheme(theme) {
  state.theme = theme;
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("yasin-theme", theme);
  $("#themeIcon").textContent = theme === "dark" ? "☀" : "◐";
}

function setFontSize(size) {
  state.size = size;
  const sizes = { small: "23px", medium: "28px", large: "34px" };
  document.documentElement.style.setProperty("--arabic-size", sizes[size]);
  localStorage.setItem("yasin-font-size", size);
  $$(".font-size-button").forEach(button => {
    button.classList.toggle("active", button.dataset.size === size);
  });
}

function pad(value, length) {
  return String(value).padStart(length, "0");
}

function audioForSurah(chapter, ayahCount) {
  let index = 1;
  const audio = document.createElement("audio");
  audio.controls = true;
  audio.preload = "none";

  const loadTrack = () => {
    audio.src = `https://everyayah.com/data/Alafasy_128kbps/${pad(chapter, 3)}${pad(index, 3)}.mp3`;
  };

  loadTrack();
  audio.addEventListener("ended", () => {
    if (index < ayahCount) {
      index += 1;
      loadTrack();
      audio.play().catch(() => {});
    }
  });
  return audio;
}

async function fetchSurah(chapter) {
  const response = await fetch(`https://api.alquran.cloud/v1/surah/${chapter}/editions/quran-uthmani,id.indonesian,en.transliteration`);
  if (!response.ok) throw new Error("Gagal memuat data surah");
  const payload = await response.json();
  if (!payload.data || payload.data.length < 3) throw new Error("Format data surah tidak lengkap");

  const arabic = payload.data[0].ayahs;
  const translation = payload.data[1].ayahs;
  const latin = payload.data[2].ayahs;

  const basmalahSurahs = [36, 112, 113, 114];

  return arabic.map((ayah, index) => {
    let arabicText = ayah.text;
    let latinText = latin[index]?.text || "";
    let translationText = translation[index]?.text || "";

    if (index === 0 && basmalahSurahs.includes(chapter)) {
      arabicText = arabicText
        .replace(/^بِسْمِ\s+ٱللَّهِ\s+ٱلرَّحْمَٰنِ\s+ٱلرَّحِيمِ\s*/u, "")
        .replace(/^بِسْمِ\s+اللَّهِ\s+الرَّحْمَٰنِ\s+الرَّحِيمِ\s*/u, "")
        .replace(/^بِسْمِ\s+اللهِ\s+الرحمنِ\s+الرحيمِ\s*/u, "")
        .trim();
      latinText = latinText.replace(/^Bismillaahir\s+Rahmaanir\s+Raheem\s*/i, "").trim();
      translationText = translationText
        .replace(/^Dengan menyebut nama Allah Yang Maha (?:Pemurah|Pengasih).+?\.\s*/i, "")
        .trim();
    }

    return {
      number: ayah.numberInSurah,
      arabic: arabicText,
      latin: latinText,
      translation: translationText
    };
  });
}

function renderSurah(section, ayahs) {
  const sectionElement = document.createElement("section");
  sectionElement.className = "reading-section";
  sectionElement.id = section.id;

  const heading = document.createElement("div");
  heading.className = "section-heading";
  heading.innerHTML = `<h2>${section.title}</h2><span class="section-number">${ayahs.length} ayat</span>`;
  sectionElement.appendChild(heading);

  const player = document.createElement("div");
  player.className = "audio-player";
  player.innerHTML = '<span class="audio-label">Murottal · Mishary Alafasy</span>';
  player.appendChild(audioForSurah(section.chapter, ayahs.length));
  sectionElement.appendChild(player);

  ayahs.forEach(ayah => {
    const article = document.createElement("article");
    article.className = "ayah";
    article.innerHTML = `
      <span class="ayah-number">${ayah.number}</span>
      <div>
        <p class="ayah-arabic">${ayah.arabic}</p>
        ${ayah.latin ? `<p class="ayah-latin">${ayah.latin}</p>` : ""}
        ${ayah.translation ? `<p class="ayah-translation">${ayah.translation}</p>` : ""}
      </div>`;
    sectionElement.appendChild(article);
  });

  return sectionElement;
}

function renderPrayer(section) {
  const sectionElement = document.createElement("section");
  sectionElement.className = "reading-section";
  sectionElement.id = section.id;
  sectionElement.innerHTML = `<div class="section-heading"><h2>${section.title}</h2></div>`;

  const block = document.createElement("div");
  block.className = "prayer-block";
  section.items.forEach(item => {
    const prayer = document.createElement("article");
    prayer.className = "prayer-item";
    prayer.innerHTML = `
      <h3>${item.title}</h3>
      <p class="prayer-arabic">${item.arabic}</p>
      <p class="prayer-latin">${item.latin}</p>
      <p class="prayer-meaning">${item.meaning}</p>`;
    block.appendChild(prayer);
  });
  sectionElement.appendChild(block);
  return sectionElement;
}

function buildTableOfContents(sections) {
  $("#tableOfContents").innerHTML = sections.map(section =>
    `<a class="toc-link" href="#${section.id}">${section.title}</a>`
  ).join("");
}

async function renderContent() {
  const content = $("#content");
  const sections = [...window.YASIN_CONTENT.surahs, ...window.YASIN_CONTENT.prayers];
  buildTableOfContents(sections);
  content.innerHTML = "";

  for (const section of window.YASIN_CONTENT.surahs) {
    try {
      const ayahs = await fetchSurah(section.chapter);
      content.appendChild(renderSurah(section, ayahs));
    } catch (error) {
      const errorBlock = document.createElement("section");
      errorBlock.className = "reading-section";
      errorBlock.id = section.id;
      errorBlock.innerHTML = `<div class="section-heading"><h2>${section.title}</h2></div><p class="error">Tidak dapat memuat teks surah. Periksa koneksi internet lalu muat ulang halaman.</p>`;
      content.appendChild(errorBlock);
    }
  }

  window.YASIN_CONTENT.prayers.forEach(section => content.appendChild(renderPrayer(section)));
  observeSections();
}

function observeSections() {
  const links = $$(".toc-link");
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      links.forEach(link => link.classList.toggle("active", link.getAttribute("href") === `#${entry.target.id}`));
    });
  }, { rootMargin: "-20% 0px -70% 0px" });

  $$(".reading-section").forEach(section => observer.observe(section));
}

function setupInterface() {
  setTheme(state.theme);
  setFontSize(state.size);

  $("#themeButton").addEventListener("click", () => setTheme(state.theme === "light" ? "dark" : "light"));
  $$(".font-size-button").forEach(button => button.addEventListener("click", () => setFontSize(button.dataset.size)));

  const sidebar = $("#sidebar");
  const backdrop = $("#sidebarBackdrop");
  const menuButton = $("#menuButton");

  const closeMenu = () => {
    sidebar.classList.remove("open");
    backdrop.classList.remove("open");
    menuButton.setAttribute("aria-expanded", "false");
  };

  menuButton.addEventListener("click", () => {
    const isOpen = sidebar.classList.toggle("open");
    backdrop.classList.toggle("open", isOpen);
    menuButton.setAttribute("aria-expanded", String(isOpen));
  });
  backdrop.addEventListener("click", closeMenu);
  $("#tableOfContents").addEventListener("click", event => {
    if (event.target.matches(".toc-link")) closeMenu();
  });
}

setupInterface();
renderContent();
