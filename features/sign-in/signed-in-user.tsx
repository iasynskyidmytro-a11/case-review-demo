import { SignOutButton } from "@/features/sign-in/sign-out-button";

export function SignedInUser({ name }: { name: string }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-2">
      <p className="min-w-0 break-words text-sm font-semibold">
        <span className="sr-only">Signed in as </span>
        {name.trim() === "" ? "Signed-in user" : name}
      </p>
      <SignOutButton />
    </div>
  );
}
