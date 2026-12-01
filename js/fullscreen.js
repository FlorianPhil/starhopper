(() => {
  const deck = document.querySelector("main");
  const toggle = document.querySelector("#fullscreen-toggle");
  if (!deck || !toggle) return;

  let pageScrollBefore = 0;
  let usingNativeFullscreen = false;
  let expanded = false;
  const nativeElement = () => document.fullscreenElement || document.webkitFullscreenElement;

  function updateButton() {
    if (nativeElement() === deck) {
      toggle.textContent = "Exit";
      toggle.setAttribute("aria-label", "Exit full screen");
    } else if (expanded) {
      toggle.textContent = "Exit expanded view";
      toggle.setAttribute("aria-label", "Exit expanded view");
    } else {
      toggle.textContent = "Full screen";
      toggle.setAttribute("aria-label", "Full screen");
    }
  }

  function restorePageScroll() {
    requestAnimationFrame(() => window.scrollTo(0, pageScrollBefore));
  }

  function enterExpandedView() {
    pageScrollBefore = window.scrollY;
    expanded = true;
    deck.classList.add("fullscreen-view");
    document.body.classList.add("sh-expanded");
    deck.scrollTop = pageScrollBefore;
    updateButton();
  }

  function leaveExpandedView() {
    expanded = false;
    deck.classList.remove("fullscreen-view");
    document.body.classList.remove("sh-expanded");
    restorePageScroll();
    updateButton();
  }

  toggle.addEventListener("click", async () => {
    if (nativeElement() === deck) {
      try {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) await exit.call(document);
      } catch (_) {
        // Keep the native fullscreen button available if the browser denies exit.
      }
      return;
    }
    if (expanded) {
      leaveExpandedView();
      return;
    }

    pageScrollBefore = window.scrollY;
    const request = deck.requestFullscreen || deck.webkitRequestFullscreen;
    if (typeof request === "function") {
      try {
        await request.call(deck);
        usingNativeFullscreen = nativeElement() === deck;
        if (usingNativeFullscreen) {
          deck.classList.add("fullscreen-view");
          deck.scrollTop = pageScrollBefore;
          updateButton();
          return;
        }
      } catch (_) {
        // Some mobile browsers expose the API but reject fullscreen requests.
      }
    }
    enterExpandedView();
  });

  function syncFullscreenState() {
    const isNative = nativeElement() === deck;
    if (isNative) {
      usingNativeFullscreen = true;
      expanded = false;
      document.body.classList.remove("sh-expanded");
      deck.classList.add("fullscreen-view");
      deck.scrollTop = pageScrollBefore;
    } else if (usingNativeFullscreen) {
      usingNativeFullscreen = false;
      deck.classList.remove("fullscreen-view");
      restorePageScroll();
    }
    updateButton();
  }
  document.addEventListener("fullscreenchange", syncFullscreenState);
  document.addEventListener("webkitfullscreenchange", syncFullscreenState);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && expanded) leaveExpandedView();
  });

  updateButton();
})();
