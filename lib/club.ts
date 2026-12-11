// Reglas del Dolka Club. Un solo lugar para que el sitio, el mozo y la caja
// calculen igual.

import { numeroDeWhatsapp, pareceCelular } from "./telefono";

/** Cuántos puntos se ganan por cada peso gastado: 8%. */
export const TASA_PUNTOS = 0.08;

/** Un pedido de más de esto es casi seguro un dedo de más al tipear. */
export const MONTO_MAXIMO = 5_000_000;

/**
 * Puntos que corresponden a una compra. Se redondea hacia abajo: nunca se
 * regalan puntos de más. $10.000 → 800 puntos.
 */
export function puntosPorCompra(monto: number): number {
  if (!Number.isFinite(monto) || monto <= 0) return 0;
  return Math.floor(monto * TASA_PUNTOS);
}

/**
 * La clave de un socio: su WhatsApp ya normalizado. Devuelve null si lo que
 * escribieron no parece un teléfono.
 */
export function claveDeTelefono(crudo: unknown): string | null {
  if (typeof crudo !== "string") return null;
  if (crudo.replace(/\D/g, "").length < 8) return null;
  if (!pareceCelular(crudo)) return null;
  return numeroDeWhatsapp(crudo);
}

/** El número como lo lee una persona: sin el 549 de adelante. */
export function telefonoLegible(clave: string): string {
  return clave.startsWith("549") ? clave.slice(3) : `+${clave}`;
}

/** Sólo el primer nombre: lo único que se muestra en la consulta pública. */
export function primerNombre(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? "";
}

export const formatearPuntos = (n: number) => n.toLocaleString("es-AR");
