import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  Sheet,
  Unlink,
  X,
} from 'lucide-react';
import {
  clearGoogleSheetsToken,
  GoogleAuthErrorKind,
  GoogleSheetsAuthError,
  initGoogleSheetsAuth,
  isEmbeddedIframe,
  signInWithGoogleForSheets,
  signInWithGoogleRedirect,
  signOutGoogleSheets,
} from '../lib/googleSheetsAuth';
import {
  createPaymentsSpreadsheet,
  extractSpreadsheetId,
  fetchSpreadsheetInfo,
  getMonthTabTitle,
  GoogleSheetConfig,
  loadSheetConfig,
  saveSheetConfig,
  SheetsAuthError,
  syncLedgerToSpreadsheet,
} from '../lib/googleSheetsSync';
import { ClientProfile, MonthlyLedger } from '../types';

interface GoogleSheetsSyncBarProps {
  ledger: MonthlyLedger;
  clients: ClientProfile[];
  /** Incremented whenever the user edits entries or expenses in the active ledger. */
  changeVersion: number;
}

type ConfirmAction =
  | { kind: 'create' }
  | { kind: 'sync_now' }
  | { kind: 'enable_auto' }
  | { kind: 'unlink' }
  | null;

const GoogleLogoIcon: React.FC = () => (
  <svg
    viewBox="0 0 48 48"
    className="w-4 h-4 shrink-0"
    aria-hidden="true"
  >
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);

