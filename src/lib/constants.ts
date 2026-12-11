import type { AppModule, MetricPreview } from "@/types";

export const appModules: AppModule[] = [
  {
    title: "Aljucy Stock",
    description: "Módulo funcional para registar rupturas, controlar teto cash diário e separar pedidos por fornecedor de crédito.",
    status: "ativo"
  },
  {
    title: "Pesquisa de produto",
    description: "Entrada para cadastrar produto, promessa principal, preço, margem, prova e restrições comerciais.",
    status: "base"
  },
  {
    title: "Score de oportunidade",
    description: "Estrutura para pontuar demanda, margem, urgência, concorrência, risco e potencial de criativos.",
    status: "planeado"
  },
  {
    title: "Oferta e copy",
    description: "Base para transformar o produto em ângulos de dor, desejo, objeções, headline e CTA para WhatsApp.",
    status: "planeado"
  },
  {
    title: "Campanha Meta Ads",
    description: "Preparação futura de conjuntos de anúncios, criativos, públicos, orçamento e métricas de validação.",
    status: "planeado"
  }
];

export const launchChecklist = [
  "Confirmar o fluxo principal do MVP antes de criar banco de dados.",
  "Criar formulário de produto com validação no servidor.",
  "Definir fórmula inicial de score de oportunidade.",
  "Criar dashboard com dados mockados e estados vazios.",
  "Validar UX antes de conectar IA, WhatsApp ou APIs externas."
];

export const metricsPreview: MetricPreview[] = [
  {
    label: "Produtos analisados",
    value: "0",
    note: "Aguardando módulo de cadastro"
  },
  {
    label: "Ofertas criadas",
    value: "0",
    note: "Aguardando fluxo de copy"
  },
  {
    label: "Campanhas preparadas",
    value: "0",
    note: "Aguardando validação do MVP"
  }
];
