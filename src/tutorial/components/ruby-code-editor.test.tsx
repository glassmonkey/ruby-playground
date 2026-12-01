import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { useState } from "react";
import {
  highlightRuby,
  type RubyHighlightToken,
} from "../../ruby-highlighting";
import RubyCodeEditor from "./ruby-code-editor";

vi.mock("../../ruby-highlighting", () => ({ highlightRuby: vi.fn() }));
beforeEach(() => vi.resetAllMocks());
afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.theme;
});

function EditableCode({ initial }: { initial: string }) {
  const [code, setCode] = useState(initial);
  return (
    <>
      <label htmlFor="test-code">Ruby code</label>
      <RubyCodeEditor
        id="test-code"
        code={code}
        readOnly={false}
        onChange={setCode}
      />
    </>
  );
}

describe("RubyCodeEditor", () => {
  it("renders the shared Monaco classes instead of maintaining another palette", async () => {
    // Arrange
    const code = 'puts "map"';
    vi.mocked(highlightRuby).mockResolvedValue([
      { text: "puts ", className: "mtk1" },
      { text: '"map"', className: "mtk5" },
    ]);
    const sut = <EditableCode initial={code} />;
    // Act
    const { container } = render(sut);
    await waitFor(() =>
      expect(container.querySelector(".mtk5")).not.toBeNull(),
    );
    const got = Array.from(
      container.querySelectorAll("pre code > span"),
      (node) => ({ text: node.textContent, className: node.className }),
    );
    // Assert
    expect(got).toEqual([
      { text: "puts ", className: "mtk1" },
      { text: '"map"', className: "mtk5" },
    ]);
  });

  it.each([
    { code: 'puts "<img src=x onerror=alert(1)>"\n' },
    {
      code: "text = <<~NOTE\n\t#{1 + 2} & <script>alert(1)</script>\nNOTE\n\n",
    },
    { code: "" },
    { code: 'def greeting(name)\n  "Hello #{na' },
    { code: "values = [1,\n\t2, " },
    { code: "words = %w[map pen]\np words\n" },
  ])("preserves exact source and escapes markup: $code", async ({ code }) => {
    // Arrange
    vi.mocked(highlightRuby).mockResolvedValue([
      { text: code, className: "mtk1" },
    ]);
    const sut = <EditableCode initial={code} />;
    // Act
    const { container, getByRole } = render(sut);
    await waitFor(() =>
      expect(container.querySelector(".mtk1")).not.toBeNull(),
    );
    const got = {
      value: (
        getByRole("textbox", { name: "Ruby code" }) as HTMLTextAreaElement
      ).value,
      highlighted: container.querySelector("pre code")?.textContent,
      executableMarkup: container.querySelectorAll("img, script").length,
    };
    // Assert
    expect(got).toEqual({
      value: code,
      highlighted: code,
      executableMarkup: 0,
    });
  });

  it("ignores a delayed old result after an edit", async () => {
    // Arrange
    let finish!: (tokens: RubyHighlightToken[]) => void;
    const old = new Promise<RubyHighlightToken[]>((resolve) => {
      finish = resolve;
    });
    vi.mocked(highlightRuby)
      .mockReturnValueOnce(old)
      .mockResolvedValueOnce([{ text: 'puts "new"', className: "mtk5" }]);
    const sut = render(<EditableCode initial={'puts "old"'} />);
    await waitFor(() => expect(highlightRuby).toHaveBeenCalledTimes(1));
    // Act
    fireEvent.change(sut.getByRole("textbox", { name: "Ruby code" }), {
      target: { value: 'puts "new"' },
    });
    await waitFor(() =>
      expect(sut.container.querySelector(".mtk5")).not.toBeNull(),
    );
    await act(async () => finish([{ text: 'puts "old"', className: "mtk1" }]));
    const got = {
      source: sut.container.querySelector("pre code")?.textContent,
      value: (
        sut.getByRole("textbox", { name: "Ruby code" }) as HTMLTextAreaElement
      ).value,
    };
    // Assert
    expect(got).toEqual({ source: 'puts "new"', value: 'puts "new"' });
  });

  it("updates shared theme tokens when the page theme changes", async () => {
    // Arrange
    vi.mocked(highlightRuby)
      .mockResolvedValueOnce([{ text: "map", className: "mtk1" }])
      .mockResolvedValueOnce([{ text: "map", className: "mtk2" }]);
    const sut = render(<EditableCode initial="map" />);
    await waitFor(() =>
      expect(sut.container.querySelector(".mtk1")).not.toBeNull(),
    );
    // Act
    await act(async () => {
      document.documentElement.dataset.theme = "dark";
    });
    await waitFor(() =>
      expect(sut.container.querySelector(".mtk2")).not.toBeNull(),
    );
    const got = {
      text: sut.container.querySelector("pre code")?.textContent,
      calls: vi.mocked(highlightRuby).mock.calls,
    };
    // Assert
    expect(got).toEqual({
      text: "map",
      calls: [
        ["map", "light"],
        ["map", "dark"],
      ],
    });
  });

  it("keeps editing available if highlighting fails", async () => {
    // Arrange
    vi.mocked(highlightRuby).mockRejectedValue(new Error("Chunk unavailable"));
    const sut = render(<EditableCode initial={'puts "map"'} />);
    await waitFor(() =>
      expect(highlightRuby).toHaveBeenCalledWith('puts "map"', "light"),
    );
    // Act
    fireEvent.change(sut.getByRole("textbox", { name: "Ruby code" }), {
      target: { value: 'puts "ticket"' },
    });
    await waitFor(() =>
      expect(highlightRuby).toHaveBeenCalledWith('puts "ticket"', "light"),
    );
    const got = {
      source: sut.container.querySelector("pre code")?.textContent,
      value: (
        sut.getByRole("textbox", { name: "Ruby code" }) as HTMLTextAreaElement
      ).value,
    };
    // Assert
    expect(got).toEqual({ source: 'puts "ticket"', value: 'puts "ticket"' });
  });

  it("keeps a readable native fallback on the server without loading Monaco", () => {
    // Arrange
    const code = 'puts "map"';
    const sut = (
      <>
        <label htmlFor="server-code">Ruby code</label>
        <RubyCodeEditor
          id="server-code"
          code={code}
          readOnly={true}
          onChange={() => {}}
        />
      </>
    );
    // Act
    const html = renderToStaticMarkup(sut);
    const document = new DOMParser().parseFromString(html, "text/html");
    const input = document.querySelector("textarea")!;
    const got = {
      value: input.value,
      readOnly: input.readOnly,
      label: document.querySelector("label")?.htmlFor,
      duplicateHidden: document
        .querySelector("pre")
        ?.getAttribute("aria-hidden"),
      enhanced: document
        .querySelector(".ruby-code-editor")
        ?.classList.contains("highlighted"),
      highlighterCalls: vi.mocked(highlightRuby).mock.calls.length,
    };
    // Assert
    expect(got).toEqual({
      value: code,
      readOnly: true,
      label: "server-code",
      duplicateHidden: "true",
      enhanced: false,
      highlighterCalls: 0,
    });
  });
});