export const GoogleSheetsSyncBar: React.FC<GoogleSheetsSyncBarProps> = ({
  ledger,
  clients,
  changeVersion,
}) => {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [config, setConfig] = useState<GoogleSheetConfig | null>(() => loadSheetConfig());
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'ok' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [authErrorKind, setAuthErrorKind] = useState<GoogleAuthErrorKind | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkValue, setLinkValue] = useState('');
  const [linkingBusy, setLinkingBusy] = useState(false);
  const inIframe = isEmbeddedIframe();

  const debounceRef = useRef<number | null>(null);
  const latestLedgerRef = useRef(ledger);
  const latestClientsRef = useRef(clients);
  const lastVersionRef = useRef(changeVersion);

  latestLedgerRef.current = ledger;
  latestClientsRef.current = clients;

  useEffect(() => {
    const unsubscribe = initGoogleSheetsAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setAuthErrorKind(null);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      },
      (redirectErr) => {
        setSyncState('error');
        setAuthErrorKind(redirectErr.kind);
        setStatusMessage(redirectErr.message);
      },
    );
    return unsubscribe;
  }, []);

  const handleAuthExpired = useCallback((msg: string) => {
    clearGoogleSheetsToken();
    setToken(null);
    setNeedsAuth(true);
    setSyncState('error');
    setStatusMessage(msg);
  }, []);

  const runSync = useCallback(
    async (activeToken: string, activeConfig: GoogleSheetConfig, silent = false) => {
      if (!silent) {
        setSyncState('syncing');
        setStatusMessage(null);
      } else {
        setSyncState('syncing');
      }

      try {
        const result = await syncLedgerToSpreadsheet(
          activeToken,
          activeConfig.spreadsheetId,
          latestLedgerRef.current,
          latestClientsRef.current,
        );
        const updatedConfig: GoogleSheetConfig = {
          ...activeConfig,
          lastSyncedAt: result.syncedAt,
        };
        setConfig(updatedConfig);
        saveSheetConfig(updatedConfig);
        setSyncState('ok');
        setStatusMessage(`Sincronizado (${result.tabTitle}) · ${result.rowCount} alumnos.`);
      } catch (error) {
        if (error instanceof SheetsAuthError) {
          handleAuthExpired(error.message);
          return;
        }
        setSyncState('error');
        setStatusMessage(
          error instanceof Error
            ? error.message.slice(0, 160)
            : 'No se pudo sincronizar con Google Sheets.',
        );
      }
    },
    [handleAuthExpired],
  );

  // Debounced automatic sync when the user edits cashflow entries/expenses
  useEffect(() => {
    if (changeVersion === lastVersionRef.current) return;
    lastVersionRef.current = changeVersion;

    if (!token || needsAuth || !config?.spreadsheetId || !config.autoSync) {
      return;
    }

    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
    }

    debounceRef.current = window.setTimeout(() => {
      void runSync(token, config, true);
    }, 1400);

    return () => {
      if (debounceRef.current) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, [changeVersion, token, needsAuth, config, runSync]);

  const handleGoogleSignIn = async () => {
    setIsLoggingIn(true);
    setStatusMessage(null);
    setAuthErrorKind(null);
    setSyncState('idle');
    try {
      const result = await signInWithGoogleForSheets();
      if (result.status === 'redirecting') {
        setStatusMessage('Redirigiendo a Google para completar el acceso...');
        return;
      }
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
      setAuthErrorKind(null);
      setStatusMessage('Cuenta de Google conectada. Ya podés crear o vincular tu planilla.');
    } catch (error) {
      setSyncState('error');
      if (error instanceof GoogleSheetsAuthError) {
        setAuthErrorKind(error.kind);
        setStatusMessage(error.message);
      } else {
        setAuthErrorKind('other');
        setStatusMessage(
          error instanceof Error
            ? error.message.slice(0, 180)
            : 'No se pudo completar el inicio de sesión con Google.',
        );
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleRedirectFallback = async () => {
    setIsLoggingIn(true);
    setStatusMessage(null);
    setAuthErrorKind(null);
    try {
      await signInWithGoogleRedirect();
    } catch (error) {
      setIsLoggingIn(false);
      setSyncState('error');
      if (error instanceof GoogleSheetsAuthError) {
        setAuthErrorKind(error.kind);
        setStatusMessage(error.message);
      } else {
        setAuthErrorKind('other');
        setStatusMessage('No se pudo iniciar la redirección con Google.');
      }
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutGoogleSheets();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setSyncState('idle');
    setStatusMessage(null);
  };

  const handleConfirmExecute = async () => {
    const action = confirmAction;
    setConfirmAction(null);
    if (!action) return;

    if (action.kind === 'unlink') {
      setConfig(null);
      saveSheetConfig(null);
      setSyncState('idle');
      setStatusMessage('Planilla desvinculada de la app. Tu archivo en Google Sheets sigue intacto.');
      return;
    }

    if (!token) {
      setNeedsAuth(true);
      setSyncState('error');
      setStatusMessage('Conectá tu cuenta de Google para continuar.');
      return;
    }

    if (action.kind === 'create') {
      setSyncState('syncing');
      setStatusMessage('Creando tu Google Sheet...');
      try {
        const created = await createPaymentsSpreadsheet(
          token,
          latestLedgerRef.current,
          latestClientsRef.current,
        );
        setConfig(created);
        setSyncState('ok');
        setStatusMessage(
          `Planilla "${created.title}" creada y sincronizada con auto-sincronización activa.`,
        );
      } catch (error) {
        if (error instanceof SheetsAuthError) {
          handleAuthExpired(error.message);
          return;
        }
        setSyncState('error');
        setStatusMessage(
          error instanceof Error
            ? error.message.slice(0, 160)
            : 'No se pudo crear la planilla en Google Sheets.',
        );
      }
      return;
    }

    if (action.kind === 'sync_now' && config) {
      await runSync(token, config, false);
      return;
    }

    if (action.kind === 'enable_auto' && config) {
      const updated: GoogleSheetConfig = { ...config, autoSync: true };
      setConfig(updated);
      saveSheetConfig(updated);
      await runSync(token, updated, false);
    }
  };

  const handleLinkExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const spreadsheetId = extractSpreadsheetId(linkValue);
    if (!spreadsheetId) {
      setSyncState('error');
      setStatusMessage('Pegá una URL o ID válido de Google Sheets.');
      return;
    }

    setLinkingBusy(true);
    setStatusMessage(null);
    try {
      const meta = await fetchSpreadsheetInfo(token, spreadsheetId);
      const nextConfig: GoogleSheetConfig = {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetUrl: meta.spreadsheetUrl,
        title: meta.properties.title || 'Google Sheet vinculada',
        autoSync: false,
      };
      setConfig(nextConfig);
      saveSheetConfig(nextConfig);
      setShowLinkInput(false);
      setLinkValue('');
      setSyncState('ok');
      setStatusMessage(
        `Vinculada "${nextConfig.title}". Confirmá "Sincronizar ahora" o activá la auto-sincronización para actualizar los datos.`,
      );
    } catch (error) {
      if (error instanceof SheetsAuthError) {
        handleAuthExpired(error.message);
        return;
      }
      setSyncState('error');
      setStatusMessage(
        error instanceof Error
          ? error.message.slice(0, 160)
          : 'No se pudo acceder a esa planilla.',
      );
    } finally {
      setLinkingBusy(false);
    }
  };

  const handleToggleAutoSync = () => {
    if (!config) return;
    if (config.autoSync) {
      const updated: GoogleSheetConfig = { ...config, autoSync: false };
      setConfig(updated);
      saveSheetConfig(updated);
      setStatusMessage('Auto-sincronización pausada.');
    } else {
      setConfirmAction({ kind: 'enable_auto' });
    }
  };

  const monthTab = getMonthTabTitle(ledger);
  const formattedLastSync = config?.lastSyncedAt
    ? new Date(config.lastSyncedAt).toLocaleTimeString('es-AR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <>
      <section className="rounded-2xl bg-white border border-neutral-200/90 p-4 shadow-xs font-sans">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          {/* Left: Icon + Title + State */}
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <Sheet className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h4 className="text-sm font-bold text-[#111315]">
                  Google Sheets · Pagos y Caja
                </h4>
                {config && !needsAuth && (
                  <span className="text-xs text-neutral-500">
                    · {config.title}
                    {formattedLastSync ? ` · Última sync ${formattedLastSync}` : ''}
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-500 mt-0.5">
                {isCheckingAuth
                  ? 'Verificando conexión con Google...'
                  : needsAuth
                  ? 'Conectá tu cuenta de Google para crear una planilla y sincronizar automáticamente efectivo, transferencias y gastos.'
                  : !config
                  ? `Conectado como ${user?.email || 'tu cuenta de Google'}. Creá la planilla automática o vinculá una existente.`
                  : config.autoSync
                  ? `Auto-sincronización activa hacia la pestaña "${monthTab}".`
                  : `Auto-sincronización pausada. Tocá "Sincronizar ahora" para actualizar "${monthTab}".`}
              </p>
            </div>
          </div>

          {/* Right: Contextual Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isCheckingAuth ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500 px-2 py-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Cargando...
              </span>
            ) : needsAuth ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  disabled={isLoggingIn}
                  className="inline-flex items-center gap-2.5 h-10 px-4 rounded-xl bg-white hover:bg-neutral-50 text-[#1F1F1F] border border-neutral-300 shadow-xs text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {isLoggingIn ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#005cf8]" />
                  ) : (
                    <GoogleLogoIcon />
                  )}
                  Sign in with Google
                </button>
                {authErrorKind === 'iframe_popup_blocked' || (inIframe && syncState === 'error') ? (
                  <a
                    href={`${typeof window !== 'undefined' ? window.location.origin : ''}/coach?tab=pagos`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#005cf8] hover:bg-[#004ad1] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    Abrir en pestaña nueva
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : !inIframe && (authErrorKind === 'popup_blocked' || syncState === 'error') ? (
                  <button
                    type="button"
                    onClick={() => void handleGoogleRedirectFallback()}
                    disabled={isLoggingIn}
                    className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#005cf8] hover:bg-[#004ad1] text-white text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    Conectar sin ventana emergente
                  </button>
                ) : null}
              </div>
            ) : !config ? (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmAction({ kind: 'create' })}
                  disabled={syncState === 'syncing'}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#005cf8] hover:bg-[#004ad1] text-white text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {syncState === 'syncing' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sheet className="w-3.5 h-3.5" />
                  )}
                  Crear Google Sheet de Pagos
                </button>
                <button
                  type="button"
                  onClick={() => setShowLinkInput((v) => !v)}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-neutral-200 bg-white hover:border-[#111315] text-xs font-medium text-neutral-700 transition-colors whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Vincular existente
                </button>
                <button
                  type="button"
                  onClick={() => void handleGoogleSignOut()}
                  title="Desconectar cuenta de Google"
                  className="inline-flex items-center gap-1 h-9 px-2.5 rounded-xl text-xs font-medium text-neutral-500 hover:text-[#111315] hover:bg-neutral-100 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleToggleAutoSync}
                  className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                    config.autoSync
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-neutral-100 border-neutral-200 text-neutral-600 hover:text-[#111315]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      config.autoSync ? 'bg-emerald-500' : 'bg-neutral-400'
                    }`}
                  />
                  {config.autoSync ? 'Auto-sync ON' : 'Auto-sync OFF'}
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAction({ kind: 'sync_now' })}
                  disabled={syncState === 'syncing'}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#0A0A0C] hover:bg-[#005cf8] text-white text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`}
                  />
                  {syncState === 'syncing' ? 'Sincronizando...' : 'Sincronizar ahora'}
                </button>

                <a
                  href={config.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-neutral-200 bg-white hover:border-[#005cf8] hover:text-[#005cf8] text-xs font-medium text-[#111315] transition-colors whitespace-nowrap"
                >
                  Abrir planilla
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <button
                  type="button"
                  onClick={() => setConfirmAction({ kind: 'unlink' })}
                  title="Desvincular planilla"
                  aria-label="Desvincular planilla"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-neutral-200 text-neutral-500 hover:text-red-600 hover:border-red-200 transition-colors"
                >
                  <Unlink className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Optional link existing spreadsheet form */}
        {!needsAuth && !config && showLinkInput && (
          <form
            onSubmit={handleLinkExisting}
            className="mt-3 pt-3 border-t border-neutral-100 flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={linkValue}
              onChange={(e) => setLinkValue(e.target.value)}
              placeholder="Pegá el enlace o ID de tu Google Sheet..."
              className="flex-1 h-9 px-3 rounded-xl border border-neutral-300 text-xs focus:outline-none focus:border-[#005cf8]"
            />
            <button
              type="submit"
              disabled={linkingBusy || !linkValue.trim()}
              className="h-9 px-4 rounded-xl bg-[#0A0A0C] text-white text-xs font-semibold hover:bg-[#005cf8] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {linkingBusy ? 'Verificando...' : 'Vincular'}
            </button>
          </form>
        )}

        {/* Inline status / error feedback */}
        {statusMessage && (
          <div
            className={`mt-3 pt-2.5 border-t border-neutral-100 flex items-center gap-2 text-xs font-medium ${
              syncState === 'error'
                ? 'text-red-600'
                : syncState === 'ok'
                ? 'text-emerald-700'
                : 'text-neutral-600'
            }`}
          >
            {syncState === 'error' ? (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            ) : syncState === 'ok' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : null}
            <span>{statusMessage}</span>
          </div>
        )}
      </section>

      {/* Explicit Confirmation Modal for Mutating Google Sheets Operations */}
      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar acción en Google Sheets"
          className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 font-sans"
          onClick={() => setConfirmAction(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0E1014] text-white border border-white/15 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              aria-hidden="true"
              className="h-[2px] w-full bg-gradient-to-r from-[#005cf8] via-white/30 to-[#C2184C]"
            />
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base font-bold text-white">
                  {confirmAction.kind === 'create'
                    ? 'Crear planilla en Google Sheets'
                    : confirmAction.kind === 'sync_now'
                    ? `Actualizar pestaña "${monthTab}"`
                    : confirmAction.kind === 'enable_auto'
                    ? 'Activar auto-sincronización'
                    : 'Desvincular planilla'}
                </h3>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  aria-label="Cancelar"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-neutral-300 leading-relaxed">
                {confirmAction.kind === 'create'
                  ? `Se va a crear una nueva hoja de cálculo llamada "REACTIVE · Pagos y Caja" en tu Google Sheets con la pestaña "${monthTab}", incluyendo los ${Object.keys(ledger.entries).length} alumnos, montos en efectivo, transferencias, gastos y fórmulas de totales.`
                  : confirmAction.kind === 'sync_now'
                  ? `Se va a sobrescribir el contenido de la pestaña "${monthTab}" en "${config?.title}" con los ${Object.keys(ledger.entries).length} alumnos y ${ledger.expenses.length} gasto(s) actuales.`
                  : confirmAction.kind === 'enable_auto'
                  ? `A partir de ahora, cada cambio que hagas en efectivo, transferencias, estado, observaciones o gastos se va a actualizar automáticamente en la pestaña "${monthTab}" de "${config?.title}".`
                  : `Esto solo quita el vínculo dentro de la app. El archivo "${config?.title}" no se borra de tu Google Sheets.`}
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="h-10 px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-neutral-200 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmExecute()}
                  className={`h-10 px-4 rounded-xl text-xs font-semibold text-white transition-colors ${
                    confirmAction.kind === 'unlink'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-[#005cf8] hover:bg-[#004ad1]'
                  }`}
                >
                  {confirmAction.kind === 'create'
                    ? 'Confirmar y crear'
                    : confirmAction.kind === 'unlink'
                    ? 'Desvincular'
                    : 'Confirmar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
