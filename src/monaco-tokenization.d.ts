// Narrow declarations for the encoded-token adapter in the pinned Monaco release.
// Monaco publishes these modules but does not ship declarations for its internals.
declare module "monaco-editor/editor/common/languages.js" {
  import type { languages } from "monaco-editor";
  export const TokenizationRegistry: {
    getOrCreate(language: string): Promise<{
      getInitialState(): languages.IState;
      tokenizeEncoded(
        line: string,
        hasEOL: boolean,
        state: languages.IState,
      ): {
        tokens: Uint32Array;
        endState: languages.IState;
      };
    } | null>;
  };
}

declare module "monaco-editor/editor/common/encodedTokenAttributes.js" {
  export const TokenMetadata: {
    getClassNameFromMetadata(metadata: number): string;
  };
}
