import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { CreatorStudio } from "./CreatorStudio";
import { createMockCreatorStudioRepository } from "./mockCreatorStudioRepository";

describe("Creator Studio prototype", () => {
  function renderStudio() {
    return render(<CreatorStudio repository={createMockCreatorStudioRepository()} />);
  }

  it("shows separate reference and practice sources with traceable evidence", async () => {
    renderStudio();
    expect(await screen.findByRole("heading", { name: "六维表达画像" })).toBeInTheDocument();
    expect(screen.getByText("参考学习与个人实践分开管理")).toBeInTheDocument();
    expect(screen.getByText("来源片段 / 分析依据")).toBeInTheDocument();
    expect(screen.getByText(/城市观察/)).toBeInTheDocument();
  });

  it("requires a reason before accepting evidence", async () => {
    renderStudio();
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
    renderStudio();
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
    expect(screen.getByText("待解析 · 仅保存元数据")).toBeInTheDocument();
    expect(screen.getByText(/不会上传文件或执行媒体分析/)).toBeInTheDocument();
  });

  it("only promotes accepted practice evidence from two distinct works", async () => {
    renderStudio();
    fireEvent.click(await screen.findByRole("button", { name: /另一个个人作品也先亮出判断/ }));
    fireEvent.change(screen.getByLabelText("审核原因（必填，形成反馈记录）"), {
      target: { value: "在另一份个人作品中也观察到相同表达习惯。" },
    });
    fireEvent.click(screen.getByRole("button", { name: "记录为个人偏好候选" }));
    const promote = await screen.findByRole("button", { name: "确认为稳定规则" });
    expect(promote).toBeDefined();
    expect(promote).toBeEnabled();
    fireEvent.click(promote!);
    expect(await screen.findByText(/v2 · 确认个人风格规则/)).toBeInTheDocument();
  });
});
