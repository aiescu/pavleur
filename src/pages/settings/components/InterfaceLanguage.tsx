import { Header } from "@/components";
import { getUiLanguage, setUiLanguage, UI_LANGUAGES } from "@/lib/i18n";

/** Interface language for menus, buttons and hints in both windows. */
export const InterfaceLanguage = () => (
  <div id="interface-language" className="space-y-2">
    <Header
      title="Interface language"
      description="Language of menus, buttons and hints. Your conversations are not translated."
      isMainTitle
    />
    <select
      aria-label="Interface language"
      className="h-9 w-full max-w-xs rounded-md border border-input bg-background px-2 text-sm"
      value={getUiLanguage()}
      onChange={(e) => setUiLanguage(e.target.value)}
    >
      {UI_LANGUAGES.map((l) => (
        <option key={l.code} value={l.code}>
          {l.name}
        </option>
      ))}
    </select>
  </div>
);
