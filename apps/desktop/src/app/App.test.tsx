import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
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

  it("opens Visual & Audio Direction from the primary navigation", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "视听方案" }));

    expect(screen.getByRole("heading", { name: "视听方案" })).toBeInTheDocument();
  });
});
