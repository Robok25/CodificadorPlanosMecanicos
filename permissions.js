export const isAdmin = user => user?.role === 'admin' && user?.active === true;
export const canEdit = (user, record) => Boolean(user?.active && (isAdmin(user) || record?.owner === user.email));
export const priorities = ['Normal', 'Alta', 'Urgente'];
export const processes = ['A', 'B', 'C'];
export function validateRecord(data) {
  if (!data || !['pc', 'piece', 'drawing', 'description'].every(k => typeof data[k] === 'string' && data[k].trim() && data[k].length <= 500)) return 'Completa PC, código de pieza, plano y descripción.';
  if (!processes.includes(data.process)) return 'Selecciona un proceso válido.';
  if (!['revision', 'revisionDate', 'statusDate'].every(k => typeof data[k] === 'string' && data[k].length <= 80)) return 'Revisa los campos de revisión y fecha.';
  for (const k of ['revisionDate', 'statusDate']) if (data[k] && !/^\d{4}-\d{2}-\d{2}$/.test(data[k])) return 'Usa fechas con formato AAAA-MM-DD.';
  return null;
}
