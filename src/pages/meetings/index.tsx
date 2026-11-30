import { Badge, Card, Empty, Input } from "@/components";
import { PageLayout } from "@/layouts";
import { getAllMeetings, Meeting } from "@/lib/database/meetings.action";
import { AudioLinesIcon, Search } from "lucide-react";
import moment from "moment";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const Meetings = () => {
  const navigate = useNavigate();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    getAllMeetings()
      .then(setMeetings)
      .catch((err) => console.error("Failed to load meetings:", err))
      .finally(() => setLoading(false));
  }, []);

  const q = search.trim().toLowerCase();
  const shown = q
    ? meetings.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          (m.recap || "").toLowerCase().includes(q) ||
          (m.notes || "").toLowerCase().includes(q)
      )
    : meetings;

  return (
    <PageLayout
      title="Meetings"
      description="Every Listen session, with its transcript and recap"
    >
      {meetings.length === 0 ? (
        <Empty
          isLoading={loading}
          icon={AudioLinesIcon}
          title="No meetings yet"
          description="Start Listen in the overlay. The transcript is saved here as people speak."
        />
      ) : (
        <div className="flex flex-col gap-3 pb-8">
          <div className="relative mb-2 w-full sm:w-1/2">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search titles, recaps and notes..."
              className="pl-9 focus-visible:ring-0 focus-visible:ring-offset-0"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {shown.map((m) => {
            const minutes = m.endedAt
              ? Math.max(1, Math.round((m.endedAt - m.createdAt) / 60000))
              : null;
            return (
              <Card
                key={m.id}
                className="shadow-none select-none p-4 gap-1 cursor-pointer !bg-black/5 dark:!bg-white/5 hover:!border-primary/50"
                onClick={() => navigate(`/meetings/view/${m.id}`)}
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="line-clamp-1 text-sm font-medium">{m.title}</p>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <Badge variant="outline" className="text-xs capitalize">
                      {m.mode}
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      {m.lineCount ?? 0} {(m.lineCount ?? 0) === 1 ? "line" : "lines"}
                    </Badge>
                    {minutes !== null && (
                      <Badge variant="outline" className="text-xs">
                        {minutes} min
                      </Badge>
                    )}
                    <Badge variant="outline" className="text-xs">
                      {moment(m.createdAt).format("MMM D, hh:mm A")}
                    </Badge>
                  </div>
                </div>
                {m.recap && (
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {m.recap
                      .split("\n")
                      .filter((l) => l.trim() && !/^\s*#/.test(l))
                      .join(" ")
                      .replace(/[*_`>]/g, "")
                      .replace(/(^|\s)-\s/g, "$1· ")
                      .slice(0, 220)}
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </PageLayout>
  );
};

export default Meetings;
