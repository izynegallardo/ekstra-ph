const PHILIPPINE_PESO_FORMATTER = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
})

export function formatCentavosToPeso(centavos: number): string {
  return PHILIPPINE_PESO_FORMATTER.format(centavos / 100)
}

export function convertPesosToCentavos(pesos: number): number {
  return Math.round(pesos * 100)
}
