import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  Sheet,
  ShieldCheck,
  Unlink,
  X,
} from 'lucide-react';
import {
  clearGoogleSheetsToken,
  FIREBASE_PROJECT_ID,
  GoogleAuthErrorKind,
  GoogleSheetsAuthError,
  initGoogleSheetsAuth,
  isEmbeddedIframe,
  signInWithGoogleForSheets,
  signInWithGoogleRedirect,
  signOutGoogleSheets,
} from '../lib/googleSheetsAuth';
import {
  applyImportPreviewToLedger,
  computeLedgerSyncFingerprint,
  createPaymentsSpreadsheet,
  extractSpreadsheetId,
  fetchSpreadsheetInfo,
  getMonthTabTitle,
  GoogleSheetConfig,
  importSheetTabPreview,
  loadSheetConfig,
  pollSelectedTabFromSpreadsheet,
  saveSheetConfig,
  SheetImportPreview,
  SheetsAuthError,
  SpreadsheetTabMeta,
  syncLedgerToSpreadsheet,
} from '../lib/googleSheetsSync';
import { formatCurrency } from '../lib/utils';
import { ClientProfile, MonthlyLedger } from '../types';

interface GoogleSheetsSyncBarProps {
  ledger: MonthlyLedger;
  clients: ClientProfile[];
  /** Incremented whenever the user edits entries or expenses in the active ledger. */
  changeVersion: number;
  onImportFromSheet: (
    importedLedger: MonthlyLedger,
    preview: SheetImportPreview,
  ) => Promise<void>;
  onSelectMonthKey?: (monthKey: string) => void;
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
  onImportFromSheet,
  onSelectMonthKey,
}) => {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [needsTokenRefresh, setNeedsTokenRefresh] = useState(false);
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

  // Import from Google Sheets Modal state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [loadingTabs, setLoadingTabs] = useState(false);
  const [availableTabs, setAvailableTabs] = useState<SpreadsheetTabMeta[]>([]);
  const [selectedImportTab, setSelectedImportTab] = useState<string>('');
  const [analyzingTab, setAnalyzingTab] = useState(false);
  const [importPreview, setImportPreview] = useState<SheetImportPreview | null>(null);
  const [includeUnmatched, setIncludeUnmatched] = useState(true);
  const [applyingImport, setApplyingImport] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);

  const inIframe = isEmbeddedIframe();

  const debounceRef = useRef<number | null>(null);
  const latestLedgerRef = useRef(ledger);
  const latestClientsRef = useRef(clients);
  const latestConfigRef = useRef(config);
  const lastVersionRef = useRef(changeVersion);
  const lastLocalEditAtRef = useRef(0);
  const lastPushAtRef = useRef(0);
  const lastPollAtRef = useRef(0);
  const pollingBusyRef = useRef(false);
  const syncInFlightRef = useRef(false);
  const lastRemoteFingerprintRef = useRef<string | null>(null);

  latestLedgerRef.current = ledger;
  latestClientsRef.current = clients;
  latestConfigRef.current = config;

  // Reset remote fingerprint when switching month tabs
  useEffect(() => {
    lastRemoteFingerprintRef.current = null;
  }, [ledger.monthKey]);

  useEffect(() => {
    const unsubscribe = initGoogleSheetsAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setNeedsTokenRefresh(false);
        setAuthErrorKind(null);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setNeedsTokenRefresh(false);
        setIsCheckingAuth(false);
      },
      (redirectErr) => {
        setSyncState('error');
        setAuthErrorKind(redirectErr.kind);
        setStatusMessage(redirectErr.message);
      },
      (rememberedUser) => {
        setUser(rememberedUser);
        setToken(null);
        setNeedsAuth(false);
        setNeedsTokenRefresh(true);
        setIsCheckingAuth(false);
      },
    );
    return unsubscribe;
  }, []);

  const handleAuthExpired = useCallback((msg: string) => {
    clearGoogleSheetsToken();
    setToken(null);
    setNeedsTokenRefresh(Boolean(user));
    setNeedsAuth(!user);
    setSyncState('error');
    setStatusMessage(msg);
  }, [user]);

  /**
   * Ensures an in-memory Google OAuth token is present (called from user clicks).
   * If the user's Firebase session survived a reload, uses login_hint for 1-click renewal.
   */
  const ensureActiveToken = useCallback(async (): Promise<string | null> => {
    if (token) return token;
    setIsLoggingIn(true);
    setStatusMessage(null);
    setAuthErrorKind(null);
    try {
      const result = await signInWithGoogleForSheets(user?.email || undefined);
      if (result.status === 'redirecting') {
        setStatusMessage('Redirigiendo a Google para reactivar la sesión...');
        return null;
      }
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
      setNeedsTokenRefresh(false);
      setAuthErrorKind(null);
      return result.accessToken;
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
      return null;
    } finally {
      setIsLoggingIn(false);
    }
  }, [token, user]);

  const runSync = useCallback(
    async (activeToken: string, activeConfig: GoogleSheetConfig, silent = false) => {
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      if (!silent) {
        setStatusMessage(null);
      }
      setSyncState('syncing');

      try {
        const snapshot = latestLedgerRef.current;
        const result = await syncLedgerToSpreadsheet(
          activeToken,
          activeConfig.spreadsheetId,
          snapshot,
          latestClientsRef.current,
        );
        lastPushAtRef.current = Date.now();
        lastRemoteFingerprintRef.current = computeLedgerSyncFingerprint(snapshot);

        const updatedConfig: GoogleSheetConfig = {
          ...activeConfig,
          lastSyncedAt: result.syncedAt,
        };
        setConfig(updatedConfig);
        saveSheetConfig(updatedConfig);
        setSyncState('ok');
        setStatusMessage(
          result.createdTab
            ? `Solapa "${result.tabTitle}" creada con formato REACTIVE y ${result.rowCount} filas sincronizadas.`
            : `Solapa "${result.tabTitle}" actualizada · ${result.rowCount} filas.`,
        );
      } catch (error) {
        if (error instanceof SheetsAuthError) {
          handleAuthExpired(error.message);
          return;
        }
        setSyncState('error');
        setStatusMessage(
          error instanceof Error
            ? error.message.slice(0, 180)
            : 'No se pudo sincronizar con Google Sheets.',
        );
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [handleAuthExpired],
  );

  // Pull edits made directly inside Google Sheets when Auto-Sync is ON
  const pullFromSheetIfChanged = useCallback(
    async (force = false) => {
      const activeConfig = latestConfigRef.current;
      if (!token || !activeConfig?.spreadsheetId || !activeConfig.autoSync) return;
      if (pollingBusyRef.current || syncInFlightRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

      const now = Date.now();
      if (!force && now - lastPollAtRef.current < 1500) return;
      if (now - lastLocalEditAtRef.current < 3000) return;
      if (now - lastPushAtRef.current < 3000) return;

      pollingBusyRef.current = true;
      lastPollAtRef.current = now;

      try {
        const polled = await pollSelectedTabFromSpreadsheet(
          token,
          activeConfig.spreadsheetId,
          latestLedgerRef.current,
          latestClientsRef.current,
        );
        if (!polled) return;

        // Abort applying if the user started typing locally while the fetch was in flight
        if (Date.now() - lastLocalEditAtRef.current < 3000) return;

        const currentFingerprint = computeLedgerSyncFingerprint(latestLedgerRef.current);
        if (
          polled.fingerprint !== currentFingerprint &&
          polled.fingerprint !== lastRemoteFingerprintRef.current
        ) {
          lastRemoteFingerprintRef.current = polled.fingerprint;
          await onImportFromSheet(polled.nextLedger, polled.preview);

          const updatedConfig: GoogleSheetConfig = {
            ...activeConfig,
            lastSyncedAt: new Date().toISOString(),
          };
          setConfig(updatedConfig);
          saveSheetConfig(updatedConfig);
          setSyncState('ok');
          setStatusMessage(
            `Cambios traídos automáticamente desde Sheets (${polled.tabTitle}).`,
          );
        } else {
          lastRemoteFingerprintRef.current = polled.fingerprint;
        }
      } catch (error) {
        if (error instanceof SheetsAuthError) {
          handleAuthExpired(error.message);
        }
      } finally {
        pollingBusyRef.current = false;
      }
    },
    [token, onImportFromSheet, handleAuthExpired],
  );

  // Two-way auto-sync polling + immediate pull when returning to browser tab
  useEffect(() => {
    if (!token || needsAuth || needsTokenRefresh || !config?.spreadsheetId || !config.autoSync) {
      return;
    }

    void pullFromSheetIfChanged(true);

    const intervalId = window.setInterval(() => {
      void pullFromSheetIfChanged(true);
    }, 8000);

    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void pullFromSheetIfChanged(false);
      }
    };

    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    };
  }, [token, needsAuth, needsTokenRefresh, config?.spreadsheetId, config?.autoSync, pullFromSheetIfChanged]);

  // Debounced automatic Web -> Sheets push when user edits Pagos locally
  useEffect(() => {
    if (changeVersion === lastVersionRef.current) return;
    lastVersionRef.current = changeVersion;
    lastLocalEditAtRef.current = Date.now();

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
    const acquired = await ensureActiveToken();
    if (acquired) {
      setStatusMessage(
        config
          ? `Sincronización reactivada para ${user?.email || 'tu cuenta'}.`
          : 'Cuenta de Google conectada. Vinculá tu plantilla existente o creá una nueva.',
      );
      setSyncState('ok');
    }
  };

  const handleGoogleRedirectFallback = async () => {
    setIsLoggingIn(true);
    setStatusMessage(null);
    setAuthErrorKind(null);
    try {
      await signInWithGoogleRedirect(user?.email || undefined);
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
    setNeedsTokenRefresh(false);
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

    const activeToken = await ensureActiveToken();
    if (!activeToken) {
      return;
    }

    if (action.kind === 'create') {
      setSyncState('syncing');
      setStatusMessage('Creando tu Google Sheet...');
      try {
        const created = await createPaymentsSpreadsheet(
          activeToken,
          latestLedgerRef.current,
          latestClientsRef.current,
        );
        lastRemoteFingerprintRef.current = computeLedgerSyncFingerprint(latestLedgerRef.current);
        setConfig(created);
        setSyncState('ok');
        setStatusMessage(
          `Planilla "${created.title}" creada con solapa "${getMonthTabTitle(latestLedgerRef.current)}" y auto-sync bidireccional activa.`,
        );
      } catch (error) {
        if (error instanceof SheetsAuthError) {
          handleAuthExpired(error.message);
          return;
        }
        setSyncState('error');
        setStatusMessage(
          error instanceof Error
            ? error.message.slice(0, 180)
            : 'No se pudo crear la planilla en Google Sheets.',
        );
      }
      return;
    }

    if (action.kind === 'sync_now' && config) {
      await runSync(activeToken, config, false);
      return;
    }

    if (action.kind === 'enable_auto' && config) {
      const updated: GoogleSheetConfig = { ...config, autoSync: true };
      setConfig(updated);
      saveSheetConfig(updated);
      await runSync(activeToken, updated, false);
    }
  };

  const handleLinkExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    const spreadsheetId = extractSpreadsheetId(linkValue);
    if (!spreadsheetId) {
      setSyncState('error');
      setStatusMessage('Pegá una URL o ID válido de Google Sheets.');
      return;
    }

    const activeToken = await ensureActiveToken();
    if (!activeToken) return;

    setLinkingBusy(true);
    setStatusMessage(null);
    try {
      const meta = await fetchSpreadsheetInfo(activeToken, spreadsheetId);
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
        `Vinculada "${nextConfig.title}" (${meta.sheets.length} solapas). Ninguna solapa fue modificada todavía.`,
      );
    } catch (error) {
      if (error instanceof SheetsAuthError) {
        handleAuthExpired(error.message);
        return;
      }
      setSyncState('error');
      setStatusMessage(
        error instanceof Error
          ? error.message.slice(0, 180)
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
      setStatusMessage('Auto-sincronización bidireccional pausada.');
    } else {
      setConfirmAction({ kind: 'enable_auto' });
    }
  };

  const analyzeSheetTab = useCallback(
    async (tabTitle: string, activeTokenOverride?: string) => {
      const activeToken = activeTokenOverride || token;
      if (!activeToken || !config || !tabTitle) return;
      setAnalyzingTab(true);
      setImportError(null);
      try {
        const preview = await importSheetTabPreview(
          activeToken,
          config.spreadsheetId,
          tabTitle,
          latestClientsRef.current,
        );
        setImportPreview(preview);
      } catch (error) {
        if (error instanceof SheetsAuthError) {
          setImportModalOpen(false);
          handleAuthExpired(error.message);
          return;
        }
        setImportError(
          error instanceof Error
            ? error.message.slice(0, 180)
            : 'No se pudo leer esa solapa de Google Sheets.',
        );
      } finally {
        setAnalyzingTab(false);
      }
    },
    [token, config, handleAuthExpired],
  );

  const handleOpenImportModal = async () => {
    if (!config) return;
    const activeToken = await ensureActiveToken();
    if (!activeToken) return;

    setImportModalOpen(true);
    setImportPreview(null);
    setImportError(null);
    setLoadingTabs(true);

    try {
      const meta = await fetchSpreadsheetInfo(activeToken, config.spreadsheetId);
      const tabs = meta.sheets.map((s) => s.properties);
      setAvailableTabs(tabs);

      const desiredTitle = getMonthTabTitle(latestLedgerRef.current).toLowerCase();
      const preferredTab =
        tabs.find((t) => t.title.trim().toLowerCase() === desiredTitle) ||
        tabs[0];

      if (preferredTab) {
        setSelectedImportTab(preferredTab.title);
        await analyzeSheetTab(preferredTab.title, activeToken);
      }
    } catch (error) {
      if (error instanceof SheetsAuthError) {
        setImportModalOpen(false);
        handleAuthExpired(error.message);
        return;
      }
      setImportError(
        error instanceof Error
          ? error.message.slice(0, 180)
          : 'No se pudieron obtener las solapas de la planilla.',
      );
    } finally {
      setLoadingTabs(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview) return;
    setApplyingImport(true);
    setImportError(null);
    try {
      const mergedLedger = applyImportPreviewToLedger(importPreview, ledger, {
        includeUnmatched,
      });
      lastRemoteFingerprintRef.current = computeLedgerSyncFingerprint(mergedLedger);
      await onImportFromSheet(mergedLedger, importPreview);
      setImportModalOpen(false);
      setSyncState('ok');
      setStatusMessage(
        `Importados ${
          includeUnmatched ? importPreview.rows.length : importPreview.matchedCount
        } alumnos y ${importPreview.expenses.length} gastos desde "${importPreview.tabTitle}" hacia ${getMonthTabTitle(ledger)}.`,
      );
    } catch (error) {
      setImportError(
        error instanceof Error
          ? error.message.slice(0, 180)
          : 'No se pudieron aplicar los datos importados.',
      );
    } finally {
      setApplyingImport(false);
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
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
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
                  ? 'Conectá tu cuenta de Google para vincular tu plantilla productiva, importar cuotas o generar la solapa de prueba sin pisar datos reales.'
                  : needsTokenRefresh && config
                  ? `Sesión recordada (${user?.email}). Por seguridad del navegador tras recargar, tocá cualquier botón o "Reactivar sync" (1 clic) para reanudar con "${monthTab}".`
                  : needsTokenRefresh
                  ? `Sesión recordada (${user?.email}). Tocá "Reactivar Google" para vincular tu plantilla o crear una nueva.`
                  : !config
                  ? `Conectado como ${user?.email || 'tu cuenta de Google'}. Vinculá tu Excel productivo (ej: CUOTAS - REACTIVE 2026) o creá uno nuevo.`
                  : config.autoSync
                  ? `Auto-sync bidireccional activa en "${monthTab}" (Web ↔ Excel). Tus otras solapas quedan intactas.`
                  : `Auto-sync pausada (modo seguro). Solapa destino: "${monthTab}". Podés traer datos o generar "${monthTab}" cuando quieras.`}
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
                {authErrorKind === 'unauthorized_domain' ? (
                  <a
                    href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#005cf8] hover:bg-[#004ad1] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    Autorizar dominio en Firebase
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : authErrorKind === 'iframe_popup_blocked' ||
                  (inIframe && syncState === 'error') ? (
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
                {needsTokenRefresh && (
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn()}
                    disabled={isLoggingIn}
                    className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl bg-[#005cf8] hover:bg-[#004ad1] text-white text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    {isLoggingIn ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Reactivar Google (1 clic)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowLinkInput((v) => !v)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#0A0A0C] hover:bg-[#005cf8] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Vincular mi plantilla existente
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction({ kind: 'create' })}
                  disabled={syncState === 'syncing'}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-neutral-200 bg-white hover:border-[#005cf8] hover:text-[#005cf8] text-xs font-semibold text-[#111315] transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {syncState === 'syncing' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sheet className="w-3.5 h-3.5" />
                  )}
                  Crear hoja nueva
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
                {needsTokenRefresh && (
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn()}
                    disabled={isLoggingIn}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#005cf8] hover:bg-[#004ad1] text-white text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    {isLoggingIn ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Reactivar sync (1 clic)
                  </button>
                )}

                {ledger.monthKey !== '2027-01' && onSelectMonthKey && (
                  <button
                    type="button"
                    onClick={() => onSelectMonthKey('2027-01')}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-[#005cf8]/30 bg-[#005cf8]/10 hover:bg-[#005cf8]/15 text-[#005cf8] text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Ir a solapa ENERO
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleOpenImportModal()}
                  disabled={isLoggingIn}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-neutral-300 bg-white hover:border-[#005cf8] hover:text-[#005cf8] text-xs font-semibold text-[#111315] transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  Traer desde Sheets
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAction({ kind: 'sync_now' })}
                  disabled={syncState === 'syncing' || isLoggingIn}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#0A0A0C] hover:bg-[#005cf8] text-white text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`}
                  />
                  {syncState === 'syncing'
                    ? 'Sincronizando...'
                    : `Enviar a solapa ${monthTab}`}
                </button>

                <button
                  type="button"
                  onClick={handleToggleAutoSync}
                  className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                    config.autoSync && !needsTokenRefresh
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                      : config.autoSync && needsTokenRefresh
                      ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                      : 'bg-neutral-100 border-neutral-200 text-neutral-600 hover:text-[#111315]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      config.autoSync && !needsTokenRefresh
                        ? 'bg-emerald-500'
                        : config.autoSync && needsTokenRefresh
                        ? 'bg-amber-500'
                        : 'bg-neutral-400'
                    }`}
                  />
                  {config.autoSync
                    ? needsTokenRefresh
                      ? 'Auto-sync (pausada al recargar)'
                      : 'Auto-sync ON'
                    : 'Auto-sync OFF'}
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

        {/* Link existing production spreadsheet form */}
        {!needsAuth && !config && showLinkInput && (
          <form
            onSubmit={handleLinkExisting}
            className="mt-3 pt-3 border-t border-neutral-100 flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={linkValue}
              onChange={(e) => setLinkValue(e.target.value)}
              placeholder="Pegá el enlace o ID de tu planilla (ej: CUOTAS - REACTIVE 2026)..."
              className="flex-1 h-9 px-3 rounded-xl border border-neutral-300 text-xs focus:outline-none focus:border-[#005cf8]"
            />
            <button
              type="submit"
              disabled={linkingBusy || !linkValue.trim()}
              className="h-9 px-4 rounded-xl bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {linkingBusy ? 'Verificando...' : 'Vincular planilla'}
            </button>
          </form>
        )}

        {/* Inline status / error feedback */}
        {statusMessage && (
          <div
            className={`mt-3 pt-2.5 border-t border-neutral-100 flex flex-col gap-2 text-xs font-medium ${
              syncState === 'error'
                ? 'text-red-600'
                : syncState === 'ok'
                ? 'text-emerald-700'
                : 'text-neutral-600'
            }`}
          >
            <div className="flex items-center gap-2">
              {syncState === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              ) : syncState === 'ok' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : null}
              <span>{statusMessage}</span>
            </div>

            {authErrorKind === 'unauthorized_domain' && typeof window !== 'undefined' && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-[11px] text-amber-950 font-normal flex flex-wrap items-center justify-between gap-2">
                <span>
                  En Firebase Console → <strong>Authentication → Settings → Dominios autorizados</strong>, agregá{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white border border-amber-300 font-mono font-semibold">
                    {window.location.hostname}
                  </code>{' '}
                  para habilitar Google en tu dominio propio.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(window.location.hostname);
                    setCopiedHost(true);
                    window.setTimeout(() => setCopiedHost(false), 2000);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 transition-colors"
                >
                  {copiedHost ? 'Copiado' : 'Copiar dominio'}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Import from Google Sheets Modal */}
      {importModalOpen && config && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Importar desde Google Sheets"
          className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 font-sans"
          onClick={() => !applyingImport && setImportModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#0E1014] text-white border border-white/15 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              aria-hidden="true"
              className="h-[2px] w-full bg-gradient-to-r from-[#005cf8] via-white/30 to-[#C2184C]"
            />
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-white">
                    Traer datos desde Google Sheets
                  </h3>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Elegí qué solapa de &ldquo;{config.title}&rdquo; querés volcar a{' '}
                    <strong className="text-white">{monthTab}</strong> en la web.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !applyingImport && setImportModalOpen(false)}
                  aria-label="Cerrar"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {loadingTabs ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-neutral-300">
                  <Loader2 className="w-4 h-4 animate-spin text-[#6EA8FF]" />
                  Leyendo solapas disponibles...
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={selectedImportTab}
                      onChange={(e) => {
                        const nextTab = e.target.value;
                        setSelectedImportTab(nextTab);
                        void analyzeSheetTab(nextTab);
                      }}
                      className="flex-1 h-10 px-3 rounded-xl bg-[#161920] border border-white/15 text-xs font-semibold text-white focus:outline-none focus:border-[#005cf8]"
                    >
                      {availableTabs.map((t) => (
                        <option key={t.sheetId} value={t.title} className="bg-[#0E1014]">
                          {t.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void analyzeSheetTab(selectedImportTab)}
                      disabled={analyzingTab || !selectedImportTab}
                      className="h-10 px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-white whitespace-nowrap disabled:opacity-50"
                    >
                      {analyzingTab ? 'Analizando...' : 'Re-analizar'}
                    </button>
                  </div>

                  {analyzingTab ? (
                    <div className="py-6 flex items-center justify-center gap-2 text-xs text-neutral-300">
                      <Loader2 className="w-4 h-4 animate-spin text-[#6EA8FF]" />
                      Leyendo filas, montos y gastos de &ldquo;{selectedImportTab}&rdquo;...
                    </div>
                  ) : importPreview ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        <div className="rounded-xl bg-[#161920] border border-white/10 p-3">
                          <span className="text-[10px] uppercase tracking-wider text-neutral-400">
                            Alumnos detectados
                          </span>
                          <p className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
                            {importPreview.rows.length}
                          </p>
                          <p className="text-[11px] text-neutral-400">
                            {importPreview.matchedCount} con DNI · {importPreview.unmatchedCount} sin DNI
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#65A30D]/20 border border-[#65A30D]/40 p-3">
                          <span className="text-[10px] uppercase tracking-wider text-lime-300">
                            Efectivo
                          </span>
                          <p className="text-base font-bold font-mono tabular-nums text-white mt-0.5">
                            {formatCurrency(importPreview.totalCash, 'ARS')}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#005cf8]/20 border border-[#005cf8]/40 p-3">
                          <span className="text-[10px] uppercase tracking-wider text-[#8FB9FF]">
                            Transferencia
                          </span>
                          <p className="text-base font-bold font-mono tabular-nums text-white mt-0.5">
                            {formatCurrency(importPreview.totalTransfer, 'ARS')}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5 text-xs text-neutral-300 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Estado: <strong className="text-emerald-400">{importPreview.paidCount} ✅</strong> ·{' '}
                          <strong className="text-red-400">{importPreview.oweCount} ❌</strong>
                        </span>
                        <span>
                          Gastos: <strong className="text-red-400">{importPreview.expenses.length} ítems ({formatCurrency(importPreview.totalExpenses, 'ARS')})</strong>
                        </span>
                      </div>

                      {importPreview.unmatchedCount > 0 && (
                        <label className="flex items-start gap-2.5 rounded-xl bg-white/[0.03] border border-white/10 p-3 text-xs text-neutral-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={includeUnmatched}
                            onChange={(e) => setIncludeUnmatched(e.target.checked)}
                            className="mt-0.5 rounded border-white/30 bg-black text-[#005cf8] focus:ring-[#005cf8]"
                          />
                          <span>
                            Incluir también los{' '}
                            <strong className="text-white">{importPreview.unmatchedCount} nombres</strong>{' '}
                            de la planilla que todavía no tienen DNI cargado en la web (se verán completos en Pagos).
                          </span>
                        </label>
                      )}
                    </div>
                  ) : null}

                  {importError && (
                    <div className="rounded-xl bg-red-500/10 border border-red-500/35 px-3.5 py-2.5 text-xs text-red-300">
                      {importError}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setImportModalOpen(false)}
                      disabled={applyingImport}
                      className="h-10 px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-neutral-200 transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleConfirmImport()}
                      disabled={applyingImport || analyzingTab || !importPreview || importPreview.rows.length === 0}
                      className="h-10 px-4 rounded-xl bg-[#005cf8] hover:bg-[#004ad1] text-xs font-semibold text-white transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
                    >
                      {applyingImport ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Importando...
                        </>
                      ) : (
                        <>Importar a {monthTab}</>
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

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
                    ? `Sincronizar solo la solapa "${monthTab}"`
                    : confirmAction.kind === 'enable_auto'
                    ? `Activar auto-sync bidireccional en "${monthTab}"`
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
                  ? `Se va a crear una nueva hoja de cálculo llamada "CUOTAS - REACTIVE" con la solapa "${monthTab}", replicando exactamente el diseño de tu plantilla (📲, CLIENTE, ESTADO, EFECTIVO, TRANSFERENCIA, OBSERVACIONES, MODALIDAD y GASTOS).`
                  : confirmAction.kind === 'sync_now'
                  ? `Se va a crear o actualizar únicamente la solapa "${monthTab}" dentro de "${config?.title}" con los ${Object.keys(ledger.entries).length} registros y ${ledger.expenses.length} gasto(s) actuales, conservando los colores y fórmulas de tu plantilla. Tus demás solapas productivas no se modifican.`
                  : confirmAction.kind === 'enable_auto'
                  ? `Cada cambio que hagas en la web o directamente en la solapa "${monthTab}" de Google Sheets se sincronizará automáticamente en ambos sentidos (Web ↔ Excel). Tus demás solapas no se modifican.`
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
