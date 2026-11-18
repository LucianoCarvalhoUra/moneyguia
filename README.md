# Welcome to your Lovable project

## Project info

**URL**: https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID

## How can I edit this code?

There are several ways of editing your application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS

## How can I deploy this project?

Simply open [Lovable](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and click on Share -> Publish.

## Can I connect a custom domain to my Lovable project?

Yes, you can!

To connect a domain, navigate to Project > Settings > Domains and click Connect Domain.

Read more here: [Setting up a custom domain](https://docs.lovable.dev/features/custom-domain#custom-domain)

## Configuração da IA Gemini

O frontend usa apenas as variáveis públicas do Supabase:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
```

Configure a chave privada do Gemini no painel do Supabase como Secret da Edge Function:

```sh
supabase secrets set GEMINI_API_KEY=SUA_CHAVE
```

Não coloque a chave Gemini em arquivos `.env`, em variáveis `VITE_*`, no navegador ou no repositório.

## Gestão de preços administrativos

A tabela `subscription_plans` do banco Supabase de destino precisa já conter as colunas
`external_price_id_monthly` e `external_price_id_yearly` para que a tela Gestão de Preços
possa ler e salvar os IDs dos gateways. Este repositório apenas tipa e utiliza essas colunas;
nenhuma migração para criá-las está incluída.

## Testar no iPhone e instalar como PWA

1. No computador, abra um terminal na pasta do projeto. Instale as dependências uma vez, se necessário, e inicie o Vite:

   ```powershell
   npm install
   npm run dev
   ```

   O servidor usa a porta `8080` e anuncia o endereço de rede local no terminal.
2. No Windows, execute `ipconfig` e anote o endereço IPv4 do adaptador Wi-Fi (por exemplo, `192.168.1.23`). Se o Firewall do Windows perguntar, permita o Node.js em redes privadas.
3. Conecte o iPhone à mesma rede Wi-Fi e abra no Safari `http://192.168.1.23:8080`, substituindo pelo IPv4 do computador. Evite redes de convidados que bloqueiem comunicação entre dispositivos.
4. Para adicionar à Tela de Início, no Safari toque em **Compartilhar** > **Adicionar à Tela de Início** > **Adicionar**.

### Redirecionamentos do Supabase Auth

No painel do Supabase, abra **Authentication > URL Configuration**:

- Mantenha **Site URL** apontando para o domínio HTTPS de produção (por exemplo, `https://www.moneyguia.com.br/`), não para o IP temporário da rede local.
- Em **Redirect URLs**, adicione os endereços de desenvolvimento e os domínios de produção que realmente usa:

  ```text
  http://localhost:8080/**
  http://127.0.0.1:8080/**
  http://192.168.1.23:8080/**
  https://www.moneyguia.com.br/**
  ```

  Substitua `192.168.1.23` pelo IPv4 atual do computador; se ele mudar, atualize a entrada. Adicione também o domínio sem `www` ou outros domínios de produção caso sejam usados.
- O cadastro define o retorno de confirmação de e-mail como a origem atual (`window.location.origin/`). Por isso, o endereço usado no iPhone precisa estar na allowlist; o login por senha não inicia esse redirecionamento.
- A documentação do Supabase recomenda HTTPS para redirecionamentos que não sejam `localhost`. Se a confirmação de cadastro no IP LAN via HTTP for recusada, a allowlist não substitui HTTPS: use um domínio de teste com certificado confiável e inclua `https://seu-dominio-de-teste/**`. Consulte a [documentação de Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).
