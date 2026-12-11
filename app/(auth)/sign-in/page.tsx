import { redirect } from "next/navigation";
import { connection } from "next/server";

import { SignInForm } from "@/components/auth/sign-in-form";
import { auth } from "@/lib/auth/server";

export const instant = false;

export const metadata = {
  title: "Sign in · Lumen AI",
};

export default async function SignInPage() {
  await connection();
  const { data: session } = await auth.getSession();

  if (session?.user) {
    redirect("/notebooks");
  }

  return <SignInForm />;
}
