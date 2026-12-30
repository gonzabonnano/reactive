import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronRight,
  CreditCard,
  Download,
  Flame,
  Home,
  LogOut,
  Printer,
  Ruler,
  TrendingUp,
  UserCog,
  X,
} from 'lucide-react';
import { isProvisoryDni } from '../data/decemberRosterImport';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { loadClientPhones, saveClientPhone } from '../lib/adminStore';
import { getClientContact, upsertClient } from '../lib/gymService';
import { AppTab, ClientProfile } from '../types';
import { KettlebellIcon } from './KettlebellIcon';
import { PWAInstallModal } from './PWAInstallModal';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface StudentSettingsMenuProps {
  client: ClientProfile;
  avatarUrl: string | null;
  activeTab: AppTab;
  previewingAsCoach: boolean;
  onSelectTab: (tab: AppTab) => void;
  onSelectWarmup: () => void;
  onTriggerPrint: () => void;
  onEditAvatar: () => void;
  onProfileUpdated: (updated: ClientProfile) => void;
  onLogout: () => void;
  onClose: () => void;
}

export const StudentSettingsMenu: React.FC<StudentSettingsMenuProps> = ({
  client,
  avatarUrl,
  activeTab,
  previewingAsCoach,
  onSelectTab,
  onSelectWarmup,
  onTriggerPrint,
  onEditAvatar,
  onProfileUpdated,
  onLogout,
  onClose,
}) => {
  const [view, setView] = useState<'menu' | 'profile'>('menu');

  // Profile form state
  const [fullName, setFullName] = useState(client.fullName);
  const [phone, setPhone] = useState(() => loadClientPhones()[client.dni] || '');
  const [email, setEmail] = useState('');
  const [objective, setObjective] = useState(client.objective || '');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [notes, setNotes] = useState('');
  const [loadingContact, setLoadingContact] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const { isInstalled, isIOS, isInIframe, install } = usePWAInstall();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showInstallModal) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, showInstallModal]);

  useEffect(() => {
    setFullName(client.fullName);
    setObjective(client.objective || '');
    setPhone(loadClientPhones()[client.dni] || '');
  }, [client]);

  useEffect(() => {
    if (view !== 'profile') return;
    let cancelled = false;
    setLoadingContact(true);
    void getClientContact(client.dni)
      .then((contact) => {
        if (cancelled || !contact) return;
        if (contact.phone) setPhone(contact.phone);
        if (contact.email) setEmail(contact.email);
        if (contact.emergencyContact) setEmergencyContact(contact.emergencyContact);
        if (contact.notes) setNotes(contact.notes);
      })
      .finally(() => {
        if (!cancelled) setLoadingContact(false);
      });
    return () => {
      cancelled = true;
    };
  }, [view, client.dni]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setFeedback({ type: 'err', text: 'El nombre y apellido son obligatorios.' });
      return;
    }

    setSavingProfile(true);
    setFeedback(null);
    try {
      const updatedClient: ClientProfile = {
        ...client,
        fullName: trimmedName,
        objective: objective.trim(),
        updatedAt: new Date().toISOString(),
      };
      const cleanPhone = phone.trim();
      saveClientPhone(client.dni, cleanPhone);

      await upsertClient(updatedClient, {
        phone: cleanPhone,
        email: email.trim(),
        emergencyContact: emergencyContact.trim(),
        notes: notes.trim(),
      });

      onProfileUpdated(updatedClient);
      setFeedback({ type: 'ok', text: 'Perfil actualizado correctamente.' });
    } catch (error) {
      setFeedback({
        type: 'err',
        text:
          error instanceof Error
            ? error.message.slice(0, 140)
            : 'No se pudo guardar el perfil.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const quickItems: Array<{
    id: string;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    active?: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'inicio',
      label: 'Inicio · Credencial y Racha',
      subtitle: 'Tu pase QR y racha semanal',
      icon: Home,
      active: activeTab === 'inicio',
      onClick: () => {
        onSelectTab('inicio');
        onClose();
      },
    },
    {
      id: 'rutina',
      label: 'Mi Rutina del Mes',
      subtitle: 'Bloques, series, cargas y técnica',
      icon: KettlebellIcon,
      active: activeTab === 'rutina',
      onClick: () => {
        onSelectTab('rutina');
        onClose();
      },
    },
    {
      id: 'calentamiento',
      label: 'Calentamiento',
      subtitle: 'Movilidad articular y activadores',
      icon: Flame,
      onClick: () => {
        onSelectWarmup();
        onClose();
      },
    },
    {
      id: 'progreso',
      label: 'Progresos y Récords',
      subtitle: 'Historial de pesos y evolución',
      icon: TrendingUp,
      active: activeTab === 'progreso',
      onClick: () => {
        onSelectTab('progreso');
        onClose();
      },
    },
    {
      id: 'composicion',
      label: 'Composición Corporal',
      subtitle: 'Peso, masa muscular y tejido adiposo',
      icon: Ruler,
      active: activeTab === 'composicion',
      onClick: () => {
        onSelectTab('composicion');
        onClose();
      },
    },
    {
      id: 'pagos',
      label: 'Pagos y Cuotas',
      subtitle: 'Estado de cuota y vencimientos',
      icon: CreditCard,
      active: activeTab === 'pagos',
      onClick: () => {
        onSelectTab('pagos');
        onClose();
      },
    },
    {
      id: 'pdf',
      label: 'Imprimir Rutina en PDF',
      subtitle: 'Carátula y días en formato A4',
      icon: Printer,
      onClick: () => {
        onClose();
        onTriggerPrint();
      },
    },
    ...(!isInstalled
      ? [
          {
            id: 'instalar-app',
            label: 'Descargar como app',
            subtitle: 'Acceso directo en tu pantalla de inicio',
            icon: Download,
            onClick: () => {
              void install().then((res) => {
                if (res === 'accepted') {
                  onClose();
                } else if (res === 'unavailable') {
                  setShowInstallModal(true);
                }
              });
            },
          },
        ]
      : []),
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={view === 'menu' ? 'Menú de configuración y accesos' : 'Completar perfil'}
      className="no-print fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[90vh] bg-[#0A0A0C] text-white border-t sm:border border-white/15 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-[#005cf8] via-white/30 to-[#C2184C] shrink-0"
        />

        {/* Header */}
        <header className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          {view === 'profile' ? (
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setView('menu');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-300 hover:text-white min-h-[36px]"
            >
              <ArrowLeft className="w-4 h-4" />
              Volver
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setView('profile')}
              className="flex items-center gap-3 text-left min-w-0 group"
            >
              <div className="w-10 h-10 rounded-full overflow-hidden border border-white/20 bg-[#14171D] flex items-center justify-center shrink-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={client.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-sheet italic text-sm font-extrabold text-white">
                    {getInitials(client.fullName)}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate group-hover:text-[#6EA8FF] transition-colors">
                  {client.fullName}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-neutral-400">
                  {isProvisoryDni(client.dni) ? 'Sin DNI asignado' : `DNI ${client.dni}`}
                </p>
              </div>
            </button>
          )}

          {view === 'profile' && (
            <h2 className="font-sheet italic text-lg font-extrabold uppercase tracking-wider text-white">
              Completar perfil
            </h2>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {view === 'menu' ? (
            <>
              {/* Featured Profile Completion Card */}
              <button
                type="button"
                onClick={() => setView('profile')}
                className="w-full text-left bg-[#121620] hover:bg-[#161C29] border border-[#005cf8]/45 rounded-xl p-3.5 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-[#005cf8]/20 text-[#6EA8FF] flex items-center justify-center shrink-0">
                    <UserCog className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">
                      Completar perfil
                    </p>
                    <p className="text-[11px] text-neutral-400 truncate">
                      Datos básicos, contacto y foto de perfil
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
              </button>

              {/* All Quick-Access Pages & Actions */}
              <div className="space-y-1.5">
                <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Accesos rápidos
                </p>
                <div className="divide-y divide-white/10 border border-white/10 rounded-xl overflow-hidden bg-[#111318]">
                  {quickItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.onClick}
                        className={`w-full text-left px-3.5 py-3 flex items-center justify-between gap-3 transition-colors ${
                          item.active
                            ? 'bg-white/10 text-white'
                            : 'hover:bg-white/5 text-neutral-200'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              item.active ? 'text-[#6EA8FF]' : 'text-neutral-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-medium text-white truncate">
                              {item.label}
                            </p>
                            <p className="text-[11px] text-neutral-400 truncate">
                              {item.subtitle}
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              {/* Profile Photo Section */}
              <div className="flex items-center gap-4 bg-[#111318] border border-white/10 rounded-xl p-3.5">
                <button
                  type="button"
                  onClick={onEditAvatar}
                  aria-label="Cambiar foto de perfil"
                  className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-[#005cf8]/70 bg-[#1A1D24] flex items-center justify-center shrink-0 group"
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={client.fullName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-sheet italic text-xl font-extrabold text-white">
                      {getInitials(fullName || client.fullName)}
                    </span>
                  )}
                  <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <Camera className="w-4 h-4 text-white" />
                  </span>
                </button>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-white">Foto de perfil</p>
                  <p className="text-[11px] text-neutral-400 mt-0.5">
                    Visible en tu credencial de socio
                  </p>
                  <button
                    type="button"
                    onClick={onEditAvatar}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-[#005cf8] text-xs font-medium text-white transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {avatarUrl ? 'Cambiar foto' : 'Subir foto'}
                  </button>
                </div>
              </div>

              {loadingContact && (
                <p className="text-[11px] text-neutral-400">Cargando datos guardados...</p>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1">
                    Nombre y apellido
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-[#111318] border border-white/15 text-sm text-white focus:outline-none focus:border-[#005cf8]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-300 mb-1">
                      WhatsApp / Teléfono
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Ej: 54911..."
                      className="w-full h-10 px-3 rounded-lg bg-[#111318] border border-white/15 text-sm font-mono text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#005cf8]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-300 mb-1">
                      Email
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nombre@correo.com"
                      className="w-full h-10 px-3 rounded-lg bg-[#111318] border border-white/15 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#005cf8]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1">
                    Objetivo personal
                  </label>
                  <input
                    type="text"
                    value={objective}
                    onChange={(e) => setObjective(e.target.value)}
                    placeholder="Ej: Fuerza general, movilidad, hipertrofia..."
                    className="w-full h-10 px-3 rounded-lg bg-[#111318] border border-white/15 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#005cf8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1">
                    Contacto de emergencia
                  </label>
                  <input
                    type="text"
                    value={emergencyContact}
                    onChange={(e) => setEmergencyContact(e.target.value)}
                    placeholder="Nombre y teléfono de contacto"
                    className="w-full h-10 px-3 rounded-lg bg-[#111318] border border-white/15 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#005cf8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1">
                    Observaciones o notas físicas
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Lesiones previas, horarios habituales o preferencias..."
                    className="w-full p-3 rounded-lg bg-[#111318] border border-white/15 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#005cf8]"
                  />
                </div>
              </div>

              {feedback && (
                <p
                  className={`px-3 py-2 rounded-lg text-xs font-medium border ${
                    feedback.type === 'ok'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-red-500/15 border-red-500/40 text-red-300'
                  }`}
                >
                  {feedback.text}
                </p>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="w-full h-11 rounded-xl bg-[#005cf8] hover:bg-[#004ad1] text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {savingProfile ? 'Guardando perfil...' : 'Guardar perfil'}
              </button>
            </form>
          )}
        </div>

        {/* Footer with Logout when in Menu view */}
        {view === 'menu' && (
          <footer className="px-4 py-3 border-t border-white/10 bg-[#050507] pb-safe shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="w-full h-11 rounded-xl border border-red-500/35 bg-red-500/10 hover:bg-red-500/20 text-red-300 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              {previewingAsCoach ? 'Volver al Panel Coach' : 'Cerrar sesión'}
            </button>
          </footer>
        )}
      </div>

      <PWAInstallModal
        isOpen={showInstallModal}
        isIOS={isIOS}
        isInIframe={isInIframe}
        onClose={() => setShowInstallModal(false)}
      />
    </div>
  );
};
