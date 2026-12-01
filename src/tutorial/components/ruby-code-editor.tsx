import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Prism from "prismjs";
import "prismjs/components/prism-ruby.js";

function renderTokens(tokens: (string | Prism.Token)[]): ReactNode {
  return tokens.map((token, index) => {
    if (typeof token === "string") return token;
    return (
      <span
        key={index}
        className={[
          "token",
          token.type,
          ...(typeof token.alias === "string"
            ? [token.alias]
            : (token.alias ?? [])),
        ].join(" ")}
      >
        {typeof token.content === "string"
          ? token.content
          : renderTokens(
              Array.isArray(token.content) ? token.content : [token.content],
            )}
      </span>
    );
  });
}

/** Keep native editing, selection and accessibility; color only the mirrored text. */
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
  const highlighted = useMemo(
    () => renderTokens(Prism.tokenize(code, Prism.languages.ruby)),
    [code],
  );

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
      // Match the actual text viewport, excluding native scrollbars/resize handles.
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

  useEffect(syncScroll, [code, composing, enhanced]);

  return (
    <div
      className={`ruby-code-editor${enhanced && !composing ? " highlighted" : ""}`}
    >
      <pre ref={backdrop} className="ruby-highlight" aria-hidden="true">
        <code>{highlighted}</code>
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
