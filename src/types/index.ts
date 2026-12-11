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
