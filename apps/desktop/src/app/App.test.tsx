import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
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
    expect(screen.getByRole("button", { name: "创作者档案" })).toBeDisabled();
  });
});
