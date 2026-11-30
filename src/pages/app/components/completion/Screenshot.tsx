import { Button } from "@/components";
import { LaptopMinimalIcon, Loader2, MousePointer2Icon } from "lucide-react";
import { UseCompletionReturn } from "@/types";
import { MAX_FILES } from "@/config";
import { useApp } from "@/contexts";

export const Screenshot = ({
  screenshotConfiguration,
  attachedFiles,
  isLoading,
  captureScreenshot,
  isScreenshotLoading,
}: UseCompletionReturn) => {
  const { supportsImages } = useApp();
  const captureLabel = screenshotConfiguration.enabled
    ? "Take a screenshot"
    : "Capture a screen area";

  const isDisabled =
    attachedFiles.length >= MAX_FILES ||
    isLoading ||
    isScreenshotLoading ||
    !supportsImages;

  return (
    <span
      className="inline-flex"
      title={
        !supportsImages
          ? "Screenshots need a provider that reads images. The current one is text only."
          : captureLabel
      }
    >
    <Button
      aria-label={captureLabel}
      size="icon"
      className="cursor-pointer"
      title={
        !supportsImages
          ? "Screenshots need a provider that reads images. The current one is text only."
          : `${captureLabel} (${attachedFiles.length}/${MAX_FILES} attached)`
      }
      onClick={captureScreenshot}
      disabled={isDisabled}
    >
      {isScreenshotLoading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : screenshotConfiguration.enabled ? (
        <LaptopMinimalIcon className="h-4 w-4" />
      ) : (
        <MousePointer2Icon className="h-4 w-4" />
      )}
    </Button>
    </span>
  );
};
