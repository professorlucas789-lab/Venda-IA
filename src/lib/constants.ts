import type { AppModule, MetricPreview } from "@/types";

export const appModules: AppModule[] = [
  {
    title: "Registo de produto",
    description: "Registo manual de produtos físicos, suplementos e infoprodutos: preço, custos, comissão, promessa, público e restrições.",
    status: "base"
  },
  {
    title: "Score de oportunidade",
    description: "Margem por venda, CPA máximo e score de 0 a 100 com sete critérios, mais a decisão sugerida: testar, rever ou descartar.",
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
  "Registar produtos físicos, suplementos e infoprodutos com os campos certos para cada tipo.",
  "Calcular margem por venda e CPA máximo (taxa de entrega efetiva padrão: 70%).",
  "Calcular o score de oportunidade (0–100) e sugerir testar, rever ou descartar.",
  "Guardar os dados no navegador, com exportação e importação em JSON.",
  "Validar os ecrãs no telemóvel antes de ligar o Supabase (Bloco 4)."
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
