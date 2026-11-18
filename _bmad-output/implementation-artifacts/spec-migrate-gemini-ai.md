---
title: 'Corrigir autenticação e migrar IA para Gemini'
type: 'feature'
created: '2026-11-18'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '7bd734b8a5a588e575977bdad46d40bd0d493859'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** O chat envia a chave pública do Supabase como token Bearer, a Edge Function permite JWT desativado e confia no `userId` do cliente. O OCR envia a chave Gemini diretamente ao navegador; as funções de relatório ainda dependem da API Lovable.

**Approach:** Usar `gemini-3.8-flash` via REST somente nas Edge Functions do Supabase, com `GEMINI_API_KEY` mantida em Secrets. Corrigir a autenticação do chat para usar e validar o JWT de sessão, preservar o streaming e as ferramentas financeiras, migrar o OCR para a função protegida, solicitar consentimento explícito antes de enviar dados financeiros ao nível gratuito e retornar erros de configuração/quota de forma compreensível.

**Always:** Não expor chaves Gemini em `VITE_*`, navegador, histórico ou repositório; derivar o usuário do JWT validado, nunca do payload; preservar as ferramentas e o formato SSE do chat; exigir consentimento explícito uma vez por sessão autenticada antes de enviar contexto financeiro ou comprovantes ao Gemini gratuito, sem persistir a decisão além da sessão.

**Never:** Incluir a chave compartilhada na conversa em arquivos; editar a cópia administrativa independente `moneyguia-admin-codigo/` ou o HTML gerado `MoneyGuia.html`.

</frozen-after-approval>

## Code Map

- `src/components/dashboard/DashboardAI.tsx` — chat ativo; faz `fetch` manual, usa a chave publicável como Bearer e consome SSE.
- `supabase/functions/financial-chat/index.ts` — chat com chamadas de ferramentas financeiras; usa gateway Lovable, `verify_jwt=false` e `userId` do payload.
- `supabase/config.toml` — desativa verificação JWT para `financial-chat`.
- `src/components/receipts/ReceiptUploader.tsx` — OCR ativo no navegador, guarda chave em `localStorage` e chama Gemini 1.5 Flash diretamente.
- `supabase/functions/process-receipt/index.ts` — função OCR existente, atualmente vinculada ao gateway Lovable; reutilizar para chamada segura ao Gemini.
- `supabase/functions/generate-ai-report/index.ts` — geração JSON existente, atualmente vinculada ao gateway Lovable; migrar também.
- `src/components/DashboardAI.tsx` — componente legado não importado pelo app ativo; invoca `financial-consultant`, função inexistente. Manter fora do escopo.
- `README.md`, `.env.example` — instruções e exemplo de variáveis; `.env.example` ainda não existe. `.env.local` contém somente as duas variáveis públicas do Supabase e não precisa de segredo Gemini.
- `moneyguia-admin-codigo/` contém cópias independentes das funções; não é o código-fonte raiz ligado ao deployment Vercel analisado.

## Tasks & Acceptance

**Execution:**
- [x] `supabase/functions/_shared/gemini.ts` — centralizar chamada REST, modelo, leitura de secret e normalização de erros para as três funções.
- [x] `supabase/functions/financial-chat/index.ts` e `supabase/config.toml` — migrar ferramenta/conversa para Gemini; exigir JWT válido, obter usuário autenticado e preservar SSE/atualização após mutações.
- [x] `supabase/functions/generate-ai-report/index.ts` e `supabase/functions/process-receipt/index.ts` — usar helper e modelo Gemini, manter saída JSON e erros explícitos.
- [x] `src/components/dashboard/DashboardAI.tsx` — enviar token de sessão e `apikey` correto, sem perder cancelamento/stream; pedir consentimento antes do primeiro envio e exibir erros 401, configuração ausente e quota.
- [x] `src/components/receipts/ReceiptUploader.tsx` — remover chave local/browser e invocar `process-receipt` autenticada somente após consentimento; mostrar erro retornado.
- [x] Componente(s) de consentimento do Gemini — informar que contexto financeiro/arquivo será enviado à Google no nível gratuito, bloquear a primeira chamada até ação afirmativa e manter a autorização apenas na sessão autenticada.
- [x] `.env.example` e `README.md` — documentar somente variáveis públicas locais e instruir configuração de `GEMINI_API_KEY` nos Secrets Supabase; não gravar a chave fornecida.

