"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";

export function Nav() {
  const path = usePathname();
  const item = (href: string, name: "garden" | "journal" | "you", label: string) => (
    <Link href={href} aria-current={path === href ? "page" : undefined}><Icon name={name} />{label}</Link>
  );
  return (
    <nav className="nav" aria-label="Main">
      {item("/garden", "garden", "Garden")}
      <Link className="write" href="/garden?write"><Icon name="write" />Write</Link>
      {item("/journal", "journal", "Journal")}
      {item("/you", "you", "You")}
    </nav>
  );
}
