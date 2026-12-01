import * as monaco from "monaco-editor/editor/editor.api.js";
import "monaco-editor/languages/definitions/ruby/register.js";
import { TokenizationRegistry } from "monaco-editor/editor/common/languages.js";
import { TokenMetadata } from "monaco-editor/editor/common/encodedTokenAttributes.js";

export { monaco };

export function rubyEditorTheme(mode: "light" | "dark") {
  return mode === "light" ? "vs" : "vs-dark";
}

export type RubyHighlightToken = { text: string; className: string };

/**
 * Use Monaco's Ruby grammar AND live encoded theme classes, as the full editor does.
 * The pinned Monaco encoded-token adapter preserves original tabs/newlines instead
 * of colorize()'s HTML/expanded whitespace. Keep the cross-editor browser parity test.
 */
export async function highlightRuby(
  code: string,
  mode: "light" | "dark",
): Promise<RubyHighlightToken[]> {
  monaco.editor.setTheme(rubyEditorTheme(mode));
  // Public colorize also mounts Monaco's live theme CSS without creating an editor.
  // Its HTML is deliberately unused: original source is rendered as escaped React text.
  await monaco.editor.colorize("", "ruby", {});
  const tokenizer = await TokenizationRegistry.getOrCreate("ruby");
  if (!tokenizer) throw new Error("Monaco Ruby tokenizer unavailable");
  const result: RubyHighlightToken[] = [];
  let state = tokenizer.getInitialState();
  const parts = code.split(/(\r\n|\r|\n)/);
  for (let line = 0; line < parts.length; line += 2) {
    const text = parts[line];
    // Like Monaco's colorizer/model, each input here is a complete logical line.
    const tokenized = tokenizer.tokenizeEncoded(text, true, state);
    state = tokenized.endState;
    for (let index = 0; index < tokenized.tokens.length; index += 2) {
      const start = tokenized.tokens[index];
      const end = tokenized.tokens[index + 2] ?? text.length;
      result.push({
        text: text.slice(start, end),
        className: TokenMetadata.getClassNameFromMetadata(
          tokenized.tokens[index + 1],
        ),
      });
    }
    if (line + 1 < parts.length)
      result.push({ text: parts[line + 1], className: "" });
  }
  return result;
}
