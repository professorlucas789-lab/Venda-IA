export const TIPOS_PRODUTO = ["fisico", "suplemento", "infoproduto"] as const;
export type TipoProduto = (typeof TIPOS_PRODUTO)[number];

export const ESTADOS_PRODUTO = [
  "ideia",
  "em_analise",
  "aprovado",
  "em_teste",
  "escalar",
  "descartado"
] as const;
export type EstadoProduto = (typeof ESTADOS_PRODUTO)[number];

/** Nota de 1 a 5. Em todos os critérios, 5 é sempre o melhor cenário. */
export type Nota = 1 | 2 | 3 | 4 | 5;

export const CRITERIOS_AVALIADOS = [
  "procura",
  "dor",
  "criativo",
  "concorrencia",
  "riscoPoliticas",
  "riscoLogistico"
] as const;
export type CriterioAvaliado = (typeof CRITERIOS_AVALIADOS)[number];

/** Critérios avaliados à mão. A margem é calculada automaticamente. */
export type Avaliacao = Record<CriterioAvaliado, Nota>;

export type CriterioScore = "margem" | CriterioAvaliado;

export type Produto = {
  id: string;
  nome: string;
  tipo: TipoProduto;
  nicho: string;
  linkFonte?: string;
  /** Preço ao cliente final, em Kz. */
  precoVenda: number;
  /** Custo de compra por unidade, em Kz (físico e suplemento). */
  custoProduto?: number;
  /** Custo de entrega ao cliente, em Kz (físico e suplemento). */
  custoEntrega?: number;
  /** Percentagem recebida por venda, de 0 a 100 (infoproduto). */
  comissaoPercent?: number;
  /** Percentagem de pedidos efetivamente pagos, de 0 a 100 (físico e suplemento). */
  taxaEntregaEfetiva?: number;
  promessaPrincipal: string;
  publicoAlvo: string;
  provas?: string;
  restricoes?: string;
  estado: EstadoProduto;
  avaliacao: Avaliacao;
  criadoEm: string;
  atualizadoEm: string;
};

export type Decisao = "testar" | "rever" | "descartar";

export type Alerta = {
  tipo: "bloqueio" | "aviso";
  mensagem: string;
};

export type Analise = {
  margem: number;
  /** Margem em proporção do preço de venda (0,4 = 40%). */
  margemPercent: number;
  cpaMaximo: number;
  notas: Record<CriterioScore, Nota>;
  pesos: Record<CriterioScore, number>;
  /** Score de 0 a 100. */
  score: number;
  decisao: Decisao;
  alertas: Alerta[];
};

/** Tipos dos ecrãs estáticos atuais. Saem quando o painel passar a usar dados reais (Bloco 3B). */
export type AppModule = {
  title: string;
  description: string;
  status: "base" | "planeado" | "ativo";
};

export type MetricPreview = {
  label: string;
  value: string;
  note: string;
};
