import {
  AudioLines,
  Clapperboard,
  FileImage,
  History,
  Lightbulb,
  Quote,
} from "lucide-react";

export type SourceKind = "reference" | "practice";
export type HypothesisState = "hypothesis" | "confirmed" | "rejected";
export type DimensionId = "thinking" | "narrative" | "assets" | "visual" | "audio" | "editing";

export interface WorkSource {
  id: string;
  title: string;
  creator: string;
  kind: SourceKind;
  format: string;
  note: string;
}

export interface StyleHypothesis {
  id: string;
  dimension: DimensionId;
  title: string;
  statement: string;
  confidence: number;
  scope: string;
  sourceIds: string[];
  state: HypothesisState;
  feedback?: string;
}

export interface StyleDimension {
  id: DimensionId;
  title: string;
  subtitle: string;
  icon: typeof Lightbulb;
}

export const dimensions: StyleDimension[] = [
  {
    id: "thinking",
    title: "观点与思考",
    subtitle: "立场、判断、论证与反驳",
    icon: Lightbulb,
  },
  {
    id: "narrative",
    title: "叙事与语言",
    subtitle: "Hook、信息释放、语气与表达密度",
    icon: Quote,
  },
  {
    id: "assets",
    title: "素材选择",
    subtitle: "素材类型、叙事用途与取舍",
    icon: FileImage,
  },
  {
    id: "visual",
    title: "画面与镜头",
    subtitle: "景别、构图、光线与镜头运动",
    icon: Clapperboard,
  },
  {
    id: "audio",
    title: "声音设计",
    subtitle: "旁白、音乐、音效与留白",
    icon: AudioLines,
  },
  {
    id: "editing",
    title: "剪辑与节奏",
    subtitle: "切换频率、信息密度与视听协同",
    icon: History,
  },
];

export const initialSources: WorkSource[] = [
  {
    id: "ref-01",
    title: "城市观察 · 参考样例",
    creator: "参考创作者 A",
    kind: "reference",
    format: "视频 · 08:24",
    note: "用于学习问题切入与论证组织，不代表个人偏好。",
  },
  {
    id: "ref-02",
    title: "产品拆解 · 参考样例",
    creator: "参考创作者 B",
    kind: "reference",
    format: "视频 · 06:12",
    note: "用于观察画面隐喻和声音节奏。",
  },
  {
    id: "own-01",
    title: "我的第一支作品",
    creator: "个人作品",
    kind: "practice",
    format: "视频 · 03:46",
    note: "个人实践样例，当前仅有人工整理的示例证据。",
  },
  {
    id: "own-02",
    title: "我的第二支作品",
    creator: "个人作品",
    kind: "practice",
    format: "脚本 · 1,280 字",
    note: "个人实践样例，尚未经过真实媒体分析。",
  },
];

export const initialHypotheses: StyleHypothesis[] = [
  {
    id: "sty-01",
    dimension: "thinking",
    title: "倾向从常见现象中提出反直觉判断",
    statement:
      "先呈现一个熟悉的社会/生活现象，再指出被忽略的结构性原因，而不是直接给结论。",
    confidence: 78,
    scope: "观点型视频 · 开场与核心论点",
    sourceIds: ["own-01", "own-02"],
    state: "hypothesis",
  },
  {
    id: "sty-02",
    dimension: "narrative",
    title: "开场先抛出具体问题",
    statement: "用具体场景或问题建立观看动机，避免先用抽象概念铺陈。",
    confidence: 84,
    scope: "短视频 · 开场 15–25 秒",
    sourceIds: ["ref-01", "own-01"],
    state: "hypothesis",
  },
  {
    id: "sty-03",
    dimension: "assets",
    title: "观点段落优先使用真实场景",
    statement:
      "论证现实问题时，优先寻找人物行为、环境细节或真实记录，而非连续使用装饰性素材。",
    confidence: 66,
    scope: "观点论证段",
    sourceIds: ["own-01"],
    state: "hypothesis",
  },
  {
    id: "sty-04",
    dimension: "visual",
    title: "偏好克制的构图与自然光",
    statement: "人物或主体保持明确，背景不过度复杂；优先保留自然光和真实空间质感。",
    confidence: 61,
    scope: "人物/环境镜头",
    sourceIds: ["ref-02", "own-01"],
    state: "hypothesis",
  },
  {
    id: "sty-05",
    dimension: "audio",
    title: "旁白关键判断前保留停顿",
    statement:
      "在核心观点前留出短暂停顿，让信息落点更清晰；音乐不持续覆盖所有段落。",
    confidence: 72,
    scope: "旁白与音乐编排",
    sourceIds: ["own-01", "own-02"],
    state: "hypothesis",
  },
  {
    id: "sty-06",
    dimension: "editing",
    title: "信息转折处改变镜头节奏",
    statement:
      "解释段落保持稳定节奏，在反差、结论或情绪变化处通过镜头长度和声音留白形成强调。",
    confidence: 69,
    scope: "段落转折与收尾",
    sourceIds: ["own-01"],
    state: "hypothesis",
  },
];

export const feedbackReasons = [
  "符合我的长期表达偏好",
  "只适用于当前项目",
  "判断不准确",
  "技术或素材限制",
  "版权 / 授权限制",
  "其他原因",
];

export function getImportedFileFormat(file: File): string {
  if (file.type.startsWith("video/")) return "视频文件";
  if (file.type.startsWith("audio/")) return "音频文件";
  if (file.type.startsWith("image/")) return "图片文件";
  return "本地文件";
}
