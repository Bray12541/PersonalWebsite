import { PlatformGlyph } from "@/components/public/PlatformGlyph";
import { getBrandPath } from "@/lib/social";

type SocialIconProps = {
  platform: string;
  className?: string;
};

export function SocialIcon({
  platform,
  className = "h-4 w-4",
}: SocialIconProps) {
  return (
    <PlatformGlyph
      platform={platform}
      path={getBrandPath(platform)}
      className={className}
    />
  );
}
