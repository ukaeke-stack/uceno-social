export type IntelligenceCapability =
  | "text.generate"
  | "text.stream"
  | "speech.transcribe"
  | "speech.synthesize"
  | "embeddings.create"
  | "tools.invoke";

export type ProviderRetention = "zero-retention" | "transient" | "provider-defined";
export type ProviderTrainingUse = "never" | "explicit-opt-in" | "provider-defined";

export interface ProviderDataPolicy {
  retention: ProviderRetention;
  trainingUse: ProviderTrainingUse;
  processingRegions: readonly string[];
}

export interface IntelligenceMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface TextGenerationRequest {
  messages: readonly IntelligenceMessage[];
  maxOutputTokens: number;
  preferredProviderIds?: readonly string[];
  allowedProviderIds?: readonly string[];
  allowedProcessingRegions?: readonly string[];
  requireNoTraining?: boolean;
  requireZeroRetention?: boolean;
  signal?: AbortSignal;
}

export interface TextGenerationResponse {
  text: string;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
}

export interface IntelligenceProvider {
  readonly id: string;
  readonly capabilities: readonly IntelligenceCapability[];
  readonly dataPolicy: ProviderDataPolicy;
  isAvailable(): boolean | Promise<boolean>;
  generateText(
    request: Pick<TextGenerationRequest, "messages" | "maxOutputTokens" | "signal">,
  ): Promise<TextGenerationResponse>;
}

export interface ProviderRegistration {
  provider: IntelligenceProvider;
  priority?: number;
}

export interface ProviderExecution {
  providerId: string;
  response: TextGenerationResponse;
}

export class NoEligibleProviderError extends Error {
  constructor(message = "No registered AI provider satisfies the requested capability and data policy.") {
    super(message);
    this.name = "NoEligibleProviderError";
  }
}

/** Only explicitly transient failures may trigger a provider fallback. */
export class ProviderTransientError extends Error {
  constructor(message = "The AI provider is temporarily unavailable.") {
    super(message);
    this.name = "ProviderTransientError";
  }
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function validateRequest(request: TextGenerationRequest): void {
  if (!Array.isArray(request.messages) || request.messages.length === 0) {
    throw new TypeError("At least one conversation message is required.");
  }
  for (const message of request.messages) {
    if (!message || !["system", "user", "assistant"].includes(message.role) || !isNonEmptyString(message.content)) {
      throw new TypeError("Conversation messages must have a supported role and non-empty content.");
    }
    if (message.content.length > 100_000) {
      throw new RangeError("Conversation message exceeds the 100,000 character limit.");
    }
  }
  if (!Number.isInteger(request.maxOutputTokens) || request.maxOutputTokens < 1 || request.maxOutputTokens > 32_000) {
    throw new RangeError("maxOutputTokens must be an integer from 1 to 32,000.");
  }
}

function satisfiesDataPolicy(provider: IntelligenceProvider, request: TextGenerationRequest): boolean {
  const policy = provider.dataPolicy;
  if (request.requireNoTraining && policy.trainingUse !== "never") return false;
  if (request.requireZeroRetention && policy.retention !== "zero-retention") return false;
  if (request.allowedProcessingRegions?.length) {
    if (!request.allowedProcessingRegions.some(region => policy.processingRegions.includes(region))) return false;
  }
  return true;
}

/**
 * Provider-neutral registry and deterministic router.
 * It deliberately contains no vendor SDK, credentials, network calls or prompt logging.
 */
export class IntelligenceProviderRegistry {
  private readonly registrations = new Map<string, { provider: IntelligenceProvider; priority: number }>();

