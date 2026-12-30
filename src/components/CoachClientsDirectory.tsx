import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardPenLine,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { isProvisoryDni } from '../data/decemberRosterImport';
import { loadClientAvatar, loadClientPhones } from '../lib/adminStore';
import { cleanDni, formatDateEs, getPaymentStatusLabel } from '../lib/utils';
import { ClientProfile, PaymentStatus } from '../types';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export type ClientDirectoryFilter = 'all' | 'al_dia' | 'por_vencer' | 'vencido' | 'suspendido';

interface CoachClientsDirectoryProps {
  clients: ClientProfile[];
  initialFilter?: ClientDirectoryFilter;
  loading: boolean;
  onCreateClient: (input: {
    dni: string;
    fullName: string;
    planName: string;
    monthlyFee: number;
    dueDate: string;
    phone: string;
  }) => Promise<boolean>;
  onUpdateClientBasics: (
    dni: string,
    patch: {
      fullName: string;
      phone: string;
      monthlyFee: number;
      planName: string;
      dueDay: number;
    },
  ) => Promise<void>;
  onOpenClientByDni: (dni: string) => void;
  onPlanClientRoutine: (dni: string) => void;
  onSyncDecemberRoster?: () => Promise<void>;
}

export const CoachClientsDirectory: React.FC<CoachClientsDirectoryProps> = ({
  clients,
  initialFilter = 'all',
  loading,
  onCreateClient,
  onUpdateClientBasics,
  onOpenClientByDni,
  onPlanClientRoutine,
  onSyncDecemberRoster,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ClientDirectoryFilter>(initialFilter);

  useEffect(() => {
    setStatusFilter(initialFilter);
  }, [initialFilter]);

  // Create form state
  const [showCreate, setShowCreate] = useState(false);
  const [newDni, setNewDni] = useState('');
  const [newName, setNewName] = useState('');
  const [newPlan, setNewPlan] = useState('Planificación 1 · Fuerza Base');
  const [newFee, setNewFee] = useState('60000');
  const [newDueDate, setNewDueDate] = useState('2026-12-10');
  const [newPhone, setNewPhone] = useState('');

  // Quick edit modal state
  const [editingClient, setEditingClient] = useState<ClientProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editFee, setEditFee] = useState('');
  const [editPlan, setEditPlan] = useState('');
  const [editDueDay, setEditDueDay] = useState('10');
  const [savingEdit, setSavingEdit] = useState(false);

  const counts = useMemo(
    () => ({
      all: clients.length,
      al_dia: clients.filter((c) => c.active && c.paymentStatus === 'al_dia').length,
      por_vencer: clients.filter((c) => c.active && c.paymentStatus === 'por_vencer').length,
      vencido: clients.filter((c) => c.active && c.paymentStatus === 'vencido').length,
      suspendido: clients.filter((c) => !c.active).length,
    }),
    [clients],
  );

  const clientPhones = useMemo(() => loadClientPhones(), [clients, editingClient]);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter === 'suspendido' && c.active) return false;
      if (statusFilter === 'al_dia' && (!c.active || c.paymentStatus !== 'al_dia')) return false;
      if (statusFilter === 'por_vencer' && (!c.active || c.paymentStatus !== 'por_vencer')) return false;
      if (statusFilter === 'vencido' && (!c.active || c.paymentStatus !== 'vencido')) return false;

      if (!q) return true;
      const rawPhone = clientPhones[c.dni] || '';
      const phone = /^\+54\s*9\s*11\s*5555-/.test(rawPhone) ? '' : rawPhone;
      const matchesDni = !isProvisoryDni(c.dni) && c.dni.includes(q);
      return (
        c.fullName.toLowerCase().includes(q) ||
        matchesDni ||
        c.planName.toLowerCase().includes(q) ||
        phone.includes(q)
      );
    });
  }, [clients, clientPhones, searchQuery, statusFilter]);

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onCreateClient({
      dni: cleanDni(newDni),
      fullName: newName,
      planName: newPlan,
      monthlyFee: Math.max(0, Number(newFee) || 0),
      dueDate: newDueDate,
      phone: newPhone,
    });
    if (ok) {
      setNewDni('');
      setNewName('');
      setNewPhone('');
      setShowCreate(false);
    }
  };

  const openEditModal = (c: ClientProfile) => {
    const rawPhone = clientPhones[c.dni] || '';
    const cleanPhone = /^\+54\s*9\s*11\s*5555-/.test(rawPhone) ? '' : rawPhone;
    setEditingClient(c);
    setEditName(c.fullName);
    setEditPhone(cleanPhone);
    setEditFee(String(c.monthlyFee));
    setEditPlan(c.planName);
    setEditDueDay(String(c.dueDay || 10));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient || !editName.trim()) return;
    const dueDayNum = Math.min(31, Math.max(1, parseInt(editDueDay, 10) || 10));
    setSavingEdit(true);
    try {
      await onUpdateClientBasics(editingClient.dni, {
        fullName: editName.trim(),
        phone: editPhone.trim(),
        monthlyFee: Math.max(0, Number(editFee) || 0),
        planName: editPlan.trim() || 'Entrenamiento semipersonalizado',
        dueDay: dueDayNum,
      });
      setEditingClient(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const statusTextClass = (active: boolean, status: PaymentStatus) => {
    if (!active) return 'text-neutral-500';
    if (status === 'al_dia') return 'text-[#15803D] font-semibold';
    if (status === 'vencido') return 'text-[#DC2626] font-semibold';
    return 'text-[#D97706] font-semibold';
  };

  return (
    <div className="space-y-4">
      {/* Toolbar: Search, Filter Tabs, + Nuevo Alumno */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar alumno por nombre, DNI o teléfono..."
            className="w-full h-10 pl-9 pr-9 border border-neutral-300 bg-white text-sm focus:outline-none focus:border-[#005cf8]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-[#111315]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-neutral-100 border border-neutral-200 overflow-x-auto">
            {(
              [
                { id: 'all', label: `Todos (${counts.all})` },
                { id: 'al_dia', label: `Al día (${counts.al_dia})` },
                { id: 'por_vencer', label: `Pendientes (${counts.por_vencer})` },
                { id: 'vencido', label: `Vencidos (${counts.vencido})` },
                { id: 'suspendido', label: `Suspendidos (${counts.suspendido})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-[#0A0A0C] text-white font-semibold'
                    : 'text-neutral-600 hover:text-[#111315]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {onSyncDecemberRoster && (
            <button
              type="button"
              disabled={loading}
              onClick={() => void onSyncDecemberRoster()}
              title="Sincronizar padrón y pagos de Diciembre sin duplicados"
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-neutral-300 bg-white hover:border-[#005cf8] hover:text-[#005cf8] text-xs font-semibold text-neutral-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Importar Diciembre (123)
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#005cf8] hover:bg-[#004ad1] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Nuevo alumno
          </button>
        </div>
      </div>

      {/* Inline New Student Form */}
      {showCreate && (
        <form
          onSubmit={handleSubmitCreate}
          className="bg-white border border-neutral-900 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-sheet italic text-lg font-extrabold uppercase tracking-wide text-[#111315]">
              Alta de nuevo alumno
            </h3>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="text-xs text-neutral-500 hover:text-[#111315]"
            >
              Cerrar
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input
              type="text"
              inputMode="numeric"
              value={newDni}
              onChange={(e) => setNewDni(cleanDni(e.target.value))}
              placeholder="DNI (opcional por ahora)"
              className="h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
            />
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nombre completo"
              className="h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
            />
            <input
              type="text"
              value={newPlan}
              onChange={(e) => setNewPlan(e.target.value)}
              placeholder="Plan"
              className="h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
            />
            <input
              type="number"
              value={newFee}
              onChange={(e) => setNewFee(e.target.value)}
              placeholder="Cuota mensual (ARS)"
              className="h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
            />
            <input
              type="date"
              value={newDueDate}
              onChange={(e) => setNewDueDate(e.target.value)}
              className="h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
            />
            <input
              type="text"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="WhatsApp (ej: 54911...)"
              className="h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] disabled:opacity-50"
          >
            Guardar alumno
          </button>
        </form>
      )}

      {/* Full Student Directory Table */}
      <section className="bg-white border border-neutral-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px] text-xs">
            <thead>
              <tr className="bg-[#0A0A0C] text-white font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Alumno</th>
                <th className="py-3 px-3">Estado de cuota</th>
                <th className="py-3 px-3">Vencimiento</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {filteredClients.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-neutral-500">
                    {clients.length === 0
                      ? 'Todavía no hay alumnos registrados.'
                      : 'No hay alumnos que coincidan con los filtros aplicados.'}
                  </td>
                </tr>
              ) : (
                filteredClients.map((c) => {
                  const rawPhone = clientPhones[c.dni] || '';
                  const phone = /^\+54\s*9\s*11\s*5555-/.test(rawPhone) ? '' : rawPhone;
                  const digits = phone.replace(/[^\d]/g, '');
                  const avatarSrc = c.avatarUrl || loadClientAvatar(c.dni);
                  const hasVisibleDni = !isProvisoryDni(c.dni);
                  return (
                    <tr key={c.dni} className="hover:bg-neutral-50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-0">
                          {avatarSrc ? (
                            <img
                              src={avatarSrc}
                              alt={c.fullName}
                              className="w-10 h-10 rounded-full object-cover border border-neutral-200 bg-neutral-100 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-[#0A0A0C] text-white text-xs font-bold flex items-center justify-center shrink-0">
                              {getInitials(c.fullName)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-[#111315] truncate">
                              {c.fullName}
                            </div>
                            {(hasVisibleDni || phone) && (
                              <div className="text-[11px] font-mono tabular-nums text-neutral-500 mt-0.5 truncate">
                                {hasVisibleDni ? `DNI ${c.dni}` : ''}
                                {hasVisibleDni && phone ? ' · ' : ''}
                                {phone}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={statusTextClass(c.active, c.paymentStatus)}>
                          {c.active ? getPaymentStatusLabel(c.paymentStatus) : 'Suspendido'}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-neutral-600">
                        <div>Día {c.dueDay || 10}</div>
                        <div className="text-[11px] text-neutral-400">
                          {formatDateEs(c.nextDueDate)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {digits && (
                            <a
                              href={`https://wa.me/${digits}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Escribir por WhatsApp"
                              className="inline-flex items-center justify-center w-8 h-8 border border-neutral-200 text-[#15803D] hover:border-[#15803D] hover:bg-[#F0FDF4] transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            title={`Editar datos de ${c.fullName}`}
                            className="inline-flex items-center justify-center w-8 h-8 border border-neutral-200 text-neutral-600 hover:text-[#111315] hover:border-[#111315] transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onPlanClientRoutine(c.dni)}
                            className="inline-flex items-center gap-1 px-2.5 h-8 border border-neutral-300 bg-white text-xs font-medium text-[#111315] hover:border-[#005cf8] hover:text-[#005cf8] transition-colors"
                          >
                            <ClipboardPenLine className="w-3.5 h-3.5" />
                            Rutina
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenClientByDni(c.dni)}
                            title={`Ir al perfil de ${c.fullName}`}
                            className="inline-flex items-center gap-1.5 px-2.5 h-8 bg-[#0A0A0C] text-white text-xs font-semibold hover:bg-[#005cf8] transition-colors"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Ir al perfil
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit Student Modal */}
      {editingClient && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Editar datos de ${editingClient.fullName}`}
          className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingClient(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md bg-white border border-neutral-300 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0A0A0C] text-white px-5 py-3.5 flex items-center justify-between">
              <div>
                <h4 className="font-sheet italic text-lg font-extrabold uppercase tracking-wide">
                  Editar alumno
                </h4>
                <p className="text-[11px] font-mono text-neutral-400">
                  {isProvisoryDni(editingClient.dni)
                    ? 'Sin DNI asignado'
                    : `DNI ${editingClient.dni}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingClient(null)}
                aria-label="Cerrar ventana"
                className="text-neutral-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Vence el día (de cada mes)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={editDueDay}
                    onChange={(e) => setEditDueDay(e.target.value)}
                    className="w-full h-10 px-3 border border-neutral-300 text-sm font-mono font-bold focus:outline-none focus:border-[#005cf8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Cuota mensual (ARS)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editFee}
                    onChange={(e) => setEditFee(e.target.value)}
                    className="w-full h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Teléfono WhatsApp
                </label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="Ej: 5491155667788"
                  className="w-full h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Plan asignado
                </label>
                <input
                  type="text"
                  value={editPlan}
                  onChange={(e) => setEditPlan(e.target.value)}
                  className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setEditingClient(null)}
                  className="px-3.5 py-2 text-xs font-medium text-neutral-600 hover:text-[#111315]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1]"
                >
                  {savingEdit ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
