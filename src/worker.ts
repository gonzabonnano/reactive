import type { Env, EventContext, PagesFunction } from '../functions/utils/cf';
import { jsonResponse } from '../functions/utils/cf';
import {
  onRequestDelete as avatarDelete,
  onRequestGet as avatarGet,
  onRequestPost as avatarPost,
  onRequestPut as avatarPut,
} from '../functions/api/avatars/[dni]';
import {
  onRequestGet as checkinGet,
  onRequestPost as checkinPost,
} from '../functions/api/checkin';
import {
  onRequestDelete as clientDelete,
  onRequestGet as clientGet,
  onRequestPut as clientPut,
} from '../functions/api/clients/[dni]';
import {
  onRequestDelete as clientAttendanceDelete,
  onRequestGet as clientAttendanceGet,
  onRequestPost as clientAttendancePost,
  onRequestPut as clientAttendancePut,
} from '../functions/api/clients/[dni]/attendance';
import {
  onRequestGet as contactGet,
  onRequestPut as contactPut,
} from '../functions/api/clients/[dni]/contact';
import {
  onRequestDelete as clientPaymentsDelete,
  onRequestGet as clientPaymentsGet,
  onRequestPost as clientPaymentsPost,
  onRequestPut as clientPaymentsPut,
} from '../functions/api/clients/[dni]/payments';
import {
  onRequestDelete as clientPlansDelete,
  onRequestGet as clientPlansGet,
  onRequestPost as clientPlansPost,
  onRequestPut as clientPlansPut,
} from '../functions/api/clients/[dni]/plans';
import {
  onRequestPost as clientRoutinesPost,
  onRequestPut as clientRoutinesPut,
} from '../functions/api/clients/[dni]/routines';
import {
  onRequestDelete as clientWeightLogsDelete,
  onRequestPost as clientWeightLogsPost,
  onRequestPut as clientWeightLogsPut,
} from '../functions/api/clients/[dni]/weight-logs';
import {
  onRequestGet as clientsGet,
  onRequestPost as clientsPost,
} from '../functions/api/clients/index';
import { onRequestGet as healthGet } from '../functions/api/health';
import {
  onRequestGet as ledgerGet,
  onRequestPost as ledgerPost,
  onRequestPut as ledgerPut,
} from '../functions/api/ledger/[monthKey]';
import {
  onRequestDelete as pagosDelete,
  onRequestGet as pagosGet,
  onRequestPost as pagosPost,
  onRequestPut as pagosPut,
} from '../functions/api/pagos/index';
import {
  onRequestGet as paymentsGet,
  onRequestPost as paymentsPost,
} from '../functions/api/payments/index';
import { onRequestPost as seedPost } from '../functions/api/seed';

interface AssetsFetcher {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException?(): void;
}

export interface WorkerEnv extends Env {
  ASSETS?: AssetsFetcher;
}

function makeContext<TParams extends string = string>(
  request: Request,
  env: WorkerEnv,
  ctx: ExecutionContextLike,
  params: Record<TParams, string | string[]>,
): EventContext<Env, TParams> {
  return {
    request,
    env,
    params,
    data: {},
    next: (input?: Request | string, init?: RequestInit) => {
      if (!env.ASSETS) {
        return Promise.resolve(new Response('Static assets binding (ASSETS) not configured.', { status: 404 }));
      }
      return env.ASSETS.fetch(input ?? request, init);
    },
    waitUntil: (promise: Promise<unknown>) => ctx.waitUntil(promise),
  };
}

function dispatchMethod<TParams extends string = string>(
  request: Request,
  env: WorkerEnv,
  ctx: ExecutionContextLike,
  params: Record<TParams, string | string[]>,
  handlers: Partial<Record<string, PagesFunction<Env, TParams>>>,
): Response | Promise<Response> {
  const method = request.method.toUpperCase();
  const handler = handlers[method];
  if (!handler) {
    return jsonResponse({ error: `Método ${method} no permitido.` }, 405);
  }
  return handler(makeContext(request, env, ctx, params));
}

