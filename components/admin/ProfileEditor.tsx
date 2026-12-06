"use client";

import {
  ArrowUpRight,
  Check,
  Gamepad2,
  Headphones,
  ImageIcon,
  LayoutDashboard,
  Save,
  Sparkles,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import type { CSSProperties } from "react";

import {
  updateProfileAction,
  type ProfileActionState,
} from "@/app/admin/(dashboard)/profile/actions";
import { DiscordSetup } from "@/components/admin/DiscordSetup";
import { ProfilePreview } from "@/components/admin/ProfilePreview";
import { SpotifySetup } from "@/components/admin/SpotifySetup";
import type { ProfileEditorValues } from "@/components/admin/profile-values";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Switch } from "@/components/ui/switch";
import {
  ACCENT_PRESETS,
  BACKGROUNDS,
  backgroundMeta,
  isBackgroundId,
  safeAccent,
} from "@/lib/theme";
import { labelFromProcess, parseTrackedApps } from "@/lib/tracked-apps";
import { cn } from "@/lib/utils";

type ProfileEditorProps = {
  initialValues: ProfileEditorValues;
  discordConfigured: boolean;
  discordRedirect: string | null;
  spotifyConfigured: boolean;
  spotifyConnectedAt: string | null;
  spotifyRedirect: string | null;
  /** Programs with a window open on this PC right now (admin only). */
  runningApps: string[];
};

const initialState: ProfileActionState = {};

