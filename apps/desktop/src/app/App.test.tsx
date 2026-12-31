import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { App } from "./App";
vi.mock("../services/runtime", () => ({
  getRuntimeStatus: vi.fn().mockResolvedValue({ state: "stopped", message: "运行时尚未启动。" }),
  startRuntime: vi.fn(),
  stopRuntime: vi.fn(),
}));
describe("desktop workspace", () => {
  it("renders creator workspace and runtime controls", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "让观点，成为作品。" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "本地运行时状态" })).toBeInTheDocument();
    expect(screen.getAllByText("脚本与分镜")).toHaveLength(2);
  });

  it("opens the Creator Studio from primary navigation", async () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "创作者档案" }));
    expect(await screen.findByRole("heading", { name: "六维表达画像" })).toBeInTheDocument();
  });

  it("opens Script & Storyboard from primary navigation", async () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "脚本与分镜" }));
    expect(await screen.findByRole("heading", { name: "脚本与分镜" })).toBeInTheDocument();
  });
});
