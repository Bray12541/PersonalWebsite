import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";

import { ProfileCard } from "@/components/public/ProfileCard";
import { SystemPanelSkeleton } from "@/components/public/SystemPanelSkeleton";
import { SystemTelemetry } from "@/components/public/SystemTelemetry";
import { appOrigin } from "@/lib/discord";
import { getPublicProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

function absoluteImage(url: string | null, origin: string | null) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (origin && url.startsWith("/")) return `${origin}${url}`;
  return null;
}

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getPublicProfile();
  if (!profile) return { title: "Personal" };

  const origin = appOrigin();
  const image = absoluteImage(profile.bannerUrl ?? profile.avatarUrl, origin);
  const description =
    profile.headline?.trim() ||
    profile.bio?.trim().slice(0, 160) ||
    "A small, single-owner corner of the internet.";

  return {
    title: profile.displayName,
    description,
    ...(origin ? { metadataBase: new URL(origin) } : {}),
    openGraph: {
      title: profile.displayName,
      description,
      type: "profile",
      ...(image ? { images: [{ url: image }] } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: profile.displayName,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function ProfilePage() {
  const profile = await getPublicProfile();

  if (!profile) {
    return (
      <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 text-center">
        <div className="aurora-field absolute inset-0 opacity-60" />
        <div className="relative">
          <p className="label-mono">Personal</p>
          <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight text-white">
            No profile yet
          </h1>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/45">
            Sign in to the owner dashboard to create the profile and its first
            links.
          </p>
          <a
            href="/admin/login"
            className="mt-7 inline-flex h-10 items-center rounded-full bg-white px-5 text-sm font-medium text-[#08080c] transition hover:bg-white/90"
          >
            Owner sign in
          </a>
        </div>
      </main>
    );
  }

  const requestHeaders = await headers();

  const host = requestHeaders.get("host");
  const forwardedProtocol = requestHeaders
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const shareUrl =
    appOrigin() ??
    (host ? `${forwardedProtocol === "https" ? "https" : "http"}://${host}` : "/");

  return (
    <ProfileCard
      profile={profile}
      shareUrl={shareUrl}
      telemetry={
        <Suspense fallback={<SystemPanelSkeleton />}>
          <SystemTelemetry />
        </Suspense>
      }
    />
  );
}
