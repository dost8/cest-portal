"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Strikethrough,
  Underline as UnderlineIcon,
  Code,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useEffect } from "react";

interface MessageEditorProps {
  value: string;
  onChange: (html: string) => void;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  setEditorRef?: (editor: any) => void;
}

export function MessageEditor({
  value,
  onChange,
  onKeyDown,
  placeholder,
  disabled,
  autoFocus,
  setEditorRef,
}: MessageEditorProps) {
  const editor = useEditor({
    extensions: [StarterKit, Underline],
    content: value,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
    editorProps: {
      attributes: {
        class:
          "prose prose-sm dark:prose-invert focus:outline-none min-h-[40px] max-h-[150px] overflow-y-auto w-full bg-transparent px-3 py-2 text-sm placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
      },
      handleKeyDown: (view, event) => {
        // Custom handling to bubble up keydown events (like Enter to send)
        if (onKeyDown) {
          // React SyntheticEvent is expected by onKeyDown, but Tiptap gives native KeyboardEvent
          // We can wrap it or just pass a mock-ish object if needed,
          // but for simple checks like e.key === 'Enter', the native event works in most handlers
          // IF the handler expects a React.KeyboardEvent, we might need to cast.
          onKeyDown(event as unknown as React.KeyboardEvent);
        }
        return false; // Let default behavior happen (unless we prevented default in onKeyDown)
      },
    },
    editable: !disabled,
    autofocus: autoFocus ? "end" : false,
  });

  useEffect(() => {
    if (editor && setEditorRef) {
      setEditorRef(editor);
    }
  }, [editor, setEditorRef]);

  useEffect(() => {
    // Sync external value changes (e.g. clearing input after send)
    if (editor && value === "" && editor.getText() !== "") {
      editor.commands.clearContent();
    }
  }, [value, editor]);

  if (!editor) {
    return null;
  }

  const toggleBold = () => editor.chain().focus().toggleBold().run();
  const toggleItalic = () => editor.chain().focus().toggleItalic().run();
  const toggleUnderline = () => editor.chain().focus().toggleUnderline().run();
  const toggleStrike = () => editor.chain().focus().toggleStrike().run();
  const toggleBulletList = () =>
    editor.chain().focus().toggleBulletList().run();
  const toggleOrderedList = () =>
    editor.chain().focus().toggleOrderedList().run();
  const toggleCodeBlock = () => editor.chain().focus().toggleCodeBlock().run();

  return (
    <div className="flex flex-col border rounded-md bg-background focus-within:ring-1 focus-within:ring-ring">
      <div className="flex items-center gap-1 p-1 border-b bg-muted/30 overflow-x-auto">
        <ToolbarButton
          onClick={toggleBold}
          isActive={editor.isActive("bold")}
          icon={<Bold className="h-3.5 w-3.5" />}
          title="Bold"
        />
        <ToolbarButton
          onClick={toggleItalic}
          isActive={editor.isActive("italic")}
          icon={<Italic className="h-3.5 w-3.5" />}
          title="Italic"
        />
        <ToolbarButton
          onClick={toggleUnderline}
          isActive={editor.isActive("underline")}
          icon={<UnderlineIcon className="h-3.5 w-3.5" />}
          title="Underline"
        />
        <ToolbarButton
          onClick={toggleStrike}
          isActive={editor.isActive("strike")}
          icon={<Strikethrough className="h-3.5 w-3.5" />}
          title="Strikethrough"
        />
        <div className="w-px h-4 bg-border mx-1" />
        <ToolbarButton
          onClick={toggleBulletList}
          isActive={editor.isActive("bulletList")}
          icon={<List className="h-3.5 w-3.5" />}
          title="Bullet List"
        />
        <ToolbarButton
          onClick={toggleOrderedList}
          isActive={editor.isActive("orderedList")}
          icon={<ListOrdered className="h-3.5 w-3.5" />}
          title="Ordered List"
        />
        <ToolbarButton
          onClick={toggleCodeBlock}
          isActive={editor.isActive("codeBlock")}
          icon={<Code className="h-3.5 w-3.5" />}
          title="Code Block"
        />
      </div>
      <EditorContent editor={editor} className="min-h-[40px]" />
      {!editor.getText() && placeholder && (
        <div className="absolute top-[46px] left-3 text-sm text-muted-foreground pointer-events-none select-none">
          {placeholder}
        </div>
      )}
    </div>
  );
}

function ToolbarButton({
  onClick,
  isActive,
  icon,
  title,
}: {
  onClick: () => void;
  isActive: boolean;
  icon: React.ReactNode;
  title: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "p-1.5 rounded-sm hover:bg-muted transition-colors text-muted-foreground",
        isActive && "bg-muted text-foreground font-medium",
      )}
      title={title}
    >
      {icon}
    </button>
  );
}
