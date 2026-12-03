import { z } from 'zod';

export const substanceKindValidator = z.enum([
  'Mono',
  'Multi',
  'Copper',

  // TODO 2026-12-02 renommer et supprimer les non-utilisés une fois qu'on a le go de Pierre
  'ANALYTE102',
  'ANALYTE109',
  'ANALYTE134',
  'ANALYTE135',
  'ANALYTE14',
  'ANALYTE15',
  'ANALYTE160',
  'ANALYTE166',
  'ANALYTE17',
  'ANALYTE179',
  'ANALYTE180',
  'ANALYTE2',
  'ANALYTE20',
  'ANALYTE28',
  'ANALYTE29',
  'ANALYTE41',
  'ANALYTE45',
  'ANALYTE46',
  'ANALYTE47',
  'ANALYTE50',
  'ANALYTE51',
  'ANALYTE52',
  'ANALYTE57',
  'ANALYTE58',
  'ANALYTE59',
  'ANALYTE65',
  'ANALYTE69',
  'ANALYTE71',
  'ANALYTE79',
  'ANALYTE80',
  'ANALYTE81',
  'ANALYTE82',
  'ANALYTE83',
  'ANALYTE88',
  'ANALYTE89',
  'ANALYTE9',
  'ANALYTE97',
  'ANALYTE99',
  // TODO 2026-12-02 renommer et supprimer les non-utilisés une fois qu'on a le go de Pierre
  'Mycotoxines',
  'MycotoxinesHorsAfb1',
  'AlcaloïdesTropaniquesEtDeLergot',
  'GlucosinolatesItcEtVto',
  'ErgotSclerotes',
  'ArsenicCadmiumEtPlomb',
  'Pesticides',
  'DioxinesEtPcb',
  'TFA',
  'COA',
  'CoccidiostatiquesEtSubstancesMedicamenteuses'
]);

export const SubstanceKindLabels: Record<SubstanceKind, string> = {
  Mono: 'Mono-résidu',
  Multi: 'Multi-résidus',
  Copper: 'Cuivre',
  ANALYTE2: 'Acide cyanhydrique',
  ANALYTE9: 'Aflatoxine b1',
  ANALYTE14: "Alcaloïdes de l'ergot",
  //DELETE ME => ANALYTE14 + ANALYTE20
  //ANALYTE15: 'Alcaloïdes ergot/alcaloïdes tropaniques',
  ANALYTE17: 'Alcaloïdes pyrrolizidiniques',
  ANALYTE20: 'Alcaloïdes tropaniques',
  //DELETE ME => ArsenicCadmiumEtPlomb
  //ANALYTE28: 'Arsenic (+ arsenic inorganique), cadmium, plomb',
  //ANALYTE29: 'As cd pb',
  ANALYTE41: 'Chlordécone',
  // virer la méthode à la fin pour les 2 lignes
  ANALYTE45: "Constituants d'origine animale (coa) par microscopie",
  ANALYTE46: "Constituants d'origine animale (coa) par pcr (adn ruminant)",
  ANALYTE47: 'Contamination croisée coccidiostats/subst. médicamenteuses',
  ANALYTE50:
    "Dépistage : constituants d'origine animale (coa) par microscopie / confirmation : constituants d'origine animale (coa) par pcr (adn ruminant)",
  //DELETE ME => ANALYTE50
  //ANALYTE51:
  //  "Dépistage : constituants d'origine animale (coa) par microscopie / confirmation :constituants d'origine animale (coa) par pcr (adn ruminant)",
  // à supprimer
  ANALYTE52: 'Dioxines,furanes, pcb',
  //DELETE ME => ANALYTE14 + ErgotSclerotes
  //ANALYTE57: "Ergot de seigle (sclérotes)alcaloïdes de l'ergot",
  //DELETE ME => idem
  //ANALYTE58: 'Ergot de seigle (sclérotes)alcaloïdes ergot/ergot de seigle',
  //DELETE ME => ANALYTE14 + ErgotSclerotes + ANALYTE20
  //ANALYTE59: "Ergot de seigle et alcaloïdes de l'ergot, alcaloïdes tropaniques",
  ANALYTE65: 'Fluor',
  ANALYTE69: 'GTH',
  ANALYTE71: 'HAP',
  ANALYTE79: 'Hg',
  ANALYTE80: 'Histamine',
  ANALYTE81: 'Impuretés botaniques',
  ANALYTE82: 'Iode',
  //DELETE ME => GlucosinolatesItcEtVto
  //ANALYTE83: 'Itc, vto',
  ANALYTE88: 'Mélamine',
  ANALYTE89: 'Mercure',
  //DELETE ME => Mycotoxines
  //ANALYTE97: 'Mycotoxines par méthode multirésidus',
  ANALYTE99: 'Nickel',
  ANALYTE102: 'Nitrites',
  ANALYTE109: 'Organochlorés et autres résidus de pesticides',
  ANALYTE134: 'Pesticides organochlorés et autres résidus de pesticides',
  ANALYTE135: 'PFAS',
  ANALYTE160: "Résidus d'emballage",
  ANALYTE166: 'Salmonelles',
  //DELETE ME => 179
  //ANALYTE179: 'Zear/och/trich/fum/don',
  ANALYTE180:
    'Zéaralénone, ochratoxine a, trichothécènes a et b dont don, t2-ht2, fumonisine b1 et b2',
  Mycotoxines: 'Mycotoxines',
  MycotoxinesHorsAfb1: 'Mycotoxines hors AFB1',
  //DELETE ME 14 + 20
  AlcaloïdesTropaniquesEtDeLergot: "Alcaloïdes tropaniques et de l'ergot",
  GlucosinolatesItcEtVto: 'Glucosinolates (ITC et VTO)',
  ErgotSclerotes: 'Ergot (sclérotes)',
  ArsenicCadmiumEtPlomb: 'Arsenic, cadmium et plomb',
  Pesticides: 'Pesticides',
  DioxinesEtPcb: 'Dioxines et PCB',
  TFA: 'TFA',
  COA: 'COA',
  CoccidiostatiquesEtSubstancesMedicamenteuses:
    'Coccidiostatiques et substances médicamenteuses'
};

export const AdditionalSubstanceKindList =
  substanceKindValidator.options.filter((_) => !['Mono', 'Multi'].includes(_));

export type SubstanceKind = z.infer<typeof substanceKindValidator>;
