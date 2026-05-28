import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  ArrowLeft,
  ListFilter,
  MoreHorizontal,
  Phone,
  Video,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { useTranslation } from "@/hooks/use-translation";

interface ChatHeaderProps {
  partnerName: string;
  partnerAvatar?: string;
  partnerId?: string;
  isOnline?: boolean;
  lastActiveAt?: string | Date; // Added prop
  type: "DIRECT" | "GROUP";
  onBack?: () => void;
  onCall: (type: "audio" | "video") => void;

  // Search Props
  isSearchOpen: boolean;
  searchQuery: string;
  onSearchOpen: () => void;
  onSearchClose: () => void;
  onSearchChange: (query: string) => void;

  // Filter Props
  filterSenderId: string;
  filterStartDate: string;
  filterEndDate: string;
  participants?: Array<{
    user: {
      id: string;
      name: string;
      avatar?: string | null;
    };
    nickname?: string | null;
  }>;
  onFilterChange: (filters: {
    senderId?: string;
    startDate?: string;
    endDate?: string;
  }) => void;
  onFilterApply: () => void;
  onFilterClear: () => void;

  // Info Props
  onToggleInfo?: () => void;
  isInfoOpen?: boolean;
}

export function ChatHeader({
  partnerName,
  partnerAvatar,
  partnerId,
  isOnline,
  lastActiveAt,
  type,
  onBack,
  onCall,
  isSearchOpen,
  searchQuery,
  onSearchOpen,
  onSearchClose,
  onSearchChange,
  filterSenderId,
  filterStartDate,
  filterEndDate,
  participants,
  onFilterChange,
  onFilterApply,
  onFilterClear,
  onToggleInfo,
  isInfoOpen,
}: ChatHeaderProps) {
  const { t } = useTranslation();

  return (
    <div className="sticky top-0 z-20 flex min-w-0 items-center justify-between gap-2 border-b bg-card/50 p-2 backdrop-blur-sm sm:gap-3 sm:p-4">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        {onBack && (
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden -ml-2"
            onClick={onBack}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
        )}
        <div className="relative">
          <Avatar>
            <AvatarImage src={partnerAvatar} />
            <AvatarFallback>{partnerName[0]?.toUpperCase()}</AvatarFallback>
          </Avatar>
          {type === "DIRECT" && isOnline && (
            <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 border-2 border-background rounded-full animate-pulse" />
          )}
        </div>
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{partnerName}</h3>
          {type === "DIRECT" && isOnline && (
            <p className="text-[10px] text-green-500 font-medium">
              {t("chat.online")}
            </p>
          )}
          {type === "DIRECT" && !isOnline && lastActiveAt && (
            <p className="text-[10px] text-muted-foreground">
              {t("chat.lastSeen", {
                date: format(new Date(lastActiveAt), "MMM d, p"),
              })}
            </p>
          )}
          {type === "GROUP" && (
            <p className="text-[10px] text-muted-foreground">
              {t("chat.memberCount", { count: participants?.length || 0 })}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <div
          className={cn(
            "mr-1 flex items-center gap-1 border-r pr-1 sm:mr-2 sm:pr-2",
            isSearchOpen && "hidden sm:flex",
          )}
        >
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onCall("audio")}
            title={
              type === "GROUP" ? t("chat.startGroupCall") : t("chat.audioCall")
            }
          >
            <Phone className="h-5 w-5" />
          </Button>
          {type === "DIRECT" && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onCall("video")}
              title={t("chat.videoCall")}
            >
              <Video className="h-5 w-5" />
            </Button>
          )}
        </div>

        {isSearchOpen ? (
          <div className="flex items-center gap-1 animate-in fade-in slide-in-from-right-5 sm:gap-2">
            <Input
              placeholder={t("chat.searchPlaceholder")}
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="h-9 w-32 sm:h-8 sm:w-64"
              autoFocus
            />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                onSearchClose();
                onSearchChange("");
              }}
            >
              <X className="h-4 w-4" />
            </Button>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    (filterStartDate || filterSenderId) &&
                      "text-primary bg-primary/10",
                  )}
                >
                  <ListFilter className="h-4 w-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                className="w-[min(20rem,calc(100vw-1rem))] p-4"
                align="end"
              >
                <div className="space-y-4">
                  <h4 className="font-medium leading-none">
                    {t("chat.filterMessages")}
                  </h4>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">
                      {t("chat.sender")}
                    </label>
                    <select
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors"
                      value={filterSenderId}
                      onChange={(e) =>
                        onFilterChange({ senderId: e.target.value })
                      }
                    >
                      <option value="">{t("chat.allParticipants")}</option>
                      {participants?.map((p) => (
                        <option key={p.user.id} value={p.user.id}>
                          {p.user.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="space-y-2">
                      <label className="text-sm font-medium">
                        {t("chat.from")}
                      </label>
                      <Input
                        type="date"
                        value={filterStartDate}
                        onChange={(e) =>
                          onFilterChange({ startDate: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">
                        {t("chat.to")}
                      </label>
                      <Input
                        type="date"
                        value={filterEndDate}
                        onChange={(e) =>
                          onFilterChange({ endDate: e.target.value })
                        }
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={onFilterClear}>
                      {t("chat.clear")}
                    </Button>
                    <Button size="sm" onClick={onFilterApply}>
                      {t("chat.apply")}
                    </Button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        ) : (
          // Open the header search controls.
          <Button variant="ghost" size="icon" onClick={onSearchOpen}>
            <ListFilter className="h-4 w-4" />
          </Button>
        )}

        {onToggleInfo && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleInfo}
            className={cn("flex", isInfoOpen && "bg-accent")}
          >
            <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
          </Button>
        )}
      </div>
    </div>
  );
}
