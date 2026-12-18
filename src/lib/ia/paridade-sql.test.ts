import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// O script SQL de paridade (etapa C) é gerado a partir de casos-fronteira.json.
// Este teste falha se alguém alterar os casos sem voltar a gerar o SQL:
//   node scripts/gerar-paridade-sql.mjs
const raiz = process.cwd();
const casos = JSON.parse(readFileSync(join(raiz, "supabase/verificacao/casos-fronteira.json"), "utf8"));
const sql = readFileSync(join(raiz, "supabase/verificacao/C_paridade_verificacao.sql"), "utf8");

describe("script SQL de paridade", () => {
  it("contém exatamente os casos do ficheiro único", () => {
    const m = sql.match(/\$casos\$([\s\S]*?)\$casos\$/);
    expect(m).not.toBeNull();
    expect(JSON.parse(m![1])).toEqual(casos);
  });

  it("não chama as funções financeiras em produção por engano: avisa onde correr", () => {
    expect(sql).toContain("vendaflow-testes");
    expect(sql).toContain("Nunca em produção");
  });

  it("desfaz sempre cada caso (VFX01) e confirma que nada ficou gravado", () => {
    expect(sql).toContain("errcode = 'VFX01'");
    expect(sql).toContain("Nenhuma linha de teste ficou na base");
  });
});