  register(registration: ProviderRegistration): void {
    const { provider } = registration;
    if (!isNonEmptyString(provider.id)) throw new TypeError("Provider id is required.");
    if (this.registrations.has(provider.id)) throw new Error(`Provider "${provider.id}" is already registered.`);
    const supportedCapabilities: IntelligenceCapability[] = [
      "text.generate", "text.stream", "speech.transcribe", "speech.synthesize", "embeddings.create", "tools.invoke",
    ];
    if (
      !Array.isArray(provider.capabilities) ||
      provider.capabilities.length === 0 ||
      provider.capabilities.some(capability => !supportedCapabilities.includes(capability))
    ) {
      throw new TypeError("A provider must declare at least one supported capability.");
    }
    if (typeof provider.isAvailable !== "function" || typeof provider.generateText !== "function") {
      throw new TypeError("A provider must implement availability and text-generation methods.");
    }
    if (
      !provider.dataPolicy ||
      !["zero-retention", "transient", "provider-defined"].includes(provider.dataPolicy.retention) ||
      !["never", "explicit-opt-in", "provider-defined"].includes(provider.dataPolicy.trainingUse) ||
      !Array.isArray(provider.dataPolicy.processingRegions) ||
      provider.dataPolicy.processingRegions.some(region => !isNonEmptyString(region))
    ) {
      throw new TypeError("A provider must declare a valid data-handling policy and processing regions.");
    }
    const priority = registration.priority ?? 0;
    if (!Number.isFinite(priority)) throw new TypeError("Provider priority must be finite.");
    this.registrations.set(provider.id, { provider, priority });
  }

  unregister(providerId: string): boolean {
    return this.registrations.delete(providerId);
  }

  list(): Array<{ id: string; capabilities: readonly IntelligenceCapability[]; dataPolicy: ProviderDataPolicy; priority: number }> {
    return [...this.registrations.values()]
      .map(({ provider, priority }) => ({
        id: provider.id,
        capabilities: [...provider.capabilities],
        dataPolicy: {
          retention: provider.dataPolicy.retention,
          trainingUse: provider.dataPolicy.trainingUse,
          processingRegions: [...provider.dataPolicy.processingRegions],
        },
        priority,
      }))
      .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  }

  async generateText(request: TextGenerationRequest): Promise<ProviderExecution> {
    validateRequest(request);
    if (request.signal?.aborted) throw request.signal.reason ?? new Error("Request aborted.");

    const allowedIds = request.allowedProviderIds ? new Set(request.allowedProviderIds) : null;
    const preferredIds = request.preferredProviderIds ?? [];
    const preferenceRank = new Map<string, number>(preferredIds.map((id, index): [string, number] => [id, index]));

    const candidates = [...this.registrations.values()]
      .filter(({ provider }) =>
        provider.capabilities.includes("text.generate") &&
        (!allowedIds || allowedIds.has(provider.id)) &&
        satisfiesDataPolicy(provider, request),
      )
      .sort((a, b) => {
        const aRank = preferenceRank.get(a.provider.id) ?? Number.MAX_SAFE_INTEGER;
        const bRank = preferenceRank.get(b.provider.id) ?? Number.MAX_SAFE_INTEGER;
        return aRank - bRank || b.priority - a.priority || a.provider.id.localeCompare(b.provider.id);
      });

    let lastTransientError: ProviderTransientError | undefined;
    for (const { provider } of candidates) {
      if (request.signal?.aborted) throw request.signal.reason ?? new Error("Request aborted.");
      if (!(await provider.isAvailable())) continue;

      try {
        const response = await provider.generateText({
          messages: request.messages,
          maxOutputTokens: request.maxOutputTokens,
          signal: request.signal,
        });
        if (!response || !isNonEmptyString(response.text)) {
          throw new Error(`Provider "${provider.id}" returned an invalid response.`);
        }
        if (request.signal?.aborted) throw request.signal.reason ?? new Error("Request aborted.");
        return { providerId: provider.id, response };
      } catch (error) {
        if (error instanceof ProviderTransientError) {
          lastTransientError = error;
          continue;
        }
        // Unknown, policy, authentication and malformed-response errors fail closed.
        throw error;
      }
    }

    if (lastTransientError) throw lastTransientError;
    throw new NoEligibleProviderError();
  }
}
