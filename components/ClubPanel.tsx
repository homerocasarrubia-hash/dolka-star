'use client'

// Panel del Dolka Club para el mozo y la caja: abrir cuentas, sumar puntos de
// una compra y canjear. Misma pantalla en las dos; la API sabe quién llama por
// la cookie de acceso.

import { useEffect, useState } from 'react'
import { formatearPuntos, puntosPorCompra, TASA_PUNTOS } from '@/lib/club'

type Socio = { id: number; nombre: string; telefono: string; puntos: number }

const campo =
  'w-full rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-400'
const boton =
  'rounded-lg px-4 py-2.5 text-xs font-black uppercase tracking-widest transition disabled:opacity-40'

async function pedir(metodo: 'GET' | 'POST', url: string, body?: unknown) {
  const res = await fetch(url, {
    method: metodo,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error ?? 'No se pudo completar. Probá de nuevo.')
  return data
}

export default function ClubPanel({ local }: { local: 'andalgala' | 'belen' }) {
  const [q, setQ] = useState('')
  const [resultados, setResultados] = useState<Socio[]>([])
  const [socio, setSocio] = useState<Socio | null>(null)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const [nuevo, setNuevo] = useState(false)
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')

  const [monto, setMonto] = useState('')
  const [aCanjear, setACanjear] = useState('')
  const [nota, setNota] = useState('')

  // Búsqueda con una pequeña espera, para no pedir en cada letra.
  useEffect(() => {
    if (socio || q.trim().length < 2) {
      setResultados([])
      return
    }
    let vigente = true
    const espera = setTimeout(() => {
      pedir('GET', `/api/club/staff?q=${encodeURIComponent(q.trim())}`)
        .then((d: Socio[]) => { if (vigente) setResultados(d) })
        .catch(() => { if (vigente) setResultados([]) })
    }, 300)
    return () => { vigente = false; clearTimeout(espera) }
  }, [q, socio])

  async function accion(cuerpo: Record<string, unknown>, alTerminar: (d: any) => string) {
    if (ocupado) return
    setOcupado(true)
    setAviso(null)
    try {
      const d = await pedir('POST', '/api/club/staff', { ...cuerpo, local })
      setSocio(d.socio)
      setAviso({ tipo: 'ok', texto: alTerminar(d) })
      return d
    } catch (e) {
      setAviso({ tipo: 'error', texto: (e as Error).message })
    } finally {
      setOcupado(false)
    }
  }

  async function abrirCuenta(e: React.FormEvent) {
    e.preventDefault()
    const d = await accion({ accion: 'abrir', nombre, telefono }, (r) =>
      r.yaExistia ? 'Ese número ya tenía cuenta: se abrió la existente.' : 'Cuenta abierta.',
    )
    if (d) {
      setNuevo(false)
      setNombre('')
      setTelefono('')
      setQ('')
    }
  }

  const montoNum = Math.round(Number(monto))
  const puntosAGanar = Number.isFinite(montoNum) ? puntosPorCompra(montoNum) : 0
  const canjeNum = Math.round(Number(aCanjear))

  async function sumar() {
    if (!socio) return
    const d = await accion({ accion: 'sumar', id: socio.id, monto: montoNum }, (r) =>
      `+${formatearPuntos(r.puntosSumados)} puntos para ${r.socio.nombre}.`,
    )
    if (d) setMonto('')
  }

  async function canjear() {
    if (!socio) return
    const d = await accion({ accion: 'canjear', id: socio.id, puntos: canjeNum, nota }, (r) =>
      `Se descontaron ${formatearPuntos(r.puntosCanjeados)} puntos a ${r.socio.nombre}.`,
    )
    if (d) {
      setACanjear('')
      setNota('')
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-zinc-500">
        Los socios ganan el {Math.round(TASA_PUNTOS * 100)}% del total de la compra en puntos.
      </p>

      {aviso && (
        <p
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm font-semibold ${
            aviso.tipo === 'ok'
              ? 'border-emerald-700 bg-emerald-950 text-emerald-300'
              : 'border-red-700 bg-red-950 text-red-300'
          }`}
        >
          {aviso.texto}
        </p>
      )}

      {!socio && (
        <>
          <input
            className={campo}
            placeholder="Buscar socio por nombre o WhatsApp"
            value={q}
            onChange={e => setQ(e.target.value)}
          />

          {resultados.length > 0 && (
            <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800 bg-zinc-900">
              {resultados.map(s => (
                <li key={s.id}>
                  <button
                    onClick={() => { setSocio(s); setAviso(null) }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-zinc-800"
                  >
                    <span>
                      <span className="block text-sm font-bold text-white">{s.nombre}</span>
                      <span className="block text-xs text-zinc-500">{s.telefono}</span>
                    </span>
                    <span className="text-sm font-black text-amber-400">{formatearPuntos(s.puntos)} pts</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {q.trim().length >= 2 && resultados.length === 0 && (
            <p className="text-xs text-zinc-500">Sin resultados. Podés abrirle una cuenta abajo.</p>
          )}

          {!nuevo ? (
            <button
              onClick={() => setNuevo(true)}
              className={`${boton} w-full bg-zinc-800 text-zinc-200 hover:bg-zinc-700`}
            >
              + Abrir cuenta nueva
            </button>
          ) : (
            <form onSubmit={abrirCuenta} className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-900 p-4">
              <input className={campo} placeholder="Nombre" required minLength={2} value={nombre} onChange={e => setNombre(e.target.value)} />
              <input className={campo} placeholder="WhatsApp (con código de área)" type="tel" required value={telefono} onChange={e => setTelefono(e.target.value)} />
              <div className="flex gap-2">
                <button type="submit" disabled={ocupado} className={`${boton} flex-1 bg-emerald-700 text-white hover:bg-emerald-600`}>
                  Abrir cuenta
                </button>
                <button type="button" onClick={() => setNuevo(false)} className={`${boton} bg-zinc-800 text-zinc-300 hover:bg-zinc-700`}>
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </>
      )}

      {socio && (
        <div className="space-y-4 rounded-lg border border-zinc-800 bg-zinc-900 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-lg font-black text-white">{socio.nombre}</p>
              <p className="text-xs text-zinc-500">{socio.telefono}</p>
            </div>
            <button onClick={() => { setSocio(null); setQ(''); setAviso(null) }} className="text-xs text-zinc-500 underline hover:text-zinc-300">
              Cambiar socio
            </button>
          </div>

          <div className="rounded-lg bg-zinc-950 py-4 text-center">
            <p className="text-4xl font-black text-amber-400">{formatearPuntos(socio.puntos)}</p>
            <p className="text-xs font-black uppercase tracking-widest text-zinc-500">puntos</p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black uppercase tracking-widest text-zinc-500">Sumar por una compra</label>
            <input className={campo} inputMode="numeric" placeholder="Total de la compra ($)" value={monto} onChange={e => setMonto(e.target.value.replace(/\D/g, ''))} />
            <button
              onClick={sumar}
              disabled={ocupado || puntosAGanar < 1}
              className={`${boton} w-full bg-emerald-700 text-white hover:bg-emerald-600`}
            >
              {puntosAGanar >= 1 ? `Sumar ${formatearPuntos(puntosAGanar)} puntos` : 'Sumar puntos'}
            </button>
          </div>

          <div className="space-y-2 border-t border-zinc-800 pt-4">
            <label className="text-xs font-black uppercase tracking-widest text-zinc-500">Canjear puntos</label>
            <input className={campo} inputMode="numeric" placeholder="Puntos a descontar" value={aCanjear} onChange={e => setACanjear(e.target.value.replace(/\D/g, ''))} />
            <input className={campo} placeholder="Qué se canjea (opcional)" value={nota} onChange={e => setNota(e.target.value)} />
            <button
              onClick={canjear}
              disabled={ocupado || !(canjeNum >= 1) || canjeNum > socio.puntos}
              className={`${boton} w-full bg-amber-600 text-white hover:bg-amber-500`}
            >
              {canjeNum > socio.puntos ? 'No le alcanzan los puntos' : 'Canjear'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
