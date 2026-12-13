import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { EMAIL_COOKIE, parseEmail, parseTokenHash } from "@/lib/auth/email";
import { SampleWorld } from "@/components/shared-world";
import { Sky } from "@/components/sky";
import { serverSky } from "@/lib/sky-server";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

/** With a token: the button from the email link. Without: where to type the code. */
export default async function Confirm({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token_hash, problem } = await searchParams;
  const token = parseTokenHash(token_hash);
  const email = parseEmail((await cookies()).get(EMAIL_COOKIE)?.value);
  return (
    <Sky initial={(await serverSky()).theme} className="lake-page">
      <main id="main" className="landing">
        <SampleWorld>
          <div className="landing-main single">
            <section className="signin glass">
              {token ? (
                <form className="stack" action="/auth/verify" method="post">
                  <h2>Come on in</h2>
                  <input type="hidden" name="token_hash" value={token} />
                  <button className="btn wide">Sign in</button>
                </form>
              ) : email ? (
                <form className="stack" action="/auth/verify" method="post">
                  <h2>Check your email</h2>
                  <p>We sent a link to <strong>{email}</strong>. Open it on any device, or type the code here.</p>
                  {problem === "code" && <p className="error" role="alert">That code didn’t work. Check it, or ask for a new one.</p>}
                  <label className="field">Six-digit code<input className="input" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,8}" maxLength={8} required /></label>
                  <button className="btn wide">Sign in</button>
                </form>
              ) : <div className="stack"><h2>This link is missing something</h2><p>Ask for a new one and it will arrive in a minute.</p></div>}
              <p className="small"><Link href="/">{token ? "Back" : "Use a different address"}</Link></p>
            </section>
          </div>
        </SampleWorld>
      </main>
    </Sky>
  );
}
