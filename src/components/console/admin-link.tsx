import { Link } from "@/framework/router";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { getAdminStatus } from "@/lib/console";

/**
 * Entry point to /admin, shown only when the server says this user is an
 * admin (allowlist + a linked Google or Apple account). Renders nothing otherwise, so
 * the console never advertises who can administer it.
 */
export function AdminLink() {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    let live = true;
    getAdminStatus().then(
      (status) => {
        if (live) setAdmin(status.admin);
      },
      () => {
        if (live) setAdmin(false);
      },
    );
    return () => {
      live = false;
    };
  }, []);
  if (!admin) return null;
  return (
    <Button asChild variant="outline">
      <Link to="/admin">Admin review</Link>
    </Button>
  );
}
