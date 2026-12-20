import "server-only";
// Respostas HTTP comuns às rotas da geração.

import { NextResponse } from "next/server";
import type { ErroGeracao } from "@/lib/ia/copy/geracao";

export function respostaErro(status: number, erro: ErroGeracao, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, erro, ...extra }, { status });
}

export function semSessao() {
  return respostaErro(401, { codigo: "sem_sessao", mensagem: "Sessão terminada. Entre de novo.", acao: "Entre de novo.", tentarDeNovo: false });
}

export function pedidoInvalido(mensagem: string) {
  return respostaErro(400, { codigo: "pedido_invalido", mensagem: `${mensagem} Nada foi gasto.`, acao: "Recarregue a página e tente de novo.", tentarDeNovo: true });
}

export function configuracaoInvalida(motivo: string) {
  return respostaErro(503, { codigo: "configuracao", mensagem: `${motivo} Nada foi gasto.`, acao: "Corrija a configuração do servidor.", tentarDeNovo: false });
}

export function erroInterno() {
  return respostaErro(500, {
    codigo: "base_de_dados",
    mensagem: "Não foi possível concluir o pedido na base de dados.",
    acao: "Verifique a ligação à internet e tente de novo.",
    tentarDeNovo: true
  });
}
