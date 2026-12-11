"use client";

import { useState } from "react";
import { formatearPuntos } from "@/lib/club";

// Acepta dígitos, espacios y un '+' opcional al inicio. Mínimo 8 dígitos.
function validarWhatsApp(valor: string): boolean {
  const limpio = valor.replace(/[\s+]/g, "");
  return /^\d{8,}$/.test(limpio);
}

type Resultado = { nombre: string; puntos: number; yaEstabas: boolean };

export default function ClubForm() {
  const [form, setForm] = useState({ nombre: "", whatsapp: "" });
  const [waError, setWaError] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  function handleWhatsAppChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value;
    // Solo permite dígitos, espacios y '+' al inicio
    if (!/^[+\d\s]*$/.test(val)) return;
    setForm((f) => ({ ...f, whatsapp: val }));
    if (waError) setWaError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    if (!validarWhatsApp(form.whatsapp)) {
      setWaError("Ingresá un número de WhatsApp válido (mínimo 8 dígitos).");
      return;
    }
    setEnviando(true);
    setError("");
    try {
      const res = await fetch("/api/club", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: form.nombre, whatsapp: form.whatsapp }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setResultado({ nombre: data.nombre, puntos: data.puntos, yaEstabas: data.yaEstabas });
      } else {
        setError(data?.error ?? "Algo salió mal. Probá de nuevo o escribinos por WhatsApp.");
      }
    } catch {
      setError("No pudimos conectarnos. Fijate que tengas internet y probá de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  if (resultado) {
    return (
      <div className="bg-white rounded-lg p-8 text-center shadow-sm">
        <p className="font-display text-2xl text-red-primary mb-2">
          {resultado.yaEstabas ? `¡HOLA DE NUEVO, ${resultado.nombre.toUpperCase()}!` : "YA ERAS UNO DE LOS NUESTROS"}
        </p>
        <p className="font-body text-ink/70">
          {resultado.yaEstabas
            ? `Ese número ya estaba en el club. Tenés ${formatearPuntos(resultado.puntos)} puntos.`
            : "Cada vez que pidas, avisá que sos del club y sumás puntos. Podés ver tu saldo cuando quieras en la pestaña “Mis puntos”."}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-lg p-8 shadow-sm space-y-6">
      <div>
        <label htmlFor="nombre" className="font-display text-sm block mb-1 uppercase tracking-wide">
          Nombre
        </label>
        <input
          id="nombre"
          type="text"
          required
          minLength={2}
          value={form.nombre}
          onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))}
          className="w-full border border-ink/20 rounded px-4 py-2.5 font-body text-sm focus:outline-none focus:border-red-primary"
          placeholder="¿Cómo te llamás?"
        />
      </div>

      <div>
        <label htmlFor="whatsapp" className="font-display text-sm block mb-1 uppercase tracking-wide">
          WhatsApp
        </label>
        <input
          id="whatsapp"
          type="tel"
          required
          value={form.whatsapp}
          onChange={handleWhatsAppChange}
          className={`w-full border rounded px-4 py-2.5 font-body text-sm focus:outline-none transition-colors ${
            waError ? "border-red-primary focus:border-red-primary" : "border-ink/20 focus:border-red-primary"
          }`}
          placeholder="3835 xxxxxx"
        />
        <p className="font-body text-xs text-ink/50 mt-1.5">
          Con tu número consultás y sumás puntos. Con el código de área, sin el 15.
        </p>
        {waError && <p className="text-red-primary font-body text-sm mt-1.5">{waError}</p>}
      </div>

      {error && <p className="text-red-primary font-body text-sm">{error}</p>}

      <button
        type="submit"
        disabled={enviando}
        className="w-full bg-red-primary text-white font-display text-xl py-3 rounded hover:bg-red-logo transition-colors disabled:opacity-50"
      >
        {enviando ? "REGISTRANDO..." : "UNIRME AL CLUB"}
      </button>
    </form>
  );
}
