/*
 * ============================================================================
 * PORTFOLIO APPLICATION ENGINE (js/app.js)
 * ============================================================================
 * Main controller that wires together:
 *   1. Extensible Theme Manager (reads THEME_REGISTRY from js/themes.js)
 *   2. Separate-View Tab Router (opens each section cleanly without scrolling)
 *   3. Safe DOM Renderers for Profile, Projects, Research, Open Source, Experience
 *
 * DEBUGGING TIP:
 *   Every section has its own dedicated `render...()` function below so if
 *   something looks off in one tab, you can jump straight to that function.
 * ============================================================================
 */

(function () {
  const VALID_SECTIONS = ["about", "projects", "research", "contributions", "experience"];

  /*
   * --------------------------------------------------------------------------
   * DOM Helpers
   * --------------------------------------------------------------------------
   * Creates elements with `textContent` rather than `innerHTML` so strings
   * in js/data.js are always safely escaped.
   */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (typeof text === "string") node.textContent = text;
    return node;
  }

  function externalLink(href, label, extraClass) {
    const a = el("a", extraClass || "wavy-link", label);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  }

  /*
   * --------------------------------------------------------------------------
   * 1. Extensible Theme Manager (Random on Every Open)
   * --------------------------------------------------------------------------
   * Builds theme buttons directly from `THEME_REGISTRY` (js/themes.js),
   * syncs with the random theme chosen on page open, and toggles
   * StarfieldController / CyberpunkController depending on `scene`.
   */
  function getThemeList() {
    if (typeof THEME_REGISTRY !== "undefined" && Array.isArray(THEME_REGISTRY) && THEME_REGISTRY.length) {
      return THEME_REGISTRY;
    }
    return [{ id: "dark", label: "Dark", title: "Dark theme", scene: "none" }];
  }

  function applyTheme(themeId) {
    const themes = getThemeList();
    const matched = themes.find((t) => t.id === themeId) || themes[0];

    document.documentElement.setAttribute("data-theme", matched.id);

    /* Sync mobile browser address-bar color with the active theme */
    const metaTheme = document.getElementById("meta-theme-color");
    if (metaTheme) {
      const themeColors = {
        dark: "#0d1015",
        bright: "#f7f8fa",
        starry: "#02040a",
        cyberpunk: "#02050c",
        "winter-arc": "#040914"
      };
      metaTheme.setAttribute("content", themeColors[matched.id] || "#0d1015");
    }

    document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
      const isSelected = btn.getAttribute("data-theme-choice") === matched.id;
      btn.setAttribute("aria-pressed", String(isSelected));
      /* Keep the active pill visible on narrow mobile scrollable strips */
      if (isSelected && btn.scrollIntoView) {
        btn.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
      }
    });

    const footerTheme = document.getElementById("footer-theme-label");
    if (footerTheme) {
      footerTheme.textContent = `Theme: ${matched.label}`;
    }

    if (window.StarfieldController) {
      if (matched.scene === "starry" || matched.useStarfield) {
        window.StarfieldController.start();
      } else {
        window.StarfieldController.stop();
      }
    }

    if (window.CyberpunkController) {
      if (matched.scene === "cyberpunk") {
        window.CyberpunkController.start();
      } else {
        window.CyberpunkController.stop();
      }
    }

    if (window.WinterController) {
      if (matched.scene === "winter-arc") {
        window.WinterController.start();
      } else {
        window.WinterController.stop();
      }
    }
  }

  function pulseActiveScene() {
    const currentTheme = document.documentElement.getAttribute("data-theme");
    if (currentTheme === "cyberpunk" && window.CyberpunkController && window.CyberpunkController.pulse) {
      window.CyberpunkController.pulse();
    } else if (currentTheme === "starry" && window.StarfieldController && window.StarfieldController.pulse) {
      window.StarfieldController.pulse();
    } else if (currentTheme === "winter-arc" && window.WinterController && window.WinterController.pulse) {
      window.WinterController.pulse();
    }
  }

  function initThemeSwitcher() {
    const container = document.getElementById("theme-switcher");
    const themes = getThemeList();

    if (container) {
      container.innerHTML = "";
      themes.forEach((theme) => {
        const btn = el("button", "theme-btn", theme.label);
        btn.type = "button";
        btn.title = theme.title || theme.label;
        btn.setAttribute("data-theme-choice", theme.id);
        btn.setAttribute("aria-pressed", "false");
        btn.addEventListener("click", () => applyTheme(theme.id));
        container.appendChild(btn);
      });
    }

    /* Sync with the random theme selected in <head> (or pick randomly from registry) */
    const preselected = document.documentElement.getAttribute("data-theme");
    const isValid = themes.some((t) => t.id === preselected);
    const initialTheme = isValid
      ? preselected
      : themes[Math.floor(Math.random() * themes.length)].id;
    applyTheme(initialTheme);
  }

  /*
   * --------------------------------------------------------------------------
   * 2. Separate-View Tab Router (No Page Scrolling)
   * --------------------------------------------------------------------------
   * Hides inactive sections and displays only the chosen section (`is-active`),
   * updating the URL hash via `history.replaceState` so deep links like
   * `#research` work without causing the browser to jump or scroll down.
   */
  function activateSection(sectionId, updateUrl) {
    const targetId = VALID_SECTIONS.includes(sectionId) ? sectionId : "about";

    document.querySelectorAll(".portfolio-section").forEach((section) => {
      if (section.id === targetId) {
        section.classList.remove("is-active");
        void section.offsetWidth;
        section.classList.add("is-active");
      } else {
        section.classList.remove("is-active");
      }
    });

    document.querySelectorAll(".nav-tab").forEach((tab) => {
      const isSelected = tab.getAttribute("data-section") === targetId;
      tab.setAttribute("aria-selected", String(isSelected));
    });

    if (updateUrl && window.history && window.history.replaceState) {
      window.history.replaceState(null, "", `#${targetId}`);
    }

    /* Subtle scene response when switching tabs (glitch pulse / distant meteor) */
    if (updateUrl) {
      pulseActiveScene();
    }
  }

  function initTabNavigation() {
    document.querySelectorAll(".nav-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const sectionId = tab.getAttribute("data-section");
        activateSection(sectionId, true);
      });
    });

    window.addEventListener("hashchange", () => {
      const hashId = window.location.hash.replace("#", "");
      if (VALID_SECTIONS.includes(hashId)) {
        activateSection(hashId, false);
      }
    });

    const initialHash = window.location.hash.replace("#", "");
    activateSection(VALID_SECTIONS.includes(initialHash) ? initialHash : "about", false);
  }

  /*
   * --------------------------------------------------------------------------
   * 3. Header & About Me Renderer
   * --------------------------------------------------------------------------
   */
  function renderProfile(profile) {
    const nameEl = document.getElementById("profile-name");
    const roleEl = document.getElementById("profile-role");
    const emailEl = document.getElementById("email-link");
    const githubEl = document.getElementById("github-link");
    const aboutEl = document.getElementById("about-content");

    if (nameEl) {
      nameEl.textContent = profile.name;
      nameEl.setAttribute("data-text", profile.name);
    }
    if (roleEl) roleEl.textContent = profile.role;

    if (emailEl) {
      emailEl.href = `mailto:${profile.email}`;
      emailEl.textContent = "Email";
    }

    if (githubEl) {
      githubEl.href = profile.githubUrl;
      githubEl.textContent = "GitHub";
    }

    if (aboutEl) {
      aboutEl.innerHTML = "";

      if (profile.aboutLead) {
        aboutEl.appendChild(el("p", "prose-lead", profile.aboutLead));
      }

      profile.aboutParagraphs.forEach((paragraph) => {
        aboutEl.appendChild(el("p", "", paragraph));
      });

      if (profile.aboutNote) {
        aboutEl.appendChild(el("p", "stack-line", profile.aboutNote));
      }
    }
  }

  /*
   * --------------------------------------------------------------------------
   * 4. My Projects Renderer (Public GitHub Repositories)
   * --------------------------------------------------------------------------
   */
  function renderProjects(data) {
    const banner = document.getElementById("repos-banner");
    const list = document.getElementById("projects-list");

    if (banner) {
      banner.innerHTML = "";
      banner.appendChild(el("span", "", `${data.projectsIntro} `));
      banner.appendChild(
        externalLink(data.profile.githubReposUrl, "Browse all public repos on GitHub →")
      );
    }

    if (!list) return;
    list.innerHTML = "";

    data.projects.forEach((project) => {
      const item = el("article", "entry-item");

      const header = el("div", "entry-header");
      header.appendChild(el("h3", "entry-title", project.title));
      header.appendChild(el("span", "entry-meta mono", project.year));
      item.appendChild(header);

      item.appendChild(el("p", "entry-desc", project.description));

      if (project.stack && project.stack.length) {
        item.appendChild(el("p", "entry-stack", project.stack.join(" · ")));
      }

      const actions = el("div", "entry-actions");
      if (project.repoUrl) {
        actions.appendChild(externalLink(project.repoUrl, "GitHub Repository →"));
      }
      if (project.liveUrl) {
        actions.appendChild(externalLink(project.liveUrl, "Live Demo →"));
      }
      item.appendChild(actions);

      list.appendChild(item);
    });
  }

  /*
   * --------------------------------------------------------------------------
   * 5. Research Renderer (With Expandable Write-Up Drawer)
   * --------------------------------------------------------------------------
   */
  function renderResearch(researchList) {
    const list = document.getElementById("research-list");
    if (!list) return;
    list.innerHTML = "";

    researchList.forEach((entry) => {
      const item = el("article", "entry-item");
      item.id = entry.id;

      const header = el("div", "entry-header");
      header.appendChild(el("h3", "entry-title", entry.title));
      header.appendChild(el("span", "entry-meta mono", `${entry.status} · ${entry.date}`));
      item.appendChild(header);

      item.appendChild(el("p", "entry-desc", entry.summary));

      if (entry.topics && entry.topics.length) {
        item.appendChild(el("p", "entry-stack", entry.topics.join(" · ")));
      }

      const actions = el("div", "entry-actions");
      if (entry.githubRepo) {
        actions.appendChild(externalLink(entry.githubRepo, "GitHub Repository →"));
      }
      if (entry.paperUrl) {
        actions.appendChild(externalLink(entry.paperUrl, "Read Paper (PDF) →"));
      }

      let writeupPanel = null;
      if (entry.writeup && entry.writeup.length) {
        const toggleBtn = el("button", "writeup-toggle", "Read write-up");
        toggleBtn.type = "button";
        toggleBtn.setAttribute("aria-expanded", "false");

        writeupPanel = el("div", "research-writeup");
        writeupPanel.hidden = true;
        entry.writeup.forEach((para) => {
          writeupPanel.appendChild(el("p", "", para));
        });

        toggleBtn.addEventListener("click", () => {
          const isHidden = writeupPanel.hidden;
          writeupPanel.hidden = !isHidden;
          toggleBtn.setAttribute("aria-expanded", String(isHidden));
          toggleBtn.textContent = isHidden ? "Hide write-up" : "Read write-up";
        });

        actions.appendChild(toggleBtn);
      }

      item.appendChild(actions);
      if (writeupPanel) item.appendChild(writeupPanel);
      list.appendChild(item);
    });
  }

  /*
   * --------------------------------------------------------------------------
   * 6. Public / Open Source Contributions Renderer
   * --------------------------------------------------------------------------
   */
  function renderContributions(items) {
    const list = document.getElementById("contributions-list");
    if (!list) return;
    list.innerHTML = "";

    items.forEach((entry) => {
      const item = el("article", "entry-item");

      const header = el("div", "entry-header");
      header.appendChild(el("h3", "entry-title", entry.project));
      header.appendChild(el("span", "entry-meta mono", `${entry.role} · ${entry.period}`));
      item.appendChild(header);

      item.appendChild(el("p", "entry-desc", entry.description));

      if (entry.url) {
        const actions = el("div", "entry-actions");
        actions.appendChild(externalLink(entry.url, "View on GitHub →"));
        item.appendChild(actions);
      }

      list.appendChild(item);
    });
  }

  /*
   * --------------------------------------------------------------------------
   * 7. Experience Renderer
   * --------------------------------------------------------------------------
   */
  function renderExperience(items) {
    const list = document.getElementById("experience-list");
    if (!list) return;
    list.innerHTML = "";

    items.forEach((entry) => {
      const item = el("article", "entry-item");

      const header = el("div", "entry-header");
      header.appendChild(el("h3", "entry-title", `${entry.role} — ${entry.organization}`));
      header.appendChild(el("span", "entry-meta mono", entry.period));
      item.appendChild(header);

      item.appendChild(el("p", "entry-desc", entry.description));

      if (entry.highlights && entry.highlights.length) {
        item.appendChild(el("p", "entry-stack", entry.highlights.join(" · ")));
      }

      list.appendChild(item);
    });
  }

  /*
   * --------------------------------------------------------------------------
   * 8. Music Control (3-Minute Saxophone Jazz + Speaker Icon Toggle)
   * --------------------------------------------------------------------------
   */
  function initMusicControl() {
    const btn = document.getElementById("music-toggle");
    const speaker = document.getElementById("music-speaker");
    if (!btn || !speaker) return;

    const updateUI = (playing) => {
      btn.setAttribute("aria-pressed", String(playing));
      btn.setAttribute("aria-label", playing ? "Mute jazz music" : "Play 3-minute atmospheric saxophone jazz");
      speaker.hidden = !playing;
    };

    btn.addEventListener("click", () => {
      if (window.JazzController) {
        window.JazzController.toggle(updateUI);
      }
    });
  }

  /*
   * --------------------------------------------------------------------------
   * 9. Live Visitor Counter (Starts at 1,000; +1 Per Tab Session)
   * --------------------------------------------------------------------------
   * - Opening the site in a new tab/window increments the global counter by 1.
   * - Reloading the same tab does NOT increment (tracked via sessionStorage).
   * - Closing the tab and reopening clears sessionStorage, so it +1s again.
   * - Switching themes, playing music, or changing tabs never increments it.
   * - Uses localStorage purely as an offline fallback.
   */
  function initVisitorCounter() {
    const stampEl = document.getElementById("footer-stamp");
    if (!stampEl) return;

    const BASE_COUNT = 1000;
    const SESSION_KEY = "ali-portfolio-session-counted";
    const STORAGE_KEY = "ali-portfolio-visitor-count";
    const COUNTER_KEY = "alihammad-exe-github-io-visits";
    const HIT_URL = `https://countapi.mileshilliard.com/api/v1/hit/${COUNTER_KEY}`;
    const GET_URL = `https://countapi.mileshilliard.com/api/v1/get/${COUNTER_KEY}`;
    const formatter = new Intl.NumberFormat("en-US");

    const renderCount = (value) => {
      stampEl.textContent = `Visitors: ${formatter.format(value)}`;
    };

    let alreadyCounted = false;
    try {
      alreadyCounted = sessionStorage.getItem(SESSION_KEY) === "1";
    } catch (_) {
      /* Ignore storage restrictions */
    }

    let fallbackCount = BASE_COUNT;
    try {
      const saved = parseInt(localStorage.getItem(STORAGE_KEY) || "", 10);
      if (Number.isFinite(saved) && saved >= BASE_COUNT) {
        fallbackCount = saved;
      }
    } catch (_) {
      /* Ignore storage restrictions */
    }

    renderCount(fallbackCount);

    if (typeof fetch !== "function") return;

    const url = alreadyCounted ? GET_URL : HIT_URL;
    fetch(url, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.value === "number" && Number.isFinite(data.value)) {
          const globalCount = BASE_COUNT + Math.max(0, data.value - 1);
          renderCount(globalCount);
          try {
            localStorage.setItem(STORAGE_KEY, String(globalCount));
            if (!alreadyCounted) {
              sessionStorage.setItem(SESSION_KEY, "1");
            }
          } catch (_) {}
        }
      })
      .catch(() => {
        /* Keep fallbackCount if completely offline or blocked */
      });
  }

  /*
   * --------------------------------------------------------------------------
   * Bootstrap on DOMContentLoaded
   * --------------------------------------------------------------------------
   */
  document.addEventListener("DOMContentLoaded", () => {
    initThemeSwitcher();
    initTabNavigation();
    initMusicControl();
    initVisitorCounter();

    if (typeof PORTFOLIO_DATA !== "undefined") {
      renderProfile(PORTFOLIO_DATA.profile);
      renderProjects(PORTFOLIO_DATA);
      renderResearch(PORTFOLIO_DATA.research);
      renderContributions(PORTFOLIO_DATA.contributions);
      renderExperience(PORTFOLIO_DATA.experience);
    }
  });
})();
