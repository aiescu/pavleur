import { cn } from "@/lib/utils";
import {
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
  LoaderIcon,
  PencilIcon,
  PlusIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";

interface QuickActionsProps {
  actions: string[];
  onActionClick: (action: string) => void;
  onAddAction: (action: string) => void;
  onRemoveAction: (action: string) => void;
  isManaging: boolean;
  setIsManaging: (isManaging: boolean) => void;
  show: boolean;
  setShow: (show: boolean) => void;
  /** AI-written suggestions, shown after the quick actions */
  suggestions?: string[];
  suggestionsLoading?: boolean;
  onSuggestionClick?: (s: string) => void;
  disabled?: boolean;
}

/** One slim, collapsible FOLLOW-UPS row: quick actions first, then the AI-written chips. */
export const QuickActions = ({
  actions,
  onActionClick,
  onAddAction,
  onRemoveAction,
  isManaging,
  setIsManaging,
  show,
  setShow,
  suggestions = [],
  suggestionsLoading = false,
  onSuggestionClick,
  disabled = false,
}: QuickActionsProps) => {
  const [newAction, setNewAction] = useState("");
  const add = () => {
    if (!newAction.trim()) return;
    onAddAction(newAction.trim());
    setNewAction("");
  };

  return (
    <div className="followups">
      <button
        type="button"
        className="followups-toggle"
        aria-expanded={show}
        onClick={() => {
          setShow(!show);
          setIsManaging(false);
        }}
      >
        <ChevronDownIcon className={cn(!show && "-rotate-90")} aria-hidden="true" />
        Follow-ups
      </button>
      {show && (
        <div className="followups-chips">
          {actions.map((action, i) => (
            <button
              key={action}
              type="button"
              className="fu-chip"
              disabled={disabled && !isManaging}
              title={i < 4 ? `Ctrl+${i + 1}` : undefined}
              onClick={() => !isManaging && onActionClick(action)}
            >
              <ArrowUpRightIcon aria-hidden="true" />
              {action}
              {isManaging && (
                <span
                  role="button"
                  aria-label={`Remove ${action}`}
                  className="fu-x"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveAction(action);
                  }}
                >
                  <XIcon />
                </span>
              )}
            </button>
          ))}
          {!isManaging &&
            suggestions.map((s) => (
              <button key={s} type="button" className="fu-chip is-ai" disabled={disabled} onClick={() => onSuggestionClick?.(s)}>
                <SparklesIcon aria-hidden="true" />
                {s}
              </button>
            ))}
          {!isManaging && suggestionsLoading && suggestions.length === 0 && (
            <span className="fu-loading">
              <LoaderIcon className="animate-spin" aria-hidden="true" /> Suggesting…
            </span>
          )}
          {isManaging && (
            <span className="fu-add">
              <input
                value={newAction}
                onChange={(e) => setNewAction(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())}
                placeholder="Add follow-up…"
                aria-label="Add follow-up"
              />
              <button type="button" onClick={add} disabled={!newAction.trim()} aria-label="Add">
                <PlusIcon />
              </button>
            </span>
          )}
          <button
            type="button"
            className="fu-edit"
            onClick={() => setIsManaging(!isManaging)}
            aria-label={isManaging ? "Done editing follow-ups" : "Edit follow-ups"}
            title={isManaging ? "Done" : "Edit"}
          >
            {isManaging ? <CheckIcon /> : <PencilIcon />}
          </button>
        </div>
      )}
    </div>
  );
};
