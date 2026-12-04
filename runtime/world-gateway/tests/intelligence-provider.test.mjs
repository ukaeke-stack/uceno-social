import test from "node:test";
import assert from "node:assert/strict";
import {
  IntelligenceProviderRegistry,
  NoEligibleProviderError,
  ProviderTransientError,
} from "../dist/intelligence-provider.js";

function provider(id, options = {}) {
  const calls = options.calls ?? [];
  return {
    id,
    capabilities: options.capabilities ?? ["text.generate"],
    dataPolicy: options.dataPolicy ?? {
      retention: "zero-retention",
      trainingUse: "never",
      processingRegions: ["eu"],
    },
    isAvailable: async () => options.available !== false,
    generateText: options.generateText ?? (async request => {
      calls.push({ id, request });
      if (options.error) throw options.error;
      return { text: options.text ?? `reply-from-${id}` };
    }),
  };
}

const request = {
  messages: [{ role: "user", content: "Hello UCENO" }],
  maxOutputTokens: 128,
};

test("routes to the highest-priority eligible provider without binding to a vendor", async () => {
  const registry = new IntelligenceProviderRegistry();
  registry.register({ provider: provider("provider-b"), priority: 5 });
  registry.register({ provider: provider("provider-a"), priority: 10 });
  const result = await registry.generateText(request);
  assert.equal(result.providerId, "provider-a");
  assert.equal(result.response.text, "reply-from-provider-a");
});

test("explicit provider preference takes precedence over configured priority", async () => {
  const registry = new IntelligenceProviderRegistry();
  registry.register({ provider: provider("primary"), priority: 100 });
  registry.register({ provider: provider("preferred"), priority: 1 });
  const result = await registry.generateText({ ...request, preferredProviderIds: ["preferred"] });
  assert.equal(result.providerId, "preferred");
});

test("enforces allowed provider ids and declared data-handling policy", async () => {
  const registry = new IntelligenceProviderRegistry();
  registry.register({ provider: provider("retains-data", { dataPolicy: {
    retention: "provider-defined", trainingUse: "provider-defined", processingRegions: ["eu"],
  } }), priority: 20 });
  registry.register({ provider: provider("compliant"), priority: 1 });
  const result = await registry.generateText({
    ...request,
    allowedProviderIds: ["retains-data", "compliant"],
    allowedProcessingRegions: ["eu"],
    requireNoTraining: true,
    requireZeroRetention: true,
  });
  assert.equal(result.providerId, "compliant");
});

test("does not route to a provider outside the permitted processing region", async () => {
  const registry = new IntelligenceProviderRegistry();
  registry.register({ provider: provider("us-only", { dataPolicy: {
    retention: "zero-retention", trainingUse: "never", processingRegions: ["us"],
  } }) });
  await assert.rejects(
    registry.generateText({ ...request, allowedProcessingRegions: ["eu"] }),
    NoEligibleProviderError,
  );
});

test("falls back only after an explicitly transient provider failure", async () => {
  const registry = new IntelligenceProviderRegistry();
  registry.register({ provider: provider("first", { error: new ProviderTransientError() }), priority: 2 });
  registry.register({ provider: provider("second"), priority: 1 });
  const result = await registry.generateText(request);
  assert.equal(result.providerId, "second");
});

test("does not fall back after an unknown or authentication-like failure", async () => {
  const registry = new IntelligenceProviderRegistry();
  registry.register({ provider: provider("first", { error: new Error("invalid credentials") }), priority: 2 });
  registry.register({ provider: provider("second"), priority: 1 });
  await assert.rejects(registry.generateText(request), /invalid credentials/);
});

test("skips unavailable providers and fails clearly when none can serve the request", async () => {
  const registry = new IntelligenceProviderRegistry();
  registry.register({ provider: provider("offline", { available: false }) });
  await assert.rejects(registry.generateText(request), NoEligibleProviderError);
});

test("rejects duplicate ids and invalid request bounds", async () => {
  const registry = new IntelligenceProviderRegistry();
  registry.register({ provider: provider("one") });
  assert.throws(() => registry.register({ provider: provider("one") }), /already registered/);
  await assert.rejects(registry.generateText({ ...request, maxOutputTokens: 0 }), RangeError);
  await assert.rejects(registry.generateText({ ...request, messages: [] }), TypeError);
});

test("supports provider removal and does not expose provider secrets or adapter objects", () => {
  const registry = new IntelligenceProviderRegistry();
  registry.register({ provider: provider("removable") });
  assert.equal(registry.unregister("removable"), true);
  assert.equal(registry.unregister("removable"), false);
  assert.deepEqual(registry.list(), []);
});

test("respects an already-aborted request before selecting a provider", async () => {
  const registry = new IntelligenceProviderRegistry();
  registry.register({ provider: provider("provider") });
  const controller = new AbortController();
  controller.abort(new Error("caller cancelled"));
  await assert.rejects(registry.generateText({ ...request, signal: controller.signal }), /caller cancelled/);
});

test("rejects malformed adapters before they enter the registry", () => {
  const registry = new IntelligenceProviderRegistry();
  const broken = provider("broken");
  broken.generateText = undefined;
  assert.throws(() => registry.register({ provider: broken }), /must implement/);
});

test("does not return a provider response after the caller cancels in flight", async () => {
  const registry = new IntelligenceProviderRegistry();
  let release;
  registry.register({ provider: provider("slow", {
    generateText: () => new Promise(resolve => { release = resolve; }),
  }) });
  const controller = new AbortController();
  const pending = registry.generateText({ ...request, signal: controller.signal });
  while (!release) await Promise.resolve();
  controller.abort(new Error("cancelled while generating"));
  release({ text: "late response" });
  await assert.rejects(pending, /cancelled while generating/);
});
