/**
 * The one icon family: Lucide, 1.75 stroke. Keys match mobile/src/components/Icon.tsx
 * so a screen uses the same glyph on web and Android.
 */
import {
  ArrowRight,
  ArrowUp,
  CheckCheck,
  MessageCircle,
  ArrowUpRight,
  AudioLines,
  Captions,
  CaptionsOff,
  Check,
  ChevronDown,
  ChevronLeft,
  CircleAlert,
  CircleCheck,
  Copy,
  Download,
  Ellipsis,
  Ear,
  FileText,
  Globe,
  Languages,
  Link2,
  LoaderCircle,
  Lock,
  MessagesSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RotateCw,
  Search,
  Settings2,
  Share2,
  ShieldCheck,
  Smartphone,
  User,
  Users,
  Video,
  VideoOff,
  Volume2,
  WifiOff,
  X,
  type LucideIcon,
} from "lucide-react";

export const ICONS = {
  arrowRight: ArrowRight,
  sendUp: ArrowUp,
  checkDouble: CheckCheck,
  chat: MessageCircle,
  arrowUpRight: ArrowUpRight,
  audio: AudioLines,
  captions: Captions,
  captionsOff: CaptionsOff,
  check: Check,
  chevronDown: ChevronDown,
  chevronLeft: ChevronLeft,
  alert: CircleAlert,
  checkCircle: CircleCheck,
  copy: Copy,
  download: Download,
  more: Ellipsis,
  ear: Ear,
  summary: FileText,
  globe: Globe,
  languages: Languages,
  link: Link2,
  loader: LoaderCircle,
  lock: Lock,
  interpreter: MessagesSquare,
  mic: Mic,
  micOff: MicOff,
  phone: Phone,
  phoneEnd: PhoneOff,
  retry: RotateCw,
  search: Search,
  settings: Settings2,
  share: Share2,
  shield: ShieldCheck,
  smartphone: Smartphone,
  user: User,
  users: Users,
  video: Video,
  videoOff: VideoOff,
  speaker: Volume2,
  offline: WifiOff,
  close: X,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 20,
  strokeWidth = 1.75,
  className,
}: {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  const Glyph = ICONS[name];
  return <Glyph size={size} strokeWidth={strokeWidth} className={className} aria-hidden focusable={false} />;
}
