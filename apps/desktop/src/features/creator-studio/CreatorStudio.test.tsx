import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { CreatorStudio } from "./CreatorStudio";

describe("Creator Studio prototype", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("shows separate reference and practice sources with traceable evidence", async () => {
    render(<CreatorStudio />);
    expect(await screen.findByRole("heading", { name: "六维表达画像" })).toBeInTheDocument();
    expect(screen.getByText("参考学习与个人实践分开管理")).toBeInTheDocument();
    expect(screen.getByText("来源片段 / 分析依据")).toBeInTheDocument();
    expect(screen.getByText(/城市观察/)).toBeInTheDocument();
  });

  it("requires a reason before accepting evidence", async () => {
    render(<CreatorStudio />);
    const accept = await screen.findByRole("button", { name: "记录为个人偏好候选" });
    expect(accept).toBeDisabled();
    fireEvent.change(screen.getByLabelText("审核原因（必填，形成反馈记录）"), {
      target: { value: "符合我的表达习惯，但需要更多作品验证。" },
    });
    expect(accept).toBeEnabled();
    fireEvent.click(accept);
    await waitFor(() => expect(screen.getByText("已采纳")).toBeInTheDocument());
  });

  it("imports source metadata without claiming media analysis", async () => {
    render(<CreatorStudio />);
    fireEvent.click(screen.getByRole("button", { name: "导入作品" }));
    fireEvent.change(screen.getByLabelText("作品名称"), { target: { value: "测试作品" } });
    fireEvent.change(screen.getByLabelText("来源与授权范围"), {
      target: { value: "本人原创，可用于分析。" },
    });
    const file = new File(["sample"], "sample.mp4", { type: "video/mp4" });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "创建导入记录" }));
    expect(await screen.findByText("测试作品")).toBeInTheDocument();
    expect(screen.getByText(/仅保存导入元数据/)).toBeInTheDocument();
  });
});
