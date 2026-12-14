import { Icon } from "../Icon";

export type StudySection = "chat" | "files" | "tutor" | "center";

const TABS: { id: StudySection; label: string; icon: string }[] = [
  { id: "chat", label: "Study Chat", icon: "forum" },
  { id: "files", label: "Study Files", icon: "folder_open" },
  { id: "tutor", label: "AI Tutor", icon: "smart_toy" },
  { id: "center", label: "Smart Study Center", icon: "school" },
];

/**
 * Study Zone's own section switcher. It reuses the channel chip styling and is
 * only rendered inside the Study zone, so other zones keep their layout.
 */
export const StudySectionTabs = ({
  value,
  onChange,
}: {
  value: StudySection;
  onChange: (next: StudySection) => void;
}) => (
  <nav
    aria-label="Study sections"
    className="shrink-0 flex items-center gap-gutter-xs overflow-x-auto rounded-2xl bg-dark-surface-container-low clay-card px-gutter-md py-gutter-sm"
  >
    {TABS.map((tab) => {
      const selected = tab.id === value;
      return (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          aria-current={selected ? "page" : undefined}
          className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full transition-colors duration-150 shrink-0 whitespace-nowrap ${
            selected
              ? "bg-dark-primary-container text-dark-on-primary-container clay-btn-primary"
              : "bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:bg-dark-surface-container-high hover:text-dark-on-surface"
          }`}
        >
          <Icon
            name={tab.icon}
            size={15}
            className={selected ? "" : "text-dark-secondary"}
          />
          <span className="font-label text-label-md">{tab.label}</span>
        </button>
      );
    })}
  </nav>
);
