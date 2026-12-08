import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useI18n } from "@/i18n";
import { cx } from "./index";

export default function ThemeToggle() {
  const { isDark, toggle } = useTheme();
  const { t } = useI18n();
  const label = isDark ? t("theme.toLight") : t("theme.toDark");

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="btn-glass group relative grid h-11 w-11 place-items-center overflow-hidden rounded-2xl"
    >
      <span
        className={cx(
          "pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100",
          isDark
            ? "bg-radial from-gold-400/25 via-transparent to-transparent"
            : "bg-radial from-sky-500/20 via-transparent to-transparent"
        )}
      />
      <Sun
        size={19}
        className={cx(
          "absolute text-gold-300 transition-all duration-500 ease-out",
          isDark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-0 opacity-0"
        )}
      />
      <Moon
        size={18}
        className={cx(
          "absolute text-navy-900 transition-all duration-500 ease-out",
          isDark ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100"
        )}
      />
    </button>
  );
}
