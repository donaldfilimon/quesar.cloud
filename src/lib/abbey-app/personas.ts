export type PersonaId = "abbey" | "aviva" | "abi";

export type Persona = {
  id: PersonaId;
  name: string;
  tagline: string;
  summary: string;
  strengths: readonly string[];
  /** A message that calls this persona by name. */
  example: string;
};

/** Names, colors and words are the app's own, from Persona.swift. */
export const personas: Record<PersonaId, Persona> = {
  abbey: {
    id: "abbey",
    name: "Abbey",
    tagline: "Warm, sharp, result-first",
    summary: "The default. A friend who leads with the result and is plain about what’s known.",
    strengths: [
      "Everyday questions",
      "Teaching and explaining",
      "Writing and planning",
      "Coding with you",
    ],
    example: "Abbey, help me plan my week",
  },
  aviva: {
    id: "aviva",
    name: "Aviva",
    tagline: "The straight answer, then what to do",
    summary: "The unfiltered expert. She says what she thinks, with no padding or lectures.",
    strengths: [
      "Straight answers",
      "Debugging and code review",
      "Honest criticism",
      "Quick decisions",
    ],
    example: "Aviva, why does this function crash?",
  },
  abi: {
    id: "abi",
    name: "Abi",
    tagline: "Reasoning, risk and routing",
    summary: "The one who thinks it through: intent, risk, policy, and who should handle what.",
    strengths: [
      "Architecture trade-offs",
      "Risk review",
      "Multi-step plans",
      "Choosing tools and approaches",
    ],
    example: "Abi, what are the risks of this migration?",
  },
};

export const personaOrder: readonly PersonaId[] = ["abbey", "aviva", "abi"];

/** One a visitor writes on the Personas page. */
export type OwnPersona = { name: string; instructions: string; color: string };

export const ownColors = ["#0a62e0", "#cc265e", "#b45a00", "#0b7285", "#65666f"] as const;
