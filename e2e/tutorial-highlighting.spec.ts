import { expect, test } from "@playwright/test";

for (const theme of [
  {
    mode: "light",
    keyword: "rgb(0, 0, 255)",
    string: "rgb(163, 21, 21)",
    number: "rgb(9, 134, 88)",
    comment: "rgb(0, 128, 0)",
  },
  {
    mode: "dark",
    keyword: "rgb(86, 156, 214)",
    string: "rgb(206, 145, 120)",
    number: "rgb(181, 206, 168)",
    comment: "rgb(96, 139, 78)",
  },
]) {
  test(`Ruby highlighting matches the full Playground in ${theme.mode} mode`, async ({
    page,
    context,
  }) => {
    await page.addInitScript(
      (mode) => localStorage.setItem("chakra-ui-color-mode", mode),
      theme.mode,
    );
    await page.goto("/tutorial/4.0/methods/");
    const editor = page.getByRole("textbox", { name: "Ruby code" });
    await expect(editor).toBeEditable();
    const code = 'def greeting\n  2 # note\n  "map"\nend\nputs greeting';
    await editor.fill(code);
    const highlighted = page.locator(".ruby-highlight");
    await expect(highlighted).toBeVisible();
    await expect(highlighted.locator("code")).toHaveJSProperty(
      "textContent",
      code,
    );
    const cases = [
      { text: /^def$/, color: theme.keyword },
      { text: /^"map"$/, color: theme.string },
      { text: /^2$/, color: theme.number },
      { text: /^#\snote$/, color: theme.comment },
    ];
    for (const item of cases) {
      await expect(
        highlighted.locator("code > span").filter({ hasText: item.text }),
      ).toHaveCSS("color", item.color);
    }
    await editor.selectText();
    expect(
      await editor.evaluate((el) => ({
        start: (el as HTMLTextAreaElement).selectionStart,
        end: (el as HTMLTextAreaElement).selectionEnd,
        selectedColor: getComputedStyle(el, "::selection").color,
      })),
    ).toEqual({
      start: 0,
      end: code.length,
      selectedColor:
        theme.mode === "light" ? "rgb(0, 0, 0)" : "rgb(212, 212, 212)",
    });
    await expect(highlighted).toHaveAttribute("aria-hidden", "true");
    await expect(page.getByTestId("lesson-output")).toHaveText(
      "Run the code to see what happens.",
    );
    await page.getByRole("button", { name: "Run code", exact: true }).click();
    await expect(page.getByTestId("lesson-output")).toHaveText("map");
    const popup = context.waitForEvent("page");
    await page
      .getByRole("link", { name: "Continue in full Playground" })
      .click();
    const full = await popup;
    await expect(full.locator(".monaco-editor .view-lines")).toBeVisible();
    for (const item of cases) {
      // Compare actual rendered tokens, not a second hand-maintained tutorial palette.
      await expect(
        full
          .locator('.view-lines span[class*="mtk"]')
          .filter({ hasText: item.text }),
      ).toHaveCSS("color", item.color);
    }
    const tutorialBackground = await page
      .locator(".ruby-code-editor")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    await expect(full.locator(".monaco-editor").first()).toHaveCSS(
      "background-color",
      tutorialBackground,
    );
    await full.close();
    await page
      .getByRole("checkbox", { name: "Light theme" })
      .setChecked(theme.mode !== "light");
    await expect(
      highlighted.locator("code > span").filter({ hasText: /^def$/ }),
    ).toHaveCSS(
      "color",
      theme.mode === "light" ? "rgb(86, 156, 214)" : "rgb(0, 0, 255)",
    );
    await expect(editor).toHaveValue(code);
  });
}

test("editing and execution survive a failed shared-highlighter download", async ({
  page,
}) => {
  await page.route("**/*ruby-highlighting*", (route) => route.abort());
  const requested = page.waitForRequest((request) =>
    request.url().includes("ruby-highlighting"),
  );
  await page.goto("/tutorial/4.0/strings/");
  await requested;
  const editor = page.getByRole("textbox", { name: "Ruby code" });
  await expect(editor).toBeEditable();
  await editor.fill('puts "fallback"');
  await expect(page.locator(".ruby-highlight")).not.toBeVisible();
  await page.getByRole("button", { name: "Run code", exact: true }).click();
  await expect(page.getByTestId("lesson-output")).toHaveText("fallback");
});

test("highlighting follows sample drafts and Unicode edits without rewriting code", async ({
  page,
}) => {
  await page.goto("/tutorial/4.0/strings/");
  const editor = page.getByRole("textbox", { name: "Ruby code" });
  await expect(editor).toBeEditable();
  const code = 'name = "日本語 🍵"\nputs "#{name} <tag> & text"\n\n';
  await editor.fill(code);
  await page.getByRole("button", { name: /^Try / }).first().click();
  await expect(editor).not.toHaveValue(code);
  await page.getByRole("button", { name: "Example", exact: true }).click();
  await expect(editor).toHaveValue(code);
  await expect(page.locator(".ruby-highlight code")).toHaveJSProperty(
    "textContent",
    code,
  );
  await page.getByRole("button", { name: "Run code", exact: true }).click();
  await expect(page.getByTestId("lesson-output")).toHaveText(
    "日本語 🍵 <tag> & text",
  );
});

test("IME composition stays visible and restores highlighting after committing Japanese text", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/tutorial/4.0/strings/");
  const editor = page.getByRole("textbox", { name: "Ruby code" });
  await expect(editor).toBeEditable();
  await editor.fill('puts ""');
  await editor.press("End");
  await editor.press("ArrowLeft");
  await editor.dispatchEvent("compositionstart");
  await expect(page.locator(".ruby-highlight")).not.toBeVisible();
  await expect(editor).toHaveCSS("color", "rgb(0, 0, 0)");
  await page.keyboard.insertText("日本語");
  await editor.dispatchEvent("compositionend", { data: "日本語" });
  await expect(page.locator(".ruby-highlight")).toBeVisible();
  await expect(page.locator(".ruby-highlight code")).toHaveJSProperty(
    "textContent",
    'puts "日本語"',
  );
  await page.getByRole("button", { name: "Run code", exact: true }).click();
  await expect(page.getByTestId("lesson-output")).toHaveText("日本語");
});

