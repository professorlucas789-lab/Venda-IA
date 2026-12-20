// Chaves de idempotência das execuções de uma geração (contrato de integridade, 3.9).
//
// O navegador gera UMA chave por clique. A versão do entregável usa essa chave; as duas
// execuções (Copywriter e Revisor) usam chaves derivadas dela, sempre iguais para o mesmo
// clique. Assim, um pedido repetido nunca cria reservas novas.

import { createHash } from "node:crypto";

/** `correcao`: chave da nova versão criada ao decidir "corrigir" (derivada da chave da decisão). */
export type PapelExecucao = "copywriter" | "revisor" | "correcao";

/** UUID (formato RFC 9562, versão 8) derivado de forma determinística da chave do clique e do papel. */
export function chaveDerivada(chaveClique: string, papel: PapelExecucao): string {
  const b = createHash("sha256").update(`vendaflow:copy:${chaveClique.toLowerCase()}:${papel}`).digest();
  b[6] = (b[6] & 0x0f) | 0x80;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.subarray(0, 16).toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}
