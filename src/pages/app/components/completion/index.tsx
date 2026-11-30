import { LibraryPicker } from "./LibraryPicker";
import { useCompletion } from "@/hooks";
import { Screenshot } from "./Screenshot";
import { Files } from "./Files";
import { Audio } from "./Audio";
import { Input } from "./Input";

export const Completion = ({
  isHidden,
  quickActions,
}: {
  isHidden: boolean;
  quickActions: string[];
}) => {
  const completion = useCompletion(!isHidden);

  return (
    <Input
      {...completion}
      isHidden={isHidden}
      quickActions={quickActions}
      tools={
        <>
          <Audio {...completion} />
          <Screenshot {...completion} />
          <Files {...completion} />
          <LibraryPicker disabled={completion.isLoading} />
        </>
      }
    />
  );
};
