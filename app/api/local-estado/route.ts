// app/api/local-estado/route.ts
//
// GET /api/local-estado?local=andalgala — ¿el local marcó "hoy no abrimos"?
//
// Es pública a propósito: la lee el carrito del sitio para avisarle al cliente
// antes de que arme el pedido. Sólo devuelve un sí o un no, nada más.
// (/api/local-config es la interna: la usan caja y cocina, y pide PIN.)

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { esLocalId } from "@/data/locales";
import { etiquetaDelTurno } from "@/lib/turno";

// Nunca cachear: el dueño cierra y abre el local en cualquier momento.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("local");
  if (!esLocalId(id)) {
    return NextResponse.json({ error: "Local no válido." }, { status: 400 });
  }

  const config = await prisma.localConfig.findUnique({ where: { local: id } });
  const cerradoHoy = config?.fechaCierre === etiquetaDelTurno();

  return NextResponse.json(
    { cerradoHoy },
    { headers: { "Cache-Control": "no-store" } },
  );
}
