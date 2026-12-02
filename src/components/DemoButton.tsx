import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type DemoButtonProps = {
  label: string;
  to?: string;
  size?: "md" | "lg";
  tone?: "dark" | "light";
  className?: string;
};

export function DemoButton({
  label,
  to,
  size = "md",
  tone = "dark",
  className,
}: DemoButtonProps) {
  const lg = size === "lg";

  const classes = cn(
    "btn group h-[42px] w-auto shrink-0 gap-0 rounded-full py-0 pl-[18px] pr-[46px] text-[13.5px] font-medium tracking-[-.01em] hover:bg-[var(--btn-bg)] hover:text-[var(--btn-fg)]",
    tone === "light" && "btn-light",
    lg && "lg h-[62px] pl-7 pr-[62px] text-[17px]",
    className,
  );

  const content = (
    <>
      <span className="lbl relative z-[1] whitespace-nowrap">{label}</span>
      <span className="dot" aria-hidden="true">
        <svg
          viewBox="0 0 12 12"
          className={cn("size-3", lg && "size-4")}
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4.5 2.5 8 6l-3.5 3.5"
            stroke="#0b1d3a"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </>
  );

  if (to) {
    return (
      <Button asChild variant="ghost" className={classes}>
        <Link to={to}>{content}</Link>
      </Button>
    );
  }

  return (
    <Button type="button" variant="ghost" className={classes}>
      {content}
    </Button>
  );
}
