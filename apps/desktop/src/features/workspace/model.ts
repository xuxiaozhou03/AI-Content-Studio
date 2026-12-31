import type { ScriptDocument } from "../script-studio/model";

export type WorkspaceStage = "brief" | "thesis" | "narrative" | "script" | "preview" | "delivery";

export interface ProjectSummary {
  id: string;
  title: string;
  description: string;
  creatorId: string;
  creatorName: string;
  status: "创作中" | "待审核" | "已交付";
  progress: number;
  updatedAt: string;
  accent: "violet" | "blue" | "orange";
}

export interface CreatorSummary {
  id: string;
  name: string;
  tagline: string;
  focus: string;
  works: number;
  rules: number;
  accent: "violet" | "blue" | "orange";
}

export interface AiSelectionContext {
  label: string;
  text: string;
  projectId?: string;
  projectTitle?: string;
  creatorId?: string;
  stage?: WorkspaceStage;
  targetId?: string;
}

export interface ProjectVersion {
  id: string;
  projectId: string;
  createdAt: string;
  label: string;
  document: ScriptDocument | null;
}

export interface WorkspaceSnapshot {
  schemaVersion: 1;
  projects: ProjectSummary[];
  scriptDocuments: Record<string, ScriptDocument | null>;
  versionHistory: Record<string, ProjectVersion[]>;
}

export const initialCreators: CreatorSummary[] = [
  {
    id: "creator-a",
    name: "创作者 A",
    tagline: "观点鲜明 · 知识表达",
    focus: "擅长把复杂问题拆解成清晰、有冲突的观点。",
    works: 18,
    rules: 12,
    accent: "violet",
  },
  {
    id: "creator-b",
    name: "创作者 B",
    tagline: "故事叙事 · 情绪细腻",
    focus: "通过人物、细节和情绪变化建立叙事。",
    works: 9,
    rules: 7,
    accent: "blue",
  },
  {
    id: "creator-c",
    name: "创作者 C",
    tagline: "商业洞察 · 高信息密度",
    focus: "强调事实、论证、案例和高密度信息组织。",
    works: 14,
    rules: 10,
    accent: "orange",
  },
];

export const initialProjects: ProjectSummary[] = [
  {
    id: "project-focus",
    title: "为什么越忙，越难专注？",
    description: "从注意力被切碎的日常体验，解释现代人的专注困境。",
    creatorId: "creator-a",
    creatorName: "创作者 A",
    status: "创作中",
    progress: 42,
    updatedAt: "今天更新",
    accent: "violet",
  },
  {
    id: "project-story",
    title: "一座城市如何记住它的过去",
    description: "用城市空间、人物记忆和档案影像讲述地方故事。",
    creatorId: "creator-b",
    creatorName: "创作者 B",
    status: "待审核",
    progress: 68,
    updatedAt: "昨天更新",
    accent: "blue",
  },
  {
    id: "project-business",
    title: "普通人如何理解商业周期",
    description: "用具体案例解释周期变化如何影响日常选择。",
    creatorId: "creator-c",
    creatorName: "创作者 C",
    status: "已交付",
    progress: 100,
    updatedAt: "12 月 28 日",
    accent: "orange",
  },
];
