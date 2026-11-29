/**
 * HU-02 · «Recordar sesión».
 *
 * Supabase escribe las cookies de sesión con 400 días de vida. Si la persona
 * desmarca «Recordar sesión» al ingresar, se guarda esta marca (una cookie de
 * navegador) y los tres clientes (proxy, servidor y navegador) quitan la
 * caducidad a las cookies de sesión: el navegador las borra al cerrarse.
 */
export const COOKIE_RECORDAR = "pedsar-recordar";

type OpcionesCookie = { maxAge?: number; expires?: Date };

/** ¿La persona pidió no recordar la sesión en este navegador? */
export const sinRecordar = (cookies: { name: string; value: string }[]) =>
  cookies.some((c) => c.name === COOKIE_RECORDAR && c.value === "0");

/**
 * Opciones con las que se escribe una cookie de sesión. Sin «recordar» se quitan
 * maxAge y expires; las que borran una cookie (maxAge 0) se dejan tal cual.
 */
export function opcionesSesion<T extends OpcionesCookie>(opciones: T, recordar: boolean): T {
  if (recordar || opciones.maxAge === 0) return opciones;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { maxAge, expires, ...resto } = opciones;
  return resto as T;
}
