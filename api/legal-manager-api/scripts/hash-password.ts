/**
 * Gera o hash de uma senha para inserir na tabela `users` (criação do 1º usuário, antes de
 * existir a tela de membros). A senha é pedida no terminal, sem aparecer na tela nem no histórico.
 *
 * Uso (Node 22.18+):  node scripts/hash-password.ts
 * Saída: apenas o hash (pbkdf2-sha256$...), que NÃO revela a senha.
 */
import { createInterface } from 'node:readline';
import { hashPassword } from '../src/lib/password.ts';
import { newPasswordSchema } from '../src/validators/auth.ts';

const rl = createInterface({ input: process.stdin, output: process.stderr, terminal: process.stdin.isTTY });
const out = rl as unknown as { _writeToOutput: (s: string) => void };
const original = out._writeToOutput.bind(rl);
let muted = false;
out._writeToOutput = (s: string) => original(muted ? '' : s); // não ecoa o que é digitado

const lines = rl[Symbol.asyncIterator]();

async function ask(prompt: string): Promise<string> {
  process.stderr.write(prompt);
  muted = true;
  const { value } = await lines.next();
  muted = false;
  process.stderr.write('\n');
  return typeof value === 'string' ? value : '';
}

const password = await ask('Senha: ');
const check = newPasswordSchema.safeParse(password);
if (!check.success) {
  console.error(check.error.issues.map((i) => `- ${i.message}`).join('\n'));
  process.exit(1);
}
if (password !== (await ask('Repita a senha: '))) {
  console.error('As senhas não conferem.');
  process.exit(1);
}
rl.close();
console.log(await hashPassword(password));
