import Image from "next/image";
import CheckeredDivider from "@/components/CheckeredDivider";
import ClubTabs from "@/components/ClubTabs";
import { premios } from "@/data/premios";
import { formatearPuntos } from "@/lib/club";

export default function ClubPage() {
  return (
    <>
      <CheckeredDivider />
      <section className="max-w-2xl mx-auto px-4 py-16">
        <h1 className="font-display text-5xl text-red-primary mb-4 text-center">Dolka Club</h1>
        <p className="font-body text-center text-ink/70 text-lg mb-10 leading-relaxed">
          Cada compra suma. Anotate gratis, acumulá puntos en cada pedido y
          canjealos por premios.
        </p>

        <ClubTabs />

        <div className="mt-12 rounded-lg bg-white p-8 shadow-sm">
          <h2 className="font-display text-2xl text-ink mb-3 uppercase">Premios</h2>
          {premios.length === 0 ? (
            <p className="font-body text-ink/70">
              Estamos armando los premios. ¡Andá juntando puntos, que muy pronto los anunciamos!
            </p>
          ) : (
            <ul className="divide-y divide-ink/10">
              {premios.map((p) => (
                <li key={p.nombre} className="flex items-center justify-between gap-4 py-3">
                  <div className="shrink-0 w-16 h-16 bg-cream rounded-md overflow-hidden flex items-center justify-center text-3xl">
                    {p.imagen ? (
                      <Image
                        src={p.imagen}
                        alt={p.nombre}
                        width={200}
                        height={200}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span aria-hidden>🥤</span>
                    )}
                  </div>
                  <span className="flex-1 min-w-0">
                    <span className="font-display text-lg text-ink">{p.nombre}</span>
                    {p.descripcion && (
                      <span className="block font-body text-sm text-ink/60">{p.descripcion}</span>
                    )}
                  </span>
                  <span className="font-display text-lg text-red-primary whitespace-nowrap">
                    {formatearPuntos(p.puntos)} pts
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="font-body text-sm text-ink/60 mt-4">
            Los puntos solo se canjean para comer en el local.
          </p>
        </div>
        <div className="mt-6 rounded-lg bg-white p-8 shadow-sm">
          <h2 className="font-display text-2xl text-ink mb-3 uppercase">Cómo funciona</h2>
          <ol className="font-body text-ink/70 space-y-2 list-decimal pl-5 leading-relaxed">
            <li>Te registrás con tu WhatsApp.</li>
            <li>Avisá que sos del club al pedir, en el local o por delivery.</li>
            <li>Consultás tu saldo cuando quieras en “Mis puntos”.</li>
          </ol>
        </div>

      </section>
      <CheckeredDivider />
    </>
  );
}
