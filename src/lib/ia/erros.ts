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
  | "registo_indisponivel"
  | "a_processar"
  | "reserva_expirada"
  | "por_confirmar"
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
  registo_indisponivel: {
    mensagem: "O registo de custos da IA não está configurado neste ambiente. Nada foi gasto.",
    acao: "É preciso configurar a chave secreta do Supabase (SUPABASE_SECRET_KEY) na Vercel. Fale com o responsável técnico.",
    tentarDeNovo: false
  },
  a_processar: {
    mensagem: "Este pedido já está a ser processado.",
    acao: "Aguarde uns segundos e recarregue a página.",
    tentarDeNovo: true
  },
  reserva_expirada: {
    mensagem: "O pedido demorou demasiado a arrancar e foi cancelado. Nada foi gasto.",
    acao: "Tente de novo.",
    tentarDeNovo: true
  },
  por_confirmar: {
    mensagem: "O resultado deste pedido ficou por confirmar. Até ser confirmado, conta como o valor reservado.",
    acao: "Pode testar de novo. O custo real será confirmado na reconciliação mensal.",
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
  if (estado === "por_reconciliar") return `${ERROS.por_confirmar.mensagem} ${ERROS.por_confirmar.acao}`;
  if (estado !== "falhou") return null;
  const e = erroDoRegisto(erroGravado);
  return `${e.mensagem} ${e.acao}`;
}

/** Erro guardado em `execucoes.erro` ("codigo: detalhe") → erro para o utilizador. Código desconhecido → "desconhecido". */
export function erroDoRegisto(erroGravado: string | null): ErroIA {
  const codigo = (erroGravado ?? "").split(":")[0].trim();
  const conhecido = (Object.keys(ERROS) as CodigoErroIA[]).find((c) => c === codigo) ?? "desconhecido";
  return erroIA(conhecido);
}

/** Códigos de rede que garantem que o pedido nunca chegou à Anthropic (antes do envio). */
const REDE_ANTES_DO_ENVIO = new Set(["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH", "CERT_HAS_EXPIRED", "UNABLE_TO_VERIFY_LEAF_SIGNATURE"]);

function codigoDeRede(erro: unknown): string | null {
  let atual: unknown = erro;
  for (let i = 0; i < 5 && atual && typeof atual === "object"; i += 1) {
    const codigo = (atual as { code?: unknown }).code;
    if (typeof codigo === "string") return codigo;
    atual = (atual as { cause?: unknown }).cause;
  }
  return null;
}

/**
 * A IA pode ter consumido tokens antes deste erro? (contrato de integridade, 3.3 e 3.8)
 * - `nao`: o pedido foi recusado antes de processar (chave em falta ou inválida, sem crédito,
 *   sem permissão, pedido inválido, demasiados pedidos, sobrecarga) ou nem saiu do servidor
 *   (endereço não resolvido, ligação recusada);
 * - `desconhecido`: tempo esgotado, rede cortada a meio, erro interno da Anthropic ou erro
 *   inesperado. Na dúvida, assume-se consumo (custo assumido = reserva), nunca zero.
 * A hipótese de que pedidos recusados com erro não são faturados está NÃO VERIFICADA (3.6);
 * entra na reconciliação mensal.
 */
export function consumoDoErro(erro: unknown): "nao" | "desconhecido" {
  if (erro instanceof ChaveIAEmFaltaError || erro instanceof Anthropic.CredentialsError) return "nao";
  if (erro instanceof Anthropic.APIConnectionTimeoutError) return "desconhecido";
  if (erro instanceof Anthropic.APIConnectionError) {
    const codigo = codigoDeRede(erro.cause ?? erro);
    return codigo && REDE_ANTES_DO_ENVIO.has(codigo) ? "nao" : "desconhecido";
  }
  if (erro instanceof Anthropic.APIError) {
    const status = erro.status;
    if (status === 400 || status === 401 || status === 402 || status === 403 || status === 404 || status === 413 || status === 422 || status === 429 || status === 529) {
      return "nao";
    }
    return "desconhecido";
  }
  return "desconhecido";
}
