export function formatPercent(value: number) {
  return new Intl.NumberFormat("pt-AO", {
    maximumFractionDigits: 1,
    style: "percent"
  }).format(value);
}
