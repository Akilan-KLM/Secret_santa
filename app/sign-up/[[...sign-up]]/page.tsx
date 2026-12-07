import { SignUp } from "@clerk/nextjs";

export default function Page() {
  return (
    <div className="flex justify-center py-6">
      <SignUp fallbackRedirectUrl="/" />
    </div>
  );
}
