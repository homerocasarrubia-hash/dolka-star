"use client";

import { useState } from "react";
import { formatearPuntos } from "@/lib/club";

export default function ClubConsulta() {
  const [whatsapp, setWhatsapp] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [socio, setSocio] = useState<{ nombre: string; puntos: number } | null>(null);

  function alCambiar(e: React.ChangeEvent<HTMLInputElement>) {
    if (!/^[+\d\s]*$/.test(e.target.value)) return;
    setWhatsapp(e.target.value);
    setError("");
    setSocio(null);
  }

  async function consultar(e: React.FormEvent) {
    e.preventDefault();
    if (cargando) return;
    setCargando(true);
    setError("");
    setSocio(null);
    try {
      const res = await fetch(`/api/club?telefono=${encodeURIComponent(whatsapp)}`, { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (res.ok) setSocio(data);
      else setError(data?.error ?? "No se pudo consultar. Probá de nuevo.");
    } catch {
      setError("No pudimos conectarnos. Fijate que tengas internet y probá de nuevo.");
    } finally {
      setCargando(false);
    }
  }

  return (
    <form onSubmit={consultar} className="bg-white rounded-lg p-8 shadow-sm space-y-6">
      <div>
        <label htmlFor="consulta-wa" className="font-display text-sm block mb-1 uppercase tracking-wide">
          Tu WhatsApp
        </label>
        <input
          id="consulta-wa"
          type="tel"
          required
          value={whatsapp}
          onChange={alCambiar}
          className="w-full border border-ink/20 rounded px-4 py-2.5 font-body text-sm focus:outline-none focus:border-red-primary"
          placeholder="El número con el que te registraste"
        />
      </div>

      {error && <p className="text-red-primary font-body text-sm">{error}</p>}

      {socio && (
        <div className="rounded-lg bg-cream p-6 text-center">
          <p className="font-body text-ink/70">¡Hola, {socio.nombre}! Tenés</p>
          <p className="font-display text-5xl text-red-primary my-1">{formatearPuntos(socio.puntos)}</p>
          <p className="font-display text-lg uppercase tracking-wide text-ink">puntos</p>
        </div>
      )}

      <button
        type="submit"
        disabled={cargando}
        className="w-full bg-red-primary text-white font-display text-xl py-3 rounded hover:bg-red-logo transition-colors disabled:opacity-50"
      >
        {cargando ? "BUSCANDO..." : "VER MIS PUNTOS"}
      </button>
    </form>
  );
}
