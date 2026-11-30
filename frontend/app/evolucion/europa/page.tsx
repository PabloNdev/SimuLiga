import { EvolutionContent } from "../EvolutionContent";

export const metadata = {
  title: "Evolución de Europa · SimuLiga",
  description:
    "Evolución de las probabilidades de clasificación europea en LaLiga desde la jornada 1 hasta hoy.",
};

export default function EvolutionEuropePage() {
  return <EvolutionContent metric="europe" />;
}
