/**
 * Números móveis angolanos: 9 dígitos a começar por 9 (ex.: 923 456 789).
 * Guardam-se no formato internacional, só dígitos: 244923456789.
 */

/** Devolve "2449XXXXXXXX" ou null se o número não for um móvel angolano válido. */
export function normalizarNumeroAngola(entrada: string): string | null {
  let digitos = entrada.replace(/\D/g, "");
  if (digitos.startsWith("00")) digitos = digitos.slice(2);
  if (digitos.length === 9 && digitos.startsWith("9")) digitos = `244${digitos}`;
  return /^2449\d{8}$/.test(digitos) ? digitos : null;
}

/** "244923456789" → "+244 923 456 789" */
export function formatarNumeroAngola(numero: string): string {
  const local = numero.slice(3);
  return `+244 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
}

/** Link wa.me com a mensagem pré-preenchida (PRD: sem API de WhatsApp no MVP). */
export function linkWhatsApp(numero: string, mensagem: string): string {
  const texto = mensagem.trim();
  return texto ? `https://wa.me/${numero}?text=${encodeURIComponent(texto)}` : `https://wa.me/${numero}`;
}
