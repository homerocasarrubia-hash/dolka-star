'use client'

import { useCallback, useEffect, useState } from 'react'
import { activarSonido, prepararSonido, sonar } from '@/lib/alerta'
import BarraDePantalla from '@/components/BarraDePantalla'
import ClubPanel from '@/components/ClubPanel'
import { usePedidosEnVivo } from '@/lib/usePedidosEnVivo'
import { inicioDelTurno } from '@/lib/turno'
import { numeroDeWhatsapp, pareceCelular } from '@/lib/telefono'
import { aliasDePedido } from '@/data/locales'
import type { Contacto } from '@/app/api/admin/numeros/route'
import {
  armarMixto,
  describirPago,
  leerMixto,
  llevaTransferencia,
  repartoDelPago,
} from '@/lib/pago'
import { menu as categorias } from '@/data/menu'
import type { MenuItem } from '@/data/menu'

interface ItemPedido {
  nombre: string
  variante?: string
  cantidad: number
  precio: number
  aclaracion?: string
}

interface Pedido {
  id: number
  cliente: string
  telefono?: string
  modalidad: string
  direccion?: string
  items: ItemPedido[]
  total: number
  metodoPago: string
  estado: string
  creadoEn: string
  local: string
  numero?: number | null
}

const METODO_LABEL: Record<string, { texto: string; icono: string; clase: string }> = {
  efectivo:      { texto: 'Efectivo',      icono: '💵', clase: 'bg-emerald-700 text-white' },
  transferencia: { texto: 'Transferencia', icono: '📲', clase: 'bg-blue-700 text-white' },
  tarjeta:       { texto: 'Tarjeta',       icono: '💳', clase: 'bg-violet-700 text-white' },
  arreglo:       { texto: 'Arreglo',       icono: '🤝', clase: 'bg-amber-600 text-black' },
}

/** El pedido salió sin que entrara plata: no va al arqueo. */
const ARREGLO = 'arreglo'

/** Cómo se pinta la forma de pago en la tarjeta. */
function insigniaDePago(metodoPago: string): { texto: string; icono: string; clase: string } {
  if (leerMixto(metodoPago)) {
    return { texto: describirPago(metodoPago), icono: '🔀', clase: 'bg-sky-700 text-white' }
  }
  return (
    METODO_LABEL[metodoPago] ?? {
      texto: metodoPago,
      icono: '?',
      clase: 'bg-zinc-700 text-white',
    }
  )
}

const MODALIDAD_LABEL: Record<string, string> = {
  local:   'En el local',
  retirar: 'Retiro en el local',
  llevar:  'A domicilio',
}

const ESTADO_LABEL: Record<string, string> = {
  pendiente:      'PENDIENTE',
  en_espera:      'EN COCINA',
  en_preparacion: 'EN PREPARACIÓN',
  listo:          'LISTO ✅',
  cobrado:        'COBRADO ✓',
  entregado:      'ENTREGADO',
  eliminado:      'ELIMINADO',
}

const ESTADO_COLOR: Record<string, string> = {
  pendiente:      'bg-red-700 text-white',
  en_espera:      'bg-zinc-600 text-zinc-200',
  en_preparacion: 'bg-amber-400 text-black',
  listo:          'bg-green-600 text-white',
  cobrado:        'bg-teal-600 text-white',
  entregado:      'bg-zinc-600 text-white',
  eliminado:      'bg-zinc-800 text-zinc-400',
}

/**
 * La hora a la que entró el pedido, en 24 horas.
 *
 * En 24 horas y no en "11:49 p. m." porque en una caja que trabaja de noche
 * "23:49" se lee de un vistazo y no se confunde con la mañana. Cuando el pedido
 * es de otro día se antepone la fecha, que si no un pedido que quedó colgado de
 * anoche parece de recién.
 */

/**
 * Lo que se canta en el local. Arranca en 1 cada turno.
 *
 * Los pedidos anteriores a esta función no tienen número guardado: para esos
 * se muestra el id, que es lo que se venía usando.
 */
function numeroDeComanda(pedido: { numero?: number | null; id: number }): string {
  return `#${pedido.numero ?? pedido.id}`
}

function horaDelPedido(creadoEn: string, conFecha = false): string {
  const cuando = new Date(creadoEn)
  const hora = cuando.toLocaleTimeString('es-AR', {
    hour: '2-digit', minute: '2-digit', hour12: false,
  })
  if (!conFecha) return hora
  const fecha = cuando.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })
  return `${fecha} · ${hora}`
}

function formatearPrecio(n: number) {
  return '$' + n.toLocaleString('es-AR')
}

// ─────────────────────────────────────────
// Armar mensaje de WhatsApp para el cliente
// ─────────────────────────────────────────

function armarMensajeCliente(pedido: Pedido, costoEnvio: number, descuento: number): string {
  const items = (pedido.items as unknown as ItemPedido[])
    .map((it) => {
      let linea = `${it.cantidad}× ${it.nombre}`
      if (it.variante) linea += ` (${it.variante})`
      linea += ` — ${formatearPrecio(it.precio * it.cantidad)}`
      if (it.aclaracion) linea += `\n  ↳ ${it.aclaracion}`
      return linea
    })
    .join('\n')

  const modalidad = MODALIDAD_LABEL[pedido.modalidad] ?? pedido.modalidad
  const entrega = pedido.modalidad === 'llevar' && pedido.direccion
    ? `\nDirección: ${pedido.direccion}`
    : ''

  const lineaEnvio = pedido.modalidad === 'llevar' && costoEnvio > 0
    ? `\n🛵 Costo de envío: ${formatearPrecio(costoEnvio)}`
    : ''

  const lineaDescuento = descuento > 0
    ? `\n🎁 Descuento: -${formatearPrecio(descuento)}`
    : ''

  const totalFinal = montoCobrado(pedido, { envio: costoEnvio, descuento })

  let pago = `Pago: ${describirPago(pedido.metodoPago)}`
  // El alias también va cuando la transferencia es sólo una parte del pago.
  if (llevaTransferencia(pedido.metodoPago)) {
    pago += `\nAlias: *${aliasDePedido(pedido.local)}*`
  }

  return (
    `Hola ${pedido.cliente}! Tu pedido en Dolka Star ya está en marcha.\n` +
    items +
    `\n${modalidad}${entrega}${lineaEnvio}${lineaDescuento}\n` +
    `TOTAL: ${formatearPrecio(totalFinal)}\n` +
    `${pago}\n` +
    `Gracias por elegirnos!`
  )
}

function linkWhatsApp(telefono: string, mensaje: string): string {
  return `https://wa.me/${numeroDeWhatsapp(telefono)}?text=${encodeURIComponent(mensaje)}`
}

// ─────────────────────────────────────────
// Exportar CSV al cerrar la caja
// ─────────────────────────────────────────

/** Lo que se le cobró de más o de menos a un pedido, tal como lo cargó caja. */
interface Ajuste {
  envio: number
  descuento: number
}

const SIN_AJUSTE: Ajuste = { envio: 0, descuento: 0 }

/** Lo que entró por ese pedido: el total de los platos, más envío, menos descuento. */
function montoCobrado(pedido: Pedido, ajuste: Ajuste = SIN_AJUSTE): number {
  return Math.max(0, pedido.total + ajuste.envio - ajuste.descuento)
}

