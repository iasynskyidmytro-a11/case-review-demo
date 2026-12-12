import type { ComponentProps } from "react";

export function ErrorMessage({
  className = "",
  ...rest
}: Omit<ComponentProps<"p">, "role">) {
  return (
    <p
      role="alert"
      className={`rounded-lg border border-error bg-error-surface px-3 py-2 text-error ${className}`}
      {...rest}
    />
  );
}
