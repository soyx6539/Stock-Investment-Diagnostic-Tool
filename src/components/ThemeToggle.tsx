import { Moon, Sun } from "lucide-react";
import type { ThemeOrigin } from "@/lib/theme";

type ThemeToggleProps = {
  isDark: boolean;
  onToggle: (origin: ThemeOrigin) => void;
};

/**
 * Sun/moon button in the header. The two icons sit on top of each other and
 * spin past each other (see `.theme-icon` in index.css); the click also tells
 * the theme hook where the circular reveal should start.
 */
export function ThemeToggle({ isDark, onToggle }: ThemeToggleProps) {
  return (
    <button
      type="button"
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        onToggle({
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        });
      }}
      aria-label={isDark ? "라이트 모드로 전환" : "다크 모드로 전환"}
      aria-pressed={isDark}
      className="theme-toggle flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-brand-200 hover:bg-brand-50 dark:border-slate-700 dark:bg-slate-900 dark:text-amber-300 dark:hover:bg-slate-800"
    >
      <span className="theme-icon" aria-hidden="true">
        <Sun className="theme-icon-sun" />
        <Moon className="theme-icon-moon" />
      </span>
    </button>
  );
}
