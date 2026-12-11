import test from "node:test";
import assert from "node:assert/strict";
import { estimateProjectCosts, getCostServiceCatalog } from "../src/engine/costEstimator.js";

test("repère les services cloud et API dans les blocs imbriqués", () => {
  const result = estimateProjectCosts([
    { type: "cloud-variable" },
    { type: "condition", then: [{ type: "cloud-save" }, { type: "api" }] },
    { type: "repeat", body: [{ type: "multiplayer" }, { type: "cloud-variable" }] },
    { type: "local-save" }
  ]);

  assert.equal(result.status, "incomplete-pricing");
  assert.deepEqual(result.services.map((service) => [service.id, service.blockCount]), [
    ["cloud-variables", 2],
    ["cloud-database", 1],
    ["external-api", 1],
    ["multiplayer-hosting", 1]
  ]);
  assert.equal(result.estimatedMonthlyTotal, 0);
  assert.equal(result.hasUnpricedServices, true);
});

test("calcule un total mensuel à partir des tarifs et consommations fournis", () => {
  const result = estimateProjectCosts([
    { type: "cloud-save" },
    { type: "api" }
  ], {
    currency: "EUR",
    usage: { databaseRequests: 25000, apiRequests: 5000 },
    rates: {
      "cloud-database": { perThousandRequests: 0.02 },
      "external-api": { perThousandRequests: 0.1 }
    }
  });

  assert.equal(result.status, "estimated");
  assert.equal(result.estimatedMonthlyTotal, 1);
  assert.equal(result.services[0].monthlyCost, 0.5);
  assert.equal(result.services[1].monthlyCost, 0.5);
  assert.equal(result.hasUnpricedServices, false);
});

test("ne considère pas un service sans tarif comme gratuit", () => {
  const result = estimateProjectCosts([{ type: "multiplayer" }], {
    usage: { playerConnectionHours: 100 }
  });
  assert.equal(result.services[0].monthlyCost, null);
  assert.deepEqual(result.unpricedServices, ["multiplayer-hosting"]);
});

test("les blocs locaux seuls ne créent aucun coût cloud", () => {
  const result = estimateProjectCosts([{ type: "local-save" }, { type: "text" }]);
  assert.equal(result.status, "no-external-services");
  assert.equal(result.services.length, 0);
  assert.equal(result.estimatedMonthlyTotal, 0);
});

test("expose le catalogue des services extensible", () => {
  const catalog = getCostServiceCatalog();
  assert.ok(catalog.some((service) => service.id === "translation-api"));
  assert.ok(catalog.some((service) => service.id === "file-storage"));
});

test("ne calcule pas un total si la consommation mensuelle manque", () => {
  const result = estimateProjectCosts([{ type: "cloud-save" }], {
    rates: { "cloud-database": { perThousandRequests: 0.02 } }
  });
  assert.equal(result.status, "incomplete-pricing");
  assert.equal(result.services[0].monthlyCost, null);
  assert.equal(result.services[0].rateConfigured, true);
  assert.equal(result.services[0].usageConfigured, false);
});


test("compte les nouvelles requêtes API dans l'estimation des coûts externes", () => {
  const result = estimateProjectCosts([{ type: "api-request" }, { type: "api-request" }]);
  assert.equal(result.services[0].id, "external-api");
  assert.equal(result.services[0].blockCount, 2);
  assert.equal(result.services[0].pricingConfigured, false);
});

test("estime les coûts d'un fournisseur d'authentification configuré", () => {
  const result = estimateProjectCosts([{ type: "auth-sign-in" }, { type: "auth-sign-up" }], {
    usage: { monthlyActiveUsers: 2500 },
    rates: { authentication: { perThousandActiveUsers: 0.8 } }
  });
  assert.equal(result.services[0].id, "authentication");
  assert.equal(result.services[0].blockCount, 2);
  assert.equal(result.services[0].monthlyCost, 2);
});
