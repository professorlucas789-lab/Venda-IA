// Tradução dos erros da IA para mensagens claras em português (MVP-0, critério 7).
// Princípio 7 do PRD-V2: cada erro diz o que aconteceu e o que o utilizador deve fazer.
// Não faz pedidos à rede; só classifica o erro recebido.

import Anthropic from "@anthropic-ai/sdk";

export type CodigoErroIA =
  | "sem_chave"
  | "limite_do_vendaflow"
  | "chave_invalida"
  | "sem_credito"
  | "limite_da_conta"
  | "sem_permissao"
  | "demasiados_pedidos"
  | "sobrecarregado"
  | "servico_indisponivel"
  | "sem_rede"
  | "tempo_esgotado"
  | "recusado"
  | "resposta_cortada"
  | "desconhecido";

export type ErroIA = {
  codigo: CodigoErroIA;
  /** O que aconteceu, em linguagem simples. */
  mensagem: string;
  /** O que fazer a seguir. */
  acao: string;
  /** Vale a pena tentar de novo daqui a pouco, sem mudar nada? */
  tentarDeNovo: boolean;
};

const ERROS: Record<CodigoErroIA, Omit<ErroIA, "codigo">> = {
  sem_chave: {
    mensagem: "A chave da IA ainda não está configurada.",
    acao: "Siga o guia desta página para criar a chave na Anthropic e colocá-la na Vercel.",
    tentarDeNovo: false
  },
  limite_do_vendaflow: {
    mensagem: "O limite de gasto com IA do VendaFlow foi atingido. Nada foi gasto.",
    acao: "Aguarde pela renovação do limite (amanhã ou dia 1 do próximo mês).",
    tentarDeNovo: false
  },
  chave_invalida: {
    mensagem: "A chave da IA foi recusada (inválida ou apagada).",
    acao: "Crie uma chave nova em console.anthropic.com e substitua-a na Vercel.",
    tentarDeNovo: false
  },
  sem_credito: {
    mensagem: "A conta da Anthropic não tem crédito suficiente.",
    acao: "Adicione crédito em console.anthropic.com → Billing e tente de novo.",
    tentarDeNovo: false
  },
  limite_da_conta: {
    mensagem: "A conta da Anthropic chegou ao limite de gasto mensal definido lá.",
    acao: "Aguarde o próximo mês ou aumente o limite em console.anthropic.com → Limits.",
    tentarDeNovo: false
  },
  sem_permissao: {
    mensagem: "A chave não tem permissão para usar este modelo.",
    acao: "Confirme em console.anthropic.com que a chave pertence à conta certa.",
    tentarDeNovo: false
  },
  demasiados_pedidos: {
    mensagem: "Foram feitos demasiados pedidos em pouco tempo.",
    acao: "Espere um minuto e tente de novo.",
    tentarDeNovo: true
  },
  sobrecarregado: {
    mensagem: "O serviço da IA está sobrecarregado neste momento.",
    acao: "Tente de novo daqui a alguns minutos.",
    tentarDeNovo: true
  },
  servico_indisponivel: {
    mensagem: "O serviço da IA teve uma falha temporária.",
    acao: "Tente de novo daqui a alguns minutos.",
    tentarDeNovo: true
  },
  sem_rede: {
    mensagem: "Não foi possível ligar ao serviço da IA.",
    acao: "Verifique a ligação à internet e tente de novo.",
    tentarDeNovo: true
  },
  tempo_esgotado: {
    mensagem: "O serviço da IA demorou demasiado a responder.",
    acao: "Tente de novo. Se repetir, aguarde alguns minutos.",
    tentarDeNovo: true
  },
  recusado: {
    mensagem: "A IA recusou este pedido.",
    acao: "Reformule o pedido. Se for um produto de saúde, evite promessas médicas.",
    tentarDeNovo: false
  },
  resposta_cortada: {
    mensagem: "A resposta da IA ficou incompleta.",
    acao: "Tente de novo com um pedido mais curto.",
    tentarDeNovo: true
  },
  desconhecido: {
    mensagem: "Ocorreu um erro inesperado ao falar com a IA.",
    acao: "Tente de novo. Se repetir, o detalhe técnico ficou registado no histórico.",
    tentarDeNovo: true
  }
};

