import { LoaderIcon, SparklesIcon } from "lucide-react";

interface SmartFollowupsProps {
  suggestions: string[];
  loading: boolean;
  disabled: boolean;
  onPick: (suggestion: string) => void;
}

export const SmartFollowups = ({ suggestions, loading, disabled, onPick }: SmartFollowupsProps) => {
  if (!loading && suggestions.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Suggested follow-ups">
      {loading && suggestions.length === 0 ? (
        <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
          <LoaderIcon className="w-3 h-3 animate-spin" /> Suggesting follow-ups...
        </span>
      ) : (
        suggestions.map((s) => (
          <button
            key={s}
            type="button"
            disabled={disabled}
            onClick={() => onPick(s)}
            className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/5 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/15 disabled:opacity-50"
            title="Ask this"
          >
            <SparklesIcon className="w-3 h-3" />
            {s}
          </button>
        ))
      )}
    </div>
  );
};
