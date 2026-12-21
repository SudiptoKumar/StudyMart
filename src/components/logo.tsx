export function Logo({
  className = "h-10 w-10",
  variant = "tile",
}: {
  className?: string;
  variant?: "tile" | "reversed";
}) {
  const src = variant === "reversed" ? "/logo-reversed.svg" : "/logo.svg";
  return <img src={src} alt="StudyMart logo" className={`${className} shrink-0`} />;
}
