export const FLEET_SIZES = ["ate-10", "11-50", "51-200", "200+"] as const;

export const fleetSizeOptions: { value: (typeof FLEET_SIZES)[number]; label: string }[] = [
  { value: "ate-10", label: "Até 10 veículos" },
  { value: "11-50", label: "11 a 50 veículos" },
  { value: "51-200", label: "51 a 200 veículos" },
  { value: "200+", label: "Mais de 200 veículos" },
];
