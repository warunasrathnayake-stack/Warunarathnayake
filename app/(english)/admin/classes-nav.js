import Link from "next/link";
import { signOut } from "./actions";

export default function ClassesNav({ active }) {
  return (
    <header className="admin-classes-header">
      <div className="admin-bar">
        <h1>Classes</h1>
        <form action={signOut}><button className="button">Sign out</button></form>
      </div>
      <nav className="admin-class-tabs" aria-label="Classes">
        <Link href="/admin/online-registrations" aria-current={active === "online" ? "page" : undefined}>Online Classes</Link>
        <Link href="/admin" aria-current={active === "physical" ? "page" : undefined}>Physical Classes</Link>
      </nav>
    </header>
  );
}
