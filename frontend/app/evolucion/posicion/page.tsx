import { EvolutionContent } from "../EvolutionContent";

export const metadata = {
  title: "Posición esperada · SimuLiga",
  description:
    "Evolución de la posición esperada en la tabla de LaLiga desde la jornada 1 hasta hoy.",
};

export default function EvolutionPositionPage() {
  return <EvolutionContent metric="position" />;
}