async function handleApiRequest(
  request: Request,
  env: WorkerEnv,
  ctx: ExecutionContextLike,
  pathname: string,
): Promise<Response> {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

  if (path === '/api/health') {
    return dispatchMethod(request, env, ctx, {}, { GET: healthGet });
  }

  if (path === '/api/seed') {
    return dispatchMethod(request, env, ctx, {}, { POST: seedPost });
  }

  if (path === '/api/checkin') {
    return dispatchMethod(request, env, ctx, {}, { GET: checkinGet, POST: checkinPost });
  }

  if (path === '/api/pagos') {
    return dispatchMethod(
      request,
      env,
      ctx,
      {},
      { GET: pagosGet, POST: pagosPost, PUT: pagosPut, DELETE: pagosDelete },
    );
  }

  if (path === '/api/payments') {
    return dispatchMethod(request, env, ctx, {}, { GET: paymentsGet, POST: paymentsPost });
  }

  if (path === '/api/clients') {
    return dispatchMethod(request, env, ctx, {}, { GET: clientsGet, POST: clientsPost });
  }

  const ledgerMatch = path.match(/^\/api\/ledger\/([^/]+)$/);
  if (ledgerMatch) {
    return dispatchMethod(
      request,
      env,
      ctx,
      { monthKey: ledgerMatch[1] },
      { GET: ledgerGet, PUT: ledgerPut, POST: ledgerPost },
    );
  }

  const avatarMatch = path.match(/^\/api\/avatars\/([^/]+)$/);
  if (avatarMatch) {
    return dispatchMethod(
      request,
      env,
      ctx,
      { dni: avatarMatch[1] },
      { GET: avatarGet, PUT: avatarPut, POST: avatarPost, DELETE: avatarDelete },
    );
  }

  const contactMatch = path.match(/^\/api\/clients\/([^/]+)\/contact$/);
  if (contactMatch) {
    return dispatchMethod(
      request,
      env,
      ctx,
      { dni: contactMatch[1] },
      { GET: contactGet, PUT: contactPut },
    );
  }

  const clientPaymentsMatch = path.match(/^\/api\/clients\/([^/]+)\/payments$/);
  if (clientPaymentsMatch) {
    return dispatchMethod(
      request,
      env,
      ctx,
      { dni: clientPaymentsMatch[1] },
      {
        GET: clientPaymentsGet,
        PUT: clientPaymentsPut,
        POST: clientPaymentsPost,
        DELETE: clientPaymentsDelete,
      },
    );
  }

  const clientPlansMatch = path.match(/^\/api\/clients\/([^/]+)\/plans$/);
  if (clientPlansMatch) {
    return dispatchMethod(
      request,
      env,
      ctx,
      { dni: clientPlansMatch[1] },
      {
        GET: clientPlansGet,
        PUT: clientPlansPut,
        POST: clientPlansPost,
        DELETE: clientPlansDelete,
      },
    );
  }

  const routinesMatch = path.match(/^\/api\/clients\/([^/]+)\/routines$/);
  if (routinesMatch) {
    return dispatchMethod(
      request,
      env,
      ctx,
      { dni: routinesMatch[1] },
      { PUT: clientRoutinesPut, POST: clientRoutinesPost },
    );
  }

  const attendanceMatch = path.match(/^\/api\/clients\/([^/]+)\/attendance$/);
  if (attendanceMatch) {
    return dispatchMethod(
      request,
      env,
      ctx,
      { dni: attendanceMatch[1] },
      {
        GET: clientAttendanceGet,
        PUT: clientAttendancePut,
        POST: clientAttendancePost,
        DELETE: clientAttendanceDelete,
      },
    );
  }

  const weightLogsMatch = path.match(/^\/api\/clients\/([^/]+)\/weight-logs$/);
  if (weightLogsMatch) {
    return dispatchMethod(
      request,
      env,
      ctx,
      { dni: weightLogsMatch[1] },
      {
        PUT: clientWeightLogsPut,
        POST: clientWeightLogsPost,
        DELETE: clientWeightLogsDelete,
      },
    );
  }

  const clientMatch = path.match(/^\/api\/clients\/([^/]+)$/);
  if (clientMatch) {
    return dispatchMethod(
      request,
      env,
      ctx,
      { dni: clientMatch[1] },
      { GET: clientGet, PUT: clientPut, DELETE: clientDelete },
    );
  }

  return jsonResponse({ error: 'Ruta de API no encontrada.' }, 404);
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContextLike): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env, ctx, url.pathname);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Static assets binding (ASSETS) not configured.', { status: 404 });
  },
};