function Section({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: typeof UserRound;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/45">
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-[14px] font-semibold text-white">{title}</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-white/35">
            {description}
          </p>
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function ProfileEditor({
  initialValues,
  discordConfigured,
  discordRedirect,
  spotifyConfigured,
  spotifyConnectedAt,
  spotifyRedirect,
  runningApps,
}: ProfileEditorProps) {
  const [values, setValues] = useState<ProfileEditorValues>(initialValues);
  const [dirty, setDirty] = useState(false);
  const [state, action] = useActionState(updateProfileAction, initialState);

  useEffect(() => {
    if (state.ok) setDirty(false);
  }, [state.ok, state.savedAt]);

  function update<K extends keyof ProfileEditorValues>(
    key: K,
    value: ProfileEditorValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
    setDirty(true);
  }

  const listedApps = new Set(
    parseTrackedApps(values.trackedApps).apps.map((app) => app.process),
  );
  const suggestedApps = runningApps.filter((name) => !listedApps.has(name));

  function addTrackedApp(name: string) {
    const current = values.trackedApps.replace(/\s+$/, "");
    const line = `${name} | ${labelFromProcess(name)}`;
    update("trackedApps", current ? `${current}\n${line}` : line);
  }

  const accent = safeAccent(values.accentColor);
  const background = isBackgroundId(values.backgroundStyle)
    ? values.backgroundStyle
    : "aurora";
  const errors = state.fieldErrors ?? {};
  const saved = Boolean(state.ok) && !dirty;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
      <form action={action} className="space-y-5" noValidate>
        {state.formError ? (
          <FormMessage>{state.formError}</FormMessage>
        ) : saved ? (
          <FormMessage tone="success">Changes are live.</FormMessage>
        ) : null}

        <Section
          icon={UserRound}
          title="Identity"
          description="Your name, avatar and banner; the headline is used in link previews."
        >
          <div className="space-y-5">
            <Field
              label="Display name"
              htmlFor="displayName"
              error={errors.displayName}
            >
              <Input
                id="displayName"
                name="displayName"
                value={values.displayName}
                onChange={(event) => update("displayName", event.target.value)}
                maxLength={48}
                required
                placeholder="Your name"
              />
            </Field>

            <Field
              label="Headline"
              htmlFor="headline"
              error={errors.headline}
              meta={`${values.headline.length}/90 · link previews`}
            >
              <Input
                id="headline"
                name="headline"
                value={values.headline}
                onChange={(event) => update("headline", event.target.value)}
                maxLength={90}
                placeholder="One line about what you do"
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Avatar URL"
                htmlFor="avatarUrl"
                error={errors.avatarUrl}
                meta="Image link or path"
              >
                <Input
                  id="avatarUrl"
                  name="avatarUrl"
                  value={values.avatarUrl}
                  onChange={(event) => update("avatarUrl", event.target.value)}
                  placeholder="/avatar.jpg"
                  autoComplete="off"
                />
              </Field>

              <Field
                label="Banner URL"
                htmlFor="bannerUrl"
                error={errors.bannerUrl}
                meta="Image link or path"
              >
                <Input
                  id="bannerUrl"
                  name="bannerUrl"
                  value={values.bannerUrl}
                  onChange={(event) => update("bannerUrl", event.target.value)}
                  placeholder="/banner.jpg"
                  autoComplete="off"
                />
              </Field>
            </div>

            <DiscordSetup
              configured={discordConfigured}
              redirectUri={discordRedirect}
            />
          </div>
        </Section>

        <Section
          icon={ImageIcon}
          title="About me"
          description="A longer introduction for the About section. Line breaks are preserved."
        >
          <Field
            label="About me"
            htmlFor="bio"
            error={errors.bio}
            meta={`${values.bio.length}/1200`}
          >
            <Textarea
              id="bio"
              name="bio"
              value={values.bio}
              onChange={(event) => update("bio", event.target.value)}
              maxLength={1200}
              rows={7}
              placeholder="A few sentences about who you are, what you care about, and what this page is for."
            />
          </Field>
        </Section>

        <Section
          icon={LayoutDashboard}
          title="Dashboard cards"
          description="Interests and setup notes for the public cards. Live CPU, GPU and memory readings come from the host; the saved percentages are the offline fallback."
        >
          <div className="space-y-5">
            <Field
              label="Interests"
              htmlFor="interests"
              error={errors.interests}
              meta="Comma separated; first six show"
            >
              <Input
                id="interests"
                name="interests"
                value={values.interests}
                onChange={(event) => update("interests", event.target.value)}
                maxLength={400}
                placeholder="Gaming, Music, Photography, Tech"
              />
            </Field>

            <Field
              label="Setup details"
              htmlFor="setupDetails"
              error={errors.setupDetails}
              meta={`${values.setupDetails.length}/1000`}
            >
              <Textarea
                id="setupDetails"
                name="setupDetails"
                value={values.setupDetails}
                onChange={(event) => update("setupDetails", event.target.value)}
                maxLength={1000}
                rows={5}
                placeholder={"PC: Custom Build\nGPU: NVIDIA RTX 3060 12GB\nCPU: Ryzen 7 5700G\nRAM: 32GB"}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Setup image URL"
                htmlFor="setupImageUrl"
                error={errors.setupImageUrl}
                meta="Image link or path"
              >
                <Input
                  id="setupImageUrl"
                  name="setupImageUrl"
                  value={values.setupImageUrl}
                  onChange={(event) =>
                    update("setupImageUrl", event.target.value)
                  }
                  placeholder="/setup-pc.jpg"
                  autoComplete="off"
                />
              </Field>

              <Field
                label="Fallback usage"
                htmlFor="setupLoads"
                error={errors.setupLoads}
                meta="CPU, GPU, RAM — used if live telemetry is offline"
              >
                <Input
                  id="setupLoads"
                  name="setupLoads"
                  value={values.setupLoads}
                  onChange={(event) => update("setupLoads", event.target.value)}
                  maxLength={32}
                  inputMode="numeric"
                  placeholder="42, 58, 61"
                  autoComplete="off"
                />
              </Field>
            </div>
          </div>
        </Section>

        <Section
          icon={Headphones}
          title="Currently listening"
          description="The record or song in the listening panel. With Spotify connected these fields are the fallback; leave the title blank to show an idle state."
        >
          <div className="space-y-5">
            <SpotifySetup
              configured={spotifyConfigured}
              connectedAt={spotifyConnectedAt}
              redirectUri={spotifyRedirect}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Track title"
                htmlFor="nowPlayingTitle"
                error={errors.nowPlayingTitle}
                optional
              >
                <Input
                  id="nowPlayingTitle"
                  name="nowPlayingTitle"
                  value={values.nowPlayingTitle}
                  onChange={(event) =>
                    update("nowPlayingTitle", event.target.value)
                  }
                  maxLength={80}
                  placeholder="Heaven or Las Vegas"
                />
              </Field>

              <Field
                label="Artist"
                htmlFor="nowPlayingArtist"
                error={errors.nowPlayingArtist}
                optional
              >
                <Input
                  id="nowPlayingArtist"
                  name="nowPlayingArtist"
                  value={values.nowPlayingArtist}
                  onChange={(event) =>
                    update("nowPlayingArtist", event.target.value)
                  }
                  maxLength={80}
                  placeholder="Cocteau Twins"
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Artwork URL"
                htmlFor="nowPlayingArtworkUrl"
                error={errors.nowPlayingArtworkUrl}
                meta="Image link or path"
              >
                <Input
                  id="nowPlayingArtworkUrl"
                  name="nowPlayingArtworkUrl"
                  value={values.nowPlayingArtworkUrl}
                  onChange={(event) =>
                    update("nowPlayingArtworkUrl", event.target.value)
                  }
                  placeholder="/gallery/vinyl.jpg"
                  autoComplete="off"
                />
              </Field>

              <Field
                label="Listen URL"
                htmlFor="nowPlayingUrl"
                error={errors.nowPlayingUrl}
                optional
              >
                <Input
                  id="nowPlayingUrl"
                  name="nowPlayingUrl"
                  value={values.nowPlayingUrl}
                  onChange={(event) =>
                    update("nowPlayingUrl", event.target.value)
                  }
                  placeholder="https://open.spotify.com/..."
                  autoComplete="off"
                />
              </Field>
            </div>
          </div>
        </Section>

        <Section
          icon={Gamepad2}
          title="Music / gaming"
          description="The first gaming row becomes the Currently Playing card on the public page, and the first on-repeat row fills the listening card when no track is set. Put one item per line, using “Title — detail” for the small subtitle."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="On repeat"
              htmlFor="musicFavorites"
              error={errors.musicFavorites}
              meta={`${values.musicFavorites.length}/1200`}
            >
              <Textarea
                id="musicFavorites"
                name="musicFavorites"
                value={values.musicFavorites}
                onChange={(event) =>
                  update("musicFavorites", event.target.value)
                }
                maxLength={1200}
                rows={6}
                placeholder={"Cocteau Twins — Heaven or Las Vegas\nMen I Trust — Oncle Jazz\nThe Midnight — Endless Summer"}
              />
            </Field>

            <Field
              label="In rotation"
              htmlFor="gamingFavorites"
              error={errors.gamingFavorites}
              meta={`${values.gamingFavorites.length}/1200`}
            >
              <Textarea
                id="gamingFavorites"
                name="gamingFavorites"
                value={values.gamingFavorites}
                onChange={(event) =>
                  update("gamingFavorites", event.target.value)
                }
                maxLength={1200}
                rows={6}
                placeholder={"Elden Ring — still wandering\nHades II — one more run\nCyberpunk 2077 — night city walks"}
              />
            </Field>
          </div>

          <div className="mt-4">
            <Field
              label="Currently Playing cover URL"
              htmlFor="currentGameImageUrl"
              error={errors.currentGameImageUrl}
              meta="Image link or path"
            >
              <Input
                id="currentGameImageUrl"
                name="currentGameImageUrl"
                value={values.currentGameImageUrl}
                onChange={(event) =>
                  update("currentGameImageUrl", event.target.value)
                }
                placeholder="/gaming-cover.jpg"
                autoComplete="off"
              />
            </Field>
          </div>

          <div className="mt-4">
            <Field
              label="Live game detection"
              htmlFor="gameProcesses"
              error={errors.gameProcesses}
              meta={`${values.gameProcesses.length}/4000`}
            >
              <Textarea
                id="gameProcesses"
                name="gameProcesses"
                value={values.gameProcesses}
                onChange={(event) =>
                  update("gameProcesses", event.target.value)
                }
                maxLength={4000}
                rows={5}
                spellCheck={false}
                className="font-mono text-[12px]"
                placeholder={"eldenring.exe | Elden Ring | /gaming-cover.jpg\ncs2.exe | Counter-Strike 2\nhades2.exe | Hades II"}
              />
              <p className="text-[11px] leading-relaxed text-white/35">
                One game per line: <code>process.exe | Title | cover image</code>.
                While one of these runs on this PC, Currently Playing shows it
                live; otherwise the In rotation line above is used. Find the
                .exe name in Task Manager → Details.
              </p>
            </Field>
          </div>

          <div className="mt-4">
            <Field
              label="Open apps (public tasklist)"
              htmlFor="trackedApps"
              error={errors.trackedApps}
              meta={`${values.trackedApps.length}/2000`}
            >
              <Textarea
                id="trackedApps"
                name="trackedApps"
                value={values.trackedApps}
                onChange={(event) => update("trackedApps", event.target.value)}
                maxLength={2000}
                rows={5}
                spellCheck={false}
                className="font-mono text-[12px]"
                placeholder={"discord.exe | Discord\nspotify.exe | Spotify\nchrome.exe | Chrome\ncode.exe | VS Code"}
              />
              <p className="text-[11px] leading-relaxed text-white/35">
                One app per line: <code>process.exe | Label</code>. The hero shows
                which of these are running, with their icon and how long they
                have been open. Nothing else on this PC is ever shown: no window
                titles, no other apps. Leave it empty to hide the panel.
              </p>
              {suggestedApps.length > 0 ? (
                <div className="mt-1">
                  <p className="text-[11px] text-white/45">
                    Open on this PC now (click to approve):
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {suggestedApps.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => addTrackedApp(name)}
                        className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 font-mono text-[11px] text-white/60 transition hover:border-violet-400/50 hover:text-white"
                      >
                        + {name}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </Field>
          </div>
        </Section>

        <Section
          icon={Sparkles}
          title="Appearance"
          description="Drives the neon glow, terminal borders and prompt accents."
        >
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <Field
                label="Accent colour"
                htmlFor="accentColor"
                error={errors.accentColor}
              >
                <div className="flex gap-2">
                  <input
                    type="color"
                    aria-label="Pick an accent colour"
                    value={accent}
                    onChange={(event) => update("accentColor", event.target.value)}
                    className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-white/10 bg-black/30 p-1"
                  />
                  <Input
                    id="accentColor"
                    name="accentColor"
                    value={values.accentColor}
                    onChange={(event) =>
                      update("accentColor", event.target.value)
                    }
                    maxLength={7}
                    spellCheck={false}
                    autoComplete="off"
                    className="font-mono text-[13px]"
                  />
                </div>
              </Field>

              <div className="sm:pb-0.5">
                <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-white/35">
                  Presets
                </p>
                <div className="flex flex-wrap gap-2">
                  {ACCENT_PRESETS.map((preset) => {
                    const selected =
                      accent.toLowerCase() === preset.value.toLowerCase();
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        aria-label={preset.label}
                        aria-pressed={selected}
                        onClick={() => update("accentColor", preset.value)}
                        className={cn(
                          "h-6 w-6 rounded-full border transition",
                          selected
                            ? "border-white/80 ring-2 ring-white/25 ring-offset-2 ring-offset-[#08090e]"
                            : "motion-hover-scale border-white/15",
                        )}
                        style={{ backgroundColor: preset.value }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            <div>
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-white/35">
                Background
              </p>
              <input
                type="hidden"
                name="backgroundStyle"
                value={background}
              />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {BACKGROUNDS.map((option) => {
                  const selected = background === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => update("backgroundStyle", option.id)}
                      className={cn(
                        "group overflow-hidden rounded-xl border text-left transition",
                        selected
                          ? "border-white/30 bg-white/[0.05]"
                          : "border-white/[0.08] bg-white/[0.02] hover:border-white/20",
                      )}
                    >
                      <span
                        className={cn(
                          "block h-12 w-full",
                          option.id === "aurora" && "aurora-field",
                          option.id === "grid" && "grid-field bg-[#050508]",
                          option.id === "grain" && "grain-field",
                          option.id === "plain" && "bg-[#050508]",
                        )}
                        style={{ "--accent": accent } as CSSProperties}
                      />
                      <span className="block px-2.5 py-2">
                        <span
                          className={cn(
                            "block text-[11px] font-medium",
                            selected ? "text-white" : "text-white/60",
                          )}
                        >
                          {option.label}
                        </span>
                        <span className="mt-0.5 block text-[9px] leading-tight text-white/25">
                          {option.hint}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                <Switch
                  name="glow"
                  label="Glow"
                  description="Accent halo behind the profile card."
                  checked={values.glow}
                  onCheckedChange={(checked) => update("glow", checked)}
                />
              </div>
            </div>
          </div>
        </Section>

        <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0a0b11]/90 px-4 py-3 shadow-[0_24px_70px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          <p className="hidden items-center gap-2 text-[11px] text-white/35 sm:flex">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Changes publish immediately.
          </p>
          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-[12px] text-white/45 transition hover:bg-white/[0.04] hover:text-white/80 sm:px-3"
            >
              Preview
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <SubmitButton size="md" pendingText="Saving">
              {saved ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Saved
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Save changes
                </>
              )}
            </SubmitButton>
          </div>
        </div>
      </form>

      <aside className="hidden lg:sticky lg:top-8 lg:block">
        <ProfilePreview values={values} />

        <div className="mt-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
          <p className="label-mono">Background</p>
          <p className="mt-1.5 text-[12px] text-white/55">
            {backgroundMeta(background).label}
          </p>
          <p className="mt-0.5 text-[10px] text-white/25">
            {backgroundMeta(background).hint}
          </p>

          <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3 text-[11px]">
            <span className="text-white/30">Accent</span>
            <span className="flex items-center gap-1.5 font-mono text-white/60">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: accent }}
              />
              {accent}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px]">
            <span className="text-white/30">Glow</span>
            <span className="text-white/60">{values.glow ? "On" : "Off"}</span>
          </div>
        </div>
      </aside>
    </div>
  );
}

