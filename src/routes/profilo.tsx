import { createFileRoute } from "@tanstack/react-router";
import { ProfiloContenuto } from "@/components/ProfiloContenuto";

export const Route = createFileRoute("/profilo")({
  head: () => ({
    meta: [
      { title: "Profilo ed Excel — Conti in Tasca" },
      {
        name: "description",
        content:
          "Gestisci il tuo profilo, esporta o importa le spese in formato Excel e reimposta l'app quando vuoi.",
      },
      { property: "og:title", content: "Profilo ed Excel — Conti in Tasca" },
      {
        property: "og:description",
        content: "Esporta e importa le tue spese in Excel, gestisci il profilo.",
      },
    ],
  }),
  component: ProfiloContenuto,
});
