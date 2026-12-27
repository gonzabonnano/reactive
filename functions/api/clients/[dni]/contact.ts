import {
  Env,
  PagesFunction,
  cleanDni,
  ensureSchema,
  jsonResponse,
} from '../../../utils/cf';

interface ContactRow {
  dni: string;
  email: string;
  phone: string;
  emergency_contact: string;
  notes: string;
}

export const onRequestGet: PagesFunction<Env, 'dni'> = async ({ params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    const row = await env.DB.prepare('SELECT * FROM client_contacts WHERE dni = ?')
      .bind(dni)
      .first<ContactRow>();

    if (!row) return jsonResponse({ contact: null });
    return jsonResponse({
      contact: {
        dni: row.dni,
        email: row.email,
        phone: row.phone,
        emergencyContact: row.emergency_contact,
        notes: row.notes,
      },
    });
  } catch (err) {
    console.error('Get contact failed:', err);
    return jsonResponse({ error: 'Error al consultar contacto en D1.' }, 500);
  }
};

export const onRequestPut: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    const body = (await request.json()) as Record<string, unknown>;
    const now = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO client_contacts (dni, email, phone, emergency_contact, notes, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(dni) DO UPDATE SET
         email = excluded.email,
         phone = excluded.phone,
         emergency_contact = excluded.emergency_contact,
         notes = excluded.notes,
         updated_at = excluded.updated_at`,
    )
      .bind(
        dni,
        String(body.email || '').trim().slice(0, 160),
        String(body.phone || '').trim().slice(0, 40),
        String(body.emergencyContact || '').trim().slice(0, 120),
        String(body.notes || '').trim().slice(0, 500),
        now,
      )
      .run();

    return jsonResponse({ ok: true, dni });
  } catch (err) {
    console.error('Save contact failed:', err);
    return jsonResponse({ error: 'Error al guardar contacto en D1.' }, 500);
  }
};