test("forced colors uses readable native text instead of a transparent overlay", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active", colorScheme: "light" });
  await page.goto("/tutorial/4.0/strings/");
  const editor = page.getByRole("textbox", { name: "Ruby code" });
  await expect(editor).toBeEditable();
  await editor.fill('puts "plain"');
  await expect(page.locator(".ruby-highlight")).not.toBeVisible();
  await expect(editor).toHaveCSS("color", "rgb(0, 0, 0)");
  await page.getByRole("button", { name: "Run code", exact: true }).click();
  await expect(page.getByTestId("lesson-output")).toHaveText("plain");
});

for (const viewport of [
  { width: 1280, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`highlight viewport stays aligned through wrapping, scrolling and resizing at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/tutorial/4.0/strings/");
    const editor = page.getByRole("textbox", { name: "Ruby code" });
    await expect(editor).toBeEditable();
    const code =
      Array.from(
        { length: 60 },
        (_, index) =>
          `\tputs "行 ${index}: a long string with 日本語 and spaces ${"text ".repeat(16)}"`,
      ).join("\n") + "\n";
    await editor.fill(code);
    await editor.evaluate((element) => {
      element.style.height = "360px";
      element.scrollTop = 180;
    });
    await expect
      .poll(() =>
        editor.evaluate((element) => {
          const pre = element.parentElement!.querySelector("pre")!;
          const inputStyle = getComputedStyle(element);
          const preStyle = getComputedStyle(pre);
          return {
            sameWidth: pre.clientWidth === element.clientWidth,
            sameHeight: pre.clientHeight === element.clientHeight,
            fontMatches: inputStyle.font === preStyle.font,
            paddingMatches: inputStyle.padding === preStyle.padding,
            whitespaceMatches: inputStyle.whiteSpace === preStyle.whiteSpace,
            inputScroll: element.scrollTop,
            highlightScroll: pre.scrollTop,
          };
        }),
      )
      .toEqual({
        sameWidth: true,
        sameHeight: true,
        fontMatches: true,
        paddingMatches: true,
        whitespaceMatches: true,
        inputScroll: 180,
        highlightScroll: 180,
      });
    await expect(page.locator(".ruby-highlight code")).toHaveJSProperty(
      "textContent",
      code,
    );
    const nextViewport = {
      width: viewport.width === 390 ? 480 : 1000,
      height: viewport.height,
    };
    await page.setViewportSize(nextViewport);
    await expect
      .poll(() =>
        editor.evaluate(
          (element) =>
            element.clientWidth ===
            element.parentElement!.querySelector("pre")!.clientWidth,
        ),
      )
      .toBe(true);
  });
}
