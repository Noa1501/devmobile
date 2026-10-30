import Svg, { Circle, Path, Rect } from 'react-native-svg';

import type { Categorie } from '@/lib/signalements';

type IconProps = { size?: number; color: string; strokeWidth?: number };

export function FingerprintIcon({ size = 24, color, strokeWidth = 1.3 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M6.5 5.5A8 8 0 0 1 20 11.5" />
      <Path d="M4 9.5a8 8 0 0 0-.5 2.5v1" />
      <Path d="M5.5 16.5c.3-.9.5-1.9.5-3V12a6 6 0 0 1 9.5-4.9" />
      <Path d="M18 12v1.5c0 1.5-.1 2.9-.4 4.3" />
      <Path d="M8 19.5c.8-1.6 1-3.4 1-5V12a3 3 0 0 1 6 0v1.5" />
      <Path d="M12 12v2.5c0 2.4-.6 4.6-1.7 6.5" />
      <Path d="M15 17c-.2 1.3-.6 2.6-1.1 3.7" />
    </Svg>
  );
}

export function KeypadIcon({ size = 20, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={3} strokeLinecap="round">
      <Path d="M6 5h.01M12 5h.01M18 5h.01M6 11h.01M12 11h.01M18 11h.01M6 17h.01M12 17h.01M18 17h.01" />
    </Svg>
  );
}

export function FaceIdIcon({ size = 24, color, strokeWidth = 1.3 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M7 3H5a2 2 0 0 0-2 2v2M17 3h2a2 2 0 0 1 2 2v2M7 21H5a2 2 0 0 1-2-2v-2M17 21h2a2 2 0 0 0 2-2v-2" />
      <Path d="M9 9v1.5M15 9v1.5M12 9v4h-1M9 16c1.7 1.3 4.3 1.3 6 0" />
    </Svg>
  );
}

function Line({ size = 22, color, strokeWidth = 1.8, children }: IconProps & { children: React.ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </Svg>
  );
}

export const DoorIcon = (p: IconProps) => (
  <Line {...p}>
    <Path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17" />
    <Path d="M3 21h18" />
    <Path d="M14.5 12h.01" />
  </Line>
);

export const BoltIcon = (p: IconProps) => (
  <Line {...p}>
    <Path d="M13 2 4 14h7l-1 8 9-12h-7z" />
  </Line>
);

export const DropIcon = (p: IconProps) => (
  <Line {...p}>
    <Path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />
  </Line>
);

export const BulbIcon = (p: IconProps) => (
  <Line {...p}>
    <Path d="M9 18h6M10 21h4" />
    <Path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
  </Line>
);

export const WindowIcon = (p: IconProps) => (
  <Line {...p}>
    <Rect x={4} y={3} width={16} height={18} rx={1.5} />
    <Path d="M12 3v18M4 12h16" />
  </Line>
);

export const DotsIcon = (p: IconProps) => (
  <Line {...p} strokeWidth={2.8}>
    <Path d="M5 12h.01M12 12h.01M19 12h.01" />
  </Line>
);

const PAR_CATEGORIE: Record<Categorie, (p: IconProps) => React.JSX.Element> = {
  porte: DoorIcon,
  elec: BoltIcon,
  eau: DropIcon,
  lumiere: BulbIcon,
  vitre: WindowIcon,
  autre: DotsIcon,
};

export function CategoryIcon({ cat, ...p }: IconProps & { cat: Categorie }) {
  const Icon = PAR_CATEGORIE[cat] ?? DotsIcon;
  return <Icon {...p} />;
}

export const CameraIcon = (p: IconProps) => (
  <Line {...p}>
    <Path d="M4 8h3l2-3h6l2 3h3v11H4z" />
    <Circle cx={12} cy={13} r={3.5} />
  </Line>
);

export const ImageIcon = (p: IconProps) => (
  <Line {...p}>
    <Rect x={3} y={4} width={18} height={16} rx={2} />
    <Circle cx={9} cy={10} r={1.6} />
    <Path d="m21 16-5-5-8 9" />
  </Line>
);

export const CloseIcon = (p: IconProps) => (
  <Line {...p} strokeWidth={2}>
    <Path d="M6 6l12 12M18 6 6 18" />
  </Line>
);

export const ArrowIcon = (p: IconProps) => (
  <Line {...p} strokeWidth={2.2}>
    <Path d="M5 12h14M13 6l6 6-6 6" />
  </Line>
);
