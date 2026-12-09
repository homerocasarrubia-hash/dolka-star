// app/api/pedidos/route.ts
//
// GET  /api/pedidos?local=andalgala&desde=2026-09-27T09:00:00.000Z   — lista de pedidos (para /cocina y /caja)
// POST /api/pedidos                                                    — crear pedido + notificar a Pusher

import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@/lib/generated/prisma/client";
import { conReintento, prisma } from "@/lib/prisma";
import { avisar } from "@/lib/pusher";
import { rolDeLaCookie } from "@/lib/acceso";
import { AVISO_CERRADO, estaAbierto } from "@/lib/horario";
import { etiquetaDelTurno } from "@/lib/turno";
import { esMetodoValido } from "@/lib/pago";
import { esLocalId, LOCAL_POR_DEFECTO } from "@/data/locales";

/** Las tres formas de entrega que manejan el sitio y la app del mozo. */
const MODALIDADES = new Set(["local", "retirar", "llevar"]);

function malPedido(mensaje: string) {
  return NextResponse.json({ error: mensaje }, { status: 400 });
}

interface DatosPedido {
  local: string;
  cliente: string;
  telefono: string | null;
  modalidad: string;
  direccion: string | null;
  /** Se guarda tal cual en la columna Json: es la lista de platos del pedido. */
  items: Prisma.InputJsonValue;
  total: number;
  metodoPago: string;
}

/**
 * Revisa lo que manda el cliente ANTES de tocar la base.
 *
 * Sin esto, cualquier campo faltante o de tipo equivocado llegaba hasta Prisma y
 * salía como un 500 con el cuerpo vacío: el cliente veía "error" y no había
 * forma de saber qué le faltaba.
 */
function validar(body: unknown): { error: string } | { datos: DatosPedido } {
  if (typeof body !== "object" || body === null) {
    return { error: "El pedido tiene que ser un objeto." };
  }
  const b = body as Record<string, unknown>;

  if (!esLocalId(b.local)) {
    return { error: "El local del pedido no es válido." };
  }

  const cliente = typeof b.cliente === "string" ? b.cliente.trim() : "";
  if (!cliente) return { error: "Falta el nombre del cliente." };

  if (typeof b.modalidad !== "string" || !MODALIDADES.has(b.modalidad)) {
    return { error: "La modalidad de entrega no es válida." };
  }

  const direccion = typeof b.direccion === "string" ? b.direccion.trim() : "";
  if (b.modalidad === "llevar" && !direccion) {
    return { error: "Un pedido para llevar necesita dirección de entrega." };
  }

  if (!Array.isArray(b.items) || b.items.length === 0) {
    return { error: "El pedido no tiene ítems." };
  }

  // La columna es entera y los precios van en pesos enteros. El mozo puede
  // mandar un decimal al sumar el costo de envío, así que se redondea en vez de
  // rechazar un pedido que está bien.
  const total = Math.round(Number(b.total));
  if (!Number.isFinite(total) || total < 0) {
    return { error: "El total del pedido no es un número válido." };
  }

  const telefono = typeof b.telefono === "string" ? b.telefono.trim() : "";
  const comoVino = typeof b.metodoPago === "string" ? b.metodoPago.trim() : "";
  const metodoPago = esMetodoValido(comoVino) ? comoVino : "efectivo";

  return {
    datos: {
      local: b.local,
      cliente,
      telefono: telefono || null,
      modalidad: b.modalidad,
      direccion: direccion || null,
      items: b.items,
      total,
      metodoPago,
    },
  };
}

/**
 * Guarda el pedido con su número de comanda.
 *
 * El número arranca en 1 en cada turno y en cada local: el `id` de la base no
 * sirve para cantarlo porque es histórico, y la primera comanda de una noche
 * salía como "#51". Se calcula como el siguiente del turno.
 *
 * Dos pedidos que entran en el mismo instante pueden pedir el mismo número; la
 * base lo rechaza por el índice único y acá se vuelve a intentar. Es una
 * carrera corta y rara, con un par de vueltas alcanza.
 */
async function guardarConNumero(datos: DatosPedido) {
  const turno = etiquetaDelTurno();

  for (let intento = 0; intento < 5; intento++) {
    const ultimo = await prisma.pedido.findFirst({
      where: { local: datos.local, turno },
      orderBy: { numero: "desc" },
      select: { numero: true },
    });

    try {
      return await prisma.pedido.create({
        data: { ...datos, turno, numero: (ultimo?.numero ?? 0) + 1 },
      });
    } catch (error) {
      // P2002 = chocó con el índice único: otro pedido se quedó con ese número.
      const codigo = (error as { code?: string })?.code;
      if (codigo !== "P2002") throw error;
    }
  }

  // Cinco choques seguidos no deberían pasar nunca. Antes de perder el pedido,
  // se guarda sin número: aparece igual en las pantallas, con su id.
  console.error("[pedidos] no se pudo asignar número de comanda, se guarda sin él");
  return prisma.pedido.create({ data: { ...datos, turno } });
}

