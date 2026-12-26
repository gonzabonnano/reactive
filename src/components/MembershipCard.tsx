import React from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  LogOut,
} from 'lucide-react';
import { ClientProfile } from '../types';
import { formatDateEs, getPaymentStatusLabel } from '../lib/utils';

interface MembershipCardProps {
  client: ClientProfile;
  avatarUrl: string | null;
  onEditAvatar: () => void;
  onChangeDni: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const MembershipCard: React.FC<MembershipCardProps> = ({
  client,
  avatarUrl,
  onEditAvatar,
  onChangeDni,
}) => {
  const statusStyles = {
    al_dia: {
      icon: CheckCircle2,
      text: 'text-emerald-400',
      border: 'border-emerald-500/40',
      bg: 'bg-emerald-500/10',
    },
    por_vencer: {
      icon: Clock,
      text: 'text-amber-300',
      border: 'border-amber-400/40',
      bg: 'bg-amber-400/10',
    },
    vencido: {
      icon: AlertCircle,
      text: 'text-red-400',
      border: 'border-red-500/40',
      bg: 'bg-red-500/10',
    },
  }[client.paymentStatus];

  const StatusIcon = statusStyles.icon;

  return (
    <section
      aria-label="Tarjeta de membresía del alumno"
      className="no-print relative overflow-hidden bg-[#0A0A0C] text-white border border-white/10 shadow-lg"
    >
      {/* Subtle architectural diagonal highlight + brand stripe */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 w-72 h-72 rounded-full bg-[#005cf8]/18 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-r from-[#005cf8] via-[#4E744B] to-[#C2184C]"
      />

      <div className="relative z-10 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Left: Circular Editable Avatar + Member Name & Plan */}
        <div className="flex items-center gap-4 sm:gap-5 min-w-0">
          <button
            type="button"
            onClick={onEditAvatar}
            aria-label="Subir o ajustar foto de perfil"
            title="Subir o ajustar foto de perfil"
            className="group relative w-16 h-16 sm:w-20 sm:h-20 rounded-full shrink-0 overflow-hidden bg-[#1A1D22] border-2 border-white/25 hover:border-[#005cf8] transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8]"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={client.fullName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-sheet italic text-2xl sm:text-3xl font-extrabold text-white tracking-wider">
                {getInitials(client.fullName)}
              </span>
            )}
            <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity flex flex-col items-center justify-center text-[10px] font-medium text-white">
              <Camera className="w-4 h-4 mb-0.5" />
              Foto
            </span>
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <img
                src="/assets/brand/reactive_logo_white.png"
                alt="REACTIVE"
                className="h-3.5 w-auto object-contain opacity-90"
              />
              <span className="text-[11px] font-mono tracking-widest uppercase text-neutral-400">
                Credencial Socio
              </span>
            </div>

            <h1 className="mt-1.5 text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
              {client.fullName}
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-neutral-300 truncate">
              {client.planName}
            </p>
            <button
              type="button"
              onClick={onEditAvatar}
              className="mt-1.5 text-[11px] font-medium text-[#6EA8FF] hover:text-white transition-colors"
            >
              {avatarUrl ? 'Ajustar o cambiar foto' : 'Subir foto de perfil'}
            </button>
          </div>
        </div>

        {/* Right: Structured Membership Card Details */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 lg:gap-7 pt-4 lg:pt-0 border-t lg:border-t-0 border-white/10 shrink-0">
          <div className="grid grid-cols-3 gap-5 sm:gap-7">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-neutral-400">
                DNI Socio
              </p>
              <p className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-white">
                {client.dni}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-neutral-400">
                Vencimiento
              </p>
              <p className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-white">
                {formatDateEs(client.nextDueDate)}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-neutral-400">
                Estado
              </p>
              <p
                className={`mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold border ${statusStyles.border} ${statusStyles.bg} ${statusStyles.text} whitespace-nowrap`}
              >
                <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                {getPaymentStatusLabel(client.paymentStatus)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onChangeDni}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-white/20 text-xs font-medium text-neutral-200 hover:text-white hover:border-white/50 transition-colors whitespace-nowrap self-start sm:self-center"
          >
            <LogOut className="w-3.5 h-3.5" />
            Cerrar sesión
          </button>
        </div>
      </div>
    </section>
  );
};
