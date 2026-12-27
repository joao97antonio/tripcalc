export function renderCostSummary(result, trip) {
  const money = (value) => Number.isFinite(value) ? value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—';
  return `<div class="summary-total"><div><span class="eyebrow">CUSTO ESTIMADO DA VIAGEM</span><strong>${money(result?.total)}</strong></div><span class="total-icon" aria-hidden="true">↗</span></div>
    <div class="summary-grid">
      <div class="metric"><span>Combustível</span><strong>${money(result?.fuelCost)}</strong><small>${result ? `${result.liters.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L estimados` : 'Informe os dados'}</small></div>
      <div class="metric"><span>Despesas extras</span><strong>${money(result?.extras)}</strong><small>Pedágios e outros custos</small></div>
      <div class="metric metric-highlight"><span>Por passageiro</span><strong>${money(result?.perPerson)}</strong><small>Dividido entre ${trip.passengers || '—'} pessoas</small></div>
    </div>`;
}
