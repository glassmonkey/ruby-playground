import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { RubyVM } from "@ruby/wasm-wasi";
import {
  ConsoleStdout,
  Directory,
  File,
  OpenFile,
  PreopenDirectory,
  WASI,
} from "@bjorn3/browser_wasi_shim";

const assets = new URL("../../assets/lsp/", import.meta.url);
const manifest = JSON.parse(
  await readFile(new URL("manifest.json", assets), "utf8"),
);
const expectedCores = {
  3.3: {
    rbs: "3.4.0",
    gemSha256:
      "51c628482a9fa48ab8f14b861cc109f6d7d6339ceacf1ad826b02ec2a98c8b80",
    sha256: "d6ecbf1415cf80978f6ed528c9dca8fec204d563604a6dbd9447c72e40818120",
  },
  3.4: {
    rbs: "3.8.0",
    gemSha256:
      "466b49836beddf32771099fbb4acdacb174e7d88b047dbabb2480e81d55ccfb4",
    sha256: "04a94ef7a2eb037919a6754ced98bfa6a9f9c897ab3c8fa6a886659e8c4b5880",
  },
  "4.0": {
    rbs: "3.10.0",
    gemSha256:
      "e75b5f1313c71c9ee0fcea68bf97d3e5fe8ec7a641d4b5cd18bbc28c94ddf298",
    sha256: "95a8daa87b42345515c21564b83df904ba6e0931bf1857210b8bdf34b6e8d396",
  },
  "4.1": {
    rbs: "4.4.0",
    gemSha256:
      "4e33e5fb6735a0a0bae8acc726c34f0cc404c47dd0895ec27c0b317f59b5463a",
    sha256: "b529c8b5ef46a648a611ddfa4e197c3b7a284877f72e5b93fc713c1a682cb7fe",
  },
};
assert.deepEqual(
  Object.fromEntries(
    Object.entries(manifest.core).map(([version, core]) => [
      version,
      {
        rbs: core.rbs,
        gemSha256: core.gemSha256,
        sha256: core.sha256,
      },
    ]),
  ),
  expectedCores,
  "Versioned RBS core sources and canonical hashes must match the selected Ruby snapshots.",
);
assert.deepEqual(manifest.typeprof, {
  version: "0.33.2",
  sha256: "aa777c684d578ed27dc3e5d4bc4104c9eb5a76eedf7f5dd3366d571eaa6ca7c3",
  source: "https://rubygems.org/downloads/typeprof-0.33.2.gem",
  license: "MIT",
  runtimeDependencies: [
    { name: "prism", requirement: ">= 1.4.0" },
    { name: "rbs", requirement: ">= 3.6.0" },
  ],
});
const coreAssets = {};
for (const [version, expected] of Object.entries(expectedCores)) {
  const corePath = `versioned/core-${version}.json`;
  const coreBytes = await assetBytes(corePath);
  const core = JSON.parse(new TextDecoder().decode(coreBytes));
  const metadata = manifest.core[version];
  assert.equal(metadata.rbs, expected.rbs);
  assert.equal(Object.keys(core).length, metadata.files);
  assert.equal(coreBytes.byteLength, metadata.bytes);
  assert.equal(sha256(coreBytes), expected.sha256);
  coreAssets[version] = {
    rbs: expected.rbs,
    files: Object.keys(core).length,
    sha256: expected.sha256,
  };
}
const wasm = await assetBytes("typeprof-analysis.wasm");
const adapter = new TextDecoder().decode(
  await assetBytes("analysis_server.rb"),
);
const versionAdapter = new TextDecoder().decode(
  await assetBytes("versioned/adapter.rb"),
);
const module = await WebAssembly.compile(wasm);
const metrics = {
  wasmBytes: wasm.byteLength,
  wasmSha256: manifest.files["typeprof-analysis.wasm"].sha256,
  typeprof: manifest.typeprof,
  coreAssets,
  boots: [],
  checks: [],
};

