import React, { useState, useRef, useEffect, useCallback } from "react";
import { Paperclip, Send, X, File, Lock } from "lucide-react";
import { Button } from "./ui/button";
import { toast } from "sonner";
import { dbAPI } from "@/lib/db";
import { useAuth } from "@/hooks/useAuth";

interface MessageComposerProps {
  mode: "broadcast" | "direct";
  recipientId?: string | null;
  parentId?: string | null;
  placeholder?: string;
  onSuccess?: (message?: any) => void;
}

// Cache settings outside component - only fetch once per session
let _settingsCache: Record<string, any> = {};
let _settingsFetched = false;

export const MessageComposer: React.FC<MessageComposerProps> = ({
  mode,
  recipientId = null,
  parentId = null,
  placeholder = "Type your message here...",
  onSuccess,
}) => {
  const { profile, isAdmin } = useAuth();
  const [content, setContent] = useState("");
  const contentRef = useRef<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [filePreview, setFilePreview] = useState<{ name: string; size: number; dataUrl: string } | null>(null);
  const [featureEnabled, setFeatureEnabled] = useState(true);
  const [fileUploadsEnabled, setFileUploadsEnabled] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Load settings ONCE and cache them
  useEffect(() => {
    if (_settingsFetched) {
      setFeatureEnabled(_settingsCache[mode === 'broadcast' ? 'broadcast_enabled' : 'direct_messages_enabled'] !== false);
      setFileUploadsEnabled(_settingsCache['file_uploads_enabled'] !== false);
      return;
    }
    
    const loadSettings = async () => {
      try {
        const [fileEnabled, broadcastEnabled, dmEnabled] = await Promise.all([
          dbAPI.getSettingValue("file_uploads_enabled"),
          dbAPI.getSettingValue("broadcast_enabled"),
          dbAPI.getSettingValue("direct_messages_enabled"),
        ]);
        _settingsCache = { 
          file_uploads_enabled: fileEnabled,
          broadcast_enabled: broadcastEnabled,
          direct_messages_enabled: dmEnabled
        };
        _settingsFetched = true;
        setFileUploadsEnabled(fileEnabled !== false);
        setFeatureEnabled(mode === 'broadcast' ? broadcastEnabled !== false : dmEnabled !== false);
      } catch {}
    };
    loadSettings();
  }, [mode]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;
    const MAX_SIZE = 400 * 1024 * 1024;
    if (selectedFile.size > MAX_SIZE) {
      toast.error("File too large! Maximum 400 MB.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setFilePreview({ name: selectedFile.name, size: selectedFile.size, dataUrl: reader.result as string });
    };
    reader.readAsDataURL(selectedFile);
  };

  const removeFile = () => {
    setFilePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && !filePreview) return;
    if (isSubmitting) return;

    // Optimistic: clear immediately for instant feel
    const messageContent = content.trim();
    const messageFile = filePreview;
    setContent("");
    removeFile();
    setIsSubmitting(true);

    try {
      await dbAPI.sendMessage({
        content: messageContent,
        recipientId,
        parentId,
        file: messageFile
      });
      if (onSuccess) onSuccess();
    } catch (err: any) {
      // Restore content on failure
      setContent(messageContent);
      toast.error(err.message || "Failed to send message.");
    } finally {
      setIsSubmitting(false);
    }
  }, [content, filePreview, isSubmitting, recipientId, parentId, onSuccess]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (content.trim() || filePreview) {
        handleSubmit(e as any);
      }
    }
  };

  if (!featureEnabled && !isAdmin) {
    return (
      <div className="glass rounded-lg p-4 border border-border/60 flex items-center gap-3">
        <Lock className="h-5 w-5 text-muted-foreground shrink-0" />
        <div>
          <p className="text-sm font-medium text-foreground">
            {mode === "broadcast" ? "Broadcasts" : "Direct Messages"} are currently locked
          </p>
          <p className="text-xs text-muted-foreground">An administrator has temporarily disabled this feature.</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="glass rounded-lg p-4 space-y-3 border border-border/60">
      {filePreview && (
        <div className="flex items-center gap-2 p-2 rounded bg-muted/40 border border-border/40">
          <File className="h-4 w-4 text-primary shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-foreground truncate">{filePreview.name}</p>
            <p className="text-[10px] text-muted-foreground">{(filePreview.size / 1024).toFixed(1)} KB</p>
          </div>
          <button type="button" onClick={removeFile} className="text-muted-foreground hover:text-destructive">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <textarea
        ref={textareaRef}
        value={content}
        onChange={(e) => { contentRef.current = e.target.value; setContent(e.target.value); }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className="w-full text-sm bg-transparent resize-none border-0 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-0 p-0 cursor-text"
        style={{ minHeight: parentId ? "50px" : "80px" }}
        disabled={isSubmitting}
        autoFocus={false}
      />

      <div className="flex items-center justify-between pt-1 border-t border-border/30">
        <div className="flex items-center gap-2">
          {fileUploadsEnabled && (
            <>
              <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChange} />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-muted-foreground hover:text-foreground transition-colors p-1"
                title="Attach file"
              >
                <Paperclip className="h-4 w-4" />
              </button>
            </>
          )}
          <span className="text-[10px] text-muted-foreground hidden sm:block">
            Enter to send • Shift+Enter for new line
          </span>
        </div>

        <Button
          type="submit"
          size="sm"
          disabled={isSubmitting || (!content.trim() && !filePreview)}
          className="gap-1.5 cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          {isSubmitting ? "..." : "Send"}
        </Button>
      </div>
    </form>
  );
};
