/**
 * Hash de senha com PBKDF2-SHA256 (Web Crypto, disponível no Worker e no Node).
 * Formato armazenado: pbkdf2-sha256$<iterações>$<salt b64>$<hash b64>
 *
 * Limite do Cloudflare Workers: PBKDF2 aceita no máximo 100.000 iterações. É menos que o
 * recomendado hoje pela OWASP (600.000); por isso o login tem bloqueio por tentativas
 * e as senhas têm tamanho mínimo. Se migrarmos de plataforma, aumente ITERATIONS: hashes
 * antigos continuam válidos, pois a contagem fica gravada em cada hash.
 */
export const ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BYTES = 32;
const PREFIX = 'pbkdf2-sha256';

const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    HASH_BYTES * 8,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derive(password, salt, ITERATIONS);
  return `${PREFIX}$${ITERATIONS}$${toB64(salt)}$${toB64(hash)}`;
}

/** Comparação em tempo constante. Devolve false para qualquer formato inválido. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [prefix, iter, salt, hash] = stored.split('$');
    const iterations = Number(iter);
    if (prefix !== PREFIX || !salt || !hash || !Number.isInteger(iterations) || iterations < 1 || iterations > ITERATIONS) {
      return false;
    }
    const expected = fromB64(hash);
    const actual = await derive(password, fromB64(salt), iterations);
    if (expected.length !== actual.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) diff |= (actual[i] ?? 0) ^ (expected[i] ?? 0);
    return diff === 0;
  } catch {
    return false;
  }
}

/** Hash fixo usado para gastar o mesmo tempo quando o e-mail não existe (evita revelar contas). */
export const DUMMY_HASH = `${PREFIX}$${ITERATIONS}$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`;
