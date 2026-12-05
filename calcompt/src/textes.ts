// Textes pédagogiques, repris de la feuille COMPRENDRE (A17 à A40).

export const JE_COMPRENDS: string[] = [
  "Il n'y a pas de miracle dans le domaine de la perte de poids.",
  "Toute perte de poids rapide, quel que soit le type de régime hypocalorique, est obligatoirement suivie d'un rebond entraînant une reprise de poids au moins aussi importante que la perte qui l'a précédée (dans les études, 95 à 99 % de reprise de poids au moins équivalente dans les 6 mois à 2-3 ans, 80 % à 1 an).",
  "La succession de ces régimes très hypocaloriques entraîne le phénomène de yoyo.",
  "Les régimes hypocaloriques sont toujours très déséquilibrés, entraînant un réel danger pour la santé.",
  "Tous les marchands de régime vendent du rêve. Aucun régime « amaigrissant » n'apporte un amaigrissement rapide et durable.",
  "Un régime très hypocalorique apporte un amaigrissement rapide, mais est voué à l'échec.",
  "Un changement de comportement adapté s'appuyant sur une légère diminution calorique entraîne un amaigrissement lent mais durable.",
  "Un amaigrissement rapide entraîne une perte importante de masse maigre (muscle) contribuant à diminuer la dépense énergétique de base de notre organisme. C'est un des déterminants du « yoyo » : à chaque amaigrissement me ramenant au poids initial, il faut consommer encore moins de calories pour maintenir ce poids.",
  "Le cerveau assimile une perte calorique importante à une famine. Très rapidement, une fois passée la phase où la volonté permet une restriction importante, le cerveau met en œuvre tout ce qu'il faut pour nous faire remanger encore et encore.",
  "Le cerveau peut facilement être trompé, et ne peut en réalité discerner une petite diminution de consommation calorique, de l'ordre de 15 % de la ration calorique initiale. Cela représente pour la plupart des gens l'équivalent d'un croissant par jour !",
];

export const STIMULATION: string[] = [
  "Nous mangeons aujourd'hui par stimulation plus que par faim.",
  "Nous sommes sans cesse sollicités par des produits gras et sucrés, très denses en calories et paradoxalement très pauvres en nutriments, et sommes plus ou moins addicts à ces produits.",
  "À propos d'addiction : le sucre est 8 fois plus addictif que la cocaïne (expérience menée sur des rats).",
  "Les produits à éviter +++ sont connus de tous : sodas, jus de fruits (eh oui, un jus d'orange équivaut à un coca en termes de sucre et de prise calorique, sans véritable apport nutritionnel supplémentaire), bonbons, biscuits, chips et gâteaux apéritifs…",
];

export interface Etape {
  texte: string;
  details?: string[];
}

export const STRATEGIE: Etape[] = [
  {
    texte:
      "Je me base sur le bilan réalisé pour déterminer la prise calorique moyenne pour aller vers et maintenir mon poids cible. Je comprends que le processus durera plusieurs années (2 à 3 ans), mais que les premiers résultats seront obtenus facilement et rapidement visibles. La diminution calorique doit être suffisamment faible pour ne pas entraîner la mise en marche des systèmes de défense du cerveau, qui pourrait chercher à protéger les stocks de graisse.",
  },
  {
    texte:
      "J'apprends la valeur calorique des aliments afin d'éviter les erreurs grossières et de maîtriser mes prises alimentaires, en qualité et en quantité. J'apprends notamment la valeur calorique des portions de féculents.",
  },
  {
    texte:
      "J'apprends aussi la dépense calorique associée aux exercices physiques que je réalise ou que je souhaite réaliser.",
  },
  {
    texte:
      "Je dois tout mettre en œuvre pour écarter, sans les supprimer complètement (et pourquoi pas cependant ?), les produits industriels les plus délétères :",
    details: [
      "J'évite tout simplement les achats : pour ne pas être tenté, je fais une liste de courses avant d'entrer au supermarché et je la respecte pour ne pas ramener de produits indésirables.",
      "J'évite de faire les courses quand j'ai faim.",
      "Je fais une grande majorité de mes courses au marché.",
      "Je ne laisse pas en accès libre les produits de grignotage : je les mets dans des boîtes opaques et les cache dans des tiroirs ou placards difficilement accessibles.",
    ],
  },
  { texte: "Je comptabilise mes entrées et sorties." },
  { texte: "Je maintiens à jour un calendrier de pesée quotidienne." },
];
