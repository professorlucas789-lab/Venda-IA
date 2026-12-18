// Chave de idempotência (contrato de integridade, 3.9): um UUID gerado pelo navegador por clique.
// A rota recusa (400) pedidos sem chave ou com chave inválida; o servidor nunca inventa uma.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lê `chave_idempotencia` do corpo do pedido. Devolve a chave em minúsculas ou null se faltar ou for inválida. */
export function lerChaveIdempotencia(corpo: unknown): string | null {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) return null;
  const chave = (corpo as Record<string, unknown>).chave_idempotencia;
  if (typeof chave !== "string" || !UUID.test(chave)) return null;
  if (/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(chave)) return null;
  return chave.toLowerCase();
}

/** Gera uma chave nova (navegador ou servidor). Usa crypto.randomUUID quando existe. */
export function novaChaveIdempotencia(cripto: Pick<Crypto, "getRandomValues"> & { randomUUID?: () => string } = globalThis.crypto): string {
  if (typeof cripto.randomUUID === "function") return cripto.randomUUID();
  const b = cripto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
