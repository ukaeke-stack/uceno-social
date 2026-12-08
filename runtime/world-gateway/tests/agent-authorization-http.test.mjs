import test from "node:test";
import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";
import { createAgentAuthorizationHttpHandler } from "../dist/agent-authorization-http.js";

const validBody = {
  assertion: "signed-social-assertion",
  grantId: "grant-123",
  agentId: "agent-123",
  capability: "world.read",
  worldId: "world-123",
};

async function withHttpHandler(options, run) {
  const handler = createAgentAuthorizationHttpHandler(options);
  const server = createServer((req, res) => { void handler(req, res); });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

function baseOptions(overrides = {}) {
  return {
    enabled: true,
    sessionSecret: "s".repeat(48),
    rateLimiter: { allow: () => true },
    concurrencyLimiter: { acquire: async () => async () => {} },
    authorize: async () => ({
      authenticated: true,
      session: {},
      authorization: { decision: { allowed: true, code: "authorized" } },
    }),
    ...overrides,
  };
}

async function post(url, body = validBody, headers = {}) {
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

test("rejects non-POST methods before invoking authorization", async () => {
  let calls = 0;
  await withHttpHandler(baseOptions({
    authorize: async () => { calls += 1; throw new Error("must_not_run"); },
  }), async url => {
    const response = await fetch(url, { method: "GET" });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get("allow"), "POST");
    assert.deepEqual(await response.json(), { error: "method_not_allowed" });
    assert.equal(calls, 0);
  });
});

test("HTTP boundary stays disabled until explicitly enabled with a strong session secret", async () => {
  await withHttpHandler(baseOptions({ enabled: false }), async url => {
    const response = await post(url);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "agent_authorization_not_configured" });
  });
  await withHttpHandler(baseOptions({ sessionSecret: "short" }), async url => {
    const response = await post(url);
    assert.equal(response.status, 503);
  });
});

test("rejects wrong content type, malformed JSON, unknown fields and oversized bodies", async () => {
  await withHttpHandler(baseOptions(), async url => {
    let response = await post(url, JSON.stringify(validBody), { "content-type": "text/plain" });
    assert.equal(response.status, 400);

    response = await post(url, "{broken");
    assert.equal(response.status, 400);

    response = await post(url, { ...validBody, ownerUserId: "caller-controlled-owner" });
    assert.equal(response.status, 400);

    response = await post(url, JSON.stringify({ ...validBody, padding: "x".repeat(17_000) }));
    assert.equal(response.status, 400);
  });
});

test("terminates request bodies that exceed the total receive deadline", async () => {
  let authorizeCalls = 0;
  await withHttpHandler(baseOptions({
    bodyTimeoutMs: 100,
    authorize: async () => {
      authorizeCalls += 1;
      throw new Error("authorization_must_not_run");
    },
  }), async url => {
    const result = await new Promise((resolve, reject) => {
      const request = httpRequest(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-length": "100",
        },
      }, response => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", chunk => { body += chunk; });
        response.on("end", () => resolve({ status: response.statusCode, body }));
      });
      request.on("error", error => reject(error));
      request.write('{"assertion":');
    });

    assert.equal(result.status, 408);
    assert.deepEqual(JSON.parse(result.body), { error: "request_body_timeout" });
    assert.equal(authorizeCalls, 0);
  });
});

test("rejects blank or oversized identifiers and unknown capabilities before authorization", async () => {
  let calls = 0;
  await withHttpHandler(baseOptions({
    authorize: async () => {
      calls += 1;
      throw new Error("authorization_must_not_run");
    },
  }), async url => {
    for (const body of [
      { ...validBody, grantId: " " },
      { ...validBody, agentId: "a".repeat(257) },
      { ...validBody, worldId: "w".repeat(257) },
      { ...validBody, resourceId: "r".repeat(257) },
      { ...validBody, capability: "admin.root" },
      { ...validBody, assertion: " " },
    ]) {
      const response = await post(url, body);
      assert.equal(response.status, 400);
      assert.deepEqual(await response.json(), { error: "invalid_request" });
    }
    assert.equal(calls, 0);
  });
});

test("uses the TCP peer address for rate limiting and rejects throttled requests", async () => {
  let observedKey;
  await withHttpHandler(baseOptions({
    rateLimiter: { allow: key => { observedKey = key; return false; } },
  }), async url => {
    const response = await post(url, validBody, { "x-forwarded-for": "203.0.113.99" });
    assert.equal(response.status, 429);
    assert.deepEqual(await response.json(), { error: "agent_authorization_rate_limited" });
    assert.equal(observedKey, "127.0.0.1");
  });
});

