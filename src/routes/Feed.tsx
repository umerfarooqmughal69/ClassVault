import React, { useState, useEffect, useCallback, useRef } from "react";
import { dbAPI, Message } from "@/lib/db";
import { useAuth } from "@/hooks/useAuth";
import { MessageCard } from "@/components/MessageCard";
import { MessageComposer } from "@/components/MessageComposer";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RefreshCw, Radio, FileQuestion, MoreVertical, Search, Trash2, LogOut, X } from "lucide-react";
import { toast } from "sonner";

// Persists across navigation
let globalLastSeen = new Date(0).toISOString(); // epoch = treat all as old on first load

export const Feed: React.FC = () => {
  const { profile } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [newCount, setNewCount] = useState(0);
  const [dividerTime, setDividerTime] = useState<string | null>(null);
  const lastSeenRef = useRef<string>(globalLastSeen);
  const bottomRef = useRef<HTMLDivElement>(null);
  const dividerRef = useRef<HTMLDivElement>(null);
  const initialLoadDone = useRef(false);
  const [replyTarget, setReplyTarget] = useState<Message | null>(null);

  const fetchBroadcasts = useCallback(async (silent = false) => {
    if (!silent) { setIsLoading(true); }
    else { setIsRefreshing(true); }

    try {
      const data = await dbAPI.getMessages({ recipientId: null, limit: 100 });
      const ascending = [...data].reverse();

      if (!initialLoadDone.current) {
        // First load: set divider at current time, mark everything before as old
        const now = new Date().toISOString();
        const newOnes = ascending.filter((m: any) => m.sender_id !== profile?.id);
        // On first load just show messages, no divider yet
        globalLastSeen = now;
        lastSeenRef.current = now;
        setDividerTime(null);
        setNewCount(0);
        setMessages(ascending);
        initialLoadDone.current = true;
      } else if (silent) {
        // Background refresh: find genuinely new messages
        const newOnes = ascending.filter((m: any) =>
          m.created_at > lastSeenRef.current &&
          m.sender_id !== profile?.id
        );
        if (newOnes.length > 0) {
          setNewCount(prev => prev + newOnes.length);
          if (!dividerTime) {
            setDividerTime(lastSeenRef.current);
          }
          // Update lastSeen to latest new message
          lastSeenRef.current = newOnes[newOnes.length - 1].created_at;
          globalLastSeen = lastSeenRef.current;
        }
        setMessages(ascending);
      } else {
        // Manual refresh
        const now = new Date().toISOString();
        globalLastSeen = now;
        lastSeenRef.current = now;
        setNewCount(0);
        setDividerTime(null);
        setMessages(ascending);
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to load class broadcasts.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [profile?.id, dividerTime]);

  // Scroll to bottom on first load
  useEffect(() => {
    if (!isLoading && !initialLoadDone.current) return;
    if (!isLoading && messages.length > 0 && !dividerTime) {
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    }
  }, [isLoading]);

  // Scroll to divider when new messages arrive
  useEffect(() => {
    if (dividerTime && dividerRef.current) {
      setTimeout(() => dividerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200);
    }
  }, [dividerTime]);

  useEffect(() => {
    fetchBroadcasts(false);
    const handleDbUpdate = () => fetchBroadcasts(true);
    window.addEventListener("classvault-db-update", handleDbUpdate);
    const interval = setInterval(() => fetchBroadcasts(true), 30000);
    return () => {
      window.removeEventListener("classvault-db-update", handleDbUpdate);
      clearInterval(interval);
    };
  }, []);

  const handleManualRefresh = () => {
    fetchBroadcasts(false);
  };

  const handleClearSearch = () => {
    setSearchQuery("");
    setShowSearch(false);
    setShowMenu(false);
  };

  const filteredMessages = messages.filter((msg) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      msg.content.toLowerCase().includes(query) ||
      msg.sender_username?.toLowerCase().includes(query) ||
      msg.file_name?.toLowerCase().includes(query) ||
      msg.replies?.some(r =>
        r.content.toLowerCase().includes(query) ||
        r.sender_username?.toLowerCase().includes(query)
      )
    );
  });

  return (
    <div className="flex flex-col h-full max-w-4xl mx-auto px-1 sm:px-4 py-2 select-none">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2 min-w-0">
          <Radio className="h-5 w-5 text-primary animate-pulse shrink-0" />
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-foreground truncate">Class Broadcasts</h1>
            <p className="text-[11px] text-muted-foreground hidden sm:block">Share notes, ask questions anonymously</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {newCount > 0 && (
            <button
              onClick={() => dividerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              className="text-[11px] font-semibold text-primary bg-primary/10 border border-primary/30 px-2.5 py-1 rounded-full hover:bg-primary/20 transition-colors animate-pulse whitespace-nowrap"
            >
              ↓ {newCount} new
            </button>
          )}

          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleManualRefresh} disabled={isRefreshing}>
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
          </Button>

          {/* 3-dot menu */}
          <div className="relative">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setShowMenu(!showMenu)}>
              <MoreVertical className="h-4 w-4" />
            </Button>

            {showMenu && (
              <div className="absolute right-0 top-9 z-50 glass rounded-xl border border-border/60 shadow-2xl p-2 min-w-[220px]">
                {/* Search bar inside menu */}
                <div className="relative mb-2">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    autoFocus
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search..."
                    className="w-full text-xs rounded-lg border border-border bg-input pl-7 pr-7 py-1.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery("")} className="absolute right-2 top-2">
                      <X className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
                    </button>
                  )}
                </div>

                <div className="h-px bg-border/40 my-1" />

                <button
                  onClick={() => { setShowMenu(false); toast.info("Clear chat coming in v2"); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-foreground hover:bg-muted/50 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                  Clear Chat
                </button>

                <button
                  onClick={() => { setShowMenu(false); toast.info("Leave chat coming in v2"); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-destructive hover:bg-destructive/10 transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Leave Chat
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Click outside to close menu */}
      {showMenu && (
        <div className="fixed inset-0 z-40" onClick={() => setShowMenu(false)} />
      )}

      {/* Search results indicator */}
      {searchQuery && (
        <div className="flex items-center gap-2 mb-2 text-xs text-muted-foreground">
          <Search className="h-3 w-3" />
          <span>{filteredMessages.length} result{filteredMessages.length !== 1 ? 's' : ''} for "{searchQuery}"</span>
          <button onClick={() => setSearchQuery("")} className="text-primary hover:underline ml-auto">Clear</button>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-4 pb-4">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-12 space-y-3">
            <RefreshCw className="h-8 w-8 text-primary animate-spin" />
            <p className="text-sm text-muted-foreground">Opening the class vault...</p>
          </div>
        ) : filteredMessages.length > 0 ? (
          <>
            {filteredMessages.map((msg, index) => {
              const showDivider = dividerTime !== null &&
                msg.created_at > dividerTime &&
                (index === 0 || filteredMessages[index - 1].created_at <= dividerTime);

              return (
                <React.Fragment key={msg.id}>
                  {showDivider && (
                    <div ref={dividerRef} className="flex items-center gap-3 py-2">
                      <div className="flex-1 h-px bg-primary/40" />
                      <span className="text-[11px] font-semibold text-primary px-3 py-1 bg-primary/10 rounded-full border border-primary/25 whitespace-nowrap">
                        {newCount} new message{newCount > 1 ? 's' : ''}
                      </span>
                      <div className="flex-1 h-px bg-primary/40" />
                    </div>
                  )}
                  <MessageCard
                    message={msg}
                    onReply={(target) => setReplyTarget(target)}
                  />
                </React.Fragment>
              );
            })}
            <div ref={bottomRef} />
          </>
        ) : (
          <div className="glass rounded-lg p-12 flex flex-col items-center justify-center text-center border-dashed border border-border/60">
            <FileQuestion className="h-10 w-10 mb-3 text-muted-foreground/60" />
            <p className="text-base font-semibold text-foreground">
              {searchQuery ? "No matches found" : "Vault is empty"}
            </p>
            <p className="text-xs text-muted-foreground max-w-sm mt-1">
              {searchQuery
                ? "Try a different keyword."
                : "No broadcasts yet. Be the first to share!"}
            </p>
          </div>
        )}
      </div>

      {/* Composer - sticky at bottom */}
      <div className="sticky bottom-0 bg-background/95 backdrop-blur border-t border-border/50 pt-3 pb-2 mt-auto">
        <MessageComposer
          mode="broadcast"
          placeholder="Share notes or ask a question... (Enter to send, Shift+Enter for new line)"
          onSuccess={(msg) => {
            // Optimistically add message to list immediately
            if (msg) {
              setMessages(prev => [...prev, { ...msg, file_path: msg.file_url || null, replies: [] }]);
            }
            setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
            // Then sync with server silently
            setTimeout(() => fetchBroadcasts(true), 1000);
          }}
        />
      </div>

      {/* Reply Modal */}
      <Dialog open={replyTarget !== null} onOpenChange={(open) => !open && setReplyTarget(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Reply to Thread</DialogTitle>
            <DialogDescription>Add a reply to this broadcast message.</DialogDescription>
          </DialogHeader>
          {replyTarget && (
            <div className="space-y-4 mt-2">
              <div className="p-3 rounded bg-muted/30 border border-border/40 text-xs max-h-32 overflow-y-auto">
                <p className="font-semibold text-primary mb-1">
                  {replyTarget.sender_anonymous ? "Anonymous classmate" : replyTarget.sender_username}
                </p>
                <p className="text-muted-foreground whitespace-pre-wrap">{replyTarget.content}</p>
              </div>
              <MessageComposer
                mode="broadcast"
                parentId={replyTarget.id}
                placeholder="Type your reply... (Enter to send)"
                onSuccess={() => {
                  setReplyTarget(null);
                  fetchBroadcasts(true);
                }}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
