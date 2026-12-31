import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { App } from "./App";

vi.mock("../services/runtime", () => ({
  getRuntimeStatus: vi.fn().mockResolvedValue({
    state: "stopped",
    message: "运行时尚未启动。",
  }),
  startRuntime: vi.fn(),
  stopRuntime: vi.fn(),
}));

describe("desktop workspace", () => {
  it("renders the workspace shell and runtime controls", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "让观点，成为作品。" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "本地运行时状态" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "主导航" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "创作者档案" })).toBeEnabled();
  });

  it("opens Script Studio from the primary navigation", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "脚本与分镜" }));

    expect(screen.getByRole("heading", { name: "脚本与分镜" })).toBeInTheDocument();
    expect(screen.getByText(/生成内容为确定性 Mock 模板/)).toBeInTheDocument();
  });

  it("opens Creator Studio from the primary navigation", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "创作者档案" }));

    expect(screen.getByRole("heading", { name: "创作者档案" })).toBeInTheDocument();
    expect(screen.getByText("参考学习与个人实践，始终分开")).toBeInTheDocument();
  });

  it("passes the generated script into the visual and audio scene map", async () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "脚本与分镜" }));
    fireEvent.change(screen.getByLabelText("主题 / 要讨论的问题"), {
      target: { value: "为什么越忙越难专注" },
    });
    fireEvent.change(screen.getByLabelText("你的核心观点 / 立场"), {
      target: { value: "问题不只是任务太多，而是注意力被持续切碎。" },
    });
    fireEvent.click(screen.getByRole("button", { name: /生成观点结构/ }));
    fireEvent.click(screen.getByRole("button", { name: /设计叙事结构/ }));
    fireEvent.click(screen.getByRole("button", { name: /生成脚本与镜头需求/ }));

    fireEvent.click(screen.getByRole("button", { name: "视听方案" }));
    fireEvent.click(await screen.findByRole("button", { name: /场景映射/ }));

    expect(await screen.findByRole("heading", { name: "Hook：具体问题" })).toBeInTheDocument();
    const narrationSource = screen.getByText("脚本旁白").parentElement;
    if (!narrationSource) {
      throw new Error("The source narration container should be rendered.");
    }
    expect(within(narrationSource).getByText(/你有没有认真想过/)).toBeInTheDocument();
  });
});
