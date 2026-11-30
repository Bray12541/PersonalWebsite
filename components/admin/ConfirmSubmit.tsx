"use client";

import type { SubmitButtonProps } from "@/components/ui/submit-button";
import { SubmitButton } from "@/components/ui/submit-button";

type ConfirmSubmitProps = SubmitButtonProps & {
  message: string;
};

export function ConfirmSubmit({ message, ...props }: ConfirmSubmitProps) {
  return (
    <SubmitButton
      {...props}
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
        props.onClick?.(event);
      }}
    />
  );
}
