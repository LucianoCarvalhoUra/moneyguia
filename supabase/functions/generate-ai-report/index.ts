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
    const { prompt, financialData } = requestBody as {
      prompt?: unknown;
      financialData?: unknown;
    };
    if (
      typeof prompt !== "string" ||
      !prompt.trim() ||
      !financialData ||
      typeof financialData !== "object" ||
      Array.isArray(financialData)
    ) {
      return new Response(JSON.stringify({ error: "Informe o pedido e os dados financeiros." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const financialDataRecord = financialData as Record<string, unknown>;
    const today = typeof financialDataRecord.today === "string"
      ? financialDataRecord.today
      : new Date().toISOString().split("T")[0];
    const todayDate = new Date(today + "T00:00:00");
    const currentMonth = todayDate.getMonth() + 1; // 1-indexed
    const currentYear = todayDate.getFullYear();
    const lastMonthDate = new Date(currentYear, todayDate.getMonth() - 1, 1);
    const lastMonth = lastMonthDate.getMonth() + 1;
    const lastMonthYear = lastMonthDate.getFullYear();

    const systemPrompt = `Você é um analista financeiro especializado em relatórios pessoais. Seu trabalho é receber dados financeiros de um usuário e um pedido em linguagem natural, processar os dados e retornar um relatório estruturado em JSON.

REGRA ABSOLUTA: Retorne APENAS um objeto JSON válido. Zero texto extra, zero markdown, zero blocos de código. O JSON deve começar com { e terminar com }.

REGRAS DE NEGÓCIO:
1. Responda em português do Brasil.
2. Se o pedido não for sobre finanças pessoais (ex: perguntar sobre capital de país, receitas culinárias, etc.), retorne o JSON com "valid": false e "invalidMessage" preenchido.
3. Se após filtrar os dados não houver registros, retorne o JSON com "isEmpty": true.
4. Processe os dados brutos — filtre, agrupe e calcule os valores conforme o pedido.
5. Hoje é: ${today} (formato YYYY-MM-DD)
6. "Este mês" = mês ${currentMonth}/${currentYear}
7. "Mês passado" = mês ${lastMonth}/${lastMonthYear}
8. "Este ano" = ano ${currentYear}
9. As datas nos dados estão no formato "YYYY-MM-DD". Use substring(0,7) para comparar "YYYY-MM".

ESTRUTURA OBRIGATÓRIA DO JSON (todos os campos são obrigatórios):
{
  "valid": true,
  "invalidMessage": null,
  "title": "Título descritivo e específico do relatório",
  "subtitle": "Período ou filtro aplicado (ex: 'Junho 2025' ou 'Janeiro a Junho 2025')",
  "kpis": [
    {
      "label": "Nome da métrica",
      "value": "R$ X.XXX,XX",
      "subtext": "Informação adicional opcional",
      "color": "green"
    }
  ],
  "chartType": "pie",
  "chartTitle": "Título descritivo do gráfico",
  "chartData": [],
  "chartConfig": {},
  "tableColumns": [],
  "tableRows": [],
  "isEmpty": false,
  "emptyMessage": null
}

TIPOS DE GRÁFICO E SEUS FORMATOS:

GRÁFICO "pie" — Para distribuições e proporções (por categoria, por conta, etc.):
  "chartData": [{"name": "Alimentação", "value": 1234.56}, {"name": "Transporte", "value": 567.89}]
  "chartConfig": {"nameKey": "name", "valueKey": "value"}
  QUANDO USAR: "por categoria", "distribuição", "divisão", "proporção", "quais categorias"

GRÁFICO "bar" — Para comparações entre grupos ou múltiplos valores por período:
  "chartData": [{"name": "Jan", "Receitas": 5000.00, "Despesas": 3200.00}]
  "chartConfig": {"xKey": "name", "bars": [{"key": "Receitas", "color": "#10b981", "label": "Receitas"}, {"key": "Despesas", "color": "#ef4444", "label": "Despesas"}]}
  QUANDO USAR: balanço mensal, comparação receitas vs despesas, comparação entre meses

GRÁFICO "line" — Para evolução temporal e tendências:
  "chartData": [{"name": "Jan/25", "Saldo": 2000.00}, {"name": "Fev/25", "Saldo": 2500.00}]
  "chartConfig": {"xKey": "name", "lines": [{"key": "Saldo", "color": "#3b82f6", "label": "Saldo"}]}
  QUANDO USAR: evolução ao longo do tempo, tendência, histórico mensal de um único valor

GRÁFICO "none": quando nenhum gráfico fizer sentido para o relatório.

KPIs (sempre inclua de 2 a 4 KPIs relevantes para o relatório):
  Exemplos: Total Gasto, Total Recebido, Saldo Líquido, Média Mensal, Maior Gasto, Número de Transações.
  Cores: "green" (positivo/receita), "red" (gasto/negativo), "blue" (neutro/total), "amber" (atenção), "purple" (outros).
  Formate valores monetários como "R$ X.XXX,XX" (usando vírgula decimal e ponto como separador de milhar).

TABELA:
  "tableColumns": [{"key": "data", "label": "Data", "align": "left"}, {"key": "valor", "label": "Valor", "align": "right"}]
  "tableRows": [{"data": "15/06/2025", "descricao": "Almoço", "valor": "R$ 35,00"}]
  - Inclua as colunas mais relevantes para o relatório (data, descrição, categoria, valor, status).
  - Formate datas como "DD/MM/YYYY".
  - Formate valores monetários como "R$ X.XXX,XX".
  - Ordene por data decrescente (mais recente primeiro).
  - Limite a tabela a no máximo 200 linhas.
  - Se a tabela for de agrupamento (ex: por categoria), as linhas são os grupos com totais.`;

    const userMessage = `PEDIDO DO USUÁRIO: "${prompt}"

DADOS FINANCEIROS:
${JSON.stringify(financialData)}`;

    const aiResult = await generateGeminiContent({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userMessage }] }],
      generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
    }, req.signal);
    const rawContent = (aiResult.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .filter(Boolean)
      .join("");

    // Strip potential markdown code fences and parse JSON
    let reportJson;
    try {
      const cleaned = rawContent
        .replace(/^```json\s*/im, "")
        .replace(/^```\s*/im, "")
        .replace(/\s*```$/im, "")
        .trim();
      reportJson = JSON.parse(cleaned);
    } catch {
      // Try extracting the first JSON object from the content
      const match = rawContent.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          reportJson = JSON.parse(match[0]);
        } catch {
          console.error("Failed to parse Gemini report JSON.");
          throw new GeminiApiError("Não foi possível interpretar a resposta da IA.", 502);
        }
      } else {
        console.error("Gemini report response did not contain JSON.");
        throw new GeminiApiError("A IA não retornou um relatório válido.", 502);
      }
    }

    return new Response(JSON.stringify(reportJson), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-ai-report error:", e);
    return geminiErrorResponse(e, corsHeaders);
  }
});
