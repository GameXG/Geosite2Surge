(() => {
  const root = document.documentElement;

  const themeButton = document.querySelector(".theme-toggle");
  if (themeButton) {
    themeButton.addEventListener("click", () => {
      const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const current = root.dataset.theme || (systemDark ? "dark" : "light");
      const next = current === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      try {
        localStorage.setItem("geosite-theme", next);
      } catch {
        // Storage can be unavailable in private or file contexts.
      }
    });
  }

  const searchInput = document.querySelector("[data-search]");
  const groups = [...document.querySelectorAll(".group")].filter((group) =>
    group.querySelector("[data-name]")
  );

  if (searchInput && groups.length > 0) {
    const form = searchInput.form;
    const status = document.querySelector("[data-status]");
    const empty = document.querySelector("[data-empty]");
    const emptyQuery = document.querySelector("[data-empty-query]");
    let urlTimer = 0;

    const applyFilter = (rawValue) => {
      const query = rawValue.trim().toLowerCase();
      let visibleTotal = 0;

      for (const group of groups) {
        let visible = 0;
        for (const item of group.querySelectorAll("[data-name]")) {
          const match = !query || item.dataset.name.includes(query);
          item.hidden = !match;
          if (match) {
            visible += 1;
          }
        }
        group.hidden = visible === 0;
        visibleTotal += visible;
      }

      if (status) {
        if (query) {
          status.hidden = visibleTotal === 0;
          status.textContent = `找到 ${visibleTotal.toLocaleString("en-US")} 个匹配“${rawValue.trim()}”的规则集`;
        } else {
          status.hidden = true;
          status.textContent = "";
        }
      }

      if (empty) {
        empty.hidden = visibleTotal !== 0;
        if (emptyQuery) {
          emptyQuery.textContent = rawValue.trim();
        }
      }
    };

    const updateUrl = (query) => {
      const url = new URL(window.location.href);
      if (query) {
        url.searchParams.set("q", query);
      } else {
        url.searchParams.delete("q");
      }
      window.history.replaceState(null, "", url);
    };

    searchInput.addEventListener("input", () => {
      applyFilter(searchInput.value);
      window.clearTimeout(urlTimer);
      urlTimer = window.setTimeout(() => updateUrl(searchInput.value.trim()), 150);
    });

    if (form) {
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        applyFilter(searchInput.value);
        updateUrl(searchInput.value.trim());
      });
    }

    const initialQuery = new URLSearchParams(window.location.search).get("q") || "";
    if (initialQuery) {
      searchInput.value = initialQuery;
      applyFilter(initialQuery);
    }

    const clearLink = document.querySelector("[data-clear-search]");
    if (clearLink) {
      clearLink.addEventListener("click", (event) => {
        event.preventDefault();
        searchInput.value = "";
        applyFilter("");
        updateUrl("");
        searchInput.focus();
      });
    }
  }

  const copyText = async (text) => {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    if (!copied) {
      throw new Error("copy command failed");
    }
  };

  const markCopied = (button, failed = false) => {
    window.clearTimeout(button.copyTimer);
    const label = button.querySelector(".copy-label");
    if (label) {
      if (!button.dataset.originalLabel) {
        button.dataset.originalLabel = label.textContent;
      }
      label.textContent = failed ? "复制失败" : "已复制";
    }

    button.dataset.done = failed ? "false" : "true";
    button.copyTimer = window.setTimeout(() => {
      delete button.dataset.done;
      if (label) {
        label.textContent = button.dataset.originalLabel;
      }
    }, 1600);
  };

  document.addEventListener("click", async (event) => {
    const button = event.target instanceof Element ? event.target.closest(".copy") : null;
    if (!button) {
      return;
    }

    let text = button.dataset.copy;
    if (text === undefined && button.dataset.copyTarget) {
      const target = document.querySelector(button.dataset.copyTarget);
      text = target ? target.textContent : "";
    }
    if (!text) {
      return;
    }

    try {
      await copyText(text);
      markCopied(button);
    } catch {
      markCopied(button, true);
    }
  });
})();
