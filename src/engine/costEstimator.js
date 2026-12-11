const SERVICE_DEFINITIONS = {
  "cloud-database": {
    label: "Base de données cloud",
    unit: "requête",
    usageKey: "databaseRequests",
    rateKey: "perThousandRequests",
    divisor: 1000,
    note: "Dépend du fournisseur, du stockage et du volume de requêtes."
  },
  "cloud-variables": {
    label: "Variables cloud",
    unit: "requête",
    usageKey: "cloudVariableRequests",
    rateKey: "perThousandRequests",
    divisor: 1000,
    note: "Dépend du fournisseur et du nombre de lectures/écritures."
  },
  "multiplayer-hosting": {
    label: "Hébergement multijoueur",
    unit: "heure de connexion joueur",
    usageKey: "playerConnectionHours",
    rateKey: "perThousandPlayerHours",
    divisor: 1000,
    note: "Dépend du serveur, des connexions simultanées et du trafic."
  },
  "external-api": {
    label: "API externe",
    unit: "requête",
    usageKey: "apiRequests",
    rateKey: "perThousandRequests",
    divisor: 1000,
    note: "Le prix dépend de l'API choisie."
  },
  "file-storage": {
    label: "Stockage de fichiers cloud",
    unit: "Go-mois",
    usageKey: "storageGbMonths",
    rateKey: "perGbMonth",
    divisor: 1,
    note: "Dépend du volume stocké et du trafic sortant."
  },
  "translation-api": {
    label: "API de traduction",
    unit: "million de caractères",
    usageKey: "translationMillionsChars",
    rateKey: "perMillionCharacters",
    divisor: 1,
    note: "Dépend du fournisseur et du nombre de caractères traduits."
  },
  "authentication": {\n    label: "Authentification et gestion des comptes",\n    unit: "utilisateurs actifs mensuels",\n    usageKey: "monthlyActiveUsers",\n    rateKey: "perThousandActiveUsers",\n    divisor: 1000,\n    note: "Les quotas gratuits, utilisateurs actifs et options de sécurité varient selon le fournisseur."\n  },\n  "text-to-speech": {
    label: "Synthèse vocale",
    unit: "million de caractères",
    usageKey: "speechMillionsChars",
    rateKey: "perMillionCharacters",
    divisor: 1,
    note: "Dépend du fournisseur, de la voix et du volume généré."
  }
};

const BLOCK_SERVICES = {
  "cloud-variable": "cloud-variables",
  "cloud-save": "cloud-database",
  multiplayer: "multiplayer-hosting",
  api: "external-api",
  "api-request": "external-api",
  "cloud-file": "file-storage",
  translate: "translation-api",
  "text-to-speech": "text-to-speech",\n  "auth-sign-up": "authentication",\n  "auth-sign-in": "authentication",\n  "auth-sign-out": "authentication",\n  "auth-get-profile": "authentication",\n  "auth-require-user": "authentication"
};

function visitBlocks(blocks, callback) {
  if (!Array.isArray(blocks)) return;
  for (const block of blocks) {
    if (!block || typeof block !== "object") continue;
    callback(block);
    visitBlocks(block.then, callback);
    visitBlocks(block.else, callback);
    visitBlocks(block.body, callback);
  }
}

function positiveNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

/**
 * Estimates monthly external-service costs before publication.
 * Rates are intentionally supplied by the caller: Motamii must not invent
 * provider prices or imply that an unconfigured service is free.
 */
export function estimateProjectCosts(blocks = [], options = {}) {
  if (!Array.isArray(blocks)) throw new Error("Les blocs du projet doivent être une liste.");
  const usage = options.usage || {};
  const rates = options.rates || {};
  const counts = new Map();

  visitBlocks(blocks, (block) => {
    const serviceId = BLOCK_SERVICES[block.type];
    if (serviceId) counts.set(serviceId, (counts.get(serviceId) || 0) + 1);
  });

  const services = [...counts.entries()].map(([id, blockCount]) => {
    const definition = SERVICE_DEFINITIONS[id];
    const configuredRate = rates[id] || {};
    const unitPrice = configuredRate[definition.rateKey];
    const rawQuantity = usage[definition.usageKey];
    const hasUsage = rawQuantity !== undefined && rawQuantity !== null && rawQuantity !== "" &&
      Number.isFinite(Number(rawQuantity)) && Number(rawQuantity) >= 0;
    const quantity = positiveNumber(rawQuantity);
    const hasRate = unitPrice !== undefined && unitPrice !== null && unitPrice !== "" &&
      Number.isFinite(Number(unitPrice)) && Number(unitPrice) >= 0;
    const pricingConfigured = hasRate && hasUsage;
    const monthlyCost = pricingConfigured ? (quantity / definition.divisor) * Number(unitPrice) : null;

    return {
      id,
      label: definition.label,
      blockCount,
      unit: definition.unit,
      quantity,
      unitPrice: hasRate ? Number(unitPrice) : null,
      rateKey: definition.rateKey,
      monthlyCost,
      rateConfigured: hasRate,
      usageConfigured: hasUsage,
      pricingConfigured,
      note: definition.note
    };
  });

  const configuredServices = services.filter((service) => service.pricingConfigured);
  const unpricedServices = services.filter((service) => !service.pricingConfigured);
  const estimatedMonthlyTotal = configuredServices.reduce((total, service) => total + service.monthlyCost, 0);

  return {
    currency: options.currency || "EUR",
    period: "month",
    services,
    estimatedMonthlyTotal,
    hasUnpricedServices: unpricedServices.length > 0,
    unpricedServices: unpricedServices.map((service) => service.id),
    status: services.length === 0 ? "no-external-services" : unpricedServices.length ? "incomplete-pricing" : "estimated",
    disclaimer: "Estimation indicative avant publication. Les tarifs et consommations doivent être renseignés selon les fournisseurs réellement choisis."
  };
}

export function getCostServiceCatalog() {
  return Object.entries(SERVICE_DEFINITIONS).map(([id, definition]) => ({
    id,
    label: definition.label,
    unit: definition.unit,
    usageKey: definition.usageKey,
    rateKey: definition.rateKey,
    note: definition.note
  }));
}
