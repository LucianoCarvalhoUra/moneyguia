export const GEMINI_MODEL = "gemini-3.8-flash";

type GeminiFunctionDeclaration = {
  name: string;
  description?: string;
  parameters?: Record<string, unknown>;
};

export type GeminiPart = {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  functionCall?: { name: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
};

export type GeminiContent = {
  role?: "user" | "model";
  parts: GeminiPart[];
};

export type GeminiRequest = {
  contents: GeminiContent[];
  systemInstruction?: { parts: Array<{ text: string }> };
  tools?: Array<{ functionDeclarations: GeminiFunctionDeclaration[] }>;
  generationConfig?: {
    temperature?: number;
    responseMimeType?: string;
  };
};

export type GeminiResponse = {
  candidates?: Array<{
    content?: { parts?: GeminiPart[] };
  }>;
};

export class GeminiConfigurationError extends Error {}

export class GeminiApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function getProviderErrorMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object" || !("error" in payload)) return;
  const providerError = payload.error;
  if (
    providerError &&
    typeof providerError === "object" &&
    "message" in providerError &&
    typeof providerError.message === "string"
  ) {
    return providerError.message;
  }
}

export async function generateGeminiContent(
  request: GeminiRequest,
  signal?: AbortSignal,
): Promise<GeminiResponse> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    throw new GeminiConfigurationError(
      "A IA não está configurada. O administrador precisa definir GEMINI_API_KEY nos Secrets do Supabase.",
    );
  }

  const endpoint = new URL(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
  );
  endpoint.searchParams.set("key", apiKey);

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal,
    });
  } catch {
    if (signal?.aborted) {
      throw new GeminiApiError("Solicitação cancelada.", 499);
    }
    console.error("Gemini API request could not be reached.");
    throw new GeminiApiError(
      "Não foi possível conectar ao serviço Gemini. Tente novamente.",
      502,
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }

  if (!response.ok) {
    const providerMessage = getProviderErrorMessage(payload);
    console.error("Gemini API request failed:", response.status, providerMessage);
    if (response.status === 429) {
      throw new GeminiApiError(
        "O limite gratuito do Gemini foi atingido. Aguarde e tente novamente.",
        429,
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new GeminiApiError(
        "A chave Gemini foi recusada. O administrador deve conferir GEMINI_API_KEY e o acesso ao modelo.",
        502,
      );
    }
    if (response.status >= 500) {
      throw new GeminiApiError(
        "O serviço Gemini está temporariamente indisponível. Tente novamente.",
        502,
      );
    }
    throw new GeminiApiError(
      "O Gemini não conseguiu processar a solicitação. Verifique os dados enviados e tente novamente.",
      502,
    );
  }

  if (!payload || typeof payload !== "object" || !("candidates" in payload)) {
    throw new GeminiApiError("O Gemini retornou uma resposta inválida.", 502);
  }

  return payload as GeminiResponse;
}

export function geminiErrorResponse(
  error: unknown,
  corsHeaders: Record<string, string>,
): Response {
  const status = error instanceof GeminiApiError
    ? error.status
    : error instanceof GeminiConfigurationError
    ? 503
    : 500;
  const message = error instanceof Error
    ? error.message
    : "Não foi possível concluir a solicitação de IA.";

  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