**Acceptance Criteria:**
- Given sessão válida, when o chat chama `financial-chat`, then envia o JWT do usuário e recebe resposta Gemini com fluxo SSE e ferramentas funcionais.
- Given sessão ausente ou inválida, when o chat invoca a função, then a requisição é recusada sem permitir operações de outro usuário.
- Given consentimento ausente na sessão autenticada, when o usuário inicia chat ou OCR, then nenhuma chamada contendo dados financeiros/arquivo é enviada até confirmação explícita; após consentir, novas chamadas na mesma sessão não repetem o aviso.
- Given chave Gemini ausente/inválida ou limite excedido, when qualquer função de IA é chamada, then retorna mensagem em português indicando configuração ou tentativa posterior, sem resposta silenciosa/falsa.
- Given OCR de imagem/PDF, when o arquivo é enviado, then a chave permanece no backend e o formulário continua recebendo os campos JSON editáveis.
- Given o build frontend, when inspecionado, then não há chave Gemini nem chamada browser-side à API Google.

## Implementation Notes

- A API oficial lista `gemini-3.8-flash` como estável, compatível com `generateContent`, function calling, saídas estruturadas, imagem e PDF. Referências: `https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash` e `https://ai.google.dev/gemini-api/docs/pricing`.
- A chave de API enviada na conversa será tratada como comprometida; a implementação não a reutiliza. O proprietário deve revogá-la e gerar outra.
- O usuário escolheu consentimento uma vez por sessão autenticada; a implementação deve guardar a autorização somente em `sessionStorage`.
- Não há suíte de testes automatizados identificada no app principal; validar com build/lint e checks de Edge Functions disponíveis localmente.
- Configuração do secret e deployment são ações externas; não serão executados sem instrução/autorização específica após implementação.

## Verification

**Commands:**
- `npm run lint` — sem erros relacionados à mudança.
- `npm run build` — build Vite concluído.
- `deno check` nas três funções e helper, se Deno estiver instalado — sem erros de tipos/imports.

## Review Triage Log

- false — O nome do modelo não precisa ser substituído: a pesquisa da documentação oficial registrada nas notas da implementação confirmou `gemini-3.8-flash` como modelo estável compatível com as operações utilizadas.
- false — O consentimento é verificado nos fluxos suportados do produto: chat e OCR passam pelo hook antes de enviar contexto ou arquivo; chamadas HTTP montadas fora da interface não fazem parte do fluxo de usuário especificado.
- false — Fechar o diálogo não executa a ação pendente; uma nova solicitação a substitui e o logout a limpa, e somente o botão explícito de aceite executa a ação.
- patch — As funções de relatório e OCR agora rejeitam métodos diferentes de POST; o chat já tinha essa validação.
- patch — O OCR valida tipo MIME e Base64 no cliente e no servidor e limita arquivos a 4 MB, evitando enviar formatos não suportados e cargas excessivas ao Gemini.
- false — A suspeita de erro de tipos em `safeParseDate` foi refutada por `npx tsc --noEmit`, que passou.
- patch — As três funções agora retornam 400 para corpos JSON inválidos; respostas JSON malformadas do Gemini em relatório/OCR retornam 502, sem registrar conteúdo financeiro nos logs.
- defer (preexistente) — O chat ainda depende das instruções do prompt para confirmação de ações destrutivas e validação estrita das chamadas; o comportamento precede esta migração e foi registrado em `deferred-work.md`.
- false — A ausência de testes automatizados já estava documentada; a verificação prevista no spec usa build, lint e `deno check` quando disponível.
- defer (preexistente) — Exclusões inexistentes podem retornar sucesso porque os erros da consulta `.single()` são ignorados; o comportamento já existia no commit-base e foi registrado em `deferred-work.md`.
- patch — Removidos logs de respostas do Gemini que poderiam conter dados financeiros de comprovantes ou relatórios inválidos.
- observação — A camada `verification-gap` não produziu achados porque o caminho do prompt de revisão informado ao subagente estava incorreto; build, TypeScript e ESLint direcionado foram executados diretamente.
