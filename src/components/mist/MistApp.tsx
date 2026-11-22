import { useEffect, useState } from "react";
import { AccountApp } from "@/components/mist/AccountApp";
import { RealmSwitch } from "@/components/realm-switch";

export function MistRoot() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return <MistBoot />;
  return <AccountApp />;
}

function MistBoot() {
  return (
    <main className="grid h-dvh place-items-center bg-bg px-6 text-center">
      <RealmSwitch />
    </main>
  );
}