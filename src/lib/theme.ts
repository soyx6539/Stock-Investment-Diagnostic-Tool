import { useCallback, useEffect, useRef, useState } from "react";

export type Theme = "light" | "dark";

/** Shared with the inline bootstrap script in index.html. */
export const THEME_STORAGE_KEY = "sidiag-theme";

/** Matches the light/dark page background so the OS status bar blends in. */
export const THEME_META_COLOR: Record<Theme, string> = {
  light: "#f8fafc",
  dark: "#020617",
};

/** Centre of the theme button, in viewport pixels — where the circle grows from. */
export type ThemeOrigin = { x: number; y: number };

/** How long the circular reveal takes (ms). Matches the icon spin in index.css. */
export const THEME_REVEAL_MS = 520;

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export function readStoredTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "dark" || stored === "light") return stored;
  } catch {
    /* storage can be blocked (private mode) — fall back to the default */
  }
  return "light";
}

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  // 'only light' (not just 'light') is what stops a browser's forced dark mode
  // from inverting the light palette on Android Chrome / Samsung Internet.
  root.style.colorScheme = theme === "light" ? "only light" : "dark";
  const scheme = document.querySelector('meta[name="color-scheme"]');
  if (scheme) scheme.setAttribute("content", theme === "light" ? "only light" : "dark");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEME_META_COLOR[theme]);
}

/**
 * Radius of the circle that grows from (x, y) until it covers the viewport —
 * the distance to the furthest corner.
 */
export function revealRadius({ x, y }: ThemeOrigin): number {
  return Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );
}

/** View Transitions API is Chrome/Edge/Safari 18+; Firefox falls back to a plain swap. */
function supportsViewTransition(doc: Document): doc is Document & {
  startViewTransition: NonNullable<Document["startViewTransition"]>;
} {
  return typeof (doc as Document).startViewTransition === "function";
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => readStoredTheme());
  const themeRef = useRef(theme);
  /** A second click can start a new transition while the first is still running. */
  const activeReveals = useRef(0);

  useEffect(() => {
    themeRef.current = theme;
    applyTheme(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      /* ignore blocked storage */
    }
  }, [theme]);

  /**
   * Switches the theme. When an origin is given (the theme button's centre) and
   * the browser supports view transitions, the new palette spreads out from
   * that point in a circle instead of the default cross-fade.
   */
  const toggleTheme = useCallback((origin?: ThemeOrigin | null) => {
    const next: Theme = themeRef.current === "dark" ? "light" : "dark";

    const commit = () => {
      // Paint the new palette here and now: the snapshot is taken as soon as
      // this callback returns, so it has to show the finished state.
      themeRef.current = next;
      applyTheme(next);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        /* ignore blocked storage */
      }
      setTheme(next);
    };

    if (!supportsViewTransition(document) || prefersReducedMotion() || !origin) {
      commit();
      return;
    }

    const { x, y } = origin;
    const radius = revealRadius(origin);
    const root = document.documentElement;

    // Colours must change in one step while the reveal runs (see index.css).
    activeReveals.current += 1;
    root.classList.add("theme-switching");

    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      activeReveals.current = Math.max(0, activeReveals.current - 1);
      if (activeReveals.current === 0) {
        root.classList.remove("theme-switching");
      }
    };

    const transition = document.startViewTransition(commit);

    transition.ready
      .then(() => {
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${radius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: THEME_REVEAL_MS,
            // ease-in-out spreads the circle evenly over the whole duration;
            // a strong ease-out curve finishes ~85% of the sweep in 150ms.
            easing: "ease-in-out",
            pseudoElement: "::view-transition-new(root)",
          },
        );
      })
      .catch(() => {
        /* the transition was skipped (fast repeated click) — nothing to reveal */
      });

    transition.finished
      .catch(() => {
        /* skipped transitions reject; the cleanup below still runs */
      })
      .finally(release);

    // Never leave the page with its transitions frozen if `finished` stalls.
    window.setTimeout(release, THEME_REVEAL_MS + 1200);
  }, []);

  return { theme, isDark: theme === "dark", toggleTheme };
}