for (const version of ["3.3", "3.4", "4.0", "4.1", "3.3"]) {
  const corePath = `versioned/core-${version}.json`;
  const core = JSON.parse(new TextDecoder().decode(await assetBytes(corePath)));
  const coreBytes = await assetBytes(corePath);
  const wasi = new WASI(
    [],
    [],
    [
      new OpenFile(new File([])),
      new ConsoleStdout(() => {}),
      new ConsoleStdout(() => {}),
      new PreopenDirectory("/", new Map([["versioned-core", makeTree(core)]])),
    ],
  );
  const { vm } = await RubyVM.instantiateModule({ module, wasip1: wasi });
  vm.eval('require "/bundle/setup"');
  vm.eval(versionAdapter);
  vm.eval(adapter);
  const runtimeIdentity = {
    ruby: vm.eval("RUBY_VERSION").toString(),
    prism: vm.eval("Prism::VERSION").toString(),
    typeprof: vm.eval("TypeProf::VERSION").toString(),
  };
  assert.equal(runtimeIdentity.ruby, manifest.analysisRuby);
  assert.equal(runtimeIdentity.prism, manifest.prism.version);
  assert.equal(runtimeIdentity.typeprof, manifest.typeprof.version);
  const server = vm.eval(
    `PlaygroundTypeProf.new(${rubyString(version)}, "/versioned-core")`,
  );
  const rpc = createRpc(server, vm);
  const uri = "inmemory://model/1";
  let documentVersion = 0;
  const coreSha256 = createHash("sha256").update(coreBytes).digest("hex");
  assert.equal(coreSha256, manifest.files[corePath].sha256);
  metrics.boots.push({
    version,
    runtimeIdentity,
    coreSha256,
    coreFiles: Object.keys(core).length,
  });

  const initialize = await rpc("initialize", {
    processId: null,
    rootUri: "file:///playground",
    workspaceFolders: [{ uri: "file:///playground", name: "Ruby Playground" }],
    capabilities: {
      general: { positionEncodings: ["utf-16"] },
      textDocument: {
        completion: {
          completionItem: {
            resolveSupport: { properties: ["detail", "documentation"] },
          },
        },
      },
    },
  });
  assert.equal(initialize.serverInfo.name, "typeprof");
  assert.equal(initialize.serverInfo.version, "0.33.2");
  assert.equal(initialize.capabilities.positionEncoding, "utf-16");
  assert.notEqual(
    initialize.capabilities.completionProvider.resolveProvider,
    true,
  );
  await rpc("initialized", {});
  await rpc("textDocument/didOpen", {
    textDocument: {
      uri,
      languageId: "ruby",
      version: ++documentVersion,
      text: "",
    },
  });

  const cases = [
    {
      name: "literal-upcase",
      text: '"hello".upc',
      position: { line: 0, character: 11 },
      label: "upcase",
      present: true,
      editStart: { line: 0, character: 8 },
      detailIncludes: "String#upcase",
    },
    {
      name: "return-type",
      text: 'def greeting; "hi"; end\ngreeting.',
      position: { line: 1, character: 9 },
      label: "upcase",
      present: true,
    },
    {
      name: "array-first",
      text: 'names = ["hello"]\nitem = names.first\nitem.',
      position: { line: 2, character: 5 },
      label: "upcase",
      present: true,
    },
    {
      name: "map-block",
      text: 'names = ["hello"]\nnames.map { |name| name. }',
      position: { line: 1, character: 24 },
      label: "upcase",
      present: true,
    },
    {
      name: "custom-method",
      text: 'class Greeter; def salutation; "hi"; end; end\nGreeter.new.salu',
      position: { line: 1, character: 16 },
      label: "salutation",
      present: true,
      detailIncludes: "Greeter#salutation",
    },
    {
      name: "local-variable",
      text: 'greeting = "hi"\ngree',
      position: { line: 1, character: 4 },
      label: "greeting",
      present: true,
    },
    {
      name: "top-level-puts-prefix",
      text: 'puts "hello"\nput',
      position: { line: 1, character: 3 },
      label: "puts",
      present: true,
    },
    {
      name: "implicit-put-prefix-before-argument",
      text: 'put "Ruby"',
      position: { line: 0, character: 3 },
      label: "puts",
      present: true,
      insertedText: 'puts "Ruby"',
    },
    {
      name: "completed-puts-cursor-with-argument",
      text: 'puts "Ruby"',
      position: { line: 0, character: 4 },
      label: "puts",
      present: true,
      insertedText: 'puts "Ruby"',
    },
    {
      name: "implicit-print-prefix-with-argument",
      text: 'pri "Ruby"',
      position: { line: 0, character: 3 },
      label: "print",
      present: true,
      insertedText: 'print "Ruby"',
    },
    {
      name: "explicit-receiver-does-not-suggest-private-kernel-method",
      text: '"Ruby".pu',
      position: { line: 0, character: 9 },
      label: "puts",
      present: false,
    },
    {
      name: "method-named-self-is-not-the-self-expression",
      text: 'class Box; def self; "Ruby"; end; end\nobj = Box.new\nobj.self.pu',
      position: { line: 2, character: 11 },
      label: "puts",
      present: false,
      detailExcludes: "Kernel#puts",
    },
    {
      name: "ordinary-returning-method-does-not-suggest-private-kernel-method",
      text: 'class Box; def value; "Ruby"; end; end\nobj = Box.new\nobj.value.pu',
      position: { line: 2, character: 12 },
      label: "puts",
      present: false,
      detailExcludes: "Kernel#puts",
    },
    {
      name: "public-user-puts-is-not-hidden-by-kernel-visibility-filter",
      text: 'class Box; def puts; "Ruby"; end; end\nobj = Box.new\nobj.pu',
      position: { line: 2, character: 6 },
      label: "puts",
      present: true,
      detailIncludes: "Box#puts",
    },
    {
      name: "explicit-self-allows-self-callable-kernel-method",
      text: "self.pu",
      position: { line: 0, character: 7 },
      label: "puts",
      present: true,
      detailIncludes: "Kernel#puts",
    },
    {
      name: "indented-explicit-self-allows-self-callable-kernel-method",
      text: "  self.pu",
      position: { line: 0, character: 9 },
      label: "puts",
      present: true,
      detailIncludes: "Kernel#puts",
    },
    {
      name: "self-expression-after-call-prefix-allows-kernel-method",
      text: "puts self.pu",
      position: { line: 0, character: 12 },
      label: "puts",
      present: true,
      detailIncludes: "Kernel#puts",
    },
    {
      name: "self-expression-in-method-allows-kernel-method",
      text: "def foo; self.pu; end",
      position: { line: 0, character: 16 },
      label: "puts",
      present: true,
      detailIncludes: "Kernel#puts",
    },
    {
      name: "kernel-singleton-put-is-public-but-instance-put-is-private",
      text: "Kernel.pu",
      position: { line: 0, character: 9 },
      label: "puts",
      present: true,
      detailIncludes: "Kernel.puts",
      detailExcludes: "Kernel#puts",
    },
    {
      name: "manager-inmemory-return-prefix",
      text: 'def greeting; "hello"; end\nputs greeting.upc',
      position: { line: 1, character: 17 },
      label: "upcase",
      present: true,
    },
    {
      name: "unknown-receiver",
      text: "unknown_receiver.",
      position: { line: 0, character: 17 },
      label: "upcase",
      present: false,
    },
    {
      name: "array-rfind",
      text: "values = [1, 2]\nvalues.rfi",
      position: { line: 1, character: 10 },
      label: "rfind",
      present: version === "4.0" || version === "4.1",
    },
    {
      name: "ractor-yield",
      text: "Ractor.yi",
      position: { line: 0, character: 9 },
      label: "yield",
      present: version === "3.3" || version === "3.4",
    },
    {
      name: "fiber-raise",
      text: "Fiber.new.rai",
      position: { line: 0, character: 13 },
      label: "raise",
      present: true,
      detailHasCause: version === "4.0" || version === "4.1",
    },
    {
      name: "japanese-utf16",
      text: '名前 = "hello"\n名前.upc',
      position: { line: 1, character: 6 },
      label: "upcase",
      present: true,
      editStart: { line: 1, character: 3 },
    },
    {
      name: "emoji-suffix-utf16",
      text: 'marker = "😀"; puts "hi".upc + "!"',
      position: { line: 0, character: 28 },
      label: "upcase",
      present: true,
      editStart: { line: 0, character: 25 },
    },
  ];

  for (const testCase of cases) {
    await changeDocument(rpc, uri, ++documentVersion, testCase.text);
    let list;
    try {
      list = await rpc("textDocument/completion", {
        textDocument: { uri },
        position: testCase.position,
      });
    } catch (error) {
      throw new Error(`${version}: ${testCase.name}: ${error.message}`);
    }
    const items = list?.items ?? [];
    const item = items.find(({ label }) => label === testCase.label);
    assert.equal(
      Boolean(item),
      testCase.present,
      `${version}: ${testCase.name}`,
    );
    if (item) {
      assert.ok(
        item.textEdit,
        `${version}: ${testCase.name} omitted textEdit: ${JSON.stringify(item)}`,
      );
      assert.equal(item.textEdit.newText, testCase.label);
      assert.deepEqual(
        item.textEdit.range.start,
        testCase.editStart ?? wordStart(testCase.text, testCase.position),
      );
      assert.deepEqual(item.textEdit.range.end, testCase.position);
      if (testCase.detailIncludes)
        assert.ok(
          item.detail.includes(testCase.detailIncludes),
          `${version}: ${item.detail}`,
        );
      if (testCase.detailExcludes)
        assert.ok(
          !items.some(
            ({ detail, label }) =>
              label === testCase.label &&
              detail.includes(testCase.detailExcludes),
          ),
          `${version}: unexpectedly included ${testCase.detailExcludes}`,
        );
      if (testCase.detailHasCause !== undefined)
        assert.equal(
          item.detail.includes("cause:"),
          testCase.detailHasCause,
          `${version}: ${item.detail}`,
        );
      const inserted = applyTextEdit(testCase.text, item.textEdit);
      if (testCase.insertedText) assert.equal(inserted, testCase.insertedText);
      if (testCase.name === "emoji-suffix-utf16")
        assert.equal(inserted, 'marker = "😀"; puts "hi".upcase + "!"');
    }
    metrics.checks.push({
      version,
      name: testCase.name,
      passed: true,
      candidate: Boolean(item),
    });
  }

  await changeDocument(rpc, uri, ++documentVersion, 'value = "hello"\nvalue.');
  const stringItems = await completion(rpc, uri, { line: 1, character: 6 });
  await changeDocument(rpc, uri, ++documentVersion, "value = 42\nvalue.");
  const integerItems = await completion(rpc, uri, { line: 1, character: 6 });
  assert.ok(stringItems.some(({ label }) => label === "upcase"));
  assert.ok(!integerItems.some(({ label }) => label === "upcase"));
  assert.ok(integerItems.some(({ label }) => label === "digits"));
  metrics.checks.push({ version, name: "document-type-change", passed: true });

  await changeDocument(
    rpc,
    uri,
    ++documentVersion,
    'emoji = "😀"; value = "hello"; value.',
  );
  await changeDocument(
    rpc,
    uri,
    ++documentVersion,
    'emoji = "😀"; value = 42; value.',
  );
  const emojiUpdateItems = await completion(rpc, uri, {
    line: 0,
    character: 32,
  });
  assert.ok(emojiUpdateItems.some(({ label }) => label === "digits"));
  assert.ok(!emojiUpdateItems.some(({ label }) => label === "upcase"));
  metrics.checks.push({
    version,
    name: "single-full-document-update-after-emoji",
    passed: true,
  });

  await assert.rejects(
    rpc("textDocument/completion", {
      textDocument: { uri: "file:///outside/main.rb" },
      position: { line: 0, character: 11 },
    }),
    /outside the analysis workspace/,
  );

  const nextModelUri = "inmemory://model/2";
  await rpc("textDocument/didClose", { textDocument: { uri } });
  await rpc("textDocument/didOpen", {
    textDocument: {
      uri: nextModelUri,
      languageId: "ruby",
      version: 1,
      text: '"hello".upc',
    },
  });
  await assert.rejects(
    rpc("textDocument/completion", {
      textDocument: { uri },
      position: { line: 0, character: 11 },
    }),
    /not the active editor model/,
  );
  const nextModelItems = await completion(rpc, nextModelUri, {
    line: 0,
    character: 11,
  });
  assert.ok(nextModelItems.some(({ label }) => label === "upcase"));
  let activeModelUri = nextModelUri;
  for (const modelUri of [
    "file:///main.rb",
    "file:///Gemfile",
    "file:///playground/main.rb",
  ]) {
    await rpc("textDocument/didClose", {
      textDocument: { uri: activeModelUri },
    });
    await rpc("textDocument/didOpen", {
      textDocument: {
        uri: modelUri,
        languageId: "ruby",
        version: 1,
        text: '"hello".upc',
      },
    });
    const fileUriItems = await completion(rpc, modelUri, {
      line: 0,
      character: 11,
    });
    assert.ok(fileUriItems.some(({ label }) => label === "upcase"));
    await rpc("textDocument/didClose", {
      textDocument: { uri: modelUri },
    });
    activeModelUri = modelUri;
  }

  const syntaxErrors = vm.eval(
    `PlaygroundRubyVersion.with(${rubyString(version)}, "/versioned-core") { Prism.parse(${rubyString("if true\n && true\n  1\nend")}).errors.map(&:message) }`,
  );
  assert.equal(syntaxErrors.toString() === "[]", version === "4.0" || version === "4.1");
}

