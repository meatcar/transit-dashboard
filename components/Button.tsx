import type { ComponentProps } from "preact";
import { IS_BROWSER } from "../lib/is-browser.ts";

export function Button(props: ComponentProps<"button">) {
  return (
    <button
      {...props}
      disabled={!IS_BROWSER || props.disabled}
      class="px-2 py-1 border-gray-500 border-2 rounded bg-white hover:bg-gray-200 transition-colors"
    />
  );
}
