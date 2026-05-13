/**
 * OAuth 2.0 Service — Google (Gmail) & Microsoft (Outlook)
 *
 * Handles:
 *  - Generating authorization URLs
 *  - Exchanging authorization codes for tokens
 *  - Refreshing expired access tokens
 */



// ─── Microsoft (Outlook) ───────────────────────────────────────────────────────
const MS_AUTH_BASE = "https://login.microsoftonline.com/9485bfd8-17cc-40af-bba8-8d29e12276bd/oauth2/v2.0";

function _msRedirectUri() {
  const callbackBase = process.env.OAUTH_CALLBACK_BASE || "http://localhost:5000";
  return `${callbackBase}/api/email-accounts/oauth/microsoft/callback`;
}

function _msCredentials() {
  const clientId = "2d5447d1-80c8-4420-9f00-e774ebd2ca7c";
  const clientSecret = "Nlu8Q~DFgXH4sZcr6RTPk3h9LWszjLmVcIkqqb1Q";
  if (!clientId || !clientSecret) {
    throw new Error("MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET must be set in .env");
  }
  return { clientId, clientSecret };
}

/**
 * Generate Microsoft consent URL.
 * @param {string} state
 */
function getMicrosoftAuthUrl(state) {
  const { clientId } = _msCredentials();
  const redirectUri = _msRedirectUri();
  const scopes = encodeURIComponent("openid email Mail.Send offline_access");
  return (
    `${MS_AUTH_BASE}/authorize?` +
    `client_id=${clientId}` +
    `&response_type=code` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&response_mode=query` +
    `&scope=${scopes}` +
    `&state=${encodeURIComponent(state)}`
  );
}

/**
 * Exchange Microsoft authorization code for tokens.
 * @param {string} code
 * @returns {{ accessToken, refreshToken, expiryDate, email }}
 */
async function getMicrosoftTokens(code) {
  const { clientId, clientSecret } = _msCredentials();
  const redirectUri = _msRedirectUri();

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
    scope: "openid email Mail.Send offline_access",
  });

  const resp = await fetch(`${MS_AUTH_BASE}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!resp.ok) {
    const errBody = await resp.text();
    throw new Error(`Microsoft token exchange failed: ${errBody}`);
  }

  const data = await resp.json();

  // Decode email from id_token (JWT) without verification (we trust Microsoft here)
  let email = "";
  if (data.id_token) {
    try {
      const payload = JSON.parse(
        Buffer.from(data.id_token.split(".")[1], "base64").toString("utf8")
      );
      email = payload.email || payload.preferred_username || "";
    } catch (_) {
      /* ignore decode errors */
    }
  }

  // Fallback: get email from Microsoft Graph
  if (!email && data.access_token) {
    try {
      const meResp = await fetch("https://graph.microsoft.com/v1.0/me", {
        headers: { Authorization: `Bearer ${data.access_token}` },
      });
      if (meResp.ok) {
        const meData = await meResp.json();
        email = meData.mail || meData.userPrincipalName || "";
      }
    } catch (_) {
      /* ignore */
    }
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiryDate: data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000)
      : null,
    email,
  };
}

/**
 * Refresh an expired Microsoft access token.
 * @param {string} refreshToken – decrypted refresh token
 * @returns {{ accessToken, expiryDate }}
 */
async function refreshMicrosoftToken(refreshToken) {
  const { clientId, clientSecret } = _msCredentials();

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
    scope: "openid email Mail.Send offline_access",
  });

  const resp = await fetch(`${MS_AUTH_BASE}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!resp.ok) {
    const errBody = await resp.text();
    throw new Error(`Microsoft token refresh failed: ${errBody}`);
  }

  const data = await resp.json();
  return {
    accessToken: data.access_token,
    expiryDate: data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000)
      : null,
  };
}

module.exports = {
  getMicrosoftAuthUrl,
  getMicrosoftTokens,
  refreshMicrosoftToken,
};
