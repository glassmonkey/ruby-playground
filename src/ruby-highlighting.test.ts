import { beforeEach, describe, expect, it, vi } from "vitest";
import { TokenizationRegistry } from "monaco-editor/editor/common/languages.js";
import { TokenMetadata } from "monaco-editor/editor/common/encodedTokenAttributes.js";
import { highlightRuby, monaco } from "./ruby-highlighting";

vi.mock("monaco-editor/editor/editor.api.js", () => ({
  editor: { setTheme: vi.fn(), colorize: vi.fn() },
}));
vi.mock("monaco-editor/languages/definitions/ruby/register.js", () => ({}));
vi.mock("monaco-editor/editor/common/languages.js", () => ({
  TokenizationRegistry: { getOrCreate: vi.fn() },
}));
vi.mock("monaco-editor/editor/common/encodedTokenAttributes.js", () => ({
  TokenMetadata: { getClassNameFromMetadata: vi.fn() },
}));
beforeEach(() => vi.resetAllMocks());

describe("highlightRuby", () => {
  it.each([
    {
      mode: "light" as const,
      code: "x\t=1\r\ny\n",
      lines: [[0, 11, 2, 22], [0, 11], []],
      classes: ["mtk1", "mtk2", "mtk1"],
      want: {
        themeCalls: [["vs"]],
        tokens: [
          { text: "x\t", className: "mtk1" },
          { text: "=1", className: "mtk2" },
          { text: "\r\n", className: "" },
          { text: "y", className: "mtk1" },
          { text: "\n", className: "" },
        ],
      },
    },
    {
      mode: "dark" as const,
      code: '日本語 = "🍵"',
      lines: [[0, 11, 6, 22]],
      classes: ["mtk1", "mtk2"],
      want: {
        themeCalls: [["vs-dark"]],
        tokens: [
          { text: "日本語 = ", className: "mtk1" },
          { text: '"🍵"', className: "mtk2" },
        ],
      },
    },
  ])(
    "preserves original source boundaries and encoded theme classes in $mode mode",
    async ({ mode, code, lines, classes, want }) => {
      // Arrange: Monaco is the token/color authority; this tests only the raw-text adapter.
      const state = {
        clone() {
          return this;
        },
        equals() {
          return true;
        },
      };
      const tokenizeEncoded = vi.fn();
      for (const tokens of lines)
        tokenizeEncoded.mockReturnValueOnce({
          tokens: new Uint32Array(tokens),
          endState: state,
        });
      for (const className of classes)
        vi.mocked(TokenMetadata.getClassNameFromMetadata).mockReturnValueOnce(
          className,
        );
      vi.mocked(TokenizationRegistry.getOrCreate).mockResolvedValue({
        getInitialState: () => state,
        tokenizeEncoded,
      });
      const sut = highlightRuby;
      // Act
      const tokens = await sut(code, mode);
      const got = {
        themeCalls: vi.mocked(monaco.editor.setTheme).mock.calls,
        tokens,
      };
      // Assert
      expect(got).toEqual(want);
    },
  );

  it("carries Ruby lexical state between complete lines", async () => {
    // Arrange
    const initial = {
      name: "initial",
      clone() {
        return this;
      },
      equals() {
        return false;
      },
    };
    const insideString = {
      name: "inside string",
      clone() {
        return this;
      },
      equals() {
        return false;
      },
    };
    const tokenizeEncoded = vi
      .fn()
      .mockReturnValueOnce({
        tokens: new Uint32Array([0, 11]),
        endState: insideString,
      })
      .mockReturnValueOnce({
        tokens: new Uint32Array([0, 11]),
        endState: initial,
      });
    vi.mocked(TokenizationRegistry.getOrCreate).mockResolvedValue({
      getInitialState: () => initial,
      tokenizeEncoded,
    });
    vi.mocked(TokenMetadata.getClassNameFromMetadata).mockReturnValue("mtk1");
    const sut = highlightRuby;
    // Act
    await sut('"first\nsecond"', "light");
    const got = tokenizeEncoded.mock.calls;
    // Assert
    expect(got).toEqual([
      ['"first', true, initial],
      ['second"', true, insideString],
    ]);
  });

  it("signals an unavailable tokenizer so the caller can keep native editing", async () => {
    // Arrange
    vi.mocked(TokenizationRegistry.getOrCreate).mockResolvedValue(null);
    const sut = highlightRuby;
    // Act / Assert
    await expect(sut('puts "map"', "light")).rejects.toThrow(Error);
  });
});
