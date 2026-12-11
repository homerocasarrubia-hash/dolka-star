// app/api/club/staff/route.ts
//
// Lo que usan el mozo y la caja para manejar el club:
//
//   GET  /api/club/staff?q=...   — busca socios por nombre o por número.
//   POST /api/club/staff         — { accion: "abrir" | "sumar" | "canjear", ... }
//
// Pide la cookie de mozo o caja. La cocina no maneja puntos.

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rolDeLaCookie } from "@/lib/acceso";
import { esLocalId } from "@/data/locales";
import { claveDeTelefono, MONTO_MAXIMO, puntosPorCompra, telefonoLegible } from "@/lib/club";

export const dynamic = "force-dynamic";

type Socio = { id: number; nombre: string; telefono: string; puntos: number };

const verSocio = (s: Socio) => ({
  id: s.id,
  nombre: s.nombre,
  telefono: telefonoLegible(s.telefono),
  puntos: s.puntos,
});

async function autorizado(req: NextRequest): Promise<"mozo" | "caja" | null> {
  const rol = await rolDeLaCookie(req);
  return rol === "mozo" || rol === "caja" ? rol : null;
}

const error = (mensaje: string, status: number) => NextResponse.json({ error: mensaje }, { status });

export async function GET(req: NextRequest) {
  if (!(await autorizado(req))) return error("Necesitás entrar con tu PIN.", 401);

  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 2) return NextResponse.json([]);

  const digitos = q.replace(/\D/g, "");
  // Con 3 dígitos o más se busca por número; si no, por nombre.
  const where =
    digitos.length >= 3
      ? { telefono: { contains: digitos } }
      : { nombre: { contains: q, mode: "insensitive" as const } };

  try {
    const socios = await prisma.clubMiembro.findMany({ where, orderBy: { nombre: "asc" }, take: 8 });
    return NextResponse.json(socios.map(verSocio));
  } catch (e) {
    console.error("[club/staff] búsqueda:", e);
    return error("No se pudo buscar.", 500);
  }
}

export async function POST(req: NextRequest) {
  const rol = await autorizado(req);
  if (!rol) return error("Necesitás entrar con tu PIN.", 401);

  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return error("Datos incompletos.", 400);
  }

  try {
    if (b.accion === "abrir") {
      const nombre = typeof b.nombre === "string" ? b.nombre.trim().slice(0, 60) : "";
      if (nombre.length < 2) return error("Falta el nombre.", 400);
      const telefono = claveDeTelefono(b.telefono);
      if (!telefono) return error("El WhatsApp no es válido: poné el código de área.", 400);

      const existente = await prisma.clubMiembro.findUnique({ where: { telefono } });
      if (existente) return NextResponse.json({ socio: verSocio(existente), yaExistia: true });

      const socio = await prisma.clubMiembro.create({ data: { telefono, nombre } });
      return NextResponse.json({ socio: verSocio(socio), yaExistia: false });
    }

    // Sumar y canjear trabajan sobre un socio ya existente.
    const id = Number(b.id);
    if (!Number.isInteger(id)) return error("Elegí un socio.", 400);

    if (b.accion === "sumar") {
      const monto = Math.round(Number(b.monto));
      if (!Number.isFinite(monto) || monto <= 0) return error("Poné el total de la compra.", 400);
      if (monto > MONTO_MAXIMO) return error("Ese total parece demasiado alto. Revisalo.", 400);
      const puntos = puntosPorCompra(monto);
      if (puntos < 1) return error("Con ese monto no se llega a 1 punto.", 400);
      const local = esLocalId(b.local) ? b.local : null;

      // Saldo y movimiento en una sola escritura: o quedan los dos o ninguno.
      const socio = await prisma.clubMiembro.update({
        where: { id },
        data: {
          puntos: { increment: puntos },
          movimientos: { create: { tipo: "suma", puntos, monto, local, origen: rol } },
        },
      });
      return NextResponse.json({ socio: verSocio(socio), puntosSumados: puntos });
    }

    if (b.accion === "canjear") {
      const puntos = Math.round(Number(b.puntos));
      if (!Number.isFinite(puntos) || puntos < 1) return error("Poné cuántos puntos se canjean.", 400);
      const nota = typeof b.nota === "string" ? b.nota.trim().slice(0, 120) || null : null;
      const local = esLocalId(b.local) ? b.local : null;

      try {
        // El `gte` en el where evita que el saldo quede en negativo aunque dos
        // pantallas canjeen a la vez.
        const socio = await prisma.clubMiembro.update({
          where: { id, puntos: { gte: puntos } },
          data: {
            puntos: { decrement: puntos },
            movimientos: { create: { tipo: "canje", puntos: -puntos, local, origen: rol, nota } },
          },
        });
        return NextResponse.json({ socio: verSocio(socio), puntosCanjeados: puntos });
      } catch (e) {
        if ((e as { code?: string })?.code === "P2025") {
          return error("No le alcanzan los puntos (o el socio ya no existe).", 409);
        }
        throw e;
      }
    }

    return error("Acción no válida.", 400);
  } catch (e) {
    if ((e as { code?: string })?.code === "P2025") return error("No se encontró ese socio.", 404);
    console.error("[club/staff] error:", e);
    return error("No se pudo guardar. Probá de nuevo.", 500);
  }
}
