import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CreatorStudio } from "./CreatorStudio";

describe("Creator Studio prototype", () => {
  it("keeps reference and personal works in separate source tabs", () => {
    render(<CreatorStudio onBack={() => undefined} />);

    const sourceList = screen.getByRole("region", { name: "当前作品列表" });

    expect(within(sourceList).getByText("我的第一支作品")).toBeInTheDocument();
    expect(within(sourceList).queryByText("城市观察 · 参考样例")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /参考作品/ }));

    expect(within(sourceList).getByText("城市观察 · 参考样例")).toBeInTheDocument();
    expect(within(sourceList).queryByText("我的第一支作品")).not.toBeInTheDocument();
  });

  it("allows a creator to correct and confirm a style hypothesis", () => {
    render(<CreatorStudio onBack={() => undefined} />);

    fireEvent.click(screen.getByRole("button", { name: "修改判断" }));
    const editor = screen.getByLabelText("修正这条判断");
    fireEvent.change(editor, { target: { value: "这是我修正后的表达偏好。" } });
    fireEvent.click(screen.getByRole("button", { name: "保存修正" }));

    expect(screen.getByText("这是我修正后的表达偏好。")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "确认规则" }));
    expect(screen.getAllByRole("status", { name: "已确认规则" })).toHaveLength(2);
  });

  it("does not promote a project-only request into a permanent rule", () => {
    render(<CreatorStudio onBack={() => undefined} />);

    fireEvent.change(screen.getByLabelText("反馈原因"), { target: { value: "只适用于当前项目" } });
    expect(screen.getByText(/不会更新长期 Creator Profile/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "确认规则" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "仅记录项目反馈" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "仅记录项目反馈" }));

    expect(screen.getByText(/项目反馈：倾向从常见现象中提出反直觉判断/)).toBeInTheDocument();
    expect(screen.getAllByRole("status", { name: "待确认假设" })).toHaveLength(2);
  });

  it("records a rejected hypothesis without deleting its evidence", () => {
    render(<CreatorStudio onBack={() => undefined} />);

    fireEvent.click(screen.getByRole("button", { name: "拒绝判断" }));

    expect(screen.getAllByRole("status", { name: "已拒绝" })).toHaveLength(2);
    expect(
      screen.getAllByText("个人实践：可作为个人偏好假设的证据，仍需跨作品验证或本人确认。"),
    ).toHaveLength(2);
  });
});
