import assert from "node:assert/strict";

const base = (process.env.UCENO_BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const password = "Http-test-password-2026!";
const cookies = new Map();

async function request(path, { method = "GET", body, cookie, headers = {} } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  const setCookie = response.headers.get("set-cookie");
  if (setCookie) {
    const value = setCookie.split(";")[0];
    if (value.endsWith("=")) cookies.delete(cookie?.split("=")[0] || "uceno_session");
    else cookies.set("uceno_session", value);
  }
  return response;
}
const cookieFor = (name = "uceno_session") => cookies.get(name);
async function login(identifier) {
  const response = await request("/api/auth/login", { method: "POST", body: { identifier, password } });
  assert.equal(response.status, 200, `login failed for ${identifier}: ${response.status} ${await response.text()}`);
  const cookie = response.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie?.startsWith("uceno_session="), "successful login must issue an HttpOnly session cookie");
  return cookie;
}

const malformed = await request("/api/auth/login", { method: "POST", body: { identifier: "x", password: "" } });
assert.equal(malformed.status, 400, "malformed login payload returns 400");

const anonymousInventory = await request("/api/auth/sessions");
assert.equal(anonymousInventory.status, 401, "anonymous session inventory returns 401");

const badLogin = await request("/api/auth/login", { method: "POST", body: { identifier: "http-a@example.test", password: "wrong-password" } });
assert.equal(badLogin.status, 401, "invalid credentials return generic 401");

for (let attempt = 0; attempt < 9; attempt++) {
  const denied = await request("/api/auth/login", {
    method: "POST",
    body: { identifier: "rate-limit@example.test", password: "wrong-password" },
  });
  assert.equal(denied.status, 401, "attempts below the threshold retain a generic credential failure");
}
const throttled = await request("/api/auth/login", {
  method: "POST",
  body: { identifier: "rate-limit@example.test", password: "wrong-password" },
});
assert.equal(throttled.status, 429, "the configured identifier threshold returns 429");
assert.ok(Number(throttled.headers.get("retry-after")) > 0, "throttled login includes a positive Retry-After value");

const cookieA1 = await login("http-a@example.test");
const cookieA2 = await login("http-a@example.test");
const cookieB = await login("http-b@example.test");

const inventory = await request("/api/auth/sessions", { cookie: cookieA1 });
assert.equal(inventory.status, 200);
const inventoryBody = await inventory.json();
assert.ok(inventoryBody.sessions.length >= 2, "inventory lists sessions for the authenticated account");
assert.ok(inventoryBody.sessions.every(s => !("userAgent" in s) && !("ip" in s) && !("token" in s)), "inventory excludes raw metadata and tokens");

const currentId = inventoryBody.sessions.find(s => s.current)?.id;
assert.ok(currentId, "inventory identifies current session");
const currentRevoke = await request("/api/auth/sessions", { method: "DELETE", cookie: cookieA1, body: { sessionId: currentId } });
assert.equal(currentRevoke.status, 409, "current session cannot be revoked through the inventory endpoint");

const ownOther = inventoryBody.sessions.find(s => !s.current)?.id;
assert.ok(ownOther, "second login created another session");
const revokeOwn = await request("/api/auth/sessions", { method: "DELETE", cookie: cookieA1, body: { sessionId: ownOther } });
assert.equal(revokeOwn.status, 200, "account owner can revoke another active session");

const revokedCookieInventory = await request("/api/auth/sessions", { cookie: cookieA2 });
assert.equal(revokedCookieInventory.status, 401, "revoked session cannot access protected session inventory");

const inventoryB = await request("/api/auth/sessions", { cookie: cookieB });
assert.equal(inventoryB.status, 200);
const foreignId = (await inventoryB.json()).sessions[0]?.id;
assert.ok(foreignId, "second account has an active session");
const crossAccount = await request("/api/auth/sessions", { method: "DELETE", cookie: cookieA1, body: { sessionId: foreignId } });
assert.equal(crossAccount.status, 404, "account A cannot revoke account B session");

const badId = await request("/api/auth/sessions", { method: "DELETE", cookie: cookieA1, body: { sessionId: "not-a-uuid" } });
assert.equal(badId.status, 400, "invalid session identifier returns 400");

const logout = await request("/api/auth/logout", { method: "POST", cookie: cookieA1 });
assert.equal(logout.status, 200, "logout returns success");
assert.match(logout.headers.get("set-cookie") || "", /uceno_session=;/, "logout clears browser cookie");
const afterLogout = await request("/api/auth/sessions", { cookie: cookieA1 });
assert.equal(afterLogout.status, 401, "logged-out session is revoked");

const logoutAgain = await request("/api/auth/logout", { method: "POST", cookie: cookieA1 });
assert.equal(logoutAgain.status, 200, "repeated logout remains safe");

console.log("HTTP authentication route tests passed.");
