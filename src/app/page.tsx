import { redirect } from "next/navigation";
import { SampleWorld } from "@/components/shared-world";
import { Sky } from "@/components/sky";
import { serverSky } from "@/lib/sky-server";
import { getAuthConfig } from "@/lib/auth/config";
import { currentUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";
const problems: Record<string, string> = {
  unavailable: "Sign-in isn’t available right now. Try again in a moment.",
  google: "Google sign-in didn’t finish. Try again, or use your email.",
  address: "That doesn’t look like an email address.",
  email: "The email couldn’t be sent. Check the address and try again.",
  wait: "Too many emails in a short time. Wait a minute, then try again.",
  link: "That link has expired or was already used. Ask for a new one below.",
};

export default async function Landing({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (await currentUser().catch(() => null)) redirect("/garden");
  const { problem } = await searchParams;
  const message = typeof problem === "string" && Object.hasOwn(problems, problem) ? problems[problem] : null;
  const open = getAuthConfig() !== null;
  return (
    <Sky initial={(await serverSky()).theme} className="lake-page">
      <main id="main" className="landing">
        <SampleWorld>
          <div className="landing-main">
            <div className="landing-words">
              <h1>Write a little. Watch it grow.</h1>
              <p>A private journal where every kind of entry grows its own flower by the lake. A note grows a rose, a photo a sunflower, a late-night thought a moonflower.</p>
            </div>
            <section className="signin glass" aria-label="Sign in or join">
              {message && <p className="error" role="alert">{message}</p>}
              {!open && <p>Sign-in isn’t set up on this site yet.</p>}
              <form action="/auth/start" method="post"><button className="btn wide" disabled={!open}>Continue with Google</button></form>
              <p className="or">or</p>
              <form action="/auth/email" method="post" className="stack tight">
                <label className="field">Email<input className="input" type="email" name="email" autoComplete="email" inputMode="email" required maxLength={254} /></label>
                <button className="btn quiet wide" disabled={!open}>Email me a sign-in link</button>
              </form>
              <p className="small soft">New here? Either one makes your garden. Only you can read it.</p>
            </section>
          </div>
        </SampleWorld>
      </main>
    </Sky>
  );
}
