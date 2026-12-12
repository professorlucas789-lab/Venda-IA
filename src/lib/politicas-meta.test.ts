import { describe, expect, it } from "vitest";
import { detetarTermosRisco } from "@/lib/politicas-meta";

describe("detetarTermosRisco", () => {
  it.each([
    "Cura a dor nas costas",
    "Um produto milagroso",
    "Resultados garantidos em 1 semana",
    "Eficácia 100% garantida",
    "Emagreça 10 kg sem dieta",
    "Perca até 5 quilos",
    "Menos 3 kg em 7 dias",
    "Veja o antes e depois",
    "Sem efeitos colaterais",
    "Controla a diabetes",
    "Você está gorda? Isto é para si",
    "Ganhe dinheiro rápido no telemóvel"
  ])("apanha: %s", (texto) => {
    expect(detetarTermosRisco(texto, "fisico").length).toBeGreaterThan(0);
  });

  it.each(["Cabelo liso em 5 minutos, sem salão.", "Entrega rápida e pagamento só na entrega.", "Kit 2 por 25.000 Kz", "Acabe com o cabelo armado"])(
    "não acusa texto normal: %s",
    (texto) => {
      expect(detetarTermosRisco(texto, "suplemento")).toEqual([]);
    }
  );

  it("suplementos têm regras adicionais", () => {
    const texto = "Chá detox que queima gordura";
    expect(detetarTermosRisco(texto, "fisico")).toEqual([]);
    expect(detetarTermosRisco(texto, "suplemento").length).toBe(2);
  });

  it("devolve o texto tal como foi escrito e não repete", () => {
    const r = detetarTermosRisco("CURA rápida. Cura garantida.", "fisico");
    expect(r[0].encontrado).toBe("CURA");
    expect(r.filter((t) => t.encontrado.toLowerCase() === "cura")).toHaveLength(1);
  });
});
