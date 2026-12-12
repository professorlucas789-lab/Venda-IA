import { validarProduto } from "@/lib/validacao";
import type { Produto } from "@/types";

/** Chave no localStorage. O sufixo de versão permite migrar o formato no futuro. */
export const CHAVE_ARMAZENAMENTO = "vendaflow:produtos:v1";
export const VERSAO_FORMATO = 1;

export type FicheiroExportacao = {
  app: "VendaFlow";
  versao: number;
  exportadoEm: string;
  produtos: Produto[];
};

export type ResultadoLeitura = {
  produtos: Produto[];
  /** Registos rejeitados, com o motivo, para mostrar ao utilizador. */
  invalidos: { indice: number; motivo: string }[];
};

export function criarExportacao(produtos: Produto[], agora = new Date()): FicheiroExportacao {
  return { app: "VendaFlow", versao: VERSAO_FORMATO, exportadoEm: agora.toISOString(), produtos };
}

export function nomeFicheiroExportacao(agora = new Date()): string {
  return `vendaflow-produtos-${agora.toISOString().slice(0, 10)}.json`;
}

/**
 * Lê texto JSON vindo do localStorage ou de um ficheiro importado.
 * Aceita o formato de exportação ({ produtos: [...] }) ou uma lista simples.
 * Lança Error com uma mensagem clara se o ficheiro não for utilizável.
 */
export function lerProdutos(textoJson: string): ResultadoLeitura {
  let dados: unknown;
  try {
    dados = JSON.parse(textoJson);
  } catch {
    throw new Error("O ficheiro não é um JSON válido.");
  }

  const lista = Array.isArray(dados)
    ? dados
    : typeof dados === "object" && dados !== null && Array.isArray((dados as { produtos?: unknown }).produtos)
      ? (dados as { produtos: unknown[] }).produtos
      : null;

  if (!lista) throw new Error("Formato não reconhecido: não foi encontrada uma lista de produtos.");

  const produtos: Produto[] = [];
  const invalidos: ResultadoLeitura["invalidos"] = [];
  const idsVistos = new Set<string>();

  lista.forEach((registo, indice) => {
    const resultado = validarProduto(registo);
    if (!resultado.ok) {
      invalidos.push({ indice, motivo: Object.values(resultado.erros).filter(Boolean).join(" ") });
      return;
    }
    if (idsVistos.has(resultado.valor.id)) {
      invalidos.push({ indice, motivo: `Id repetido no ficheiro (${resultado.valor.id}).` });
      return;
    }
    idsVistos.add(resultado.valor.id);
    produtos.push(resultado.valor);
  });

  return { produtos, invalidos };
}

/**
 * Junta os importados aos existentes. Com o mesmo id, fica a versão atualizada mais recentemente.
 * `alterados` lista só o que é preciso gravar (novos + mais recentes), para não reenviar tudo.
 */
export function mesclarProdutos(existentes: Produto[], importados: Produto[]): {
  produtos: Produto[];
  alterados: Produto[];
  novos: number;
  atualizados: number;
  ignorados: number;
} {
  const porId = new Map(existentes.map((produto) => [produto.id, produto]));
  let novos = 0;
  let atualizados = 0;
  let ignorados = 0;
  const alterados: Produto[] = [];

  for (const importado of importados) {
    const atual = porId.get(importado.id);
    if (!atual) {
      novos++;
      porId.set(importado.id, importado);
      alterados.push(importado);
    } else if (Date.parse(importado.atualizadoEm) > Date.parse(atual.atualizadoEm)) {
      atualizados++;
      porId.set(importado.id, importado);
      alterados.push(importado);
    } else {
      ignorados++;
    }
  }

  return { produtos: [...porId.values()], alterados, novos, atualizados, ignorados };
}
