import { describe, expect, it } from "vitest";
import { formatarNumeroAngola, linkWhatsApp, normalizarNumeroAngola } from "@/lib/whatsapp";

describe("normalizarNumeroAngola", () => {
  it.each([
    ["923456789", "244923456789"],
    ["923 456 789", "244923456789"],
    ["+244 923 456 789", "244923456789"],
    ["00244923456789", "244923456789"],
    ["244-923-456-789", "244923456789"]
  ])("%s → %s", (entrada, esperado) => {
    expect(normalizarNumeroAngola(entrada)).toBe(esperado);
  });

  it.each(["", "12345", "823456789", "+351912345678", "2449234567890"])("rejeita %s", (entrada) => {
    expect(normalizarNumeroAngola(entrada)).toBeNull();
  });
});

describe("formatação e link", () => {
  it("formata para leitura", () => {
    expect(formatarNumeroAngola("244923456789")).toBe("+244 923 456 789");
  });
  it("link wa.me com a mensagem codificada", () => {
    expect(linkWhatsApp("244923456789", "Olá! Quero 2 unidades & já")).toBe(
      "https://wa.me/244923456789?text=Ol%C3%A1!%20Quero%202%20unidades%20%26%20j%C3%A1"
    );
    expect(linkWhatsApp("244923456789", "  ")).toBe("https://wa.me/244923456789");
  });
});
