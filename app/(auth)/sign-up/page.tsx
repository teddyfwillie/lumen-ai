import { redirect } from "next/navigation";
import { connection } from "next/server";

import { SignUpForm } from "@/components/auth/sign-up-form";
import { auth } from "@/lib/auth/server";

export const instant = false;

export const metadata = {
  title: "Create account · Lumen AI",
};

export default async function SignUpPage() {
  await connection();
  const { data: session } = await auth.getSession();

  if (session?.user) {
    redirect("/notebooks");
  }

  return <SignUpForm />;
}