function exportarCSV(
  pedidos: Pedido[],
  local: string,
  sesionInicio: string,
  ajustes: Record<number, Ajuste>,
) {
  const SEP = ';'
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`
  const COLUMNAS = 12
  const row = (...celdas: string[]) =>
    [...celdas, ...Array(Math.max(0, COLUMNAS - celdas.length)).fill('')].map(q).join(SEP)
  const vacia = () => row()

  const ajusteDe = (p: Pedido) => ajustes[p.id] ?? SIN_AJUSTE

  // El envío y el descuento los carga caja y van en el mensaje al cliente, así
  // que son plata que entra o que se resigna. Antes el cierre sumaba sólo
  // `p.total` y el arqueo nunca cerraba con lo que había en la caja.
  const cobrados = pedidos.filter(p => p.estado === 'cobrado' || p.estado === 'entregado')
  // Un pago mixto aporta a dos medios a la vez, así que no alcanza con filtrar
  // por `metodoPago`: hay que repartir el monto de cada pedido.
  const porMetodo = (metodo: 'efectivo' | 'transferencia' | 'tarjeta') =>
    cobrados.reduce(
      (s, p) => s + repartoDelPago(p.metodoPago, montoCobrado(p, ajusteDe(p)))[metodo],
      0,
    )
  const totalEfectivo      = porMetodo('efectivo')
  const totalTransferencia = porMetodo('transferencia')
  const totalTarjeta       = porMetodo('tarjeta')
  const granTotal = totalEfectivo + totalTransferencia + totalTarjeta
  // Los arreglos se informan, pero afuera del total: no es plata que esté en
  // la caja, y sumarla haría que el arqueo nunca cierre.
  const totalArreglos = cobrados
    .filter(p => p.metodoPago === ARREGLO)
    .reduce((s, p) => s + montoCobrado(p, ajusteDe(p)), 0)

  const fechaInicio = new Date(sesionInicio)
  const dd   = String(fechaInicio.getDate()).padStart(2, '0')
  const mm   = String(fechaInicio.getMonth() + 1).padStart(2, '0')
  const yyyy = fechaInicio.getFullYear()
  const fechaLabel = `${dd}/${mm}/${yyyy}`
  const localLabel = local === 'andalgala' ? 'Andalgalá' : 'Belén'

  const lineas: string[] = [
    row('DOLKA STAR'),
    row(`Cierre de Caja — ${localLabel}`),
    row(fechaLabel),
    vacia(),
    row('Comanda', 'Hora', 'Cliente', 'Modalidad', 'Dirección', 'Productos', 'Subtotal', 'Envío', 'Descuento', 'Total cobrado', 'Método de pago', 'Estado'),
  ]

  for (const p of pedidos) {
    const ajuste = ajusteDe(p)
    const hora = horaDelPedido(p.creadoEn)
    const productos = (p.items as unknown as ItemPedido[])
      .map(i => {
        let s = `${i.cantidad}× ${i.nombre}`
        if (i.variante) s += ` ${i.variante}`
        if (i.aclaracion) s += ` (${i.aclaracion})`
        return s
      })
      .join(' / ')
    lineas.push(row(
      numeroDeComanda(p),
      hora,
      p.cliente,
      MODALIDAD_LABEL[p.modalidad] ?? p.modalidad,
      p.direccion ?? '',
      productos,
      formatearPrecio(p.total),
      ajuste.envio > 0 ? formatearPrecio(ajuste.envio) : '',
      ajuste.descuento > 0 ? `-${formatearPrecio(ajuste.descuento)}` : '',
      // En un arreglo no entró plata: la columna de cobrado va vacía y el
      // monto queda a la vista sólo en el subtotal.
      p.metodoPago === ARREGLO ? '' : formatearPrecio(montoCobrado(p, ajuste)),
      describirPago(p.metodoPago),
      ESTADO_LABEL[p.estado] ?? p.estado,
    ))
  }

  const resumen = (etiqueta: string, monto: number) =>
    row('', '', '', '', '', etiqueta, '', '', '', formatearPrecio(monto))

  lineas.push(vacia())
  lineas.push(resumen('💵 Efectivo',      totalEfectivo))
  lineas.push(resumen('📲 Transferencia', totalTransferencia))
  lineas.push(resumen('💳 Tarjeta',       totalTarjeta))
  lineas.push(resumen('TOTAL DEL DÍA',    granTotal))
  if (totalArreglos > 0) {
    lineas.push(vacia())
    lineas.push(resumen('🤝 Arreglos (no entró plata)', totalArreglos))
  }

  const csvContent = lineas.join('\n')
  const filename = `caja-${local}-${dd}-${mm}-${yyyy}.csv`

  const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// ─────────────────────────────────────────
// COMPONENTE PRINCIPAL
// ─────────────────────────────────────────

export default function CajaPage() {
  const [local, setLocal] = useState<'andalgala' | 'belen'>('andalgala')
  const [verHistorial, setVerHistorial] = useState(false)
  const [mensajeEnviado, setMensajeEnviado] = useState<Record<number, boolean>>({})

  // Costos de envío por pedido — sólo para el mensaje de WhatsApp
  const [costosEnvio, setCostosEnvio] = useState<Record<number, string>>({})

  // Descuentos por pedido (monto fijo en $)
  const [descuentos, setDescuentos] = useState<Record<number, string>>({})

  // Sesión
  const [sesionInicio, setSesionInicio] = useState<string>('')
  const [confirmandoCerrar, setConfirmandoCerrar] = useState(false)

  // ── Editor de pedido ──
  const [editandoPedido, setEditandoPedido]     = useState<Pedido | null>(null)
  const [itemsEdicion, setItemsEdicion]         = useState<ItemPedido[]>([])
  const [catEdicion, setCatEdicion]             = useState(0)
  const [varEdicion, setVarEdicion]             = useState<MenuItem | null>(null)
  const [mostrarAgregar, setMostrarAgregar]     = useState(false)
  const [guardando, setGuardando]               = useState(false)

  const [sonidoBloqueado, setSonidoBloqueado] = useState(false)
  // Se enciende sólo cuando alguien apretó el botón y el tono de prueba sonó.
  // No alcanza con preguntarle al navegador si el audio está "andando": en la
  // tablet del local decía que sí y las comandas entraban mudas igual.
  const [sonidoConfirmado, setSonidoConfirmado] = useState(false)
  const [confirmandoDescartar, setConfirmandoDescartar] = useState<number | null>(null)
  const [confirmandoArreglo, setConfirmandoArreglo] = useState<number | null>(null)

  // ── Pestañas ──
  const [tab, setTab] = useState<'pedidos' | 'contactos' | 'club'>('pedidos')

  // ── Agenda de clientes ──
  const [contactos, setContactos] = useState<Contacto[]>([])
  const [cargandoContactos, setCargandoContactos] = useState(false)
  const [errorContactos, setErrorContactos] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)

  // Pago repartido entre efectivo y transferencia, mientras se está cargando.
  // No se persiste: apenas se cobra, lo que vale queda guardado en el pedido.
  const [mixtos, setMixtos] = useState<Record<number, { efectivo: string; transferencia: string }>>({})

  // ── Hoy no abrimos ──
  const [cerradoHoy, setCerradoHoy] = useState(false)
  const [toggleandoCierre, setToggleandoCierre] = useState(false)

  // ── Persistir lo que sólo vive en caja, en localStorage ──
  //
  // El envío y el descuento cargados a mano se perdían al recargar la página:
  // el mensaje ya había salido con ese monto y el arqueo lo olvidaba.
  //
  // `hidratado` existe porque el efecto que guarda también corre en el primer
  // render, cuando el estado todavía está vacío: sin esta guarda, pisaba con
  // `{}` lo que acababa de leerse y lo guardado se perdía igual.
  const [hidratado, setHidratado] = useState(false)

  useEffect(() => {
    const leer = <T,>(clave: string, aplicar: (v: T) => void) => {
      try {
        const guardado = localStorage.getItem(clave)
        if (guardado) aplicar(JSON.parse(guardado) as T)
      } catch {}
    }
    leer<Record<number, boolean>>('caja_mensajeEnviado', setMensajeEnviado)
    leer<Record<number, string>>('caja_costosEnvio', setCostosEnvio)
    leer<Record<number, string>>('caja_descuentos', setDescuentos)
    setHidratado(true)
  }, [])

  useEffect(() => {
    if (!hidratado) return
    try { localStorage.setItem('caja_mensajeEnviado', JSON.stringify(mensajeEnviado)) } catch {}
  }, [hidratado, mensajeEnviado])

  useEffect(() => {
    if (!hidratado) return
    try { localStorage.setItem('caja_costosEnvio', JSON.stringify(costosEnvio)) } catch {}
  }, [hidratado, costosEnvio])

  useEffect(() => {
    if (!hidratado) return
    try { localStorage.setItem('caja_descuentos', JSON.stringify(descuentos)) } catch {}
  }, [hidratado, descuentos])

  // ── sesionInicio: arranque del turno actual (corta a las 9am) ──
  useEffect(() => {
    const key = `caja_sesionInicio_${local}`

    const inicioTurno = inicioDelTurno()

    try {
      const stored = localStorage.getItem(key)
      const guardado = stored ? new Date(stored) : null
      // El valor guardado sólo vale si es de este turno. Antes se respetaba
      // siempre: si una noche no se cerraba la caja, el turno seguía abierto y
      // los totales del día se iban sumando de un día para el otro.
      if (guardado && !Number.isNaN(guardado.getTime()) && guardado >= inicioTurno) {
        setSesionInicio(guardado.toISOString())
        return
      }
      const iso = inicioTurno.toISOString()
      localStorage.setItem(key, iso)
      setSesionInicio(iso)
    } catch {
      setSesionInicio(inicioTurno.toISOString())
    }
  }, [local])

  // Estado "Hoy no abrimos" — se carga del servidor al cambiar de local.
  useEffect(() => {
    let vigente = true
    fetch(`/api/local-config?local=${local}`)
      .then(r => r.ok ? r.json() : Promise.reject())
      .then((d: { cerradoHoy: boolean }) => { if (vigente) setCerradoHoy(d.cerradoHoy) })
      .catch(() => {}) // sin error visible: el botón queda en el último estado conocido
    return () => { vigente = false }
  }, [local])

  async function toggleCierre() {
    if (toggleandoCierre) return
    setToggleandoCierre(true)
    const nuevo = !cerradoHoy
    try {
      const res = await fetch('/api/local-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ local, cerrar: nuevo }),
      })
      if (!res.ok) throw new Error(`POST /api/local-config ${res.status}`)
      setCerradoHoy(nuevo)
    } catch (err) {
      console.error('[caja] no se pudo cambiar el estado del local', err)
      setError('No se pudo cambiar el estado del local. Intentá de nuevo.')
    } finally {
      setToggleandoCierre(false)
    }
  }

  // El navegador no deja sonar nada hasta que alguien toca la pantalla.
  // Además se destraba solo con el primer toque en cualquier parte, por si
  // nadie aprieta el botón.
  useEffect(() => prepararSonido(setSonidoBloqueado), [])

  async function encenderSonido() {
    const anduvo = await activarSonido()
    setSonidoConfirmado(anduvo)
    setSonidoBloqueado(!anduvo)
  }

  // La agenda se pide al abrir la pestaña y al cambiar de local. No se
  // refresca sola: un contacto nuevo aparece volviendo a entrar a la pestaña,
  // y no vale la pena pedir la lista entera cada quince segundos.
  useEffect(() => {
    if (tab !== 'contactos') return
    let vigente = true
    setCargandoContactos(true)
    setErrorContactos(null)

    fetch(`/api/admin/numeros?local=${local}`)
      .then(r => r.ok ? r.json() : Promise.reject(new Error(`GET /api/admin/numeros ${r.status}`)))
      .then((data: Contacto[]) => { if (vigente) setContactos(data) })
      .catch(err => {
        console.error('[caja] no se pudo cargar la agenda:', err)
        if (vigente) setErrorContactos('No se pudo cargar la lista de contactos.')
      })
      .finally(() => { if (vigente) setCargandoContactos(false) })

    return () => { vigente = false }
  }, [tab, local])

  /**
   * Los que se pueden mandar de verdad.
   *
   * En la agenda quedan registros con el teléfono incompleto o escrito de
   * cualquier manera ("5493835" a secas, pruebas viejas). En pantalla se
   * muestran igual —son clientes que pidieron— pero en una lista de difusión
   * sólo ensucian: WhatsApp los rechaza de a uno y sin decir cuál.
   */
  const contactosValidos = contactos.filter(c => pareceCelular(c.telefono))

  /**
   * Pasa la agenda al portapapeles, un contacto por línea.
   *
   * `navigator.clipboard` sólo existe en HTTPS y en localhost; el respaldo con
   * un textarea cubre el resto para que el botón no quede mudo.
   */
  async function copiarContactos() {
    // En formato internacional y sin el +, que es lo que acepta una lista de
    // difusión de WhatsApp. En pantalla el número se sigue viendo como lo dejó
    // el cliente, que es con el que se lo reconoce.
    const texto = contactosValidos
      .map(c => `${c.cliente}: ${numeroDeWhatsapp(c.telefono)}`)
      .join('\n')
    try {
      await navigator.clipboard.writeText(texto)
    } catch {
      const caja = document.createElement('textarea')
      caja.value = texto
      caja.style.position = 'fixed'
      caja.style.opacity = '0'
      document.body.appendChild(caja)
      caja.select()
      try { document.execCommand('copy') } catch {}
      document.body.removeChild(caja)
    }
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2000)
  }

  // Suena cuando entra un pedido que caja todavía no tenía. Sobre todo son los
  // del sitio: antes llegaban en silencio y quedaban ahí hasta que alguien
  // miraba la pantalla.
  const alCambiar = useCallback((pedido: Pedido, anteriores: Pedido[]) => {
    if (anteriores.some(p => p.id === pedido.id)) return
    sonar([660, 880], { volumen: 0.35, duracion: 0.25, separacion: 0.18 })
  }, [])

  const { pedidos, setPedidos, error, setError, conectado, ultimaCarga, refrescar } = usePedidosEnVivo<Pedido>({
    local,
    // `incluirPendientes` trae además los pedidos sin atender de turnos
    // anteriores: son los que se perdían de vista al cambiar el turno.
    extra: `&desde=${encodeURIComponent(sesionInicio)}&incluirPendientes=1`,
    alCambiar,
    // Hasta no saber cuándo arrancó el turno no hay nada que pedir.
    activo: Boolean(sesionInicio),
  })

  // ── Acciones ──

  /**
   * Cambia el estado de un pedido y lo pinta recién cuando el servidor
   * confirma. Antes se pintaba igual: un PATCH fallido dejaba la pantalla
   * diciendo "cobrado" con el pedido sin cobrar en la base, y el arqueo del
   * cierre salía con esa plata de más.
   */
  async function cambiarEstado(id: number, estado: string, accion: string) {
    try {
      const res = await fetch(`/api/pedidos/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado }),
      })
      if (!res.ok) throw new Error(`PATCH ${res.status}`)
      setPedidos(prev => prev.map(p => p.id === id ? { ...p, estado } : p))
      setError(null)
      return true
    } catch (err) {
      console.error(`[caja] no se pudo ${accion} el pedido`, id, err)
      setError(`No se pudo ${accion} el pedido #${id}. Revisá la conexión y probá de nuevo.`)
      return false
    }
  }

  /**
   * Da de baja una comanda: entró mal, el cliente se arrepintió, o quedó sin
   * atender de un turno anterior. No se borra de la base, se marca como
   * eliminada, así que sigue estando en el historial y en el CSV del cierre.
   *
   * La baja también le llega a cocina por el canal en vivo, así que la comanda
   * desaparece de la pantalla de ellos sola.
   */
  async function descartarPedido(id: number) {
    try {
      const res = await fetch(`/api/pedidos/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(`DELETE ${res.status}`)
      setPedidos(prev => prev.map(p => p.id === id ? { ...p, estado: 'eliminado' } : p))
      setError(null)
    } catch (err) {
      console.error('[caja] no se pudo descartar el pedido', id, err)
      setError(`No se pudo descartar el pedido #${id}. Revisá la conexión y probá de nuevo.`)
    } finally {
      setConfirmandoDescartar(null)
    }
  }

  /** Abre el pago mixto con el total ya puesto en efectivo, que es lo más común. */
  function abrirMixto(id: number, total: number) {
    setMixtos(prev => ({ ...prev, [id]: { efectivo: String(total), transferencia: '' } }))
  }

  function cambiarMixto(id: number, campo: 'efectivo' | 'transferencia', valor: string) {
    setMixtos(prev => ({ ...prev, [id]: { ...prev[id], [campo]: valor } }))
  }

  function quitarMixto(id: number) {
    setMixtos(prev => {
      const resto = { ...prev }
      delete resto[id]
      return resto
    })
  }

  const marcarCobrado = (id: number) => cambiarEstado(id, 'cobrado', 'cobrar')

  /**
   * Cobra un pedido repartido entre efectivo y transferencia. Guarda los dos
   * montos dentro de `metodoPago`, que es el único campo que hay para esto, y
   * cierra el pedido en el mismo paso.
   */
  async function cobrarMixto(id: number, efectivo: number, transferencia: number) {
    try {
      const res = await fetch(`/api/pedidos/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          metodoPago: armarMixto(efectivo, transferencia),
          estado: 'cobrado',
        }),
      })
      if (!res.ok) throw new Error(`PATCH ${res.status}`)
      const guardado: Pedido = await res.json()
      setPedidos(prev => prev.map(p => p.id === guardado.id ? { ...p, ...guardado } : p))
      setMixtos(prev => {
        const resto = { ...prev }
        delete resto[id]
        return resto
      })
      setError(null)
    } catch (err) {
      console.error('[caja] no se pudo cobrar en mixto el pedido', id, err)
      setError(`No se pudo cobrar el pedido #${id}. Revisá la conexión y probá de nuevo.`)
    }
  }

  /**
   * Marca el pedido como arreglo: sale de la cocina igual, pero no entra plata.
   * Cierra la comanda en el mismo paso, así que no hay que apretar "cobrado"
   * después — apretarlo sería mentir, porque no se cobró nada.
   */
  async function marcarArreglo(id: number) {
    try {
      const res = await fetch(`/api/pedidos/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metodoPago: ARREGLO, estado: 'cobrado' }),
      })
      if (!res.ok) throw new Error(`PATCH ${res.status}`)
      const guardado: Pedido = await res.json()
      setPedidos(prev => prev.map(p => p.id === guardado.id ? { ...p, ...guardado } : p))
      setError(null)
    } catch (err) {
      console.error('[caja] no se pudo marcar como arreglo el pedido', id, err)
      setError(`No se pudo marcar como arreglo el pedido #${id}. Revisá la conexión y probá de nuevo.`)
    } finally {
      setConfirmandoArreglo(null)
    }
  }
  const mandarACocina = (id: number) => cambiarEstado(id, 'en_espera', 'mandar a cocina')

  async function cerrarCaja() {
    // El CSV sale primero: es el respaldo del turno. Si algo falla después, al
    // menos el arqueo quedó descargado.
    exportarCSV(pedidos, local, sesionInicio, ajustesDelTurno)

    try {
      const res = await fetch('/api/caja/cerrar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ local }),
      })
      // Antes se cerraba igual: caja quedaba en cero y cocina y mozo seguían
      // mostrando los pedidos del turno anterior, sin forma de darse cuenta.
      if (!res.ok) throw new Error(`POST /api/caja/cerrar ${res.status}`)
    } catch (err) {
      console.error('[caja] no se pudo avisar el cierre a cocina y mozo:', err)
      setError('Se descargó el CSV, pero no se pudo avisar del cierre a cocina y mozo. El turno sigue abierto: probá de nuevo.')
      setConfirmandoCerrar(false)
      return
    }

    const ahora = new Date().toISOString()
    const key = `caja_sesionInicio_${local}`
    try { localStorage.setItem(key, ahora) } catch {}
    setSesionInicio(ahora)
    setPedidos([])
    setCostosEnvio({})
    setDescuentos({})
    // Los mensajes enviados son del turno que se cierra: si no se limpian, el
    // registro se acumula en localStorage noche tras noche.
    setMensajeEnviado({})
    setError(null)
    setConfirmandoCerrar(false)
  }

  // ── Editor de pedido ──

  function abrirEditor(pedido: Pedido) {
    setEditandoPedido(pedido)
    setItemsEdicion(JSON.parse(JSON.stringify(pedido.items)))
    setCatEdicion(0)
    setVarEdicion(null)
    setMostrarAgregar(false)
  }

  function cambiarCantidad(idx: number, delta: number) {
    setItemsEdicion(prev => {
      const next = [...prev]
      next[idx] = { ...next[idx], cantidad: Math.max(1, next[idx].cantidad + delta) }
      return next
    })
  }

  function quitarItem(idx: number) {
    setItemsEdicion(prev => prev.filter((_, i) => i !== idx))
  }

  function agregarDesdeMenu(item: MenuItem, variante?: { nombre: string; precio: number }) {
    const vNombre = variante?.nombre ?? ''
    const precio  = variante?.precio ?? item.precio ?? 0
    setItemsEdicion(prev => {
      const idx = prev.findIndex(it => it.nombre === item.nombre && (it.variante ?? '') === vNombre)
      if (idx >= 0) {
        return prev.map((it, i) => i === idx ? { ...it, cantidad: it.cantidad + 1 } : it)
      }
      return [...prev, { nombre: item.nombre, variante: vNombre, cantidad: 1, precio }]
    })
    setVarEdicion(null)
  }

  async function guardarEdicion() {
    if (!editandoPedido || itemsEdicion.length === 0) return
    setGuardando(true)
    const total = itemsEdicion.reduce((s, it) => s + it.precio * it.cantidad, 0)
    // Vuelve a en_espera para que cocina sepa que hubo un cambio
    const estadoNuevo = editandoPedido.estado === 'pendiente' ? 'pendiente' : 'en_espera'
    try {
      const res = await fetch(`/api/pedidos/${editandoPedido.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: itemsEdicion, total, estado: estadoNuevo }),
      })
      if (!res.ok) throw new Error(`PATCH ${res.status}`)
      // Se pinta lo que devolvió el servidor, que es lo que quedó guardado.
      const guardado: Pedido = await res.json()
      setPedidos(prev => prev.map(p => p.id === guardado.id ? { ...p, ...guardado } : p))
      setError(null)
      setEditandoPedido(null)
    } catch (err) {
      console.error('[caja] no se pudo guardar la edición del pedido', editandoPedido.id, err)
      setError(`No se pudieron guardar los cambios del pedido #${editandoPedido.id}. El editor sigue abierto.`)
    } finally {
      setGuardando(false)
    }
  }

  // ── Totales del día ──
  const activos   = pedidos.filter(p => !['cobrado', 'entregado', 'eliminado'].includes(p.estado))
  const historial = pedidos.filter(p => ['cobrado', 'entregado', 'eliminado'].includes(p.estado))

  // El envío y el descuento que carga caja van en el mensaje al cliente: es
  // plata que entra y plata que se resigna. Los totales los suman igual que el
  // mensaje, si no el arqueo nunca cierra con lo que hay en la caja.
  const ajusteDe = (p: Pedido): Ajuste => ({
    envio: p.modalidad === 'llevar' ? Math.max(0, parseFloat(costosEnvio[p.id] ?? '') || 0) : 0,
    descuento: Math.max(0, parseFloat(descuentos[p.id] ?? '') || 0),
  })

  const ajustesDelTurno: Record<number, Ajuste> = Object.fromEntries(
    pedidos.map(p => [p.id, ajusteDe(p)]),
  )

  const cobrados = pedidos.filter(p => p.estado === 'cobrado' || p.estado === 'entregado')
  // Igual que en el CSV: un pago mixto cae en dos medios, no en uno.
  const porMetodo = (metodo: 'efectivo' | 'transferencia' | 'tarjeta') =>
    cobrados.reduce(
      (s, p) => s + repartoDelPago(p.metodoPago, montoCobrado(p, ajusteDe(p)))[metodo],
      0,
    )
  const totalEfectivo      = porMetodo('efectivo')
  const totalTransferencia = porMetodo('transferencia')
  const totalTarjeta       = porMetodo('tarjeta')
  const granTotal = totalEfectivo + totalTransferencia + totalTarjeta
  const totalArreglos = cobrados
    .filter(p => p.metodoPago === ARREGLO)
    .reduce((s, p) => s + montoCobrado(p, ajusteDe(p)), 0)
  // El ticket promedio se saca sólo sobre los que pagaron: mezclarle los
  // arreglos lo tira para abajo y deja de querer decir algo.
  const pagados = cobrados.filter(p => p.metodoPago !== ARREGLO)
  const ticketPromedio = pagados.length > 0 ? Math.round(granTotal / pagados.length) : 0

  const totalEdicion = itemsEdicion.reduce((s, it) => s + it.precio * it.cantidad, 0)

  const sesionLabel = sesionInicio
    ? new Date(sesionInicio).toLocaleString('es-AR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      })
    : ''

  // ─────────────────────────────────────────
  // TARJETA DE PEDIDO
  // ─────────────────────────────────────────

  const tarjeta = (pedido: Pedido, enHistorial = false) => {
    const metodo = insigniaDePago(pedido.metodoPago)
    const yaEnvioCocina = pedido.estado !== 'pendiente'

    // Un solo ajuste para todo: lo que muestra la tarjeta, lo que dice el
    // mensaje al cliente y lo que suma el cierre de caja.
    const ajuste = ajusteDe(pedido)

    // Pedido que entró antes de que arrancara este turno y sigue sin atender.
    // Viene a propósito: antes desaparecía de la pantalla al cambiar el turno.
    const deTurnoAnterior =
      Boolean(sesionInicio) && new Date(pedido.creadoEn) < new Date(sesionInicio)

    const esDelivery = pedido.modalidad === 'llevar'
    const costoEnvioStr = costosEnvio[pedido.id] ?? ''
    const costoEnvioNum = ajuste.envio
    const costoEnvioListo = !esDelivery || costoEnvioNum > 0

    const descuentoStr = descuentos[pedido.id] ?? ''
    const descuentoNum = ajuste.descuento
    const totalFinal = montoCobrado(pedido, ajuste)

    // Pago mixto en curso para este pedido, si lo hay.
    const mixto = mixtos[pedido.id]
    const efectivoMixto = Math.max(0, Math.round(Number(mixto?.efectivo)) || 0)
    const transferenciaMixto = Math.max(0, Math.round(Number(mixto?.transferencia)) || 0)
    const sumaMixto = efectivoMixto + transferenciaMixto

    const mensaje = pedido.telefono ? armarMensajeCliente(pedido, costoEnvioNum, descuentoNum) : ''
    const waLink  = pedido.telefono ? linkWhatsApp(pedido.telefono, mensaje) : null
    // El link se ofrece igual (puede ser un fijo o un número de afuera), pero
    // avisando: mandar a un número que no existe no da ningún error visible.
    const telefonoRaro = Boolean(pedido.telefono) && !pareceCelular(pedido.telefono!)
    const yaMandoMensaje = mensajeEnviado[pedido.id] ?? false

    return (
      <div
        key={pedido.id}
        className={`bg-zinc-900 rounded-lg border border-zinc-800 p-4 flex flex-col gap-3 ${enHistorial ? 'opacity-50' : ''}`}
      >
        {/* Encabezado */}
        <div className="flex justify-between items-start gap-2">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="text-red-500 font-black text-xl leading-none shrink-0">{numeroDeComanda(pedido)}</span>
              <span className="font-bold text-white uppercase tracking-wide text-sm truncate">{pedido.cliente}</span>
            </div>
            <span className="flex items-center gap-1.5 text-sm font-bold tabular-nums text-zinc-300">
              <span className="text-xs leading-none">🕐</span>
              {horaDelPedido(pedido.creadoEn, deTurnoAnterior)}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!enHistorial && (
              <button
                onClick={() => abrirEditor(pedido)}
                className="text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded bg-zinc-700 hover:bg-zinc-600 text-zinc-300 hover:text-white transition"
              >
                ✏️ Editar
              </button>
            )}
          </div>
        </div>

        {/* Badges */}
        <div className="flex gap-2 flex-wrap">
          {deTurnoAnterior && (
            <span className="text-[10px] font-black px-2 py-0.5 rounded tracking-widest bg-amber-500 text-black">
              ⚠ QUEDÓ SIN ATENDER
            </span>
          )}
          <span className={`text-[10px] font-black px-2 py-0.5 rounded tracking-widest ${ESTADO_COLOR[pedido.estado] ?? 'bg-zinc-700 text-white'}`}>
            {ESTADO_LABEL[pedido.estado] ?? pedido.estado.toUpperCase()}
          </span>
          <span className={`text-[10px] font-black px-2 py-0.5 rounded tracking-widest flex items-center gap-1 ${metodo.clase}`}>
            {metodo.icono} {metodo.texto.toUpperCase()}
          </span>
          {llevaTransferencia(pedido.metodoPago) && (
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-blue-900 text-blue-300 tracking-widest">
              alias: {aliasDePedido(pedido.local)}
            </span>
          )}
        </div>

        {/* Modalidad + dirección */}
        <p className="text-xs text-zinc-400 uppercase tracking-wide">
          {MODALIDAD_LABEL[pedido.modalidad] ?? pedido.modalidad}
          {pedido.modalidad === 'llevar' && pedido.direccion && (
            <span className="text-zinc-500"> — {pedido.direccion}</span>
          )}
        </p>

        <div className="border-t border-zinc-800" />

        {/* Items */}
        <ul className="space-y-1">
          {(pedido.items as unknown as ItemPedido[]).map((item, i) => (
            <li key={i} className="text-sm">
              <span className="font-bold text-white">{item.cantidad}×</span>
              <span className="ml-1 text-zinc-200 uppercase text-xs tracking-wide font-semibold">{item.nombre}</span>
              {item.variante && <span className="text-zinc-500 text-xs"> ({item.variante})</span>}
              <span className="text-zinc-500 text-xs ml-1">— {formatearPrecio(item.precio * item.cantidad)}</span>
              {item.aclaracion && (
                <p className="text-amber-400 text-xs mt-0.5 ml-3">↳ {item.aclaracion}</p>
              )}
            </li>
          ))}
        </ul>

        {/* Total del pedido */}
        <div className="flex flex-col gap-1 pt-1 border-t border-zinc-800">
          <div className="flex justify-between items-center">
            <span className="text-xs text-zinc-500 uppercase tracking-widest font-bold">Subtotal</span>
            <span className="font-bold text-zinc-300 text-base tabular-nums">{formatearPrecio(pedido.total)}</span>
          </div>
          {costoEnvioNum > 0 && (
            <div className="flex justify-between items-center">
              <span className="text-xs text-zinc-400 font-bold uppercase tracking-widest">🛵 Envío</span>
              <span className="font-bold text-zinc-300 tabular-nums">+{formatearPrecio(costoEnvioNum)}</span>
            </div>
          )}
          {descuentoNum > 0 && (
            <div className="flex justify-between items-center">
              <span className="text-xs text-green-400 font-bold uppercase tracking-widest">Descuento</span>
              <span className="font-bold text-green-400 tabular-nums">-{formatearPrecio(descuentoNum)}</span>
            </div>
          )}
          {(descuentoNum > 0 || costoEnvioNum > 0) && (
            <div className="flex justify-between items-center border-t border-zinc-700 pt-1 mt-0.5">
              <span className="text-xs text-zinc-400 uppercase tracking-widest font-bold">Total final</span>
              <span className="font-black text-white text-lg tabular-nums">{formatearPrecio(totalFinal)}</span>
            </div>
          )}
          {descuentoNum === 0 && costoEnvioNum === 0 && (
            <div className="flex justify-between items-center">
              <span className="text-xs text-zinc-500 uppercase tracking-widest font-bold">Total</span>
              <span className="font-black text-white text-lg tabular-nums">{formatearPrecio(pedido.total)}</span>
            </div>
          )}
        </div>

        {/* ── Acciones (sólo en pedidos activos) ── */}
        {!enHistorial && (
          <div className="flex flex-col gap-2 pt-1">

            {/* ── DESCUENTO ── */}
            <div className="flex items-center gap-2 rounded-lg px-3 py-2.5 bg-zinc-800 border border-zinc-700">
              <span className="text-sm shrink-0">🎁</span>
              <span className="text-[10px] font-black uppercase tracking-widest shrink-0 text-zinc-400">Descuento</span>
              <div className="flex items-center gap-1 ml-auto">
                <span className="text-zinc-400 text-sm font-bold">$</span>
                <input
                  type="number"
                  min={0}
                  value={descuentoStr}
                  onChange={e => setDescuentos(prev => ({ ...prev, [pedido.id]: e.target.value }))}
                  placeholder="0"
                  className="w-20 bg-zinc-700 border border-zinc-600 rounded-lg px-2 py-1 text-sm text-right font-bold text-white placeholder:text-zinc-500 focus:outline-none focus:border-green-600 transition"
                />
              </div>
            </div>

            {/* ── COSTO DE ENVÍO ── */}
            {esDelivery && (
              <div className={`flex items-center gap-2 rounded-lg px-3 py-2.5 border ${costoEnvioListo ? 'bg-zinc-800 border-zinc-700' : 'bg-amber-950 border-amber-700'}`}>
                <span className="text-sm shrink-0">🛵</span>
                <span className={`text-[10px] font-black uppercase tracking-widest shrink-0 ${costoEnvioListo ? 'text-zinc-400' : 'text-amber-400'}`}>
                  Costo de envío
                </span>
                <div className="flex items-center gap-1 ml-auto">
                  <span className="text-zinc-400 text-sm font-bold">$</span>
                  <input
                    type="number"
                    min={0}
                    value={costoEnvioStr}
                    onChange={e => setCostosEnvio(prev => ({ ...prev, [pedido.id]: e.target.value }))}
                    placeholder="0"
                    className={`w-20 bg-zinc-700 border rounded-lg px-2 py-1 text-sm text-right font-bold text-white placeholder:text-zinc-500 focus:outline-none transition ${costoEnvioListo ? 'border-zinc-600 focus:border-red-600' : 'border-amber-600 focus:border-amber-400'}`}
                  />
                </div>
              </div>
            )}

            {/* ── Borrar la comanda ── */}
            {confirmandoDescartar === pedido.id ? (
              <div className="flex flex-col gap-2 rounded-lg border border-red-700 bg-red-950/40 p-2">
                <span className="text-center text-[11px] font-bold text-red-200">
                  ¿Borrar el pedido {numeroDeComanda(pedido)} de {pedido.cliente}?
                  {yaEnvioCocina && ' Ya está en cocina: avisales.'}
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => descartarPedido(pedido.id)}
                    className="flex-1 text-xs font-black uppercase tracking-wider px-3 py-2.5 rounded-lg bg-red-700 hover:bg-red-600 text-white transition"
                  >
                    Sí, borrar
                  </button>
                  <button
                    onClick={() => setConfirmandoDescartar(null)}
                    className="flex-1 text-xs font-black uppercase tracking-wider px-3 py-2.5 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white transition"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setConfirmandoDescartar(pedido.id)}
                className="text-xs font-bold uppercase tracking-wider px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white transition"
              >
                🗑️ {deTurnoAnterior ? 'Borrar — nadie lo atendió' : 'Borrar comanda'}
              </button>
            )}

            {/* ── WhatsApp ── */}
            {telefonoRaro && (
              <span className="text-[10px] font-bold text-amber-500 px-1">
                ⚠ El teléfono no parece un celular argentino: revisalo antes de mandar.
              </span>
            )}
            {waLink ? (
              yaMandoMensaje ? (
                <div className="flex items-center justify-between bg-zinc-800 rounded-lg px-3 py-2.5 gap-2">
                  <span className="text-xs text-zinc-400">✓ Ya le mandaste al cliente</span>
                  {costoEnvioListo ? (
                    <a href={waLink} target="_blank" rel="noopener noreferrer"
                      onClick={() => setMensajeEnviado(prev => ({ ...prev, [pedido.id]: true }))}
                      className="text-xs font-bold text-green-400 hover:text-green-300 underline underline-offset-2 whitespace-nowrap">
                      Reabrir chat
                    </a>
                  ) : (
                    <span className="text-xs text-amber-500 font-bold">Falta costo de envío</span>
                  )}
                </div>
              ) : (
                costoEnvioListo ? (
                  <a href={waLink} target="_blank" rel="noopener noreferrer"
                    onClick={() => setMensajeEnviado(prev => ({ ...prev, [pedido.id]: true }))}
                    className="flex items-center justify-center gap-2 text-xs font-black uppercase tracking-wider px-3 py-2.5 rounded-lg bg-[#25D366] hover:bg-[#1ebe5c] text-white transition">
                    <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current shrink-0">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                    </svg>
                    Mensaje al cliente
                  </a>
                ) : (
                  <button disabled
                    className="flex items-center justify-center gap-2 text-xs font-black uppercase tracking-wider px-3 py-2.5 rounded-lg bg-zinc-800 text-zinc-500 cursor-not-allowed">
                    <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current shrink-0 opacity-40">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                    </svg>
                    Completá el envío primero
                  </button>
                )
              )
            ) : (
              <span className="text-xs text-zinc-600 italic px-3 py-2.5 border border-zinc-800 rounded-lg text-center">Sin teléfono</span>
            )}

            {/* ── Mandar a cocina ── */}
            <button
              onClick={() => !yaEnvioCocina && mandarACocina(pedido.id)}
              disabled={yaEnvioCocina}
              className={`text-xs font-black uppercase tracking-wider px-3 py-2.5 rounded-lg transition ${yaEnvioCocina ? 'bg-zinc-800 text-zinc-600 cursor-not-allowed' : 'bg-red-700 hover:bg-red-600 text-white'}`}
            >
              {yaEnvioCocina ? '✓ Enviado a cocina' : '🍳 Mandar a cocina'}
            </button>

            {/* ── Cobrado ── */}
            {pedido.estado === 'listo' && (
              mixto ? (
                <div className="flex flex-col gap-2 rounded-lg border border-sky-700 bg-sky-950/40 p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-widest text-sky-300">
                      🔀 Pago mixto
                    </span>
                    <button
                      onClick={() => quitarMixto(pedido.id)}
                      className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 hover:text-white transition"
                    >
                      Cancelar
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="w-20 shrink-0 text-[10px] font-black uppercase tracking-wider text-zinc-400">💵 Efectivo</span>
                    <span className="text-zinc-400 text-sm font-bold">$</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={mixto.efectivo}
                      onChange={e => cambiarMixto(pedido.id, 'efectivo', e.target.value)}
                      placeholder="0"
                      className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-white text-sm text-right tabular-nums focus:outline-none focus:border-sky-600"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="w-20 shrink-0 text-[10px] font-black uppercase tracking-wider text-zinc-400">📲 Transfer.</span>
                    <span className="text-zinc-400 text-sm font-bold">$</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={mixto.transferencia}
                      onChange={e => cambiarMixto(pedido.id, 'transferencia', e.target.value)}
                      placeholder="0"
                      className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-white text-sm text-right tabular-nums focus:outline-none focus:border-sky-600"
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-sky-800 pt-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                      Suma / total
                    </span>
                    <span className={`text-sm font-black tabular-nums ${sumaMixto >= totalFinal ? 'text-green-400' : 'text-amber-400'}`}>
                      {formatearPrecio(sumaMixto)} / {formatearPrecio(totalFinal)}
                    </span>
                  </div>

                  {sumaMixto < totalFinal ? (
                    <p className="text-[11px] font-bold text-amber-400 text-center">
                      ⚠ Faltan {formatearPrecio(totalFinal - sumaMixto)}
                    </p>
                  ) : sumaMixto > totalFinal ? (
                    <p className="text-[11px] font-bold text-zinc-400 text-center">
                      Vuelto: {formatearPrecio(sumaMixto - totalFinal)}
                    </p>
                  ) : null}

                  <button
                    onClick={() => cobrarMixto(pedido.id, efectivoMixto, transferenciaMixto)}
                    disabled={sumaMixto < totalFinal}
                    className="text-xs font-black uppercase tracking-wider px-3 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-600 disabled:bg-zinc-800 disabled:text-zinc-500 text-white transition"
                  >
                    ✓ Cobrado — mixto
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <button
                    onClick={() => marcarCobrado(pedido.id)}
                    className="flex-1 text-xs font-black uppercase tracking-wider px-3 py-2.5 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white transition"
                  >
                    ✓ Cobrado
                  </button>
                  <button
                    onClick={() => abrirMixto(pedido.id, totalFinal)}
                    className="text-xs font-black uppercase tracking-wider px-3 py-2.5 rounded-lg bg-zinc-800 hover:bg-sky-700 text-sky-400 hover:text-white transition"
                    title="Cobrar una parte en efectivo y otra por transferencia"
                  >
                    🔀 Mixto
                  </button>
                </div>
              )
            )}

            {/* ── Arreglo: cierra la comanda sin cobrar ── */}
            {/*
              Sólo una vez que el pedido ya pasó a cocina. Si no, se podría
              cerrar una comanda que nadie llegó a cocinar y el cliente se
              quedaría esperando algo que para el sistema ya terminó.
            */}
            {yaEnvioCocina && pedido.metodoPago !== ARREGLO && (
              confirmandoArreglo === pedido.id ? (
                <div className="flex flex-col gap-2 rounded-lg border border-amber-600 bg-amber-950/40 p-2">
                  <span className="text-center text-[11px] font-bold text-amber-200">
                    ¿El pedido {numeroDeComanda(pedido)} sale como arreglo? No va a contar como plata cobrada.
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => marcarArreglo(pedido.id)}
                      className="flex-1 text-xs font-black uppercase tracking-wider px-3 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-black transition"
                    >
                      Sí, es arreglo
                    </button>
                    <button
                      onClick={() => setConfirmandoArreglo(null)}
                      className="flex-1 text-xs font-black uppercase tracking-wider px-3 py-2.5 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white transition"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmandoArreglo(pedido.id)}
                  className="text-xs font-bold uppercase tracking-wider px-3 py-2 rounded-lg bg-zinc-800 hover:bg-amber-700 text-amber-500 hover:text-black transition"
                >
                  🤝 Arreglo — sin cobrar
                </button>
              )
            )}
          </div>
        )}
      </div>
    )
  }

  // ─────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────

  return (
    <div className="min-h-screen bg-zinc-950 text-white">

      {/* ── Modal de confirmación de cierre ── */}
      {confirmandoCerrar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-6 max-w-sm w-full flex flex-col gap-5 shadow-2xl">
            <div>
              <h2 className="text-white font-black uppercase tracking-widest text-lg">¿Cerrar la caja?</h2>
              <p className="text-zinc-400 text-xs mt-1">
                Sesión iniciada: <span className="text-zinc-200 font-mono">{sesionLabel}</span>
              </p>
            </div>

            <div className="bg-zinc-800 rounded-lg p-4 flex flex-col gap-2">
              <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold mb-1">Resumen del día</p>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-400">💵 Efectivo</span>
                <span className="text-white font-bold tabular-nums">{formatearPrecio(totalEfectivo)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-400">📲 Transferencia</span>
                <span className="text-white font-bold tabular-nums">{formatearPrecio(totalTransferencia)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-400">💳 Tarjeta</span>
                <span className="text-white font-bold tabular-nums">{formatearPrecio(totalTarjeta)}</span>
              </div>
              <div className="border-t border-zinc-700 mt-1 pt-2 flex justify-between">
                <span className="text-white font-black uppercase text-xs tracking-widest">Total</span>
                <span className="text-white font-black text-lg tabular-nums">{formatearPrecio(granTotal)}</span>
              </div>
              <div className="flex justify-between text-xs text-zinc-500 pt-1">
                <span>{cobrados.length} pedidos cobrados</span>
                <span>Ticket prom. {formatearPrecio(ticketPromedio)}</span>
              </div>
            </div>

            <p className="text-zinc-500 text-xs">
              Se va a descargar un CSV con todos los pedidos de esta sesión y la caja quedará en cero para el próximo turno.
            </p>

            {activos.length > 0 && (
              <p className="text-amber-400 text-xs font-bold">
                ⚠️ Hay {activos.length} pedido{activos.length !== 1 ? 's' : ''} activo{activos.length !== 1 ? 's' : ''} sin cerrar.
              </p>
            )}

            <div className="flex gap-3">
              <button onClick={() => setConfirmandoCerrar(false)}
                className="flex-1 text-xs font-black uppercase tracking-wider px-4 py-3 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white transition">
                Cancelar
              </button>
              <button onClick={cerrarCaja}
                className="flex-1 text-xs font-black uppercase tracking-wider px-4 py-3 rounded-lg bg-red-700 hover:bg-red-600 text-white transition">
                Cerrar y descargar CSV
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal editor de pedido ── */}
      {editandoPedido && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-t-2xl sm:rounded-xl w-full sm:max-w-lg flex flex-col shadow-2xl max-h-[92dvh]">

            {/* Header modal */}
            <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-zinc-800 shrink-0">
              <div>
                <h2 className="text-white font-black uppercase tracking-widest text-base leading-none">
                  Editando #{editandoPedido.id}
                </h2>
                <p className="text-zinc-400 text-xs mt-0.5 uppercase tracking-wide font-bold">{editandoPedido.cliente}</p>
              </div>
              <button onClick={() => setEditandoPedido(null)}
                className="text-zinc-500 hover:text-white text-xl leading-none transition">✕</button>
            </div>

            {/* Scroll container */}
            <div className="overflow-y-auto flex-1 px-5 py-4 flex flex-col gap-4">

              {/* Items actuales */}
              {itemsEdicion.length === 0 ? (
                <p className="text-zinc-600 text-xs text-center py-4 font-bold uppercase tracking-widest">
                  Sin productos — agregá al menos uno
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {itemsEdicion.map((item, idx) => (
                    <li key={idx} className="flex items-center gap-2 bg-zinc-800 rounded-lg px-3 py-2">
                      <div className="flex-1 min-w-0">
                        <span className="text-white text-xs font-bold uppercase tracking-wide">{item.nombre}</span>
                        {item.variante && <span className="text-zinc-500 text-xs"> ({item.variante})</span>}
                        <span className="text-zinc-500 text-xs ml-1">— {formatearPrecio(item.precio)}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button onClick={() => cambiarCantidad(idx, -1)}
                          className="w-6 h-6 rounded bg-zinc-700 hover:bg-zinc-600 text-white text-xs font-black flex items-center justify-center transition">
                          −
                        </button>
                        <span className="text-white font-black text-sm w-5 text-center tabular-nums">{item.cantidad}</span>
                        <button onClick={() => cambiarCantidad(idx, 1)}
                          className="w-6 h-6 rounded bg-zinc-700 hover:bg-zinc-600 text-white text-xs font-black flex items-center justify-center transition">
                          +
                        </button>
                        <button onClick={() => quitarItem(idx)}
                          className="w-6 h-6 rounded bg-red-900 hover:bg-red-700 text-red-400 hover:text-white text-xs font-black flex items-center justify-center ml-1 transition">
                          ✕
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {/* Total en edición */}
              <div className="flex justify-between items-center bg-zinc-800 rounded-lg px-4 py-2.5">
                <span className="text-xs text-zinc-400 font-black uppercase tracking-widest">Nuevo total</span>
                <span className="text-white font-black text-lg tabular-nums">{formatearPrecio(totalEdicion)}</span>
              </div>

              {/* Agregar productos */}
              <div>
                <button
                  onClick={() => { setMostrarAgregar(v => !v); setVarEdicion(null) }}
                  className={`w-full text-xs font-black uppercase tracking-wider px-3 py-2.5 rounded-lg border transition ${
                    mostrarAgregar
                      ? 'bg-zinc-700 border-zinc-600 text-white'
                      : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-600'
                  }`}
                >
                  {mostrarAgregar ? '▲ Cerrar menú' : '＋ Agregar producto'}
                </button>

                {mostrarAgregar && (
                  <div className="mt-3 flex flex-col gap-3">
                    {/* Tabs de categoría */}
                    <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                      {categorias.map((cat, i) => (
                        <button
                          key={cat.label}
                          onClick={() => { setCatEdicion(i); setVarEdicion(null) }}
                          className={`shrink-0 text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg transition ${
                            catEdicion === i
                              ? 'bg-red-700 text-white'
                              : 'bg-zinc-800 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    {/* Picker de variante inline */}
                    {varEdicion && (
                      <div className="bg-zinc-800 rounded-xl p-3 flex flex-col gap-2">
                        <p className="text-[10px] text-zinc-400 font-black uppercase tracking-widest">
                          {varEdicion.nombre} — elegí variante:
                        </p>
                        <div className="flex gap-2 flex-wrap">
                          {varEdicion.precios?.simple !== undefined && (
                            <button
                              onClick={() => agregarDesdeMenu(varEdicion, { nombre: 'Simple', precio: varEdicion.precios!.simple })}
                              className="flex-1 py-2 px-3 bg-zinc-700 hover:bg-red-700 rounded-lg text-xs font-black text-white transition">
                              Simple — {formatearPrecio(varEdicion.precios.simple)}
                            </button>
                          )}
                          {varEdicion.precios?.doble !== undefined && (
                            <button
                              onClick={() => agregarDesdeMenu(varEdicion, { nombre: 'Doble', precio: varEdicion.precios!.doble! })}
                              className="flex-1 py-2 px-3 bg-zinc-700 hover:bg-red-700 rounded-lg text-xs font-black text-white transition">
                              Doble — {formatearPrecio(varEdicion.precios.doble)}
                            </button>
                          )}
                          {varEdicion.precios?.triple !== undefined && (
                            <button
                              onClick={() => agregarDesdeMenu(varEdicion, { nombre: 'Triple', precio: varEdicion.precios!.triple! })}
                              className="flex-1 py-2 px-3 bg-zinc-700 hover:bg-red-700 rounded-lg text-xs font-black text-white transition">
                              Triple — {formatearPrecio(varEdicion.precios.triple)}
                            </button>
                          )}
                          <button onClick={() => setVarEdicion(null)}
                            className="px-3 py-2 bg-zinc-700 hover:bg-zinc-600 rounded-lg text-xs text-zinc-400 transition">
                            ✕
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Grid de ítems */}
                    <div className="grid grid-cols-2 gap-2">
                      {categorias[catEdicion]?.items.map(item => {
                        const tieneVariantes = !!item.precios
                        const seleccionado = varEdicion?.nombre === item.nombre
                        return (
                          <button
                            key={item.nombre}
                            onClick={() => {
                              if (tieneVariantes) {
                                setVarEdicion(seleccionado ? null : item)
                              } else {
                                agregarDesdeMenu(item)
                              }
                            }}
                            className={`text-left px-3 py-2.5 rounded-lg border transition ${
                              seleccionado
                                ? 'bg-red-800 border-red-600 text-white'
                                : 'bg-zinc-800 border-zinc-700 hover:border-zinc-500 text-zinc-200'
                            }`}
                          >
                            <p className="text-xs font-bold uppercase tracking-wide leading-tight">{item.nombre}</p>
                            <p className="text-[10px] text-zinc-400 mt-0.5">
                              {tieneVariantes
                                ? `desde ${formatearPrecio(item.precios!.simple)}`
                                : formatearPrecio(item.precio ?? 0)
                              }
                            </p>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 pb-5 pt-3 border-t border-zinc-800 flex gap-3 shrink-0">
              <button onClick={() => setEditandoPedido(null)}
                className="flex-1 text-xs font-black uppercase tracking-wider px-4 py-3 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white transition">
                Cancelar
              </button>
              <button
                onClick={guardarEdicion}
                disabled={guardando || itemsEdicion.length === 0}
                className="flex-1 text-xs font-black uppercase tracking-wider px-4 py-3 rounded-lg bg-red-700 hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed text-white transition"
              >
                {guardando ? 'Guardando…' : '✓ Guardar y notificar cocina'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Header ── */}
      <header className="bg-black">
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/icon.png" alt="Dolka Star" className="h-10 w-auto shrink-0" />
            <span className="font-black text-white uppercase tracking-widest text-lg">Caja</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {/* Hoy no abrimos — bloquea pedidos del sitio para este local */}
            <button
              onClick={toggleCierre}
              disabled={toggleandoCierre}
              title={cerradoHoy ? 'El local está cerrado hoy — tocá para abrir' : 'Tocar para cerrar el local hoy'}
              className={`text-xs font-black uppercase tracking-wider px-3 py-1.5 rounded-lg border transition disabled:opacity-50 ${
                cerradoHoy
                  ? 'bg-amber-600 border-amber-500 text-black hover:bg-amber-500'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700 hover:text-white'
              }`}
            >
              {cerradoHoy ? '🚫 Cerrado hoy' : '✅ Abierto hoy'}
            </button>
            <button onClick={() => setConfirmandoCerrar(true)}
              className="text-xs font-black uppercase tracking-wider px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-red-900 border border-zinc-700 hover:border-red-700 text-zinc-400 hover:text-white transition"
              title="Cerrar caja del día">
              🔒 Cerrar caja
            </button>
            <select value={local} onChange={e => setLocal(e.target.value as 'andalgala' | 'belen')}
              className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white">
              <option value="andalgala">Andalgalá</option>
              <option value="belen">Belén</option>
            </select>
          </div>
        </div>
        <div className="h-4 w-full" style={{
          backgroundColor: '#dc2626',
          backgroundImage: 'linear-gradient(45deg, #fff 25%, transparent 25%, transparent 75%, #fff 75%), linear-gradient(45deg, #fff 25%, transparent 25%, transparent 75%, #fff 75%)',
          backgroundSize: '16px 16px',
          backgroundPosition: '0 0, 8px 8px',
        }} />
      </header>

      <main className="p-4 max-w-7xl mx-auto">
        <BarraDePantalla
          conectado={conectado}
          ultimaCarga={ultimaCarga}
          onRefrescar={refrescar}
          sinSonido={!sonidoConfirmado || sonidoBloqueado}
          onActivarSonido={encenderSonido}
        />

                {error && (
          <div
            role="alert"
            className="mt-2 mb-4 flex items-center justify-between gap-3 rounded bg-red-950 border border-red-600 px-4 py-3"
          >
            <span className="text-sm font-bold text-red-200">{error}</span>
            <button
              onClick={() => setError(null)}
              className="text-xs font-black uppercase tracking-wider text-red-300 hover:text-white transition"
            >
              Cerrar
            </button>
          </div>
        )}

        {sesionInicio && (
          <p className="text-zinc-600 text-[10px] font-mono mb-4 mt-1">Sesión desde: {sesionLabel}</p>
        )}

        {/* Pestañas */}
        <div className="mb-5 flex gap-2">
          {([
            { id: 'pedidos',   label: '📋 Pedidos' },
            { id: 'contactos', label: '📒 Contactos' },
            { id: 'club',      label: '⭐ Club' },
          ] as const).map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex-1 py-2.5 rounded-lg text-xs font-black uppercase tracking-widest transition ${
                tab === id ? 'bg-zinc-700 text-white' : 'bg-zinc-900 text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'pedidos' && (<>

        {/* Resumen de caja */}
        <div className="mb-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Efectivo',      valor: formatearPrecio(totalEfectivo),      icono: '💵', color: 'border-emerald-700' },
            { label: 'Transferencia', valor: formatearPrecio(totalTransferencia), icono: '📲', color: 'border-blue-700' },
            { label: 'Tarjeta',       valor: formatearPrecio(totalTarjeta),       icono: '💳', color: 'border-violet-700' },
            { label: 'Total del día', valor: formatearPrecio(granTotal),          icono: '🏦', color: 'border-red-600' },
            { label: 'Arreglos',      valor: formatearPrecio(totalArreglos),      icono: '🤝', color: 'border-amber-600' },
            { label: 'Pedidos',       valor: String(pagados.length),              icono: '📋', color: 'border-zinc-600' },
            { label: 'Ticket prom.',  valor: cobrados.length > 0 ? formatearPrecio(ticketPromedio) : '—', icono: '📊', color: 'border-amber-600' },
          ].map(({ label, valor, icono, color }) => (
            <div key={label} className={`bg-zinc-900 border-l-4 ${color} rounded-r-lg px-4 py-3`}>
              <p className="text-zinc-500 text-[10px] uppercase tracking-widest font-bold mb-1">{icono} {label}</p>
              <p className="text-white font-black text-lg tabular-nums">{valor}</p>
            </div>
          ))}
        </div>

        {/* Pedidos activos */}
        <div className="flex items-center gap-3 mb-4">
          <span className="text-xs font-black uppercase tracking-widest text-zinc-500">Activos</span>
          <span className="bg-red-600 text-white text-xs font-black px-2 py-0.5 rounded-full">{activos.length}</span>
        </div>

        {activos.length === 0 && (
          <p className="text-zinc-600 text-center mt-16 text-sm font-bold uppercase tracking-widest">
            Sin pedidos activos
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {activos.map(p => tarjeta(p, false))}
        </div>

        {/* Historial del día */}
        <div className="mt-10">
          <button onClick={() => setVerHistorial(v => !v)} className="flex items-center gap-2 mb-4 group">
            <span className="text-zinc-600 group-hover:text-zinc-400 transition text-xs">{verHistorial ? '▲' : '▼'}</span>
            <span className="text-xs font-black uppercase tracking-widest text-zinc-500 group-hover:text-zinc-300 transition">
              Cobrados del día
            </span>
            <span className="bg-zinc-800 text-zinc-400 text-xs font-bold px-2 py-0.5 rounded-full">{historial.length}</span>
          </button>

          {verHistorial && (
            historial.length === 0 ? (
              <p className="text-zinc-700 text-xs font-bold uppercase tracking-widest">Sin registros</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {historial.map(p => tarjeta(p, true))}
              </div>
            )
          )}
        </div>

        </>)}

        {/* ── Contactos ── */}
        {tab === 'club' && <ClubPanel local={local} />}

        {tab === 'contactos' && (
          <div>
            <div className="flex items-center gap-3 mb-4">
              <span className="text-xs font-black uppercase tracking-widest text-zinc-500">
                {contactos.length} {contactos.length === 1 ? 'contacto' : 'contactos'}
              </span>
              <span className="text-[10px] text-zinc-600 uppercase tracking-wider">
                {local === 'andalgala' ? 'Andalgalá' : 'Belén'}
              </span>

              <button
                onClick={copiarContactos}
                disabled={contactosValidos.length === 0}
                className="ml-auto rounded-lg bg-zinc-800 px-3 py-2 text-xs font-black uppercase tracking-wider text-zinc-300 transition hover:bg-zinc-700 hover:text-white disabled:opacity-40"
              >
                {copiado
                  ? '✓ Copiado'
                  : `📋 Copiar ${contactosValidos.length} ${contactosValidos.length === 1 ? 'contacto válido' : 'contactos válidos'}`}
              </button>
            </div>

            {errorContactos && (
              <p role="alert" className="mb-4 rounded bg-red-950 border border-red-600 px-4 py-3 text-sm font-bold text-red-200">
                {errorContactos}
              </p>
            )}

            {cargandoContactos ? (
              <p className="text-zinc-600 text-center mt-16 text-sm font-bold uppercase tracking-widest">
                Cargando…
              </p>
            ) : contactos.length === 0 && !errorContactos ? (
              <p className="text-zinc-600 text-center mt-16 text-sm font-bold uppercase tracking-widest">
                Todavía no hay clientes con teléfono
              </p>
            ) : (
              <ul className="divide-y divide-zinc-800 rounded-lg bg-zinc-900">
                {contactos.map(c => (
                  <li key={c.telefono} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <span className="truncate text-sm font-bold text-white uppercase tracking-wide">
                      {c.cliente}
                    </span>
                    <span className="shrink-0 text-sm tabular-nums text-zinc-400">
                      {c.telefono}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </main>
    </div>
  )
}