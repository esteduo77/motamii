import test from "node:test";
import assert from "node:assert/strict";
import { getJsonArrayItems, getJsonObjectKeys, getJsonPathValue, parseJsonPath, stringifyJsonPath } from "../src/engine/jsonData.js";

test("supports dot paths and array index brackets", () => {
  const data = { records: [{ profile: { displayName: "Ada" } }] };
  assert.deepEqual(parseJsonPath("records[0].profile.displayName"), ["records", "0", "profile", "displayName"]);
  assert.equal(getJsonPathValue(data, "records[0].profile.displayName"), "Ada");
});

test("enumerates object keys, reads arrays and formats JSON", () => {
  const data = { meta: { page: 1, total: 3 }, records: [1, 2, 3] };
  assert.deepEqual(getJsonObjectKeys(data, "meta"), ["page", "total"]);
  assert.deepEqual(getJsonArrayItems(data, "records"), [1, 2, 3]);
  assert.equal(stringifyJsonPath(data, "meta"), '{\n  "page": 1,\n  "total": 3\n}');
});

test("blocks prototype-related path segments and invalid target types", () => {
  assert.throws(() => getJsonPathValue({}, "constructor.prototype"), /invalide ou interdit/);
  assert.throws(() => getJsonObjectKeys({ rows: [] }, "rows"), /objet JSON/);
  assert.throws(() => getJsonArrayItems({ rows: {} }, "rows"), /liste JSON/);
  assert.equal(getJsonPathValue({ value: 1 }, "missing.value"), undefined);
});
