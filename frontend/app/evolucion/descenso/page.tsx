import { EvolutionContent } from "../EvolutionContent";

export const metadata = {
  title: "Evolución del descenso · SimuLiga",
  description:
    "Evolución de las probabilidades de descenso en LaLiga desde la jornada 1 hasta hoy.",
};

export default function EvolutionRelegationPage() {
  return <EvolutionContent metric="relegation" />;
}