export function erroIA(codigo: CodigoErroIA): ErroIA {
  return { codigo, ...ERROS[codigo] };
}

/** Erro lançado pelo nosso próprio código quando a chave não está configurada. */
export class ChaveIAEmFaltaError extends Error {
  constructor() {
    super("ANTHROPIC_API_KEY não está configurada no servidor.");
    this.name = "ChaveIAEmFaltaError";
  }
}

const LIMITES_DA_CONTA = new Set([
  "enforced_spend_limit_reached",
  "contract_spend_limit_reached",
  "linked_organization_spend_limit_reached"
]);

function codigoDoErro(erro: unknown): CodigoErroIA {
  if (erro instanceof ChaveIAEmFaltaError) return "sem_chave";
  if (erro instanceof Anthropic.CredentialsError) return "sem_chave";

  // Do mais específico para o mais geral (subclasses antes das classes-mãe).
  if (erro instanceof Anthropic.APIConnectionTimeoutError) return "tempo_esgotado";
  if (erro instanceof Anthropic.APIConnectionError) return "sem_rede";

  if (erro instanceof Anthropic.APIError) {
    if (erro.errorCode && LIMITES_DA_CONTA.has(erro.errorCode)) return "limite_da_conta";
    if (erro instanceof Anthropic.AuthenticationError) return "chave_invalida";
    if (erro instanceof Anthropic.PaymentRequiredError || erro.type === "billing_error") return "sem_credito";
    // A Anthropic também responde 400 "credit balance is too low" quando falta crédito.
    if (erro instanceof Anthropic.BadRequestError && /credit balance/i.test(erro.message)) return "sem_credito";
    if (erro instanceof Anthropic.PermissionDeniedError) return "sem_permissao";
    if (erro instanceof Anthropic.RateLimitError) return "demasiados_pedidos";
    if (erro instanceof Anthropic.OverloadedError) return "sobrecarregado";
    if (erro instanceof Anthropic.GatewayTimeoutError || erro instanceof Anthropic.RequestTimeoutError) {
      return "tempo_esgotado";
    }
    if (erro instanceof Anthropic.InternalServerError) return "servico_indisponivel";
  }
  return "desconhecido";
}

export function classificarErroIA(erro: unknown): ErroIA {
  return erroIA(codigoDoErro(erro));
}

/**
 * Detalhe técnico para o registo (coluna `erro` de `execucoes`), sem segredos.
 * Nunca inclui cabeçalhos nem a chave; corta a 500 caracteres.
 */
export function detalheTecnico(erro: unknown): string {
  let texto: string;
  if (erro instanceof Anthropic.APIError) {
    texto = [erro.status, erro.type, erro.errorCode, erro.requestID ? `request_id=${erro.requestID}` : null, erro.message]
      .filter(Boolean)
      .join(" | ");
  } else if (erro instanceof Error) {
    texto = `${erro.name}: ${erro.message}`;
  } else {
    texto = String(erro);
  }
  return texto.replace(/sk-ant-[A-Za-z0-9_-]+/g, "[chave ocultada]").slice(0, 500);
}

/**
 * Converte o que ficou gravado em `execucoes.erro` numa frase para o utilizador.
 * Falhas gravam "codigo: detalhe técnico"; bloqueios por limite gravam já a mensagem final.
 */
export function mensagemDoRegisto(estado: string, erroGravado: string | null): string | null {
  if (estado === "bloqueada_por_limite") return erroGravado ?? erroIA("limite_do_vendaflow").mensagem;
  if (estado === "pendente" || estado === "em_curso") return "O último teste ficou a meio. Pode testar de novo.";
  if (estado !== "falhou") return null;
  const codigo = (erroGravado ?? "").split(":")[0].trim();
  const conhecido = (Object.keys(ERROS) as CodigoErroIA[]).find((c) => c === codigo) ?? "desconhecido";
  const e = erroIA(conhecido);
  return `${e.mensagem} ${e.acao}`;
}
