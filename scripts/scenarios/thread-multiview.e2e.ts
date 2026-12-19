/// <reference lib="dom" />
import { expect } from "e2e";
import { test, WEB } from "./t3.ts";

test(
  "Dropping a thread splits the chat and keeps both drafts independent",
  WEB,
  async ({ t3, browser, app }) => {
    const project = await t3.project("demo");
    const first = await t3.thread({
      project,
      title: "Release checklist",
      messages: ["Check the release notes"],
    });
    const second = await t3.thread({
      project,
      title: "Update docs",
      messages: ["Review the guide"],
    });
    await t3.thread({ project, title: "Review changes", messages: ["Review my branch"] });
    await t3.thread({ project, title: "Run checks", messages: ["Check formatting"] });
    const extra = await t3.thread({ project, title: "Polish UI", messages: ["Adjust spacing"] });
    await t3.open(first);
    const row = `[data-sidebar-row$=":${second.threadId}"]`;
    const left = `[data-thread-pane$=":${first.threadId}"]`;
    const right = `[data-thread-pane$=":${second.threadId}"]`;
    const editor = ' [contenteditable="true"]';
    await browser
      .locator(left + editor)
      .first()
      .waitFor();
    await browser.locator(row).waitFor();
    await browser
      .locator(left + editor)
      .first()
      .tap();
    await browser.keyboard.type("First draft");
    const point = await browser.evaluate(
      ({ row, left }) => {
        const start = document.querySelector(row)!.getBoundingClientRect();
        const end = document.querySelector(left)!.getBoundingClientRect();
        return {
          x: start.left + 40,
          y: start.top + start.height / 2,
          tx: end.right - 60,
          ty: end.top + end.height * 0.4,
        };
      },
      { row, left },
    );
    await browser.mouse.move(point.x, point.y);
    await browser.mouse.down();
    await browser.mouse.move(point.x + 15, point.y);
    await browser.mouse.move(point.tx, point.ty);
    await browser.locator("[data-thread-split-preview]").waitFor();
    await app.screenshot("preview");
    await browser.mouse.up();
    await browser
      .locator(right + editor)
      .first()
      .waitFor();
    await browser
      .locator(right + editor)
      .first()
      .tap();
    await browser.keyboard.type("Second draft");
    await app.screenshot("two-chats");
    const values = await browser.evaluate(
      ({ left, right, editor }) =>
        [left, right].map((s) => document.querySelector(s + editor)?.textContent ?? null),
      { left, right, editor },
    );
    expect(values).toEqual(["First draft", "Second draft"]);
    await browser
      .locator(right + ' [aria-label="Thread layout"]')
      .first()
      .tap();
    await browser.locator('[data-slot="menu-item"]').filter({ hasText: "Stacked" }).tap();
    await browser
      .locator('[role="separator"][aria-orientation="horizontal"][aria-label="Resize views"]')
      .waitFor();
    await app.screenshot("stacked");
    const divider = await browser.evaluate(() => {
      const rect = document.querySelector('[aria-label="Resize views"]')!.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });
    await browser.mouse.move(divider.x, divider.y);
    await browser.mouse.down();
    await browser.mouse.move(divider.x, divider.y + 52);
    await browser.mouse.up();
    expect(
      await browser.evaluate(
        () => document.querySelector('[aria-label="Resize views"]')!.getBoundingClientRect().top,
      ),
    ).toBeGreaterThan(divider.y + 30);
    const header = await browser.evaluate(
      ({ left, right }) => {
        const a = document.querySelector(left + " [data-chat-header]")!.getBoundingClientRect();
        const b = document.querySelector(right)!.getBoundingClientRect();
        return { x: a.left + a.width / 2, y: a.top + a.height / 2, other: b.top + b.height / 2 };
      },
      { left, right },
    );
    await browser.mouse.move(header.x, header.y);
    await browser.mouse.down();
    await browser.mouse.move(header.x, header.other);
    await browser.locator("[data-thread-split-preview]").waitFor();
    await browser.mouse.up();
    expect(
      await browser.evaluate((s) => document.querySelector(s)!.getBoundingClientRect().top, left),
    ).toBeGreaterThan(divider.y);

    const layoutMenu = () =>
      browser
        .locator(right + ' [aria-label="Thread layout"]')
        .first()
        .tap();
    const choose = (hasText: string) =>
      browser.locator('[data-slot="menu-item"]').filter({ hasText }).tap();
    await layoutMenu();
    await choose("Focus this view");
    await browser.locator(left).waitFor({ state: "hidden" });
    await browser.keyboard.press("Escape");
    await browser
      .locator(left + editor)
      .first()
      .waitFor();
    await browser
      .locator(right + editor)
      .first()
      .tap();
    await browser.keyboard.press("Enter");
    await browser.locator(right).filter({ hasText: "second fixture turn complete" }).waitFor();
    expect(
      await browser.evaluate((s) => document.querySelector(s)?.textContent ?? null, left + editor),
    ).toBe("First draft");
    for (const name of ["Review changes", "Run checks"]) {
      await layoutMenu();
      await choose(name);
      await browser
        .locator("[data-thread-pane] [data-chat-header]")
        .filter({ hasText: name })
        .first()
        .waitFor();
    }
    await browser.reload();
    await browser
      .locator("[data-thread-pane] [data-chat-header]")
      .filter({ hasText: "Run checks" })
      .first()
      .waitFor();
    await browser
      .locator(left + editor)
      .first()
      .waitFor();
    await browser
      .locator(right + editor)
      .first()
      .waitFor();
    await browser.locator('[data-pane-slot="4"]').first().waitFor();
    await app.screenshot("grid");
    const fifth = await browser.evaluate((selector) => {
      const rect = document.querySelector(selector)!.getBoundingClientRect();
      return { x: rect.left + 40, y: rect.top + rect.height / 2 };
    }, `[data-sidebar-row$=":${extra.threadId}"]`);
    await browser.mouse.move(fifth.x, fifth.y);
    await browser.mouse.down();
    await browser.mouse.move(fifth.x + 15, fifth.y);
    await browser.mouse.move(point.tx, 100);
    await browser.locator('[role="status"]').filter({ hasText: "Close a view" }).first().waitFor();
    await app.screenshot("limit");
    await browser.mouse.up();
    expect(
      await browser.evaluate(() => document.querySelectorAll("[data-thread-pane]").length),
    ).toBe(4);
    await browser
      .locator(right + ' [aria-label="Close view"]')
      .first()
      .tap();
    await browser.locator(right).waitFor({ state: "hidden" });
    expect(
      await browser.evaluate((s) => document.querySelector(s)?.textContent ?? null, left + editor),
    ).toBe("First draft");
  },
);
