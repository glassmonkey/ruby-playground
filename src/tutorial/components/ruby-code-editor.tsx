import { useEffect, useRef, useState } from "react";
import type { RubyHighlightToken } from "../../ruby-highlighting";

/** Native editing with the full Playground's Monaco Ruby tokens/theme, loaded client-side. */
export default function RubyCodeEditor({
  id,
  code,
  readOnly,
  onChange,
}: {
  id: string;
  code: string;
  readOnly: boolean;
  onChange: (code: string) => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const backdrop = useRef<HTMLPreElement>(null);
  const [enhanced, setEnhanced] = useState(false);
  const [composing, setComposing] = useState(false);
  const [mode, setMode] = useState<"light" | "dark">("light");
  const [highlighted, setHighlighted] = useState<{
    code: string;
    mode: "light" | "dark";
    tokens: RubyHighlightToken[];
  }>();

  useEffect(() => {
    const sync = () =>
      setMode(
        document.documentElement.dataset.theme === "dark" ? "dark" : "light",
      );
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    sync();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    async function colorize() {
      try {
        const { highlightRuby } = await import("../../ruby-highlighting");
        if (!active) return;
        const tokens = await highlightRuby(code, mode);
        if (active) setHighlighted({ code, mode, tokens });
      } catch {
        // Highlighting is an enhancement: failed chunks must not break editing/run.
        if (active) setHighlighted(undefined);
      }
    }
    void colorize();
    return () => {
      active = false;
    };
  }, [code, mode]);

  const current = highlighted?.code === code && highlighted.mode === mode;
  const ready = enhanced && !composing && current;
  const syncScroll = () => {
    if (input.current && backdrop.current) {
      backdrop.current.scrollTop = input.current.scrollTop;
      backdrop.current.scrollLeft = input.current.scrollLeft;
    }
  };

  useEffect(() => {
    const textarea = input.current;
    const pre = backdrop.current;
    if (!textarea || !pre || typeof ResizeObserver === "undefined") return;
    const resize = () => {
      pre.style.width = `${textarea.clientWidth}px`;
      pre.style.height = `${textarea.clientHeight}px`;
      pre.scrollTop = textarea.scrollTop;
      pre.scrollLeft = textarea.scrollLeft;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(textarea);
    resize();
    setEnhanced(true);
    return () => observer.disconnect();
  }, []);

  useEffect(syncScroll, [code, composing, ready]);

  return (
    <div
      className={`ruby-code-editor monaco-editor${ready ? " highlighted" : ""}`}
    >
      <pre ref={backdrop} className="ruby-highlight" aria-hidden="true">
        <code>
          {current
            ? highlighted.tokens.map((token, index) => (
                <span key={index} className={token.className}>
                  {token.text}
                </span>
              ))
            : code}
        </code>
        {"\n"}
      </pre>
      <textarea
        ref={input}
        id={id}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        maxLength={50000}
        value={code}
        readOnly={readOnly}
        rows={Math.min(18, Math.max(8, code.split("\n").length + 1))}
        onChange={(event) => onChange(event.target.value)}
        onScroll={syncScroll}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={(event) => {
          onChange(event.currentTarget.value);
          setComposing(false);
        }}
      />
    </div>
  );
}