test("rejects requests when shared concurrency capacity is exhausted", async () => {
  let authorizeCalls = 0;
  await withHttpHandler(baseOptions({
    concurrencyLimiter: { acquire: async () => null },
    authorize: async () => { authorizeCalls += 1; throw new Error("must_not_run"); },
  }), async url => {
    const response = await post(url);
    assert.equal(response.status, 429);
    assert.deepEqual(await response.json(), { error: "agent_authorization_concurrency_limited" });
    assert.equal(authorizeCalls, 0);
  });
});

test("releases shared concurrency leases after both successful and failed authorization", async () => {
  let releases = 0;
  const concurrencyLimiter = { acquire: async () => async () => { releases += 1; } };
  await withHttpHandler(baseOptions({ concurrencyLimiter }), async url => {
    const response = await post(url);
    assert.equal(response.status, 200);
  });
  await withHttpHandler(baseOptions({
    concurrencyLimiter,
    authorize: async () => { throw new Error("database_unavailable"); },
  }), async url => {
    const response = await post(url);
    assert.equal(response.status, 503);
  });
  assert.equal(releases, 2);
});

test("maps authentication and authorization outcomes to 401, 403 and 200", async () => {
  await withHttpHandler(baseOptions({
    authorize: async () => ({ authenticated: false, decision: null }),
  }), async url => {
    const response = await post(url);
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: "unauthorized" });
  });

  await withHttpHandler(baseOptions({
    authorize: async () => ({
      authenticated: true,
      session: {},
      authorization: { decision: { allowed: false, code: "consent_required" } },
    }),
  }), async url => {
    const response = await post(url);
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), {
      authenticated: true, allowed: false, decisionCode: "consent_required",
    });
  });

  await withHttpHandler(baseOptions(), async url => {
    const response = await post(url);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      authenticated: true, allowed: true, decisionCode: "authorized",
    });
  });
});

test("returns bounded errors without exposing internal exception details", async () => {
  await withHttpHandler(baseOptions({
    authorize: async () => { throw new TypeError("Invalid Social agent authorization request: grantId"); },
  }), async url => {
    const response = await post(url);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "invalid_request" });
  });

  await withHttpHandler(baseOptions({
    authorize: async () => { throw new Error("database credentials or SQL details"); },
  }), async url => {
    const response = await post(url);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "agent_authorization_unavailable" });
  });
});


test("authorization deadline responds promptly but retains its concurrency lease until work settles", async () => {
  let releaseCount = 0;
  let authorizationSignal;
  let finishAuthorization;
  const authorization = new Promise(resolve => { finishAuthorization = resolve; });
  await withHttpHandler(baseOptions({
    authorizationTimeoutMs: 100,
    concurrencyLimiter: {
      acquire: async () => async () => { releaseCount += 1; },
    },
    authorize: async input => { authorizationSignal = input.signal; return authorization; },
  }), async url => {
    const response = await post(url);
    assert.equal(response.status, 504);
    assert.equal(authorizationSignal.aborted, true, "deadline must abort downstream authorization stages");
    assert.deepEqual(await response.json(), { error: "agent_authorization_timeout" });
    assert.equal(releaseCount, 0, "lease must remain held while authorization is still running");

    finishAuthorization({
      authenticated: true,
      session: {},
      authorization: { decision: { allowed: true, code: "authorized" } },
    });
    for (let attempt = 0; attempt < 20 && releaseCount === 0; attempt += 1)
      await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(releaseCount, 1, "lease must be released after the underlying work settles");
  });
});

test("rejects invalid authorization deadline configuration without invoking authorization", async () => {
  let calls = 0;
  await withHttpHandler(baseOptions({
    authorizationTimeoutMs: 99,
    authorize: async () => { calls += 1; throw new Error("must_not_run"); },
  }), async url => {
    const response = await post(url);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "agent_authorization_unavailable" });
    assert.equal(calls, 0);
  });
});


test("fails closed on definitive lease loss and retains cleanup until authorization settles", async () => {
  let releaseCount = 0;
  let authorizationSignal;
  let finishAuthorization;
  const authorization = new Promise(resolve => { finishAuthorization = resolve; });
  await withHttpHandler(baseOptions({
    concurrencyLimiter: {
      acquire: async () => {
        const release = async () => { releaseCount += 1; };
        release.lost = Promise.resolve(new Error("agent_authorization_lease_lost"));
        return release;
      },
    },
    authorize: async input => { authorizationSignal = input.signal; return authorization; },
  }), async url => {
    const response = await post(url);
    assert.equal(response.status, 503);
    assert.equal(authorizationSignal.aborted, true, "lease loss must abort downstream authorization stages");
    assert.deepEqual(await response.json(), { error: "agent_authorization_capacity_lease_lost" });
    assert.equal(releaseCount, 0, "unfinished work must retain its local cleanup responsibility");
    finishAuthorization({ authenticated: false, decision: null });
    for (let attempt = 0; attempt < 20 && releaseCount === 0; attempt += 1)
      await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(releaseCount, 1);
  });
});
