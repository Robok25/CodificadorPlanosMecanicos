import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const allowed = new Set(['https://robok25.github.io', 'http://localhost:5173', 'http://127.0.0.1:5173']);
Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin') ?? '';
  const headers = {
    'Access-Control-Allow-Origin': allowed.has(origin) ? origin : 'https://robok25.github.io',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin', 'Content-Type': 'application/json',
  };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  if (origin && !allowed.has(origin)) return reply(403, { error: 'Origen no permitido' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return reply(405, { error: 'Método no permitido' });
  try {
    const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return reply(401, { error: 'Inicia sesión' });
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: identity, error: authError } = await client.auth.getUser(token);
    if (authError || !identity.user) return reply(401, { error: 'Sesión inválida' });
    const { data: actor, error: roleError } = await client.from('profiles').select('role,approved').eq('id', identity.user.id).single();
    if (roleError || !actor?.approved || actor.role !== 'admin') return reply(403, { error: 'Sin permiso' });
    const body = await req.json();
    if (body.action === 'create') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const name = String(body.name ?? '').trim();
      const password = String(body.password ?? '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || name.length > 150 ||
          password.length < 12 || new TextEncoder().encode(password).length > 72 ||
          !['admin','engineer','consultant'].includes(body.role) || typeof body.approved !== 'boolean') {
        return reply(400, { error: 'Revisa nombre, correo, rol y contraseña de 12 a 72 bytes' });
      }
      const { data, error } = await client.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { full_name: name },
      });
      if (error || !data.user) return reply(400, { error: error?.message ?? 'No se pudo crear la cuenta' });
      const { error: profileError } = await client.from('profiles')
        .update({ name, role: body.role, approved: body.approved }).eq('id', data.user.id);
      if (profileError) {
        await client.auth.admin.deleteUser(data.user.id);
        return reply(500, { error: 'No se pudo configurar la cuenta' });
      }
      return reply(200, { id: data.user.id });
    }
    if (body.action === 'delete') {
      const id = String(body.id ?? '').toLowerCase();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
        return reply(400, { error: 'Usuario inválido' });
      if (id === identity.user.id) {
        const { count, error: countError } = await client.from('profiles')
          .select('id', { count: 'exact', head: true }).eq('role', 'admin').eq('approved', true).neq('id', id);
        if (countError || !count) return reply(400, { error: 'Debe existir otro administrador aprobado' });
      }
      const { error } = await client.auth.admin.deleteUser(id);
      if (error) return reply(400, { error: 'No se pudo eliminar la cuenta. Comprueba que quede otro administrador.' });
      return reply(200, { ok: true });
    }
    return reply(400, { error: 'Acción inválida' });
  } catch {
    return reply(500, { error: 'No se pudo completar la operación' });
  }
});
