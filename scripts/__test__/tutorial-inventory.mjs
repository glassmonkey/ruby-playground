import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkInventory,
  evidenceFingerprint,
} from "../check-tutorial-inventory.mjs";

function fixture() {
  const lesson = {
    slug: "comparison",
    goal: "Predict the returned and retained values",
    paragraphs: [
      "A nonmutating operation returns a new value; the bang form can return nil when unchanged.",
    ],
    code: 'value = "map"; p value.gsub!(/absent/, "box"); p value',
    output: 'nil\n"map"',
    experiments: [],
    pitfall: "A return is not the receiver",
    refs: ["String"],
  };
  const fields = [
    "goal",
    "paragraphs",
    "code",
    "output",
    "experiments",
    "pitfall",
    "refs",
  ];
  const fingerprint = evidenceFingerprint(lesson, fields);
  const inventory = {
    schemaVersion: 1,
    assessedVersions: ["3.2", "4.0"],
    featureUniverseClosed: false,
    apiVariationAuditComplete: false,
    discoveryGaps: ["Other String variants need semantic review"],
    features: [
      {
        id: "F001",
        concept: "No-change bang result",
        teachingStatus: "introduced",
        teachingScope: "Only this returned value versus receiver comparison",
        inclusion: { decision: "include", readiness: "introduced-scope" },
        sources: [
          {
            version: "4.0",
            url: "https://docs.ruby-lang.org/en/4.0/String.html",
          },
        ],
        lessonEvidence: [
          {
            slug: lesson.slug,
            fields,
            fingerprint,
            versionFingerprints: { 3.2: fingerprint, "4.0": fingerprint },
          },
        ],
        verification: {
          runtime: {
            3.2: { linkedSampleExecution: "unconfirmed" },
            "4.0": { linkedSampleExecution: "unconfirmed" },
          },
        },
      },
    ],
    coreApiOwners: [
      {
        owner: "String",
        url: "https://docs.ruby-lang.org/en/4.0/String.html",
        indexStatus: "fetched-declared-methods-only",
        variationAudit: "unconfirmed",
        methodIndex: [],
        methodMappings: {},
      },
    ],
  };
  const context = {
    lessons: [lesson],
    versions: ["3.2", "4.0"],
    resolve: () => lesson,
  };
  return { inventory, context, lesson };
}

test("accepts a bounded existing comparison without declaring the entire API complete", () => {
  const { inventory, context } = fixture();
  const got = checkInventory(inventory, context);
  assert.deepEqual(got, { errors: [], warnings: [] });
});

test("rejects frequency as an exclusion reason", () => {
  const { inventory, context } = fixture();
  inventory.features[0].inclusion = {
    decision: "exclude",
    reasonCode: "frequency",
    reason: "Rarely used",
  };
  const got = checkInventory(inventory, context);
  assert.deepEqual(got, {
    errors: ["F001: exclusion needs a non-frequency, non-volume reason"],
    warnings: [],
  });
});

test("rejects code occurrence without explanation evidence even when its fingerprint matches", () => {
  const { inventory, context, lesson } = fixture();
  const evidence = inventory.features[0].lessonEvidence[0];
  evidence.fields = ["code"];
  evidence.fingerprint = evidenceFingerprint(lesson, evidence.fields);
  evidence.versionFingerprints = {
    3.2: evidence.fingerprint,
    "4.0": evidence.fingerprint,
  };
  const got = checkInventory(inventory, context);
  assert.deepEqual(got, {
    errors: [
      "F001: code occurrence alone is not explanatory teaching evidence",
    ],
    warnings: [],
  });
});

test("detects a stale pedagogical record after the underlying explanation changes", () => {
  const { inventory, context, lesson } = fixture();
  lesson.paragraphs = ["The return contract now needs another review"];
  const got = checkInventory(inventory, context);
  assert.deepEqual(got, {
    errors: [
      "F001: stale pedagogical evidence for comparison",
      "F001: stale resolved evidence for 3.2/comparison",
      "F001: stale resolved evidence for 4.0/comparison",
    ],
    warnings: [],
  });
});

test("detects a change hidden in only one resolved version", () => {
  const { inventory, context, lesson } = fixture();
  context.resolve = (_slug, version) =>
    version === "3.2" ? { ...lesson, code: 'puts "changed"' } : lesson;
  const got = checkInventory(inventory, context);
  assert.deepEqual(got, {
    errors: ["F001: stale resolved evidence for 3.2/comparison"],
    warnings: [],
  });
});

test("allows an explicitly unavailable version without excluding the introduced concept everywhere", () => {
  const { inventory, context, lesson } = fixture();
  inventory.features[0].lessonEvidence[0].versionFingerprints["3.2"] =
    "unavailable";
  context.resolve = (_slug, version) =>
    version === "3.2" ? undefined : lesson;
  const got = checkInventory(inventory, context);
  assert.deepEqual(got, { errors: [], warnings: [] });
});

test("rejects completeness claims while discovery and variation audits remain open", () => {
  const { inventory, context } = fixture();
  inventory.featureUniverseClosed = true;
  inventory.apiVariationAuditComplete = true;
  const got = checkInventory(inventory, context);
  assert.deepEqual(got, {
    errors: [
      "An open discovery gap cannot support a closed feature universe",
      "String: open API variation audit",
    ],
    warnings: [],
  });
});

test("checks prerequisites against resolved navigation rather than raw source order", () => {
  const { inventory, context, lesson } = fixture();
  const foundation = { ...lesson, slug: "foundation" };
  context.lessons.push(foundation);
  const views = new Map(context.lessons.map((entry) => [entry.slug, entry]));
  context.resolve = (slug) => views.get(slug);
  inventory.features[0].lessonEvidence[0].prerequisites = ["foundation"];
  context.ordered = () => ["foundation", "comparison"];
  assert.deepEqual(checkInventory(inventory, context), {
    errors: [],
    warnings: [],
  });
  context.ordered = () => ["comparison", "foundation"];
  assert.deepEqual(checkInventory(inventory, context), {
    errors: [
      "F001: prerequisite foundation is not before 3.2/comparison",
      "F001: prerequisite foundation is not before 4.0/comparison",
    ],
    warnings: [],
  });
});

test("rejects method mappings that lose their actual feature correspondence", () => {
  const { inventory, context } = fixture();
  inventory.coreApiOwners[0].methodIndex = [
    {
      name: "gsub!",
      url: "https://docs.ruby-lang.org/en/4.0/String.html#method-i-gsub-21",
    },
  ];
  inventory.coreApiOwners[0].methodMappings = {
    "https://docs.ruby-lang.org/en/4.0/String.html#method-i-gsub-21": {
      teachingStatus: "partial",
      featureIds: ["F999"],
      scope: "No-change result",
    },
  };
  const got = checkInventory(inventory, context);
  assert.deepEqual(got, {
    errors: ["String: invalid method-to-feature mapping"],
    warnings: [],
  });
});
