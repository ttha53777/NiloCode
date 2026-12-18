import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);

export function T3Wordmark(props: {
  readonly height: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  return (
    <Svg
      accessibilityLabel="NiloCode"
      height={props.height}
      width={props.height}
      viewBox="22 22 84 84"
    >
      <ThemedPath
        d="M34 56C34 48 41 38 48 41C55 45 58 43 64 35C77 18 102 25 102 52C102 76 78 104 52 104C31 104 17 86 28 67C31 62 34 61 34 56ZM80 56A4 4 0 1 0 72 56A4 4 0 1 0 80 56ZM96 50A4 4 0 1 0 88 50A4 4 0 1 0 96 50Z"
        color={props.color}
        colorClassName={props.colorClassName}
        fill="currentColor"
      />
    </Svg>
  );
}