assert.deepEqual(
  metrics.boots.map(({ coreSha256 }) => coreSha256),
  [
    manifest.files["versioned/core-3.3.json"].sha256,
    manifest.files["versioned/core-3.4.json"].sha256,
    manifest.files["versioned/core-4.0.json"].sha256,
    manifest.files["versioned/core-4.1.json"].sha256,
    manifest.files["versioned/core-3.3.json"].sha256,
  ],
);
console.log(JSON.stringify({ result: "PASS", ...metrics }, null, 2));

async function changeDocument(rpc, uri, version, text) {
  return rpc("textDocument/didChange", {
    textDocument: { uri, version },
    contentChanges: [{ text }],
  });
}

async function completion(rpc, uri, position) {
  const result = await rpc("textDocument/completion", {
    textDocument: { uri },
    position,
  });
  return result?.items ?? [];
}

function createRpc(server, vm) {
  let id = 0;
  return async (method, params) => {
    const request = { jsonrpc: "2.0", method, params };
    const notifications = new Set([
      "initialized",
      "textDocument/didOpen",
      "textDocument/didChange",
      "textDocument/didClose",
    ]);
    if (!notifications.has(method)) request.id = ++id;
    const response = JSON.parse(
      server
        .call("dispatch", vm.eval(rubyString(JSON.stringify(request))))
        .toString(),
    );
    const entry = response.find((message) => message.id === request.id);
    if (entry?.error) throw new Error(JSON.stringify(entry.error));
    return entry?.result;
  };
}

