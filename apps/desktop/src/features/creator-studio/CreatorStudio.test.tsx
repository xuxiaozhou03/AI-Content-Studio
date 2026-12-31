import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CreatorStudio } from "./CreatorStudio";

describe("Creator Studio prototype", () => {
  it("keeps reference and personal works in separate source tabs", () => {
    render(<CreatorStudio onBack={() => undefined} />);

    expect(screen.getByText("我的第一支作品")).toBeInTheDocument();
    expect(screen.queryByText("城市观察 · 参考样例")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /参考作品/ }));

    expect(screen.getByText("城市观察 · 参考样例")).toBeInTheDocument();
    expect(screen.queryByText("我的第一支作品")).not.toBeInTheDocument();
  });

  it("allows a creator to correct and confirm a style hypothesis", () => {
    render(<CreatorStudio onBack={() => undefined} />);

    fireEvent.click(screen.getByRole("button", { name: "修改判断" }));
    const editor = screen.getByLabelText("修正这条判断");
    fireEvent.change(editor, { target: { value: "这是我修正后的表达偏好。" } });
    fireEvent.click(screen.getByRole("button", { name: "保存修正" }));

    expect(screen.getByText("这是我修正后的表达偏好。")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "确认规则" }));
    expect(screen.getByText("已确认规则")).toBeInTheDocument();
  });

  it("does not promote a project-only request into a permanent rule", () => {
    render(<CreatorStudio onBack={() => undefined} />);

    fireEvent.change(screen.getByLabelText("反馈原因"), { target: { value: "只适用于当前项目" } });
    expect(screen.getByText(/不会更新长期 Creator Profile/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "确认规则" })).toBeDisabled();
  });

  it("records a rejected hypothesis without deleting its evidence", () => {
    render(<CreatorStudio onBack={() => undefined} />);

    const evidenceBefore = screen.getByText("依据与来源").parentElement?.parentElement;
    fireEvent.click(screen.getByRole("button", { name: "拒绝判断" }));

    expect(screen.getByText("已拒绝")).toBeInTheDocument();
    expect(screen.getByText("个人实践：可作为个人偏好假设的证据，仍需跨作品验证或本人确认。")).toBeInTheDocument();
    expect(evidenceBefore).toBeTruthy();
  });
});
