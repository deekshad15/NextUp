import { signOut } from "@/app/actions";
import CalendarDashboard from "@/app/dashboard/calendar-dashboard";
import SyllabusWorkspace from "@/app/dashboard/syllabus-workspace";
import NextUpCalendar from "@/app/dashboard/nextup-calendar";
import { createClient } from "@/lib/supabase/server";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ calendarAuth?: string }>;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const params = await searchParams;
  const authNotice = params.calendarAuth === "profile-error"
    ? "Google sign-in succeeded, but NextUp could not save calendar access. Reconnect Google to try again."
    : params.calendarAuth === "missing-refresh-token"
      ? "Google did not return calendar access. Reconnect Google to grant Calendar permission."
      : undefined;

  return (
    <main className="min-h-screen bg-[#f8f7fc] px-4 py-5 text-[#252033] sm:px-8 sm:py-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 text-xl font-semibold tracking-tight">
            <Image src="/nextup-logo.png" alt="" width={40} height={40} priority />
            <span>NextUp<span className="text-[#6847c7]">.</span></span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden max-w-56 truncate text-sm text-[#706583] sm:inline">{user.email}</span>
            <form action={signOut}>
              <button className="rounded-full border border-[#e2dced] px-4 py-2 text-sm font-medium text-[#4b19c8] hover:bg-white">
                Sign out
              </button>
            </form>
          </div>
        </header>
        <SyllabusWorkspace canSave />
        <NextUpCalendar />
        <CalendarDashboard authNotice={authNotice} />
      </div>
    </main>
  );
}
