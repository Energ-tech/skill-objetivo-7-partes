/** Rótulos curtos (badges) e orientações para as divergências calculadas pelo banco. */
export const flagShort: Record<string, string> = {
  odometro_regressivo: "Hodômetro regressivo",
  distancia_elevada: "Distância elevada",
  litros_acima_tanque: "Acima do tanque",
  valor_divergente: "Valor divergente",
  consumo_abaixo_padrao: "Consumo baixo",
  consumo_acima_padrao: "Consumo alto",
  abastecimento_proximo: "Abastecimento próximo",
};

export const flagHelp: Record<string, string> = {
  odometro_regressivo: "O hodômetro informado é menor ou igual ao do abastecimento anterior do veículo. Confira se houve erro de digitação, troca de painel ou lançamento fora de ordem.",
  distancia_elevada: "Mais de 3.000 km desde o abastecimento anterior. Provavelmente há abastecimentos não lançados entre eles.",
  litros_acima_tanque: "A quantidade abastecida supera em mais de 5% a capacidade do tanque cadastrada no veículo.",
  valor_divergente: "O valor total difere de litros × preço por litro em mais de 1% (ou R$ 1,00). Confira o cupom fiscal.",
  consumo_abaixo_padrao: "O km/L ficou mais de 25% abaixo da média recente do veículo (ou do consumo esperado). Pode indicar desvio de combustível, vazamento ou problema mecânico.",
  consumo_acima_padrao: "O km/L ficou mais de 35% acima da média. Costuma indicar abastecimento anterior não lançado ou tanque não completado.",
  abastecimento_proximo: "Existe outro abastecimento do mesmo veículo com menos de 2 horas de diferença. Verifique se não é um lançamento duplicado.",
};
