/**
 * Frontier Literary Journal — Decap CMS GitHub OAuth Worker
 *
 * Required Cloudflare Worker secrets:
 *   GITHUB_CLIENT_ID
 *   GITHUB_CLIENT_SECRET
 *
 * GitHub OAuth callback URL:
 *   https://flj-cms-auth.jpssrc2021.workers.dev/callback
 *
 * Decap CMS site origin:
 *   https://frontier-literary-journal.pages.dev
 */

const CMS_ORIGIN = "https://frontier-literary-journal.pages.dev";

function randomState() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function htmlResponse(html, status = 200, headers = {}) {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/auth") {
      if (!env.GITHUB_CLIENT_ID) {
        return new Response("Missing GITHUB_CLIENT_ID Worker secret.", { status: 500 });
      }

      const state = randomState();
      const redirectUri = `${url.origin}/callback`;
      const githubURL = new URL("https://github.com/login/oauth/authorize");

      githubURL.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
      githubURL.searchParams.set("redirect_uri", redirectUri);
      githubURL.searchParams.set("scope", "public_repo");
      githubURL.searchParams.set("state", state);

      return new Response(null, {
        status: 302,
        headers: {
          Location: githubURL.toString(),
          "Cache-Control": "no-store",
          "Set-Cookie": `oauth_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600`,
        },
      });
    }

    if (url.pathname === "/callback") {
      const code = url.searchParams.get("code");
      const returnedState = url.searchParams.get("state");
      const cookie = request.headers.get("Cookie") || "";
      const savedState = cookie.match(/(?:^|;\\s*)oauth_state=([^;]+)/)?.[1];

      if (!code || !returnedState || !savedState || returnedState !== savedState) {
        return new Response("OAuth verification failed. Close this window and try again.", {
          status: 400,
          headers: { "Cache-Control": "no-store" },
        });
      }

      if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
        return new Response("GitHub OAuth Worker secrets are not configured.", { status: 500 });
      }

      const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_id: env.GITHUB_CLIENT_ID,
          client_secret: env.GITHUB_CLIENT_SECRET,
          code,
          redirect_uri: `${url.origin}/callback`,
        }),
      });

      const tokenData = await tokenResponse.json();

      if (!tokenResponse.ok || !tokenData.access_token) {
        return new Response("GitHub authorization failed. Close this window and try again.", {
          status: 400,
          headers: { "Cache-Control": "no-store" },
        });
      }

      // Decap expects a two-way popup handshake: first announce authorization,
      // then send the token after the CMS window responds.
      const tokenMessage =
        "authorization:github:success:" +
        JSON.stringify({ token: tokenData.access_token });

      const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Connecting FLJ CMS</title></head>
<body>
<p>Connecting to Frontier Literary Journal CMS…</p>
<script>
(function () {
  const cmsOrigin = ${JSON.stringify(CMS_ORIGIN)};
  const tokenMessage = ${JSON.stringify(tokenMessage)};
  if (!window.opener) {
    document.body.textContent = "CMS window not found. Close this window and start login again from FLJ Admin.";
    return;
  }

  let completed = false;
  function receiveMessage(event) {
    if (event.origin !== cmsOrigin || completed) return;
    completed = true;
    window.opener.postMessage(tokenMessage, cmsOrigin);
    window.removeEventListener("message", receiveMessage, false);
    document.body.textContent = "Authorization complete. You may close this window.";
    window.setTimeout(() => window.close(), 300);
  }

  window.addEventListener("message", receiveMessage, false);
  window.opener.postMessage("authorizing:github", cmsOrigin);
})();
</script>
</body>
</html>`;

      return htmlResponse(html, 200, {
        "Set-Cookie": "oauth_state=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0",
      });
    }

    return new Response("FLJ CMS Authentication Worker is running.", {
      headers: { "Cache-Control": "no-store" },
    });
  },
};