export async function GET(req: NextRequest) {
  // La lista lleva nombre, teléfono y dirección de cada cliente: es para las
  // pantallas internas, no para cualquiera que sepa la URL.
  if (!(await rolDeLaCookie(req))) {
    return NextResponse.json({ error: "Necesitás entrar con tu PIN." }, { status: 401 });
  }

  const pedidoLocal = req.nextUrl.searchParams.get("local");
  const local = esLocalId(pedidoLocal) ? pedidoLocal : LOCAL_POR_DEFECTO;
  const desde = req.nextUrl.searchParams.get("desde");

  // Una fecha inválida en `desde` armaba un `new Date("...")` con NaN y la
  // consulta se caía con 500. Si no se entiende, se devuelve todo el listado.
  const creadoDesde = desde ? new Date(desde) : null;
  const hayFecha = creadoDesde !== null && !Number.isNaN(creadoDesde.getTime());

  // Un pedido del sitio que entró de madrugada y que nadie llegó a atender no
  // puede desaparecer de la caja cuando cambia el turno: quedaba guardado en la
  // base sin que nadie lo viera nunca más. Con esto, los que siguen en
  // "pendiente" viajan igual, sean del turno que sean.
  const incluirPendientes = req.nextUrl.searchParams.get("incluirPendientes") === "1";

  const filtroFecha = !hayFecha
    ? {}
    : incluirPendientes
      ? { OR: [{ creadoEn: { gte: creadoDesde! } }, { estado: "pendiente" }] }
      : { creadoEn: { gte: creadoDesde! } };

  try {
    // Leer es idempotente: si la conexión estaba caída, se reintenta.
    const pedidos = await conReintento(() =>
      prisma.pedido.findMany({
        where: {
          local,
          ...filtroFecha,
        },
        orderBy: { creadoEn: "desc" },
        take: 100,
      }),
    );

    return NextResponse.json(pedidos);
  } catch (error) {
    console.error("[pedidos] no se pudo leer la lista:", error);
    return NextResponse.json({ error: "No se pudo leer los pedidos." }, { status: 500 });
  }
}

// Sin cookie a propósito: acá entran los pedidos del carrito del sitio, que
// los hace gente que no tiene por qué estar logueada en nada.
export async function POST(req: NextRequest) {
  // El horario se resuelve acá y no sólo en el navegador: el reloj del visitante
  // puede estar mal, o la página puede haber quedado abierta desde ayer. Los del
  // local entran igual —el mozo carga pedidos cuando haga falta—, esto es sólo
  // para los del sitio.
  // Leer el body una sola vez (req.json() consume el stream).
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return malPedido("El cuerpo del pedido no es JSON válido.");
  }

  const esInternoRaw = await rolDeLaCookie(req);

  if (!estaAbierto() && !esInternoRaw) {
    return NextResponse.json({ error: AVISO_CERRADO }, { status: 409 });
  }

  // Verificar si el local está marcado como cerrado para hoy.
  // Los pedidos del sitio se bloquean; mozo y caja pasan igual. El carrito del
  // sitio se identifica con `origen: "sitio"`: así un navegador que tiene la
  // sesión de caja o mozo abierta (el celular del local, por ejemplo) también
  // ve el cierre cuando pide desde el sitio, en vez de saltearlo por la cookie.
  const vieneDelSitio =
    typeof body === "object" && body !== null &&
    (body as Record<string, unknown>).origen === "sitio";

  if (!esInternoRaw || vieneDelSitio) {
    const localId = typeof body === "object" && body !== null
      ? (body as Record<string, unknown>).local
      : null;
    if (typeof localId === "string") {
      const config = await prisma.localConfig.findUnique({ where: { local: localId } });
      if (config?.fechaCierre === etiquetaDelTurno()) {
        return NextResponse.json(
          { error: "El local está cerrado hoy. ¡Volvé mañana!" },
          { status: 409 },
        );
      }
    }
  }

  const revisado = validar(body);
  if ("error" in revisado) return malPedido(revisado.error);

  let pedido;
  try {
    // Sin reintento por caída de conexión a propósito: si la primera llegó a
    // guardarse y lo que se perdió fue la respuesta, repetirla dejaría el pedido
    // cargado dos veces y la cocina haría el doble. Mejor que el cliente vea el
    // error y decida.
    pedido = await guardarConNumero(revisado.datos);
  } catch (error) {
    console.error("[pedidos] no se pudo guardar:", error);
    return NextResponse.json({ error: "No se pudo guardar el pedido." }, { status: 500 });
  }

  // El aviso a la cocina NO puede voltear el pedido: para acá ya está guardado.
  // Si esto fallara con un 500, el cliente volvería a mandarlo y quedaría el
  // pedido duplicado en la base. `avisar` nunca tira por eso mismo.
  await avisar(pedido.local, "nuevo-pedido", pedido);

  return NextResponse.json(pedido, { status: 201 });
}
