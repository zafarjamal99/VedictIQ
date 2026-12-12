"use client";

import React, { useMemo } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { cpp } from "@codemirror/lang-cpp";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { EditorView } from "@codemirror/view";
import { useTheme } from "@/components/layout/theme-provider";
import type { ProgrammingLanguage } from "@/types/audit";

const verdictLightTheme = EditorView.theme(
  {
    "&": {
      backgroundColor: "#FFFFFF",
      color: "#000000",
      fontSize: "13px",
      fontFamily: "var(--font-geist-mono), ui-monospace, monospace",
    },
    ".cm-content": {
      caretColor: "#000000",
      padding: "12px 0",
    },
    ".cm-gutters": {
      backgroundColor: "#F6F6F6",
      color: "#757575",
      borderRight: "1px solid #E8E8E8",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "#EEEEEE",
      color: "#000000",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(0, 0, 0, 0.03)",
    },
    "&.cm-focused .cm-selectionBackground, ::selection": {
      backgroundColor: "rgba(0, 0, 0, 0.12)",
    },
  },
  { dark: false },
);

const verdictDarkTheme = EditorView.theme(
  {
    "&": {
      backgroundColor: "#090909",
      color: "#F5F5F5",
      fontSize: "13px",
      fontFamily: "var(--font-geist-mono), ui-monospace, monospace",
    },
    ".cm-content": {
      caretColor: "#FFFFFF",
      padding: "12px 0",
    },
    ".cm-gutters": {
      backgroundColor: "#111111",
      color: "#909090",
      borderRight: "1px solid #242424",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "#181818",
      color: "#F5F5F5",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(255, 255, 255, 0.04)",
    },
    "&.cm-focused .cm-selectionBackground, ::selection": {
      backgroundColor: "rgba(255, 255, 255, 0.16)",
    },
  },
  { dark: true },
);

export function ReferenceCodeEditor({
  value,
  onChange,
  language,
}: {
  value: string;
  onChange: (next: string) => void;
  language: ProgrammingLanguage;
}) {
  const { theme } = useTheme();

  const extensions = useMemo(() => {
    const base = [EditorView.lineWrapping];
    switch (language) {
      case "cpp":
        return [...base, cpp()];
      case "python":
        return [...base, python()];
      case "java":
        return [...base, java()];
      case "javascript":
        return [...base, javascript()];
      default:
        return base;
    }
  }, [language]);

  return (
    <div className="overflow-hidden rounded-[6px] border border-[var(--border-standard)]">
      <CodeMirror
        value={value}
        height="360px"
        theme={theme === "dark" ? verdictDarkTheme : verdictLightTheme}
        extensions={extensions}
        onChange={onChange}
        basicSetup={{
          lineNumbers: true,
          foldGutter: true,
          highlightActiveLine: true,
          autocompletion: false,
        }}
        placeholder="// Paste your source code here (static review only — never executed on server)"
      />
    </div>
  );
}
