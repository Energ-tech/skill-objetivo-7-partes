import {
  CircleDot,
  ClipboardCheck,
  FileWarning,
  Fuel,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type SolutionSlug = "pneus" | "multas" | "manutencao" | "checklist" | "abastecimento";

export type Solution = {
  slug: SolutionSlug;
  name: string;
  menuLabel: string;
  menuDescription: string;
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  intro: string;
  metaDescription: string;
  screen: { src: string; alt: string; label: string; mobile?: boolean };
  features: { title: string; description: string }[];
  outcomesTitle: string;
  outcomes: string[];
  notice?: { title: string; text: string };
};

export const solutions: Solution[] = [
  {
    slug: "pneus",
    name: "Gestão de Pneus",
    menuLabel: "Pneus",
    menuDescription: "Vida útil, sulco, recapagens e CPK por pneu",
    icon: CircleDot,
    eyebrow: "Gestão de pneus",
    title: "Cada pneu rastreado do cadastro ao descarte",
    intro:
      "O pneu é um dos maiores custos variáveis da frota. Acompanhe cada unidade pelo número de fogo, saiba em qual veículo e posição ela está, quanto rodou e quanto custou por quilômetro.",
    metaDescription:
      "Controle individual de pneus: posição no veículo, movimentações, sulco e pressão, recapagens, consertos, descarte e CPK por pneu.",
    screen: { src: "/screens/pneus.png", alt: "Tela de gestão de pneus do sistema Tubarão Express", label: "Pneus" },
    features: [
      { title: "Cadastro individual", description: "Número de fogo, marca, modelo, medida, DOT, valor de compra e sulco inicial de cada pneu." },
      { title: "Posição no veículo", description: "Mapa por eixo mostrando onde cada pneu está montado, incluindo estepes e composições." },
      { title: "Movimentações", description: "Montagem, desmontagem, rodízio e envio para estoque com km e data registrados automaticamente." },
      { title: "Sulco e pressão", description: "Inspeções periódicas com medição de sulco por banda e pressão, formando o histórico de desgaste." },
      { title: "Recapagens e consertos", description: "Controle de cada ciclo de vida, fornecedor, custo e quilometragem rodada após a reforma." },
      { title: "Descarte com motivo", description: "Baixa do pneu com motivo e sulco final, para entender por que os pneus saem de operação." },
      { title: "CPK por pneu", description: "Custo por quilômetro calculado com compra, recapagens e consertos sobre o km efetivamente rodado." },
      { title: "Alertas de limite e desgaste", description: "Avisos quando o sulco se aproxima do limite mínimo e quando a medição indica desgaste irregular." },
    ],
    outcomesTitle: "O que muda na rotina",
    outcomes: [
      "Decisões de compra e recapagem baseadas no CPK real de cada marca e modelo.",
      "Menos pneus rodando abaixo do sulco mínimo e menos perdas por desgaste irregular.",
      "Histórico completo de cada pneu disponível para auditoria e negociação com fornecedores.",
    ],
  },
  {
    slug: "multas",
    name: "Gestão de Multas",
    menuLabel: "Multas",
    menuDescription: "AIT, prazos, indicação de condutor e financeiro",
    icon: FileWarning,
    eyebrow: "Gestão de multas",
    title: "Nenhum prazo de multa perdido, nenhum condutor sem indicação",
    intro:
      "Centralize as notificações de infração da frota, acompanhe os prazos de indicação de condutor e de pagamento, e saiba exatamente quanto as multas custam por veículo e por motorista.",
    metaDescription:
      "Controle de multas da frota: AIT, órgão autuador, prazos de pagamento e de indicação de condutor, comprovantes e painel financeiro.",
    screen: { src: "/screens/multas.png", alt: "Tela de gestão de multas do sistema Tubarão Express", label: "Multas" },
    features: [
      { title: "Registro do AIT", description: "Número do auto de infração, órgão autuador, enquadramento, local, data, hora, pontos e valor." },
      { title: "Vínculo com veículo e condutor", description: "Identificação do motorista responsável a partir do veículo e da data da infração." },
      { title: "Prazos de indicação de condutor", description: "Controle da data-limite para indicar o condutor infrator, com alertas antes do vencimento." },
      { title: "Prazos de pagamento", description: "Vencimento, valor com desconto e situação do pagamento acompanhados em um só lugar." },
      { title: "Comprovantes anexados", description: "Notificação, boleto, comprovante de pagamento e documentos de recurso guardados junto da multa." },
      { title: "Painel financeiro", description: "Total pago, em aberto e vencido, com visão por veículo, motorista, órgão e período." },
    ],
    outcomesTitle: "O que muda na rotina",
    outcomes: [
      "Fim das multas pagas sem desconto por perda de prazo.",
      "Indicação de condutor feita dentro do prazo, evitando a multa de não indicação.",
      "Visibilidade do custo de infrações por motorista para ações de orientação.",
    ],
    notice: {
      title: "Preparado para integrações oficiais",
      text: "A plataforma foi estruturada para receber consultas automáticas de órgãos como DETRAN, PRF, DNIT, ANTT e o Sistema de Notificação Eletrônica (SNE). Essas consultas dependem de convênio e credenciais fornecidas por cada órgão e são habilitadas por empresa quando disponíveis. Sem integração, o registro das multas é feito de forma manual e simples.",
    },
  },
  {
    slug: "manutencao",
    name: "Gestão de Manutenção",
    menuLabel: "Manutenção",
    menuDescription: "OS, preventivas por km e data, peças e custos",
    icon: Wrench,
    eyebrow: "Gestão de manutenção",
    title: "Manutenção planejada, ordens de serviço organizadas e custo sob controle",
    intro:
      "Troque o caderno e as planilhas por ordens de serviço numeradas, planos preventivos por quilometragem e data, e o registro de cada peça e serviço aplicado em cada veículo.",
    metaDescription:
      "Gestão de manutenção de frotas: ordens de serviço numeradas, preventiva por km e data, peças, custos e notas fiscais.",
    screen: { src: "/screens/manutencao.png", alt: "Tela de manutenção e ordens de serviço do sistema Tubarão Express", label: "Manutenção" },
    features: [
      { title: "Ordens de serviço numeradas", description: "Abertura, execução e encerramento da OS com status, responsável, oficina e datas." },
      { title: "Preventiva por km e por data", description: "Planos de manutenção que avisam quando o veículo atinge a quilometragem ou a data programada." },
      { title: "Corretivas com origem", description: "OS geradas a partir de falhas apontadas no checklist ou registradas pela equipe." },
      { title: "Peças e serviços", description: "Itens aplicados com quantidade, valor unitário e mão de obra, compondo o custo da OS." },
      { title: "Notas fiscais e anexos", description: "Notas fiscais, orçamentos e fotos vinculados à ordem de serviço correspondente." },
      { title: "Histórico por veículo", description: "Tudo o que foi feito em cada veículo, com custo acumulado e intervalo entre intervenções." },
    ],
    outcomesTitle: "O que muda na rotina",
    outcomes: [
      "Preventivas feitas no momento certo, reduzindo quebras e paradas não programadas.",
      "Custo de manutenção por veículo conhecido e comparável.",
      "Documentação organizada para auditoria, garantia e negociação com oficinas.",
    ],
  },
  {
    slug: "checklist",
    name: "Checklist Eletrônico",
    menuLabel: "Checklist",
    menuDescription: "Saída e retorno pelo celular, com fotos e assinatura",
    icon: ClipboardCheck,
    eyebrow: "Checklist eletrônico",
    title: "Inspeção de saída e retorno pelo celular, mesmo sem internet",
    intro:
      "O motorista responde o checklist no próprio celular, registra fotos das não conformidades e assina na tela. Quando algo é reprovado, a manutenção já recebe a ordem de serviço.",
    metaDescription:
      "Checklist eletrônico de veículos: saída e retorno, fotos, assinatura digital, funcionamento offline e abertura automática de OS.",
    screen: {
      src: "/screens/checklist-mobile.png",
      alt: "Checklist eletrônico no celular no sistema Tubarão Express",
      label: "Checklist",
      mobile: true,
    },
    features: [
      { title: "Saída e retorno", description: "Modelos de checklist para início e fim de jornada, com km e nível de combustível informados." },
      { title: "Modelos configuráveis", description: "Itens agrupados por categoria e ajustados ao tipo de veículo e à operação da empresa." },
      { title: "Fotos das não conformidades", description: "Câmera do celular integrada ao item reprovado, com a imagem anexada ao registro." },
      { title: "Assinatura digital", description: "Assinatura do motorista na tela do celular, registrada com data, hora e usuário." },
      { title: "Funciona offline", description: "O checklist pode ser preenchido sem sinal e é sincronizado quando a conexão volta." },
      { title: "OS automática", description: "Itens reprovados geram ordem de serviço de manutenção vinculada ao veículo e ao checklist." },
    ],
    outcomesTitle: "O que muda na rotina",
    outcomes: [
      "Fim do papel: inspeções registradas, datadas e assinadas no sistema.",
      "Problemas identificados na saída chegam à manutenção sem depender de repasse verbal.",
      "Evidência fotográfica do estado do veículo a cada jornada.",
    ],
  },
  {
    slug: "abastecimento",
    name: "Controle de Abastecimento",
    menuLabel: "Abastecimento",
    menuDescription: "Consumo km/L, custo por km e alertas",
    icon: Fuel,
    eyebrow: "Controle de abastecimento",
    title: "Consumo real de cada veículo e alertas de abastecimento fora do padrão",
    intro:
      "Registre cada abastecimento com litros, valor e hodômetro. A plataforma calcula o consumo e o custo por quilômetro, compara veículos e sinaliza lançamentos que não fazem sentido.",
    metaDescription:
      "Controle de abastecimento da frota: consumo km/L, custo por km, comparação entre veículos e detecção de abastecimento suspeito.",
    screen: { src: "/screens/abastecimento.png", alt: "Tela de controle de abastecimento do sistema Tubarão Express", label: "Abastecimento" },
    features: [
      { title: "Registro completo", description: "Data, posto, combustível, litros, valor, hodômetro e motorista em cada abastecimento." },
      { title: "Consumo km/L", description: "Média calculada entre abastecimentos e comparada ao consumo esperado do veículo." },
      { title: "Custo por km", description: "Gasto com combustível dividido pela quilometragem rodada, por veículo e por período." },
      { title: "Comparação entre veículos", description: "Ranking de consumo para identificar veículos, rotas ou condutores fora da média." },
      { title: "Abastecimento suspeito", description: "Alertas para litros acima da capacidade do tanque, hodômetro inconsistente ou consumo fora do padrão." },
      { title: "Comprovantes", description: "Cupom fiscal ou nota do abastecimento anexados ao lançamento." },
    ],
    outcomesTitle: "O que muda na rotina",
    outcomes: [
      "Desvios de combustível percebidos rapidamente, e não no fechamento do mês.",
      "Comparação objetiva entre veículos para decisões de renovação da frota.",
      "Custo de combustível integrado ao custo total de cada veículo.",
    ],
  },
];

export function getSolution(slug: string) {
  return solutions.find((s) => s.slug === slug);
}
