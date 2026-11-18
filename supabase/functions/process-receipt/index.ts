import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

import {
  GeminiApiError,
  generateGeminiContent,
  geminiErrorResponse,
} from "../_shared/gemini.ts";

const MAX_RECEIPT_SIZE_BYTES = 4 * 1024 * 1024;
const MAX_RECEIPT_BASE64_LENGTH = Math.ceil(MAX_RECEIPT_SIZE_BYTES / 3) * 4;
const SUPPORTED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Método não permitido." }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const accessToken = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!accessToken) {
      return new Response(JSON.stringify({ error: "Sessão ausente. Entre novamente." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseUrl || !supabaseAnonKey) {
      return new Response(JSON.stringify({ error: "A autenticação do Supabase não está configurada." }), {
        status: 503,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const authClient = createClient(supabaseUrl, supabaseAnonKey);
    const { data: { user }, error: authError } = await authClient.auth.getUser(accessToken);
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Sessão inválida ou expirada. Entre novamente." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let requestBody: unknown;
    try {
      requestBody = await req.json();
    } catch {
      return new Response(
        JSON.stringify({ error: "O corpo da solicitação não contém JSON válido." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    if (!requestBody || typeof requestBody !== "object" || Array.isArray(requestBody)) {
      return new Response(
        JSON.stringify({ error: "O corpo da solicitação está inválido." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    const { fileBase64, mimeType } = requestBody as {
      fileBase64?: unknown;
      mimeType?: unknown;
    };
    if (typeof fileBase64 !== "string" || fileBase64.length === 0) {
      return new Response(
        JSON.stringify({ error: "Arquivo não recebido." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    if (fileBase64.length > MAX_RECEIPT_BASE64_LENGTH) {
      return new Response(
        JSON.stringify({ error: "O comprovante deve ter no máximo 4 MB." }),
        { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    if (
      typeof mimeType !== "string" ||
      !SUPPORTED_MIME_TYPES.has(mimeType) ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(fileBase64) ||
      fileBase64.length % 4 !== 0
    ) {
      return new Response(
        JSON.stringify({ error: "Envie um comprovante JPEG, PNG, WebP ou PDF válido." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const systemPrompt = `Você é um especialista em leitura e interpretação de comprovantes financeiros brasileiros (recibos, comprovantes de pagamento, transferências bancárias, boletos, etc.).

Sua única tarefa é analisar o arquivo fornecido e retornar EXCLUSIVAMENTE um objeto JSON válido. Zero texto fora do JSON. Zero markdown. Zero explicações. Apenas o JSON.

ESTRUTURA OBRIGATÓRIA (todos os campos devem estar presentes, use null quando não identificado):
{
  "beneficiary": "Nome completo do beneficiário, locador, credor ou destinatário",
  "email": "E-mail encontrado no documento ou null",
  "paymentMethod": "Forma de pagamento identificada (ex: Transferência Bancária, PIX, Boleto, Depósito, etc.)",
  "dueDate": "Data de vencimento no formato YYYY-MM-DD ou null",
  "paymentDate": "Data do pagamento/compensação no formato YYYY-MM-DD ou null",
  "items": [
    {
      "category": "Categoria específica do item (ex: Aluguel, Condomínio, IPTU, Salário, Serviço, Produto, Taxa, etc.)",
      "value": 1234.56,
      "reference": "Descrição detalhada ou referência do item conforme consta no documento"
    }
  ],
  "notes": "Observações adicionais relevantes presentes no documento ou null"
}

REGRAS DE EXTRAÇÃO:
- Se houver múltiplos itens/componentes no valor total, crie uma entrada em "items" para cada um.
- Exemplo: se o comprovante mostra Aluguel R$2.000 + Condomínio R$350 + IPTU R$150, crie 3 items.
- Datas devem estar SEMPRE em formato YYYY-MM-DD.
- Valores monetários devem ser números (float), sem símbolo de moeda.
- Se o documento for uma transferência simples, crie um único item com o valor total.
- Identifique o tipo de documento para classificar corretamente os itens.`;

    const aiResult = await generateGeminiContent({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{
        role: "user",
        parts: [
          { inlineData: { mimeType, data: fileBase64 } },
          { text: "Analise este comprovante financeiro e retorne APENAS o JSON estruturado." },
        ],
      }],
      generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
    }, req.signal);
    const rawContent = (aiResult.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .filter(Boolean)
      .join("");

    // Strip markdown fences if present and parse JSON
    let parsed: unknown;
    try {
      const cleaned = rawContent
        .replace(/^```json\s*/im, "")
        .replace(/^```\s*/im, "")
        .replace(/\s*```$/im, "")
        .trim();
      parsed = JSON.parse(cleaned);
    } catch {
      const match = rawContent.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          parsed = JSON.parse(match[0]);
        } catch {
          console.error("Gemini receipt response contained malformed JSON.");
          throw new GeminiApiError("A IA não retornou um JSON válido.", 502);
        }
      } else {
        console.error("Gemini receipt response did not contain JSON.");
        throw new GeminiApiError("A IA não retornou um JSON válido.", 502);
      }
    }

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("process-receipt error:", e);
    return geminiErrorResponse(e, corsHeaders);
  }
});
