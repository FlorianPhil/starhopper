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
      element(head) { head.prepend(`<meta name="robots" content="${directives}"><link rel="stylesheet" href="https://florianp.com/doodle-hop/game-credit.css">`, {html:true}); }
    }).on("main", {
      element(main) { main.append(`<footer class="game-credit" style="margin-top:20px;color:#b8cbd2">made just for fun by<i class="ink" role="img" aria-label="Florian P."></i></footer>`, {html:true}); }
    }).transform(new Response(html,{headers}));
  }
};
