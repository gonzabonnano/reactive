import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ClipboardPenLine,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { isProvisoryDni } from '../data/decemberRosterImport';
import { buildInitialMonthlyLedger, loadClientPhones } from '../lib/adminStore';
import { formatCurrency, getPaymentStatusLabel } from '../lib/utils';
import { ClientProfile, MonthlyLedger } from '../types';

export interface OverviewMonthSeriesPoint {
  key: string;
  shortLabel: string;
  label: string;
  paidCount: number;
  activeCount: number;
  netCashflow: number;
}

interface CoachOverviewDashboardProps {
  clients: ClientProfile[];
  currentMonthLabel: string;
  currentLedger: MonthlyLedger | null;
  monthlySeries: OverviewMonthSeriesPoint[];
  onNavigateTab: (
    tab: 'pagos' | 'alumnos' | 'rutinas' | 'catalogo' | 'evaluaciones' | 'coaches',
    options?: { clientFilter?: 'all' | 'al_dia' | 'por_vencer' | 'vencido' | 'suspendido'; clientDni?: string },
  ) => void;
  onOpenClientByDni: (dni: string) => void;
}

export const CoachOverviewDashboard: React.FC<CoachOverviewDashboardProps> = ({
  clients,
  currentMonthLabel,
  currentLedger,
  monthlySeries,
  onNavigateTab,
  onOpenClientByDni,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [chartMetric, setChartMetric] = useState<'active' | 'revenue'>('active');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const effectiveLedger = useMemo(() => {
    if (currentLedger) return currentLedger;
    return buildInitialMonthlyLedger('2026-12', currentMonthLabel, clients);
  }, [currentLedger, currentMonthLabel, clients]);

  const metrics = useMemo(() => {
    const entries = Object.values(effectiveLedger.entries);
    const totalClients = clients.length;
    const suspendedClients = clients.filter((c) => !c.active).length;

    const paidFromLedger = entries.filter((e) => e.status === 'PAGO').length;
    const overdueFromLedger = entries.filter((e) => e.status === 'DEBE').length;
    const suspendedFromLedger = entries.filter((e) => e.status === 'SUSPENDE').length;
    const pendingFromLedger = entries.filter((e) => e.status === 'PENDIENTE').length;

    const suspendedCount = Math.max(suspendedClients, suspendedFromLedger);
    const activeCount = Math.max(0, totalClients - suspendedCount);
    const overdueCount =
      entries.length > 0
        ? overdueFromLedger
        : clients.filter((c) => c.paymentStatus === 'vencido').length;
    const pendingCount =
      entries.length > 0
        ? pendingFromLedger
        : clients.filter((c) => c.paymentStatus === 'por_vencer').length;

    const totalCash = entries.reduce((s, e) => s + (Number(e.cashAmount) || 0), 0);
    const totalTransfer = entries.reduce((s, e) => s + (Number(e.transferAmount) || 0), 0);
    const totalExpenses = effectiveLedger.expenses.reduce(
      (s, x) => s + (Number(x.amount) || 0),
      0,
    );
    const netCaja = totalCash + totalTransfer - totalExpenses;
    const paidPct =
      totalClients > 0 ? Math.round((paidFromLedger / totalClients) * 100) : 0;

    return {
      activeCount,
      overdueCount,
      suspendedCount,
      pendingCount,
      totalClients,
      paidCount: paidFromLedger,
      paidPct,
      netCaja,
    };
  }, [clients, effectiveLedger]);

  const clientPhones = useMemo(() => loadClientPhones(), [clients]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return clients
      .filter((c) => {
        const rawPhone = clientPhones[c.dni] || '';
        const phone = /^\+54\s*9\s*11\s*5555-/.test(rawPhone) ? '' : rawPhone;
        const matchDni = !isProvisoryDni(c.dni) && c.dni.includes(q);
        return (
          c.fullName.toLowerCase().includes(q) ||
          matchDni ||
          c.planName.toLowerCase().includes(q) ||
          phone.includes(q)
        );
      })
      .slice(0, 6);
  }, [clients, clientPhones, searchQuery]);

  // SVG Chart calculations
  const chartData = useMemo(() => {
    const width = 760;
    const height = 220;
    const padLeft = 44;
    const padRight = 24;
    const padTop = 24;
    const padBottom = 34;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    const values = monthlySeries.map((pt) =>
      chartMetric === 'active' ? pt.paidCount : Math.max(0, pt.netCashflow),
    );
    const maxVal = Math.max(
      chartMetric === 'active' ? Math.max(clients.length, 5) : 100000,
      ...values,
    );
    const stepX =
      monthlySeries.length > 1 ? innerW / (monthlySeries.length - 1) : innerW;

    const points = monthlySeries.map((pt, idx) => {
      const val = values[idx] || 0;
      const x =
        monthlySeries.length === 1 ? padLeft + innerW / 2 : padLeft + idx * stepX;
      const y = padTop + innerH - (val / (maxVal || 1)) * innerH;
      return { ...pt, val, x, y };
    });

    const linePath = points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');

    const areaPath =
      points.length > 0
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
        : '';

    const yTicks = [0, 0.5, 1].map((ratio) => ({
      y: padTop + innerH * (1 - ratio),
      val: Math.round(maxVal * ratio),
    }));

    return { width, height, padLeft, padBottom, innerH, padTop, points, linePath, areaPath, yTicks };
  }, [monthlySeries, chartMetric, clients.length]);

  const activeHoverPoint =
    hoveredIdx !== null ? chartData.points[hoveredIdx] || null : null;

  return (
    <div className="space-y-5 font-sans">
      {/* Top Quick Search Bar */}
      <div className="relative">
        <div className="relative">
          <Search className="w-4 h-4 text-neutral-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar personas por nombre, DNI o plan..."
            aria-label="Buscar alumnos"
            className="w-full h-12 pl-11 pr-11 bg-white border border-neutral-200/90 rounded-2xl text-sm text-[#111315] placeholder:text-neutral-400 focus:outline-none focus:border-[#005cf8] focus:ring-2 focus:ring-[#005cf8]/15 shadow-xs transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-neutral-400 hover:text-[#111315] hover:bg-neutral-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {searchQuery.trim() && (
          <div className="mt-2 bg-white border border-neutral-200 rounded-2xl shadow-lg divide-y divide-neutral-100 overflow-hidden">
            {searchResults.length === 0 ? (
              <p className="px-4 py-3.5 text-xs text-neutral-500">
                No encontramos alumnos que coincidan con &ldquo;{searchQuery}&rdquo;.
              </p>
            ) : (
              searchResults.map((c) => (
                <div
                  key={c.dni}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-neutral-50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111315] truncate">
                      {c.fullName}
                    </p>
                    <p className="text-xs text-neutral-500 tabular-nums">
                      {!isProvisoryDni(c.dni) ? `DNI ${c.dni} · ` : ''}
                      {getPaymentStatusLabel(c.paymentStatus)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateTab('rutinas', { clientDni: c.dni })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-neutral-200 bg-white text-[#111315] hover:border-[#005cf8] hover:text-[#005cf8] transition-colors whitespace-nowrap"
                    >
                      <ClipboardPenLine className="w-3.5 h-3.5" />
                      Planificar
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenClientByDni(c.dni)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#0A0A0C] text-white hover:bg-[#005cf8] transition-colors whitespace-nowrap"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Ver ficha
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* KPI Grid with clean architectural hierarchy */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Card 1: Socios Activos (Primary Cobalt Highlight) */}
        <button
          type="button"
          onClick={() => onNavigateTab('alumnos', { clientFilter: 'all' })}
          className="group text-left bg-[#0A0A0C] text-white border border-white/10 hover:border-[#005cf8] rounded-2xl overflow-hidden shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8]"
        >
          <div className="h-[3px] w-full bg-[#005cf8]" />
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6EA8FF]">
                Socios Activos
              </span>
              <ArrowRight className="w-4 h-4 text-neutral-500 group-hover:text-white group-hover:translate-x-0.5 transition-all" />
            </div>
            <div className="flex items-baseline gap-2.5">
              <span className="tabular-nums text-4xl font-bold tracking-[-0.03em] text-white leading-none">
                {metrics.activeCount}
              </span>
              <span className="text-xs tabular-nums font-semibold text-emerald-400">
                {metrics.paidPct}% al día
              </span>
            </div>
          </div>
        </button>

        {/* Card 2: Socios con Cuota Vencida */}
        <button
          type="button"
          onClick={() => onNavigateTab('pagos')}
          className="group text-left bg-white border border-neutral-200/90 hover:border-[#0A0A0C] rounded-2xl overflow-hidden shadow-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8]"
        >
          <div className={`h-[3px] w-full ${metrics.overdueCount > 0 ? 'bg-[#DC2626]' : 'bg-neutral-200'}`} />
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                Cuota Vencida
              </span>
              <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-[#111315] group-hover:translate-x-0.5 transition-all" />
            </div>
            <div className="flex items-baseline gap-2.5">
              <span
                className={`tabular-nums text-4xl font-bold tracking-[-0.03em] leading-none ${
                  metrics.overdueCount > 0 ? 'text-[#DC2626]' : 'text-[#111315]'
                }`}
              >
                {metrics.overdueCount}
              </span>
              <span className="text-xs font-medium text-neutral-500">
                {metrics.overdueCount === 0 ? 'Sin atrasos' : 'En mora'}
              </span>
            </div>
          </div>
        </button>

        {/* Card 3: Pagos & Caja Neta del Mes */}
        <button
          type="button"
          onClick={() => onNavigateTab('pagos')}
          className="group text-left bg-white border border-neutral-200/90 hover:border-[#005cf8] rounded-2xl overflow-hidden shadow-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8]"
        >
          <div className="h-[3px] w-full bg-[#16A34A]" />
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                Pagos · {currentMonthLabel}
              </span>
              <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-[#111315] group-hover:translate-x-0.5 transition-all" />
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <span className="tabular-nums text-4xl font-bold tracking-[-0.03em] text-[#111315] leading-none">
                {metrics.paidCount}
              </span>
              <span className="text-xs tabular-nums font-semibold text-[#16A34A]">
                {formatCurrency(metrics.netCaja, 'ARS')} neto
              </span>
            </div>
          </div>
        </button>

        {/* Card 4: Socios Pendientes */}
        <button
          type="button"
          onClick={() => onNavigateTab('alumnos', { clientFilter: 'por_vencer' })}
          className="group text-left bg-white border border-neutral-200/90 hover:border-[#0A0A0C] rounded-2xl overflow-hidden shadow-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8]"
        >
          <div className={`h-[3px] w-full ${metrics.pendingCount > 0 ? 'bg-[#D97706]' : 'bg-neutral-200'}`} />
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                Pendientes
              </span>
              <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-[#111315] group-hover:translate-x-0.5 transition-all" />
            </div>
            <div className="flex items-baseline gap-2">
              <span
                className={`tabular-nums text-4xl font-bold tracking-[-0.03em] leading-none ${
                  metrics.pendingCount > 0 ? 'text-[#D97706]' : 'text-[#111315]'
                }`}
              >
                {metrics.pendingCount}
              </span>
              <span className="text-xs font-medium text-neutral-500">Por vencer</span>
            </div>
          </div>
        </button>

        {/* Card 5: Socios Suspendidos */}
        <button
          type="button"
          onClick={() => onNavigateTab('alumnos', { clientFilter: 'suspendido' })}
          className="group text-left bg-white border border-neutral-200/90 hover:border-[#0A0A0C] rounded-2xl overflow-hidden shadow-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8]"
        >
          <div className="h-[3px] w-full bg-neutral-200" />
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                Suspendidos
              </span>
              <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-[#111315] group-hover:translate-x-0.5 transition-all" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="tabular-nums text-4xl font-bold tracking-[-0.03em] text-[#111315] leading-none">
                {metrics.suspendedCount}
              </span>
              <span className="text-xs font-medium text-neutral-500">Inactivos</span>
            </div>
          </div>
        </button>

        {/* Card 6: Socios Totales Históricos */}
        <button
          type="button"
          onClick={() => onNavigateTab('alumnos', { clientFilter: 'all' })}
          className="group text-left bg-white border border-neutral-200/90 hover:border-[#0A0A0C] rounded-2xl overflow-hidden shadow-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8]"
        >
          <div className="h-[3px] w-full bg-[#0A0A0C]" />
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                Total Registrados
              </span>
              <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-[#111315] group-hover:translate-x-0.5 transition-all" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="tabular-nums text-4xl font-bold tracking-[-0.03em] text-[#111315] leading-none">
                {metrics.totalClients}
              </span>
              <span className="text-xs font-medium text-neutral-500">Alumnos</span>
            </div>
          </div>
        </button>
      </div>

      {/* Monthly Trend Area Chart */}
      <section className="bg-white border border-neutral-200/90 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold tracking-[-0.02em] text-[#111315] leading-snug">
              {chartMetric === 'active' ? 'Activos mensuales' : 'Ingresos netos mensuales'}
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              {activeHoverPoint
                ? `${activeHoverPoint.label}: ${
                    chartMetric === 'active'
                      ? `${activeHoverPoint.paidCount} cuotas pagas`
                      : formatCurrency(activeHoverPoint.netCashflow, 'ARS')
                  }`
                : 'Evolución mensual de la planilla de caja'}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-xl border border-neutral-200/80">
            <button
              type="button"
              onClick={() => setChartMetric('active')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                chartMetric === 'active'
                  ? 'bg-[#0A0A0C] text-white font-semibold shadow-xs'
                  : 'text-neutral-600 hover:text-[#111315]'
              }`}
            >
              Cuotas pagas
            </button>
            <button
              type="button"
              onClick={() => setChartMetric('revenue')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                chartMetric === 'revenue'
                  ? 'bg-[#005cf8] text-white font-semibold shadow-xs'
                  : 'text-neutral-600 hover:text-[#111315]'
              }`}
            >
              Caja neta
            </button>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${chartData.width} ${chartData.height}`}
            className="w-full min-w-[460px] h-auto select-none"
            role="img"
            aria-label={
              chartMetric === 'active'
                ? 'Gráfico de cuotas pagas por mes'
                : 'Gráfico de caja neta por mes'
            }
          >
            <defs>
              <linearGradient id="reactiveChartArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#005cf8" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#005cf8" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines */}
            {chartData.yTicks.map((tick, idx) => (
              <g key={idx}>
                <line
                  x1={chartData.padLeft}
                  y1={tick.y}
                  x2={chartData.width - 24}
                  y2={tick.y}
                  stroke="#E5E7EB"
                  strokeWidth="1"
                />
                <text
                  x={chartData.padLeft - 8}
                  y={tick.y + 4}
                  textAnchor="end"
                  className="fill-neutral-400 text-[10px] tabular-nums"
                >
                  {chartMetric === 'revenue' && tick.val >= 1000
                    ? `${Math.round(tick.val / 1000)}k`
                    : tick.val}
                </text>
              </g>
            ))}

            {/* Area & Line */}
            {chartData.areaPath && (
              <path d={chartData.areaPath} fill="url(#reactiveChartArea)" />
            )}
            {chartData.linePath && (
              <path
                d={chartData.linePath}
                fill="none"
                stroke="#005cf8"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Data nodes & month labels */}
            {chartData.points.map((pt, idx) => {
              const isHovered = hoveredIdx === idx;
              return (
                <g
                  key={pt.key}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx(idx)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHovered ? 6 : 4.5}
                    fill="#FFFFFF"
                    stroke="#005cf8"
                    strokeWidth={isHovered ? 3 : 2.25}
                  />
                  <text
                    x={pt.x}
                    y={chartData.height - 10}
                    textAnchor="middle"
                    className={`text-[11px] font-medium ${
                      isHovered ? 'fill-[#005cf8] font-bold' : 'fill-neutral-500'
                    }`}
                  >
                    {pt.shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </section>
    </div>
  );
};
