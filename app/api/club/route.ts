// app/api/club/route.ts
//
// POST /api/club                 — alta de un socio nuevo (pública).
// GET  /api/club?telefono=...    — consulta de puntos (pública).
//
// Públicas a propósito: las usa la gente desde la pestaña Dolka Club. La
// consulta devuelve sólo el primer nombre y el saldo, nada más.
// (/api/club/staff es la interna del mozo y la caja.)

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { claveDeTelefono, primerNombre } from "@/lib/club";

export const dynamic = "force-dynamic";

const ERROR_TELEFONO = "Ingresá un número de WhatsApp válido, con el código de área.";

/** Aviso al dueño por WhatsApp. Es un extra: si falla, el alta ya está hecha. */
async function avisarAlta(nombre: string, telefono: string) {
  const phone = process.env.CALLMEBOT_PHONE;
  const apikey = process.env.CALLMEBOT_APIKEY;
  if (!phone || !apikey) return;
  try {
    const mensaje = `Nuevo socio en Dolka Club: ${nombre} - ${telefono}`;
    await fetch(
      `https://api.callmebot.com/whatsapp.php?phone=${phone}&text=${encodeURIComponent(mensaje)}&apikey=${apikey}`,
    );
  } catch (error) {
    console.error("[club] no se pudo avisar el alta:", error);
  }
}

export async function POST(req: NextRequest) {
  let body: { nombre?: unknown; contacto?: unknown; whatsapp?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
  }

  const nombre = typeof body.nombre === "string" ? body.nombre.trim().slice(0, 60) : "";
  if (nombre.length < 2) {
    return NextResponse.json({ error: "Escribí tu nombre." }, { status: 400 });
  }

  const telefono = claveDeTelefono(body.whatsapp ?? body.contacto);
  if (!telefono) return NextResponse.json({ error: ERROR_TELEFONO }, { status: 400 });

  try {
    const existente = await prisma.clubMiembro.findUnique({ where: { telefono } });
    if (existente) {
      // No se pisa el nombre ni se resetean los puntos: quien se registra dos
      // veces simplemente ya estaba adentro.
      return NextResponse.json({
        ok: true,
        yaEstabas: true,
        nombre: primerNombre(existente.nombre),
        puntos: existente.puntos,
      });
    }

    const nuevo = await prisma.clubMiembro.create({ data: { telefono, nombre } });
    await avisarAlta(nombre, telefono);
    return NextResponse.json({ ok: true, yaEstabas: false, nombre: primerNombre(nuevo.nombre), puntos: 0 });
  } catch (error) {
    // Dos altas simultáneas del mismo número: la segunda choca con el índice único.
    if ((error as { code?: string })?.code === "P2002") {
      return NextResponse.json({ ok: true, yaEstabas: true, nombre: primerNombre(nombre), puntos: 0 });
    }
    console.error("[club] no se pudo registrar:", error);
    return NextResponse.json({ error: "No se pudo registrar. Probá de nuevo." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const telefono = claveDeTelefono(req.nextUrl.searchParams.get("telefono"));
  if (!telefono) return NextResponse.json({ error: ERROR_TELEFONO }, { status: 400 });

  try {
    const socio = await prisma.clubMiembro.findUnique({ where: { telefono } });
    if (!socio) {
      return NextResponse.json(
        { error: "Ese número no está en el club. ¡Sumate desde la pestaña Unirme!" },
        { status: 404 },
      );
    }
    return NextResponse.json(
      { nombre: primerNombre(socio.nombre), puntos: socio.puntos },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[club] no se pudo consultar:", error);
    return NextResponse.json({ error: "No se pudo consultar. Probá de nuevo." }, { status: 500 });
  }
}
