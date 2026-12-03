import { signInWithGoogle, signOut } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";
import SyllabusWorkspace from "@/app/dashboard/syllabus-workspace";
import Image from "next/image";
import Link from "next/link";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ auth?: string }>;
}) {
  const params = await searchParams;
  const isSupabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  const supabase = isSupabaseConfigured ? await createClient() : null;
  const { data } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  const user = data.user;
  const authMessages: Record<string, string> = {
    error: "Google sign-in did not complete. Check the OAuth configuration and try again.",
    "profile-error": "You signed in, but NextUp could not save calendar access.",
    "missing-refresh-token": "Google did not return calendar access. Revoke NextUp in your Google Account permissions, then sign in again.",
  };
  const authMessage = authMessages[params.auth ?? ""];

  const steps = [
    ["01", "Review your coursework", "Bring each syllabus into one place"],
    ["02", "Check what needs attention", "Keep uncertain dates visible for review"],
    ["03", "Plan your next step", "Spend time where it matters most"],
  ];

  return (
    <main className="min-h-screen bg-[#f8f7fc] px-6 py-8 text-[#252033] sm:px-12 sm:py-10">
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-6xl flex-col">
        <header className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3 text-xl font-semibold tracking-tight">
            <Image src="/nextup-logo.png" alt="" width={40} height={40} priority />
            <span>NextUp<span className="text-[#6847c7]">.</span></span>
          </Link>
          {user ? (
            <div className="flex items-center gap-3">
              <Link
                href="/dashboard"
                className="rounded-full bg-[#4b19c8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#36129b]"
              >
                Open dashboard
              </Link>
              <span className="hidden text-sm text-[#706583] sm:inline">{user.email}</span>
              <form action={signOut}>
                <button className="rounded-full border border-[#e2dced] px-4 py-2 text-sm font-medium text-[#4b19c8] hover:bg-white">
                  Sign out
                </button>
              </form>
            </div>
          ) : (
            <form action={signInWithGoogle}>
              <button
                disabled={!isSupabaseConfigured}
                title={isSupabaseConfigured ? undefined : "Google sign-in is not configured yet."}
                className="rounded-full bg-[#4b19c8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#36129b] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Sign in with Google
              </button>
            </form>
          )}
        </header>

        {authMessage ? (
          <p role="alert" className="mt-6 rounded-xl border border-[#e8c7c1] bg-[#fff7f5] px-4 py-3 text-sm text-[#873b31]">
            {authMessage}
          </p>
        ) : null}

        <section className="grid flex-1 items-center gap-14 py-20 md:grid-cols-[1.05fr_0.95fr]">
          <div>
            <p className="mb-6 text-sm font-semibold uppercase tracking-[0.2em] text-[#6847c7]">
              A clearer semester starts here
            </p>
            <h1 className="max-w-2xl text-5xl font-semibold leading-[1.08] tracking-[-0.045em] sm:text-7xl">
              Know what’s next in every class.
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-[#756987]">
              NextUp turns course syllabi into a plan for assignments, exams,
              and deadlines. The first version is taking shape.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <a
                href="#syllabus-demo"
                className="rounded-full bg-[#4b19c8] px-5 py-3 text-sm font-semibold text-white hover:bg-[#36129b]"
              >
                Try the syllabus demo
              </a>
              <span className="flex items-center gap-2 text-sm font-medium text-[#706583]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#8a70df]" aria-hidden="true" />
                Prototype in progress
              </span>
            </div>
          </div>

          <div className="relative rounded-[2rem] bg-[#f0ecf7] p-6 sm:p-9">
            <div className="rounded-2xl bg-white p-6 shadow-[0_20px_60px_-35px_rgba(29,43,36,0.35)] sm:p-8">
              <div className="flex items-center justify-between border-b border-[#f0edf4] pb-5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8f879b]">
                    Your week
                  </p>
                  <h2 className="mt-1 text-xl font-semibold">
                    A little more in control
                  </h2>
                </div>
                <span className="rounded-full bg-[#f1edfb] px-3 py-1.5 text-xs font-semibold text-[#5b39b8]">
                  Preview
                </span>
              </div>
              <div className="space-y-3 pt-5">
                {steps.map(([number, title, detail]) => (
                  <div
                    key={number}
                    className="flex gap-4 rounded-xl border border-[#f0edf4] p-4"
                  >
                    <span className="pt-0.5 text-xs font-semibold text-[#9584d3]">
                      {number}
                    </span>
                    <div>
                      <p className="font-medium">{title}</p>
                      <p className="mt-1 text-sm leading-6 text-[#81798f]">
                        {detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div
              className="absolute -bottom-4 right-8 h-14 w-14 rounded-full border-[10px] border-[#f8f7fc] bg-[#c9b9f3]"
              aria-hidden="true"
            />
          </div>
        </section>

        <div id="syllabus-demo" className="scroll-mt-6 pb-10">
          <SyllabusWorkspace canSave={Boolean(user)} />
        </div>

        <footer className="border-t border-[#e6e0ee] pt-5 text-sm text-[#8f879b]">
          Built for students balancing more than one class.
        </footer>
      </div>
    </main>
  );
}
