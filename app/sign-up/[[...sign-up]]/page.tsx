import Link from "next/link";
import { SignUp } from "@clerk/nextjs";

export default function Page() {
  return (
    <div className="space-y-4 py-6">
      <p className="text-center text-sm text-ink-soft">
        To join the game, open the invite link from the WhatsApp group so you can pick your name.{" "}
        <Link href="/" className="font-semibold text-santa underline">
          Home
        </Link>
      </p>
      <div className="flex justify-center">
        <SignUp fallbackRedirectUrl="/" />
      </div>
    </div>
  );
}
