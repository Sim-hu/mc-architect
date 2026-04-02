import { describe, expect, it, vi } from "vitest";
import { createCommandRegistry, parseCommand } from "./commands.ts";
import type { BotConnection } from "./connection.ts";

describe("parseCommand", () => {
  it("!buildコマンドをパースする", () => {
    const cmd = parseCommand("!build 石レンガの家");
    expect(cmd).not.toBeNull();
    expect(cmd?.command).toBe("build");
    expect(cmd?.args).toEqual(["石レンガの家"]);
  });

  it("!build-at コマンドをパースする", () => {
    const cmd = parseCommand("!build-at 100 64 200 小さな小屋");
    expect(cmd).not.toBeNull();
    expect(cmd?.command).toBe("build-at");
    expect(cmd?.args).toEqual(["100", "64", "200", "小さな小屋"]);
  });

  it("!pauseコマンドをパースする", () => {
    const cmd = parseCommand("!pause");
    expect(cmd?.command).toBe("pause");
    expect(cmd?.args).toEqual([]);
  });

  it("コマンドでないメッセージはnullを返す", () => {
    expect(parseCommand("hello")).toBeNull();
    expect(parseCommand("")).toBeNull();
    expect(parseCommand("普通の会話")).toBeNull();
  });

  it("!のみの場合はnullを返す", () => {
    expect(parseCommand("!")).toBeNull();
  });
});

describe("createCommandRegistry", () => {
  function mockConnection(): BotConnection {
    return {
      bot: {} as BotConnection["bot"],
      disconnect: vi.fn(),
      onChat: vi.fn(),
      sendChat: vi.fn(),
    };
  }

  it("登録したコマンドを実行する", async () => {
    const registry = createCommandRegistry();
    const handler = vi.fn();
    registry.register("test", handler);

    const conn = mockConnection();
    await registry.handle("player1", "!test arg1 arg2", conn);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({
        command: "test",
        args: ["arg1", "arg2"],
        username: "player1",
      }),
      conn,
    );
  });

  it("未登録コマンドでメッセージを送信する", async () => {
    const registry = createCommandRegistry();
    const conn = mockConnection();

    await registry.handle("player1", "!unknown", conn);
    expect(conn.sendChat).toHaveBeenCalledWith("不明なコマンド: !unknown");
  });

  it("コマンドでないメッセージは無視する", async () => {
    const registry = createCommandRegistry();
    const conn = mockConnection();

    await registry.handle("player1", "hello world", conn);
    expect(conn.sendChat).not.toHaveBeenCalled();
  });
});
