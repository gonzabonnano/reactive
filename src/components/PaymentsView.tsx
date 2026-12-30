import React from 'react';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { ClientProfile, PaymentRecord } from '../types';
import {
  daysUntilDate,
  formatCurrency,
  formatDateEs,
  getPaymentStatusLabel,
} from '../lib/utils';

interface PaymentsViewProps {
  client: ClientProfile;
  payments: PaymentRecord[];
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({ client, payments }) => {
  const daysLeft = daysUntilDate(client.nextDueDate);

  const statusConfig = {
    al_dia: {
      icon: CheckCircle2,
      color: 'text-[#15803D]',
      bg: 'bg-[#F0FDF4] border-[#BBF7D0]',
      summary:
        daysLeft > 0
          ? `Tu cuota está al día. Próximo vencimiento en ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}.`
          : 'Tu cuota está al día.',
    },
    por_vencer: {
      icon: Clock,
      color: 'text-[#B45309]',
      bg: 'bg-[#FFFBEB] border-[#FDE68A]',
      summary:
        daysLeft > 0
          ? `Tu cuota está por vencer (en ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}). Recordá abonar para mantener tu perfil activo.`
          : 'Tu cuota está por vencer.',
    },
    vencido: {
      icon: AlertCircle,
      color: 'text-[#B91C1C]',
      bg: 'bg-[#FEF2F2] border-[#FECACA]',
      summary:
        daysLeft === 0
          ? 'Tu cuota vence hoy. Regularizala en recepción o por transferencia.'
          : `Tu cuota venció hace ${Math.abs(daysLeft)} ${Math.abs(daysLeft) === 1 ? 'día' : 'días'}. Regularizala en recepción o por transferencia.`,
    },
  }[client.paymentStatus];

  const StatusIcon = statusConfig.icon;
  const sortedPayments = [...payments].sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  const paidCount = sortedPayments.filter((p) => p.status === 'pagado').length;

  return (
    <div className="space-y-6">
      {/* Status Banner + Key Billing Figures */}
      <section className={`border p-6 ${statusConfig.bg}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <StatusIcon className={`w-6 h-6 mt-0.5 shrink-0 ${statusConfig.color}`} />
            <div>
              <p className={`font-sheet italic text-2xl font-extrabold uppercase tracking-wide ${statusConfig.color}`}>
                Estado: {getPaymentStatusLabel(client.paymentStatus)}
              </p>
              <p className="mt-1 text-sm text-neutral-800">{statusConfig.summary}</p>
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <p className="text-xs text-neutral-600">Próximo vencimiento</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#111315]">
              {formatDateEs(client.nextDueDate)}
            </p>
          </div>
        </div>
      </section>

      {/* Summary metrics strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-neutral-200 divide-y sm:divide-y-0 sm:divide-x divide-neutral-200">
        <div className="p-5">
          <p className="text-xs text-neutral-500">Cuota mensual actual</p>
          <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#111315]">
            {formatCurrency(client.monthlyFee, client.currency)}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Vence los días {client.dueDay} de cada mes
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-neutral-500">Plan contratado</p>
          <p className="mt-1 text-base font-semibold text-[#111315]">
            {client.planName}
          </p>
          <p className="mt-1 text-xs text-neutral-500">{client.cycleLabel}</p>
        </div>

        <div className="p-5">
          <p className="text-xs text-neutral-500">Meses abonados en registro</p>
          <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#111315]">
            {paidCount}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Coach asignado: {client.coachName}
          </p>
        </div>
      </section>

      {/* Payments ledger table */}
      <section className="bg-white border border-neutral-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between gap-2">
          <h2 className="font-sheet italic text-xl font-extrabold uppercase tracking-wide text-[#111315]">
            Historial de pagos y vencimientos
          </h2>
          <span className="text-xs text-neutral-500 font-mono tabular-nums">
            {sortedPayments.length} {sortedPayments.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        {sortedPayments.length === 0 ? (
          <div className="p-10 text-center text-sm text-neutral-500">
            No hay movimientos de pagos cargados todavía.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="bg-[#111315] text-white font-sheet italic text-sm tracking-wider uppercase">
                  <th className="py-2.5 px-4">Período</th>
                  <th className="py-2.5 px-4">Vencimiento</th>
                  <th className="py-2.5 px-4">Fecha de pago</th>
                  <th className="py-2.5 px-4">Medio</th>
                  <th className="py-2.5 px-4">Estado</th>
                  <th className="py-2.5 px-4 text-right">Monto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 text-sm">
                {sortedPayments.map((payment) => {
                  const statusLabel =
                    payment.status === 'pagado'
                      ? 'Pagado'
                      : payment.status === 'vencido'
                      ? 'Vencido'
                      : 'Pendiente';
                  const statusColor =
                    payment.status === 'pagado'
                      ? 'text-[#15803D]'
                      : payment.status === 'vencido'
                      ? 'text-[#B91C1C]'
                      : 'text-[#B45309]';
                  const Icon =
                    payment.status === 'pagado'
                      ? CheckCircle2
                      : payment.status === 'vencido'
                      ? AlertCircle
                      : Clock;

                  return (
                    <tr key={payment.id} className="hover:bg-[#FAFAFA] transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#111315]">{payment.period}</div>
                        {payment.receiptNote && (
                          <div className="text-xs text-neutral-500 mt-0.5">
                            {payment.receiptNote}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-neutral-700 whitespace-nowrap">
                        {formatDateEs(payment.dueDate)}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                        {payment.paidDate ? formatDateEs(payment.paidDate) : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-neutral-600 whitespace-nowrap">
                        {payment.method || '—'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 font-medium text-xs ${statusColor}`}>
                          <Icon className="w-3.5 h-3.5" />
                          {statusLabel}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#111315] whitespace-nowrap">
                        {formatCurrency(payment.amount, payment.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
