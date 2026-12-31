import { useRef, type ChangeEvent } from "react";
import { FileAudio, FileImage, FileVideo, Upload } from "lucide-react";
import type { SourceKind, WorkSource } from "../model";

interface SourceLibraryProps {
  sources: WorkSource[];
  sourceKind: SourceKind;
  onSourceKindChange: (kind: SourceKind) => void;
  onImportFiles: (files: FileList | null, kind: SourceKind) => void;
}

function SourceIcon({ format }: { format: string }) {
  if (format.startsWith("视频")) return <FileVideo size={19} />;
  if (format.startsWith("音频")) return <FileAudio size={19} />;
  return <FileImage size={19} />;
}

export function SourceLibrary({
  sources,
  sourceKind,
  onSourceKindChange,
  onImportFiles,
}: SourceLibraryProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const visibleSources = sources.filter((source) => source.kind === sourceKind);
  const practiceCount = sources.filter((source) => source.kind === "practice").length;
  const referenceCount = sources.filter((source) => source.kind === "reference").length;

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    onImportFiles(event.currentTarget.files, sourceKind);
    event.currentTarget.value = "";
  }

  return (
    <div className="source-workspace">
      <div className="source-tabs">
        <button
          className={sourceKind === "practice" ? "selected" : ""}
          type="button"
          onClick={() => onSourceKindChange("practice")}
        >
          <span className="source-dot personal" /> 我的作品{" "}
          <b>{practiceCount}</b>
        </button>
        <button
          className={sourceKind === "reference" ? "selected" : ""}
          type="button"
          onClick={() => onSourceKindChange("reference")}
        >
          <span className="source-dot reference" /> 参考作品{" "}
          <b>{referenceCount}</b>
        </button>
        <button
          className="source-add"
          type="button"
          onClick={() => fileInput.current?.click()}
        >
          <Upload size={14} /> 导入作品
        </button>
        <input
          ref={fileInput}
          aria-label="选择作品文件"
          className="visually-hidden"
          type="file"
          multiple
          accept="video/*,audio/*,image/*,.pdf,.md,.txt,.doc,.docx"
          onChange={handleFileChange}
        />
      </div>

      <div className="source-list">
        {visibleSources.map((source) => (
          <article className="source-item" key={source.id}>
            <div
              className={
                source.kind === "practice"
                  ? "source-art personal-art"
                  : "source-art reference-art"
              }
            >
              <SourceIcon format={source.format} />
            </div>
            <div className="source-info">
              <strong>{source.title}</strong>
              <span>
                {source.creator} · {source.format}
              </span>
              <small>{source.note}</small>
            </div>
            <span
              className={
                source.kind === "practice"
                  ? "source-tag personal-tag"
                  : "source-tag reference-tag"
              }
            >
              {source.kind === "practice" ? "实践学习" : "参考学习"}
            </span>
          </article>
        ))}
        {visibleSources.length === 0 && (
          <p className="empty-state">还没有作品，导入文件后会显示在这里。</p>
        )}
      </div>

      <p className="prototype-footnote">
        原型说明：导入操作目前只读取文件名和类型用于交互验证，不会上传、持久化或分析文件内容。
      </p>
    </div>
  );
}
