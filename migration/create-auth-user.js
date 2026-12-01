import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const email = 'lucianocarvalhoura@gmail.com';
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.join(projectRoot, '.env.local');

function readEnvValue(name) {
  const content = fs.readFileSync(envPath, 'utf8');
  const line = content.split(/\r?\n/).find((entry) => entry.startsWith(`${name}=`));
  return line?.slice(name.length + 1).trim().replace(/^['"]|['"]$/g, '');
}

function readPassword() {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY || typeof input.setRawMode !== 'function') {
      reject(new Error('Execute este script em um terminal interativo.'));
      return;
    }

    process.stdout.write(`Senha para ${email} (mínimo 6 caracteres): `);
    input.setRawMode(true);
    input.resume();

    let password = '';
    const finish = (error) => {
      input.setRawMode(false);
      input.pause();
      input.removeListener('data', onData);
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(password);
    };

    const onData = (chunk) => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\u0003') {
          finish(new Error('Cadastro cancelado.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          finish();
          return;
        }
        if (character === '\u007f' || character === '\b') {
          password = password.slice(0, -1);
        } else if (character >= ' ') {
          password += character;
        }
      }
    };

    input.on('data', onData);
  });
}

async function main() {
  if (!fs.existsSync(envPath)) {
    throw new Error('.env.local não foi encontrado na pasta do projeto.');
  }

  const supabaseUrl = readEnvValue('VITE_SUPABASE_URL');
  const publishableKey = readEnvValue('VITE_SUPABASE_PUBLISHABLE_KEY');
  if (!supabaseUrl || !publishableKey) {
    throw new Error('VITE_SUPABASE_URL ou VITE_SUPABASE_PUBLISHABLE_KEY está ausente no .env.local.');
  }

  const password = await readPassword();
  if (password.length < 6) {
    throw new Error('A senha precisa ter pelo menos 6 caracteres.');
  }

  const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/signup`, {
    method: 'POST',
    headers: {
      apikey: publishableKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.msg || result.message || result.error_description || result.error || `Falha HTTP ${response.status}`);
  }

  if (Array.isArray(result.user?.identities) && result.user.identities.length === 0) {
    console.log(`Já existe uma conta para ${email}. Tente entrar pelo MoneyGuia.`);
    return;
  }

  if (result.session) {
    console.log(`Conta criada para ${email}. Agora você pode entrar pelo MoneyGuia.`);
  } else {
    console.log(`Cadastro enviado para ${email}. Confira a caixa de entrada e confirme o endereço antes de entrar.`);
  }
}

main().catch((error) => {
  console.error(`Não foi possível cadastrar: ${error.message}`);
  process.exitCode = 1;
});