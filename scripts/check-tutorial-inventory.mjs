import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

export function evidenceFingerprint(lesson, fields) {
  const selected = Object.fromEntries(
    fields
      .filter((field) => Object.hasOwn(lesson, field))
      .map((field) => [field, lesson[field]]),
  );
  return createHash("sha256").update(JSON.stringify(selected)).digest("hex");
}

/** Record integrity only: this does not classify teaching meaning or completeness. */
export function checkInventory(
  inventory,
  { lessons, versions, resolve, ordered },
) {
  const errors = [];
  const warnings = [];
  const ids = new Set();
  const states = new Set([
    "introduced",
    "partial",
    "unintroduced",
    "unconfirmed",
  ]);
  const known = new Map(lessons.map((lesson) => [lesson.slug, lesson]));
  const fields = new Set([
    "title",
    "goal",
    "paragraphs",
    "code",
    "output",
    "experiments",
    "pitfall",
    "refs",
    "versionNote",
  ]);
  if (inventory.schemaVersion !== 1)
    errors.push("Unknown inventory schema version");
  if (inventory.featureUniverseClosed && inventory.discoveryGaps?.length)
    errors.push(
      "An open discovery gap cannot support a closed feature universe",
    );
  const assessed = inventory.assessedVersions ?? [];
  for (const version of assessed)
    if (!versions.includes(version))
      errors.push(`Unknown assessed version: ${version}`);
  for (const version of versions)
    if (!assessed.includes(version))
      warnings.push(`Version not yet assessed: ${version}`);
  for (const feature of inventory.features ?? []) {
    const where = feature.id;
    if (!/^F\d+[a-z]*$/.test(where) || ids.has(where))
      errors.push(`Invalid or duplicate feature ID: ${where}`);
    ids.add(where);
    if (!states.has(feature.teachingStatus))
      errors.push(`${where}: invalid teaching status`);
    if (!feature.concept?.trim() || !feature.teachingScope?.trim())
      errors.push(`${where}: missing bounded scope`);
    if (
      !["include", "exclude", "undecided"].includes(feature.inclusion?.decision)
    )
      errors.push(`${where}: missing inclusion decision`);
    if (feature.inclusion?.decision === "exclude") {
      const code = feature.inclusion.reasonCode;
      if (
        !code ||
        ["frequency", "volume", "rarity", "length"].includes(code) ||
        !feature.inclusion.reason?.trim()
      )
        errors.push(
          `${where}: exclusion needs a non-frequency, non-volume reason`,
        );
    }
    if (
      !feature.sources?.length ||
      feature.sources.some(
        (source) => !source.version || !source.url?.startsWith("https://"),
      )
    )
      errors.push(`${where}: missing versioned primary sources`);
    if (
      ["introduced", "partial"].includes(feature.teachingStatus) &&
      !feature.lessonEvidence?.length
    )
      errors.push(`${where}: a teaching claim needs actual lesson evidence`);
    for (const evidence of feature.lessonEvidence ?? []) {
      const lesson = known.get(evidence.slug);
      if (!lesson) {
        errors.push(`${where}: unknown lesson ${evidence.slug}`);
        continue;
      }
      const selected = evidence.fields ?? [];
      if (!selected.length || selected.some((field) => !fields.has(field)))
        errors.push(`${where}: invalid evidence fields`);
      if (
        ["introduced", "partial"].includes(feature.teachingStatus) &&
        (!selected.some((field) => ["goal", "paragraphs"].includes(field)) ||
          !selected.some((field) => ["code", "experiments"].includes(field)))
      )
        errors.push(
          `${where}: code occurrence alone is not explanatory teaching evidence`,
        );
      if (evidenceFingerprint(lesson, selected) !== evidence.fingerprint)
        errors.push(
          `${where}: stale pedagogical evidence for ${evidence.slug}`,
        );
      for (const version of assessed) {
        const view = resolve(evidence.slug, version);
        const digest = view
          ? evidenceFingerprint(view, selected)
          : "unavailable";
        if (evidence.versionFingerprints?.[version] !== digest)
          errors.push(
            `${where}: stale resolved evidence for ${version}/${evidence.slug}`,
          );
        for (const prerequisite of evidence.prerequisites ?? []) {
          if (!known.has(prerequisite)) {
            errors.push(`${where}: unknown prerequisite ${prerequisite}`);
            continue;
          }
          if (view && ordered) {
            const order = ordered(version);
            if (
              !order.includes(prerequisite) ||
              order.indexOf(prerequisite) >= order.indexOf(evidence.slug)
            )
              errors.push(
                `${where}: prerequisite ${prerequisite} is not before ${version}/${evidence.slug}`,
              );
          }
        }
      }
    }
    if (
      !feature.lessonEvidence?.length &&
      feature.verification?.runtime &&
      Object.values(feature.verification.runtime).some(
        (entry) => entry.linkedSampleExecution === "matched",
      )
    )
      errors.push(
        `${where}: runtime execution cannot be confirmed without linked samples`,
      );
  }
  for (const feature of inventory.features ?? [])
    if (feature.parentId && !ids.has(feature.parentId))
      errors.push(`${feature.id}: unknown parent`);
  for (const owner of inventory.coreApiOwners ?? []) {
    if (
      inventory.apiVariationAuditComplete &&
      owner.variationAudit !== "verified"
    )
      errors.push(`${owner.owner}: open API variation audit`);
    if (owner.indexStatus === "unconfirmed")
      warnings.push(`API index unconfirmed: ${owner.owner}`);
    const anchors = new Set();
    for (const method of owner.methodIndex ?? []) {
      if (
        !method.name ||
        !method.url?.startsWith(owner.url + "#") ||
        anchors.has(method.url)
      )
        errors.push(`${owner.owner}: invalid or duplicate method-index entry`);
      anchors.add(method.url);
    }
    for (const [url, mapping] of Object.entries(owner.methodMappings ?? {})) {
      if (!anchors.has(url))
        errors.push(`${owner.owner}: mapping points outside its method index`);
      if (
        !states.has(mapping.teachingStatus) ||
        !mapping.featureIds?.length ||
        mapping.featureIds.some((id) => !ids.has(id))
      )
        errors.push(`${owner.owner}: invalid method-to-feature mapping`);
      if (!mapping.scope?.trim())
        errors.push(`${owner.owner}: missing bounded method scope`);
    }
  }
  return { errors, warnings };
}

if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const inventory = JSON.parse(
    await readFile(
      path.join(root, "docs/tutorial-feature-inventory.json"),
      "utf8",
    ),
  );
  const lessons = JSON.parse(
    await readFile(path.join(root, "src/tutorial/data/lessons.json"), "utf8"),
  );
  const { tutorialVersions, resolveLesson, lessonsForVersion } = await import(
    pathToFileURL(path.join(root, "src/tutorial/content.ts")).href
  );
  const result = checkInventory(inventory, {
    lessons,
    versions: tutorialVersions.map((version) => version.id),
    resolve: resolveLesson,
    ordered: (version) =>
      lessonsForVersion(version).map((lesson) => lesson.slug),
  });
  for (const warning of result.warnings)
    console.warn(`UNCONFIRMED: ${warning}`);
  for (const error of result.errors) console.error(error);
  if (result.errors.length) process.exitCode = 1;
  else
    console.log(
      `Inventory structure and evidence links valid: ${inventory.features.length} bounded records. API semantic coverage and independent evaluation are not certified.`,
    );
}
