// The ride bundles its own fullscreen controller. Keep the return link inside
// the deck so it stays available in native fullscreen and expanded view.
const navigation = `<style data-game-navigation>
  main { padding-top:max(16px,env(safe-area-inset-top)); padding-right:max(15px,env(safe-area-inset-right)) }
  header .games {
    display:flex; align-items:center; min-height:44px; padding:6px 10px;
    border:1px solid #60757c; border-radius:5px; background:#263740;
    color:var(--bank); font-size:12px; font-weight:700; text-decoration:none; white-space:nowrap;
  }
  @media(max-width:600px) { header .deck-tagline { display:none } }
  @media(max-width:420px) {
    header .wordmark { font-size:15px; gap:5px }
    header .wordmark img { width:22px; height:22px }
    main.fullscreen-view header .wordmark img { display:none }
  }
  @media(max-width:375px) {
    header .wordmark img { display:none }
    header .wordmark, main.fullscreen-view header .wordmark { font-size:12px }
    header .games, header #fullscreen-toggle { padding-inline:6px }
  }
</style>`;
const directives = "noindex, nofollow, noarchive";
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": directives,
      "Referrer-Policy": "no-referrer",
      "Content-Type": "text/plain; charset=utf-8"
    };
    if (url.pathname === "/robots.txt")
      return new Response("User-agent: *\nDisallow: /\n", {headers});
    if (url.pathname !== "/" || !["GET","HEAD"].includes(request.method))
      return new Response(null, {status:404, headers});
    headers["Content-Type"] = "text/html; charset=utf-8";
    if (request.method === "HEAD") return new Response(null,{headers});
    const raw = Uint8Array.from(atob(env.BOARD_KEY.replaceAll("-","+").replaceAll("_","/")+"="), c=>c.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["decrypt"]);
    const asset = await env.ASSETS.fetch(new URL("/board.bin",url).href);
    const bytes = new Uint8Array(await asset.arrayBuffer());
    const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12)},key,bytes.subarray(12));
    const html = new Response(plain).body.pipeThrough(new DecompressionStream("gzip"));
    return new HTMLRewriter().on("head", {
      element(head) { head.prepend(`<meta name="robots" content="${directives}"><link rel="stylesheet" href="https://florianp.com/doodle-hop/game-credit.css"><style>.fp-character-profile{display:flex;align-items:center;justify-content:center;gap:12px;width:max-content;max-width:calc(100% - 24px);margin:12px auto;padding:8px 12px;border:1px solid #89cbd5;border-radius:14px;background:#102c38;color:#e8f8f5;font:600 14px/1.3 system-ui,sans-serif}.fp-character-profile img{display:none;width:46px;height:46px;object-fit:cover;border:2px solid #bde9dc;border-radius:50%;background:#23434a}.fp-character-profile img[src]{display:block}.fp-character-profile a{color:#a9efff;text-underline-offset:3px}.fp-character-profile span:empty{display:none}@media(max-width:480px){.fp-character-profile{font-size:13px;gap:9px;padding:7px 10px;margin:8px auto}.fp-character-profile img{width:40px;height:40px}}</style>`, {html:true}); }
    }).on("head", {
      element(head) { head.append(navigation, {html:true}); }
    }).on("header", {
      element(header) {
        header.prepend('<a class="games" href="https://games.florianp.com/" aria-label="Back to Games">‹ Games</a>', {html:true});
      }
    }).on("main", {
      element(main) { main.append(`<aside class="fp-character-profile" aria-label="Pilot character"><img alt=""><span></span><a href="https://florianp.com/characters/?game=star">Choose character</a></aside><script>
        (async () => {
          const key = "starhopper.character.v1";
          const base = "https://florianp.com/characters/faces/";
          const profile = document.querySelector(".fp-character-profile");
          const image = profile.querySelector("img");
          const label = profile.querySelector("span");
          const link = profile.querySelector("a");
          const incoming = new URLSearchParams(location.search).get("hero");
          let saved;
          try { saved = localStorage.getItem(key); } catch {}
          link.textContent = "Choose your pilot";
          if (!incoming && !saved) return;
          try {
            const response = await fetch(base + "names.json", {credentials:"omit", cache:"no-cache"});
            if (!response.ok) return;
            const names = await response.json();
            const slug = [incoming, saved].find(id => id && Object.hasOwn(names, id));
            if (!slug) return;
            link.textContent = "Choose character";
            link.href += "&hero=" + encodeURIComponent(slug);
            label.textContent = names[slug];
            image.alt = "";
            image.onerror = () => image.removeAttribute("src");
            image.src = base + encodeURIComponent(slug) + ".webp?v=2";
            try { localStorage.setItem(key, slug); } catch {}
          } catch { /* The soundboard still works without a portrait. */ }
        })();
      </script><footer class="game-credit" style="margin-top:20px;color:#b8cbd2">made just for fun by<i class="ink" role="img" aria-label="Florian P."></i></footer>`, {html:true}); }
    }).transform(new Response(html,{headers}));
  }
};
