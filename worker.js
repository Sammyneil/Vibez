const API_PREFIX = "/api/";

function rewriteCookie(cookie) {
  // Scope upstream session cookies to the public Worker hostname.
  return cookie.replace(/;\s*Domain=[^;]*/ig, "");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith(API_PREFIX)) {
      if (!env.API_ORIGIN) return new Response("API origin is not configured", { status: 502 });

      let origin;
      try {
        origin = new URL(env.API_ORIGIN);
      } catch {
        return new Response("Invalid API origin configuration", { status: 500 });
      }
      if (origin.protocol !== "https:" || !/^[a-z0-9-]+\.vercel\.app$/i.test(origin.hostname)) {
        return new Response("API origin must be an approved HTTPS Vercel deployment host", { status: 500 });
      }

      const upstreamUrl = new URL(url.pathname + url.search, origin);
      const headers = new Headers(request.headers);
      headers.delete("Host");
      headers.set("X-Forwarded-Host", url.host);
      headers.set("X-Forwarded-Proto", "https");
      const clientIp = request.headers.get("CF-Connecting-IP");
      if (clientIp) headers.set("X-Forwarded-For", clientIp);

      const upstreamRequest = new Request(upstreamUrl, {
        method: request.method,
        headers,
        body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
        redirect: "manual"
      });
      const upstream = await fetch(upstreamRequest);
      const responseHeaders = new Headers(upstream.headers);

      const location = responseHeaders.get("Location");
      if (location) {
        try {
          const redirectUrl = new URL(location, origin);
          if (redirectUrl.origin === origin.origin) {
            redirectUrl.protocol = url.protocol;
            redirectUrl.host = url.host;
            responseHeaders.set("Location", redirectUrl.toString());
          }
        } catch {
          // Leave relative or non-URL Location values unchanged.
        }
      }

      let cookies = typeof upstream.headers.getSetCookie === "function"
        ? upstream.headers.getSetCookie()
        : [];
      // Some upstream runtimes expose multiple Set-Cookie values as one
      // combined header. Split only at cookie boundaries, not Expires commas.
      if (!cookies.length) {
        const combined = upstream.headers.get("Set-Cookie");
        if (combined) cookies = combined.split(/,(?=\\s*[^;,=\\s]+=)/);
      }
      if (cookies.length) {
        responseHeaders.delete("Set-Cookie");
        for (const cookie of cookies) responseHeaders.append("Set-Cookie", rewriteCookie(cookie.trim()));
      }

      responseHeaders.set("Cache-Control", "no-store");
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: responseHeaders
      });
    }

    return env.ASSETS.fetch(request);
  }
};
