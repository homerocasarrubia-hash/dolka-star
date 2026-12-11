"use client";

import { useState } from "react";
import ClubForm from "./ClubForm";
import ClubConsulta from "./ClubConsulta";

const TABS = [
  { id: "unirme", label: "Unirme" },
  { id: "puntos", label: "Mis puntos" },
] as const;

export default function ClubTabs() {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("unirme");

  return (
    <div>
      <div role="tablist" className="mb-6 flex gap-2">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`flex-1 rounded py-2.5 font-display text-lg uppercase tracking-wide transition-colors ${
              tab === id ? "bg-red-primary text-white" : "bg-white text-ink/60 hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "unirme" ? <ClubForm /> : <ClubConsulta />}
    </div>
  );
}
