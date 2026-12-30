import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SHEETS_SCOPES = ['https://www.googleapis.com/auth/spreadsheets'] as const;
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

function createGoogleSheetsProvider(loginHint?: string): GoogleAuthProvider {
  const prov = new GoogleAuthProvider();
  for (const scope of SHEETS_SCOPES) {
    prov.addScope(scope);
  }
  if (loginHint) {
    prov.setCustomParameters({ login_hint: loginHint });
  } else {
    prov.setCustomParameters({ prompt: 'select_account' });
  }
  return prov;
}

let isSigningIn = false;
// In-memory cache only — never store OAuth access tokens in localStorage or sessionStorage.
let cachedAccessToken: string | null = null;

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export type GoogleAuthErrorKind =
  | 'iframe_popup_blocked'
  | 'popup_blocked'
  | 'popup_closed'
  | 'unauthorized_domain'
  | 'other';

export class GoogleSheetsAuthError extends Error {
  kind: GoogleAuthErrorKind;
  code?: string;

  constructor(kind: GoogleAuthErrorKind, message: string, code?: string) {
    super(message);
    this.name = 'GoogleSheetsAuthError';
    this.kind = kind;
    this.code = code;
  }
}

function classifyFirebaseAuthError(error: unknown): GoogleSheetsAuthError {
  if (error instanceof GoogleSheetsAuthError) return error;
  const errObj = error as { code?: string; message?: string } | null;
  const code = errObj?.code || '';
  const msg = errObj?.message || '';
  const inIframe = isEmbeddedIframe();

  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    (/popup/i.test(code) && /block|support/i.test(code))
  ) {
    if (inIframe) {
      return new GoogleSheetsAuthError(
        'iframe_popup_blocked',
        'El navegador bloqueó la ventana emergente dentro de la vista previa. Abrí Pagos en una pestaña nueva o habilitá las ventanas emergentes para este sitio.',
        code,
      );
    }
    return new GoogleSheetsAuthError(
      'popup_blocked',
      'El navegador bloqueó la ventana emergente. Tocá "Conectar sin ventana emergente" para continuar por redirección.',
      code,
    );
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new GoogleSheetsAuthError(
      'popup_closed',
      'Se cerró la ventana de Google antes de completar el acceso. Intentá nuevamente.',
      code,
    );
  }

  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'este dominio';
    return new GoogleSheetsAuthError(
      'unauthorized_domain',
      `El dominio "${host}" todavía no está autorizado en Firebase Auth para iniciar sesión con Google.`,
      code,
    );
  }

  if (code === 'auth/operation-not-allowed') {
    return new GoogleSheetsAuthError(
      'other',
      'El proveedor de Google no está habilitado en Firebase Authentication para este proyecto.',
      code,
    );
  }

  if (code === 'auth/network-request-failed') {
    return new GoogleSheetsAuthError(
      'other',
      'Error de conexión al contactar con Google. Verificá tu internet e intentá de nuevo.',
      code,
    );
  }

  return new GoogleSheetsAuthError(
    'other',
    code
      ? `No se pudo iniciar sesión con Google (${code}).`
      : msg || 'No se pudo iniciar sesión con Google.',
    code || undefined,
  );
}

export const initGoogleSheetsAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onSignedOut?: () => void,
  onRedirectError?: (error: GoogleSheetsAuthError) => void,
  onSessionNeedsToken?: (user: User) => void,
) => {
  let disposed = false;
  let redirectChecked = false;
  let unsubscribeAuth: (() => void) | null = null;

  void (async () => {
    try {
      const redirectResult = await getRedirectResult(auth);
      if (disposed) return;
      if (redirectResult) {
        const credential = GoogleAuthProvider.credentialFromResult(redirectResult);
        if (credential?.accessToken) {
          cachedAccessToken = credential.accessToken;
          redirectChecked = true;
          onAuthSuccess?.(redirectResult.user, cachedAccessToken);
        }
      }
    } catch (error) {
      if (!disposed) {
        onRedirectError?.(classifyFirebaseAuthError(error));
      }
    } finally {
      redirectChecked = true;
    }

    if (disposed) return;

    unsubscribeAuth = onAuthStateChanged(auth, (user: User | null) => {
      if (!redirectChecked) return;
      if (user) {
        if (cachedAccessToken) {
          onAuthSuccess?.(user, cachedAccessToken);
        } else if (!isSigningIn) {
          cachedAccessToken = null;
          if (onSessionNeedsToken) {
            onSessionNeedsToken(user);
          } else {
            onSignedOut?.();
          }
        }
      } else {
        cachedAccessToken = null;
        onSignedOut?.();
      }
    });
  })();

  return () => {
    disposed = true;
    unsubscribeAuth?.();
  };
};

export type SignInResult =
  | { status: 'signed_in'; user: User; accessToken: string }
  | { status: 'redirecting' };

export const signInWithGoogleForSheets = async (
  loginHint?: string,
): Promise<SignInResult> => {
  const activeProvider = createGoogleSheetsProvider(loginHint || auth.currentUser?.email || undefined);
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, activeProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new GoogleSheetsAuthError(
        'other',
        'No se recibió el permiso de acceso a Google Sheets.',
      );
    }
    cachedAccessToken = credential.accessToken;
    return { status: 'signed_in', user: result.user, accessToken: cachedAccessToken };
  } catch (error) {
    const classified = classifyFirebaseAuthError(error);
    if (classified.kind === 'popup_blocked' && !isEmbeddedIframe()) {
      await signInWithRedirect(auth, activeProvider);
      return { status: 'redirecting' };
    }
    throw classified;
  } finally {
    isSigningIn = false;
  }
};

export const signInWithGoogleRedirect = async (loginHint?: string): Promise<void> => {
  if (isEmbeddedIframe()) {
    throw new GoogleSheetsAuthError(
      'iframe_popup_blocked',
      'Por seguridad de Google, la redirección requiere abrir Pagos en una pestaña nueva.',
    );
  }
  const activeProvider = createGoogleSheetsProvider(loginHint || auth.currentUser?.email || undefined);
  await signInWithRedirect(auth, activeProvider);
};

export const getGoogleSheetsAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const clearGoogleSheetsToken = () => {
  cachedAccessToken = null;
};

export const signOutGoogleSheets = async () => {
  cachedAccessToken = null;
  await auth.signOut();
};
