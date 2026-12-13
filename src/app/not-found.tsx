import Link from "next/link";
import { Sky } from "@/components/sky";
import { serverSky } from "@/lib/sky-server";

export default async function NotFound() {
  return (
    <Sky initial={(await serverSky()).theme} className="lake-page">
      <main id="main" className="page"><div className="stack glass card"><h1>Nothing grows here</h1><p>This page doesn’t exist, or its link was turned off.</p><p><Link className="btn" href="/">Go to the garden</Link></p></div></main>
    </Sky>
  );
}
