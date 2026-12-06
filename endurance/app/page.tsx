"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useStore } from "@/lib/store";

export default function Home() {
  const { ready, data } = useStore();
  const router = useRouter();
  useEffect(() => {
    if (ready) router.replace(data.profile ? "/today" : "/onboarding");
  }, [ready, data.profile, router]);
  return null;
}
