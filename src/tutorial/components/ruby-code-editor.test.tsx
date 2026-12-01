import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { useState } from "react";
import RubyCodeEditor from "./ruby-code-editor";

afterEach(cleanup);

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
  it.each([
    {
      code: 'def greeting\n  "map" # note\n  2\nend',
      keywords: ["def", "end"],
      strings: ['"map"'],
      numbers: ["2"],
      comments: ["# note"],
    },
    {
      code: 'class Parcel\n  "ticket" # item\n  42\nend',
      keywords: ["class", "end"],
      strings: ['"ticket"'],
      numbers: ["42"],
      comments: ["# item"],
    },
    {
      code: "output = `pwd`",
      keywords: [],
      strings: ["`pwd`"],
      numbers: [],
      comments: [],
    },
  ])(
    "colors Ruby constructs without changing the source: $code",
    ({ code, keywords, strings, numbers, comments }) => {
      // Arrange
      const sut = <EditableCode initial={code} />;
      // Act
      const { container } = render(sut);
      const got = {
        source: container.querySelector("pre code")?.textContent,
        keywords: Array.from(
          container.querySelectorAll(".token.keyword"),
          (node) => node.textContent,
        ),
        strings: Array.from(
          container.querySelectorAll(".token.string"),
          (node) => node.textContent,
        ),
        numbers: Array.from(
          container.querySelectorAll(".token.number"),
          (node) => node.textContent,
        ),
        comments: Array.from(
          container.querySelectorAll(".token.comment"),
          (node) => node.textContent,
        ),
      };
      // Assert
      expect(got).toEqual({
        source: code,
        keywords,
        strings,
        numbers,
        comments,
      });
    },
  );

  it.each([
    { code: 'puts "<img src=x onerror=alert(1)>"\n' },
    {
      code: "text = <<~NOTE\n\t#{1 + 2} & <script>alert(1)</script>\nNOTE\n\n",
    },
    { code: "" },
    { code: 'def greeting(name)\n  "Hello #{na' },
    { code: "values = [1,\n\t2, " },
    { code: "words = %w[map pen]\np words\n" },
  ])("preserves exact source and escapes markup: $code", ({ code }) => {
    // Arrange
    const sut = <EditableCode initial={code} />;
    // Act
    const { container, getByRole } = render(sut);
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

  it("updates the highlighted source after a native edit", () => {
    // Arrange
    const sut = render(<EditableCode initial={'puts "map"'} />);
    const edited = 'puts "ticket"\n';
    // Act
    fireEvent.change(sut.getByRole("textbox", { name: "Ruby code" }), {
      target: { value: edited },
    });
    const got = {
      source: sut.container.querySelector("pre code")?.textContent,
      string: sut.container.querySelector(".token.string")?.textContent,
    };
    // Assert
    expect(got).toEqual({ source: edited, string: '"ticket"' });
  });

  it("keeps a readable, labelled native fallback in server-rendered markup", () => {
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
      id: input.id,
      label: document.querySelector("label")?.htmlFor,
      duplicateHidden: document
        .querySelector("pre")
        ?.getAttribute("aria-hidden"),
      enhanced: document
        .querySelector(".ruby-code-editor")
        ?.classList.contains("highlighted"),
    };
    // Assert
    expect(got).toEqual({
      value: code,
      readOnly: true,
      id: "server-code",
      label: "server-code",
      duplicateHidden: "true",
      enhanced: false,
    });
  });
});