function wordStart(text, position) {
  const line = text.split("\n")[position.line];
  const prefix =
    line.slice(0, position.character).match(/[\p{L}\p{N}_!?=]*$/u)?.[0] ?? "";
  return { line: position.line, character: position.character - prefix.length };
}

function applyTextEdit(text, edit) {
  const lines = text.split("\n");
  const line = lines[edit.range.start.line];
  const start = edit.range.start.character;
  const end = edit.range.end.character;
  lines[edit.range.start.line] =
    line.slice(0, start) + edit.newText + line.slice(end);
  return lines.join("\n");
}

function makeTree(files) {
  const root = new Map();
  for (const [path, contents] of Object.entries(files)) {
    const components = path.split("/");
    const name = components.pop();
    let entries = root;
    for (const component of components) {
      let directory = entries.get(component);
      if (!directory) {
        directory = new Directory(new Map());
        entries.set(component, directory);
      }
      entries = directory.contents;
    }
    entries.set(name, new File(new TextEncoder().encode(contents)));
  }
  return new Directory(root);
}

async function assetBytes(path) {
  const entry = manifest.files[path];
  assert.ok(entry, `missing manifest entry: ${path}`);
  const relativePath = entry.gzipSha256 ? `${path}.gz` : path;
  const bytes = await readFile(new URL(relativePath, assets));
  if (entry.gzipSha256) {
    assert.equal(bytes.byteLength, entry.gzipBytes, `${path} gzip size`);
    assert.equal(sha256(bytes), entry.gzipSha256, `${path} gzip hash`);
  }
  const data = entry.gzipSha256 ? gunzipSync(bytes) : bytes;
  assert.equal(data.byteLength, entry.bytes, `${path} size`);
  assert.equal(sha256(data), entry.sha256, `${path} hash`);
  return data;
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function rubyString(value) {
  return `'${value.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`;
}
