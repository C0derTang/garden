import Link from "next/link";
export default function NotFound() {
  return <main id="main" className="page"><div className="stack"><h1>Nothing grows here</h1><p>This page doesn’t exist, or its link was turned off.</p><p><Link className="btn" href="/">Go to the garden</Link></p></div></main>;
}
