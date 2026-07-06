import { useSignal } from "@preact/signals";
import type { ComponentProps } from "preact";

interface SliderProps extends ComponentProps<"input"> {
  label: string;
  unit: string;
}

export default function Slider(props: SliderProps) {
  const v = useSignal(props.value as number);
  return (
    <>
      <label for={props.name}>
        {props.label} <em>{v}</em> {props.unit}
      </label>
      <br />
      <input
        type="range"
        {...props}
        value={v}
        onChange={(e) => (v.value = parseInt(e.currentTarget.value, 10))}
        style="width: 100%"
      />
    </>
  );
}
