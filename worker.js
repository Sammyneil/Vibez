const API_PREFIX = "/api/";

function rewriteCookie(cookie) {
  // The browser must store the upstream session on the public Worker hostname.
  return cookie.replace(/;\\s*Domain=[^;]*/ig, "");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith(API_PREFIX)) {
      if (!env.API_ORIGIN) {
        return new Response("API origin is not configured", { status: 502 });
      }

      let origin;
      try {
        origin = new URL(env.API_ORIGIN);
      } catch {
        return new Response("Invalid API origin configuration", { status: 500 });
      }
      if (origin.protocol !== "https:" || !origin.hostname.endsWith(".vercel.app")) {
        return new Response("API origin must be an approved HTTPS Vercel host", { status: 500 });
      }

      const upstreamUrl = new URL(url.pathname + url.search, origin);
      const headers = new Headers(request.headers);
      headers.set("X-Forwarded-Host", url.host);
      headers.set("X-Forwarded-Proto", "https");
      headers.set("X-Forwarded-For", request.headers.get("CF-Connecting-IP") || "");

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
          // Leave non-URL Location values unchanged.
        }
      }

      // Preserve separate Set-Cookie headers and remove only the upstream Domain
      // attribute, so HttpOnly/Secure/SameSite/Path/expiry remain intact.
      const cookies = typeof upstream.headers.getSetCookie === "function"
        ? upstream.headers.getSetCookie()
        : (upstream.headers.get("Set-Cookie") ? [upstream.headers.get("Set-Cookie")] : []);
      if (cookies.length) {
        responseHeaders.delete("Set-Cookie");
        for (const cookie of cookies) responseHeaders.append("Set-Cookie", rewriteCookie(cookie));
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
